import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { main, parseArgv } from "../src/cli.js";
import { isAllowedApiBase, isLoopbackUrl, loadEnv, readConfigFile, writeConfigValue } from "../src/config.js";
import { ENV, makeFetch } from "./fake.js";

test("argv parsing", () => {
  const { pos, flags } = parseArgv(["a", "--thread", "--max", "3", "--handle", "x", "--handle=y", "--no-verify", "--", "--literal"], {
    booleans: ["thread"], repeat: ["handle"],
  });
  assert.deepEqual(pos, ["a", "--literal"]);
  assert.deepEqual(flags, { thread: true, max: "3", handle: ["x", "y"], "no-verify": true });
  assert.throws(() => parseArgv(["--max"]), /needs a value/);
});

test("config file: written 0600, read back, env wins", () => {
  const dir = mkdtempSync(join(tmpdir(), "xs-"));
  const env = { X_SCOUT_CONFIG: join(dir, "c", "config.env") };
  const path = writeConfigValue("XAI_API_KEY", "xai-file", env);
  // Windows has no POSIX permission bits: files read back as 0666 whatever was asked for.
  if (process.platform !== "win32") assert.equal(statSync(path).mode & 0o777, 0o600);
  assert.deepEqual(readConfigFile(path), { XAI_API_KEY: "xai-file" });
  assert.equal(loadEnv(env).XAI_API_KEY, "xai-file");
  assert.equal(loadEnv({ ...env, XAI_API_KEY: "xai-env" }).XAI_API_KEY, "xai-env");
  assert.equal(loadEnv({ ...env, XAI_API_KEY: "${user_config.xai_api_key}" }).XAI_API_KEY, "xai-file");
  assert.equal(loadEnv({ ...env, XAI_API_BASE: "${user_config.grok_base_url}" }).XAI_API_BASE, undefined);
  writeConfigValue("XAI_API_KEY", null, env);
  assert.equal(readFileSync(path, "utf8").trim(), "");
});

test("read and audit through the CLI with the fake network", async (t) => {
  const fake = makeFetch();
  t.mock.method(globalThis, "fetch", fake.fetch);
  const saved = { ...process.env };
  Object.assign(process.env, ENV, { X_SCOUT_CONFIG: join(tmpdir(), "xs-none", "config.env") });
  delete process.env.XAI_API_KEY;
  try {
    let out = "";
    await main(["read", "https://x.com/alice/status/1", "--thread"], (s) => (out += s));
    assert.match(out, /thread \(2 more posts by the author\)/);
    out = "";
    await main(["read", "1", "--json"], (s) => (out += s));
    assert.equal(JSON.parse(out).items[0].post.id, "1");
    out = "";
    await main(["audit", "@dana", "--posts", "50"], (s) => (out += s));
    assert.match(out, /originals: 14 \(.*\) · median views/);
    await assert.rejects(main(["search", "a", "b"], () => {}), /needs Grok/);
    await assert.rejects(main(["frobnicate"], () => {}), /unknown command/);
    out = "";
    await main(["--version"], (s) => (out += s));
    assert.match(out, /^\d+\.\d+\.\d+$/);
  } finally {
    process.env = saved;
  }
});

test("CLI: one query returns originals by default and --no-verify returns snippets", async (t) => {
  const fake = makeFetch();
  t.mock.method(globalThis, "fetch", fake.fetch);
  const saved = { ...process.env };
  Object.assign(process.env, ENV, { XAI_API_KEY: "xai-test-key", X_SCOUT_CONFIG: join(tmpdir(), "xs-none", "config.env") });
  try {
    let out = "";
    await main(["search", "beta", "--json"], s => out = s);
    assert.equal(fake.calls.length, 3);
    assert.equal(JSON.parse(out).results[0].post.text, "full text of 1");
    await main(["search", "beta", "--verify", "--json"], s => out = s);
    assert.equal(JSON.parse(out).results[0].post.text, "full text of 1");
    const before = fake.calls.length;
    await main(["search", "beta", "--no-verify", "--json"], s => out = s);
    assert.equal(fake.calls.length - before, 1);
    assert.equal(JSON.parse(out).results[0].post, undefined);
  } finally {
    process.env = saved;
  }
});

test("Grok endpoint: https anywhere, plain http only on this machine", () => {
  for (const ok of ["https://your-proxy.example/v1", "http://127.0.0.1:8317/v1", "http://localhost:8317/v1", "http://[::1]:8317/v1"]) {
    assert.equal(isAllowedApiBase(ok), true, ok);
  }
  for (const bad of ["http://your-proxy.example/v1", "http://192.168.1.5:8317/v1", "ftp://127.0.0.1/v1", "127.0.0.1:8317/v1", "https://"]) {
    assert.equal(isAllowedApiBase(bad), false, bad);
  }
  assert.equal(isLoopbackUrl("https://127.0.0.1/v1"), true);
  assert.equal(isLoopbackUrl("https://api.x.ai/v1"), false);
  assert.equal(isLoopbackUrl(undefined), false);
});
