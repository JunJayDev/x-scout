// `x-scout doctor`: is everything this machine needs in place? Costs nothing:
// reading uses free public sources, and the xAI check asks for key metadata, not a search.

import { makeContext } from "./util.js";
import { readPost, readProfile } from "./read.js";
import { DEFAULT_XAI_MODEL, searchProvider } from "./search.js";

async function check(label, fn, out) {
  const t = Date.now();
  try {
    const detail = await fn();
    out(`ok    ${label}${detail ? `: ${detail}` : ""} (${Date.now() - t} ms)`);
    return true;
  } catch (err) {
    out(`FAIL  ${label}: ${err.message}`);
    return false;
  }
}

export async function doctor(env, out, { configFile } = {}) {
  const ctx = makeContext(env);
  const major = Number(process.versions.node.split(".")[0]);
  out(`${major >= 18 ? "ok   " : "FAIL "} Node ${process.versions.node}${major >= 18 ? "" : " (needs 18 or newer)"}`);
  const post = { kind: "post", id: "20", input: "20" };
  let ok = 0;
  for (const source of ["fxtwitter", "vxtwitter", "syndication"]) {
    if (await check(`read via ${source}`, async () => {
      const r = await readPost(ctx, post, { source });
      return `${r.post.author} "${(r.post.text || "").slice(0, 30)}"`;
    }, out)) ok++;
  }
  await check("profile and recent posts", async () => {
    const r = await readProfile(ctx, { kind: "profile", handle: "jack", input: "@jack" }, { profilePosts: 3 });
    return `${r.profile.handle}, ${(r.recent_posts || []).length} posts via ${r.source}`;
  }, out);
  if (!ok) out("      no read source answered: check your network or proxy");

  const provider = searchProvider(env);
  if (provider === "xai") {
    const base = (env.XAI_API_BASE || "https://api.x.ai/v1").replace(/\/+$/, "");
    const auth = { headers: { authorization: `Bearer ${env.XAI_API_KEY}` } };
    if (env.XAI_API_BASE) {
      // An xAI-compatible endpoint may lack xAI's /api-key; /models is the common ground.
      const model = env.XAI_MODEL || DEFAULT_XAI_MODEL;
      await check(`xAI-compatible endpoint ${new URL(base).host}`, async () => {
        const res = await ctx.fetch(`${base}/models`, auth);
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(`HTTP ${res.status} ${(body.error && body.error.message) || body.error || ""}`.trim());
        const ids = (body.data || []).map((m) => m.id);
        if (!ids.includes(model)) throw new Error(`the key works, but ${model} is not listed (set XAI_MODEL to one of: ${ids.filter((i) => /grok/i.test(i)).join(", ") || "none"})`);
        return `the key works and lists ${model} (not tested: a search costs money)`;
      }, out);
    } else {
      await check("xAI API key", async () => {
        const res = await ctx.fetch(`${base}/api-key`, auth);
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(`HTTP ${res.status} ${body.error || body.code || ""}`.trim());
        const blocked = body.api_key_blocked || body.api_key_disabled || body.team_blocked;
        if (blocked) throw new Error("the key or its team is blocked or disabled");
        return `${body.name || "key"} works${body.acls ? `, scopes: ${[].concat(body.acls).join(" ")}` : ""}`;
      }, out);
    }
  } else {
    out(`off   x_search: not connected to Grok. Run: x-scout setup (your Grok reverse proxy's URL and key, or an xAI API key)${configFile ? `; saves to ${configFile}` : ""}`);
  }
}
