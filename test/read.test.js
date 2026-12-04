import { test } from "node:test";
import assert from "node:assert/strict";
import { makeContext } from "../src/util.js";
import { PROFILE_POSTS_MAX, parseReadArgs, parseTarget, runRead } from "../src/read.js";
import { renderRead } from "../src/render.js";
import { ENV, fxStatus, fxUser, makeFetch } from "./fake.js";

function ctxWith(fake = makeFetch()) {
  const ctx = makeContext(ENV, fake.fetch);
  ctx.retryDelayMs = 1;
  ctx.pageGapMs = 0;
  return { ctx, fake };
}

function reply(status, data) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

/**
 * @long's timeline (or, with `conversation`, the replies to post 77): `pages` pages of `per` posts,
 * page i naming page i+1 as its cursor. fail(i, n) may answer the n-th request for page i with an
 * HTTP status; page(i) may replace a page's body. `hits` counts requests per page.
 */
function longList({ pages = 30, per = 20, fail = () => 0, page, conversation = false } = {}) {
  const hits = new Map();
  const prefix = conversation ? "https://fx.test/2/conversation/77" : "https://fx.test/2/profile/long";
  const fake = makeFetch({
    [prefix]: (url) => {
      if (url.pathname === "/2/profile/long") return reply(200, { code: 200, user: fxUser("long") });
      const c = url.searchParams.get("cursor");
      const i = c ? Number(c.slice(1)) : 0;
      const n = (hits.get(i) || 0) + 1;
      hits.set(i, n);
      const status = fail(i, n);
      if (status) return reply(status, { code: status, message: "flaky" });
      if (page && page(i)) return reply(200, { code: 200, ...page(i) });
      const posts = Array.from({ length: per }, (_, k) => fxStatus(10000 + i * per + k, conversation ? "fan" : "long"));
      const cursor = { bottom: i + 1 < pages ? `c${i + 1}` : null };
      return reply(200, conversation ? { code: 200, status: fxStatus(77), replies: posts, cursor } : { code: 200, results: posts, cursor });
    },
  });
  return { ...ctxWith(fake), hits };
}

const statusCalls = (fake) => fake.calls.filter((c) => c.url.includes("/statuses"));

test("targets: every URL form resolves to the same post", () => {
  const forms = [
    "https://x.com/alice/status/123", "https://twitter.com/alice/status/123?s=20", "x.com/alice/status/123/photo/1",
    "https://mobile.twitter.com/alice/statuses/123", "https://fxtwitter.com/alice/status/123", "https://vxtwitter.com/i/status/123",
    "https://xcancel.com/alice/status/123", "123",
  ];
  for (const f of forms) assert.deepEqual({ ...parseTarget(f), input: undefined }, { kind: "post", id: "123", input: undefined }, f);
  assert.equal(parseTarget("@alice").kind, "profile");
  assert.equal(parseTarget("https://x.com/alice").handle, "alice");
  assert.equal(parseTarget("https://x.com/home").kind, "invalid");
  assert.equal(parseTarget("https://example.com/a/status/1").kind, "invalid");
  assert.match(parseTarget("https://x.com/i/article/123").reason, /pass the post/);
});

test("post: full FxTwitter data (quote, media, note, article, translation)", async () => {
  const { ctx, fake } = ctxWith();
  const r = await runRead({ targets: ["https://x.com/alice/status/100"], translate_to: "zh" }, ctx);
  assert.equal(r.items[0].post.author_avatar, "https://pbs.twimg.com/profile_images/1/alice_normal.jpg", "the author's avatar comes with the post");
  const it = r.items[0];
  assert.equal(it.source, "fxtwitter");
  const p = it.post;
  assert.equal(p.author, "@alice");
  assert.equal(p.created_at, "2025-10-09T08:53:20Z");
  assert.deepEqual(p.metrics, { views: 10000, likes: 100, replies: 30, reposts: 20, quotes: 5, bookmarks: 60 });
  assert.equal(p.quote.author, "@bob");
  assert.equal(p.media.length, 2);
  assert.equal(p.community_note, "context note");
  assert.match(p.article.body, /^# Title\n\nPara one\.\n\n1\. first\n\n2\. second\n\n```js/);
  assert.equal(p.translation.text, "翻译");
  assert.match(fake.calls[0].url, /lang=zh/);
  assert.match(fake.calls[0].headers["user-agent"], /^x-scout\//);
  const text = renderRead(r);
  assert.match(text, /10k views · 100 likes · 30 replies · 20 reposts · 5 quotes · 60 bookmarks/);
  assert.doesNotMatch(text, /^signals:|^source:|followers/m);
  assert.equal(p.author_followers, 1234, "full metadata remains in JSON");
  assert.match(text, /┌ quoting/);
  assert.match(text, /\[community note\] context note/);
});

test("thread and replies modes", async () => {
  const { ctx } = ctxWith();
  const t = await runRead({ targets: ["1"], mode: "thread" }, ctx);
  assert.equal(t.items[0].thread.length, 3);
  const threadText = renderRead(t);
  assert.equal(threadText.split("https://x.com/alice/status/1\n").length - 1, 1, "the target is not repeated in its thread");
  assert.match(threadText, /full text of 101/);
  assert.match(threadText, /full text of 102/);
  assert.match(threadText, /thread \(2 more posts by the author\)/);
  const r = await runRead({ targets: ["1"], mode: "replies", max_replies: 3 }, ctx);
  assert.deepEqual(r.items[0].replies.map((x) => x.author), ["@r1", "@r2", "@r3"]);
  const capped = await runRead({ targets: ["1"], mode: "replies", max_replies: 1 }, ctx);
  assert.equal(capped.items[0].replies.length, 1);
});

test("deleted post is an answer, not a fallback", async () => {
  const { ctx, fake } = ctxWith();
  const r = await runRead({ targets: ["500"] }, ctx);
  assert.equal(r.items[0].post.unavailable, "deleted");
  assert.equal(fake.calls.length, 1);
});

test("fallbacks: FxTwitter down -> vxTwitter -> X embed", async () => {
  const { ctx } = ctxWith();
  const vx = await runRead({ targets: ["200"] }, ctx);
  assert.equal(vx.items[0].source, "vxtwitter");
  assert.equal(vx.items[0].post.text, "vx full text 200");
  assert.equal(vx.items[0].fallback_from.length, 1);
  const synd = await runRead({ targets: ["300"], mode: "thread" }, ctx);
  assert.equal(synd.items[0].source, "syndication");
  assert.equal(synd.items[0].post.text_truncated, true);
  assert.match(synd.items[0].note, /needs FxTwitter/);
  assert.match(renderRead(synd), /text cut by the embed endpoint/);
  assert.match(renderRead(synd), /source: syndication.*after.*fxtwitter/);
});

test("not found everywhere: per-item error; all failed: throws", async () => {
  const { ctx } = ctxWith();
  const mixed = await runRead({ targets: ["404", "1"] }, ctx);
  assert.equal(mixed.items[0].kind, "error");
  assert.equal(mixed.items[1].kind, "post");
  await assert.rejects(runRead({ targets: ["404"] }, ctx), /not found/);
});

test("profiles, with vxTwitter fallback", async () => {
  const { ctx } = ctxWith();
  const a = await runRead({ targets: ["@alice"], profile_posts: 5 }, ctx);
  assert.equal(a.items[0].profile.followers, 1234);
  assert.equal(a.items[0].recent_posts.length, 2);
  const b = await runRead({ targets: ["https://x.com/bob"], profile_posts: 2 }, ctx);
  assert.equal(b.items[0].source, "vxtwitter");
  assert.equal(b.items[0].recent_posts.length, 2);
  assert.match(renderRead(a), /@alice · ALICE · verified\nhttps:\/\/x\.com\/alice\n1\.2k followers/);
});

test("input validation and de-duplication", async () => {
  const { ctx, fake } = ctxWith();
  await assert.rejects(runRead({ targets: [] }, ctx), /at least one/);
  await assert.rejects(runRead({ targets: Array(11).fill("1") }, ctx), /at most 10/);
  await assert.rejects(runRead({ targets: ["1"], mode: "nope" }, ctx), /mode/);
  await assert.rejects(runRead({ targets: ["1"], translate_to: "chinese!" }, ctx), /language code/);
  await assert.rejects(runRead({ targets: ["1"], source: "nitter" }, ctx), /source/);
  const r = await runRead({ targets: ["1", "https://x.com/alice/status/1", "nonsense url"] }, ctx);
  assert.equal(fake.calls.length, 1);
  assert.equal(r.items[2].kind, "error");
});

test("profile timelines page until the requested count, past five pages", async () => {
  const { ctx, fake } = longList({ pages: 30 });
  const r = await runRead({ targets: ["@long"], profile_posts: 450 }, ctx);
  const posts = r.items[0].recent_posts;
  assert.equal(posts.length, 450);
  assert.equal(new Set(posts.map((p) => p.id)).size, 450, "no post twice");
  assert.equal(statusCalls(fake).length, 23, "stops once 450 are in hand");
  assert.equal(r.items[0].posts_error, undefined);
  const all = await runRead({ targets: ["@long"], profile_posts: PROFILE_POSTS_MAX }, longList({ pages: 30 }).ctx);
  assert.equal(all.items[0].recent_posts.length, 600, "the whole timeline when it is shorter than asked");
});

test("a pinned post repeated later counts once toward the requested count", async () => {
  const { ctx } = longList({ pages: 3, page: (i) => (i === 0 ? { results: [fxStatus(10039, "long"), fxStatus(10000, "long")], cursor: { bottom: "c1" } } : null) });
  const r = await runRead({ targets: ["@long"], profile_posts: 21 }, ctx);
  const ids = r.items[0].recent_posts.map((p) => p.id);
  assert.equal(ids.length, 21);
  assert.equal(new Set(ids).size, 21);
  assert.equal(ids[0], "10039", "the pinned copy keeps its place at the top");
});

test("a page that fails is asked again with backoff, and the walk goes on", async () => {
  const flaky = { 3: 404, 5: 503, 9: 502 };
  const { ctx, hits } = longList({ pages: 12, fail: (i, n) => (n <= 2 ? flaky[i] || 0 : 0) });
  const r = await runRead({ targets: ["@long"], profile_posts: 1000, profile_include_replies: true }, ctx);
  assert.equal(r.items[0].recent_posts.length, 240);
  assert.equal(r.items[0].posts_error, undefined);
  assert.equal(hits.get(3), 3, "a 404 page is asked again until it answers");
});

test("a page that keeps failing ends the walk and keeps what came before", async () => {
  const { ctx, hits } = longList({ pages: 12, fail: (i) => (i === 4 ? 404 : 0) });
  const r = await runRead({ targets: ["@long"], profile_posts: 500 }, ctx);
  assert.equal(r.items[0].recent_posts.length, 80);
  assert.match(r.items[0].posts_error, /not found/);
  assert.equal(hits.get(4), 6, "six tries, then give up");
  assert.equal(hits.get(5), undefined);
  const locked = longList({ pages: 12, fail: (i) => (i === 2 ? 401 : 0) });
  const p = await runRead({ targets: ["@long"], profile_posts: 500 }, locked.ctx);
  assert.equal(p.items[0].recent_posts.length, 40);
  assert.equal(locked.hits.get(2), 1, "a private timeline is not asked again");
});

test("a walk stops at an empty page or a cursor it has seen", async () => {
  const empty = longList({ pages: 30, page: (i) => (i === 6 ? { results: [], cursor: { bottom: "c7" } } : null) });
  const a = await runRead({ targets: ["@long"], profile_posts: 500 }, empty.ctx);
  assert.equal(a.items[0].recent_posts.length, 120);
  assert.equal(statusCalls(empty.fake).length, 7);
  const loop = longList({ pages: 30, page: (i) => (i === 3 ? { results: [fxStatus(20000 + i, "long")], cursor: { bottom: "c2" } } : null) });
  const b = await runRead({ targets: ["@long"], profile_posts: 500 }, loop.ctx);
  assert.equal(b.items[0].recent_posts.length, 61);
  assert.equal(statusCalls(loop.fake).length, 4, "c2 came back, so the walk ends");
});

test("replies page until max_replies, past five pages and through a flaky page", async () => {
  const { ctx, fake, hits } = longList({ conversation: true, pages: 40, per: 3, fail: (i, n) => (i === 2 && n === 1 ? 404 : 0) });
  const r = await runRead({ targets: ["77"], mode: "replies", max_replies: 100 }, ctx);
  assert.equal(r.items[0].replies.length, 100);
  assert.equal(r.items[0].replies_error, undefined);
  assert.equal(hits.get(2), 2);
  assert.equal(fake.calls.length, 35, "34 pages hold 100 replies, plus the retry");
  const missing = longList({ conversation: true, fail: (i) => (i === 0 ? 404 : 0) });
  await assert.rejects(runRead({ targets: ["77"], mode: "replies", source: "fxtwitter" }, missing.ctx), /not found/);
  assert.equal(missing.hits.get(0), 1, "a missing post is not asked again at length");
});

test("profile_posts goes up to PROFILE_POSTS_MAX", () => {
  assert.equal(parseReadArgs({ targets: ["@a"], profile_posts: PROFILE_POSTS_MAX }).opts.profilePosts, PROFILE_POSTS_MAX);
  assert.throws(() => parseReadArgs({ targets: ["@a"], profile_posts: PROFILE_POSTS_MAX + 1 }), /profile_posts/);
});
