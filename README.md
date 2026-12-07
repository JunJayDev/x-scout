# x-scout — X (Twitter) MCP Server, Claude Connector, Agent Skill & CLI

English | [简体中文](./README.zh-CN.md) · [Reference](./docs/reference.md) · [Agent Skill](./skills/x-scout/SKILL.md) · [Install for Agents](./INSTALL.md)

`x-scout` is a read-only X (Twitter) MCP server, Claude Code plugin, agent skill, and CLI for **Claude chat** (claude.ai, desktop, and phone), **ChatGPT**, **Claude Code**, **Codex**, **Cursor**, **VS Code**, and other MCP clients.

**Works in Claude chat and on your phone, not just in coding agents:** The author uses `x-scout` every day in regular Claude chat. One command (`npx -y github:JunJayDev/x-scout deploy`) puts your own server on Cloudflare's free plan. Add the custom connector once on claude.ai (or in ChatGPT developer mode) and it shows up in the Claude phone app too—so you can paste an X link into Claude on your phone and it reads the post on the spot.

- **Read tweets without login *(works right after install, no key or Grok needed)*** — paste any X link and your agent opens the full post, thread, replies, or long-form X Article.
- **"What has @handle posted this week?" *(works right after install, no key or Grok needed)*** — reads any profile's bio and recent posts (up to 1,000), or runs an account audit covering follower reach, posting pace, and top posts when asked.
- **"What are people on X saying about this morning's launch?" *(one-time Grok connection)*** — searches X across multiple rounds through Grok and pulls the original posts with each author's full text, date, view count, and link. Until Grok is connected, the agent skill falls back to searching the web for `site:x.com` links and reading what it finds with `x_read`.

## Why pair Grok with public readers?

Searching X through X's official API from Claude produces weak results. Grok can search X natively across several rounds, yet asking Grok directly only gives you Grok's paraphrase. The core idea of `x-scout` is to split the job: Grok finds and selects the relevant posts and hands back only their links, and `x-scout` loads the authors' actual posts for Claude or any other agent to read.

| Method | How X is searched | What your agent gets |
|---|---|---|
| Built-in web search / official X API | Single web or keyword query | Poor recall; misses active threads and recent posts |
| Asking Grok directly | Multi-round native X search | Grok's paraphrase rather than the authors' own words |
| **`x-scout`** | Grok picks the links + public readers fetch the posts | **Each author's full original text**, date, views, and link |

### Three read-only tools

`x-scout` only reads public data. It never asks for your X password, never signs in to X, and never likes, follows, mutes, replies, or posts.

- **`x_read` *(ready out of the box, no key or Grok needed)*** — opens any X post, thread, reply chain, X Article, or profile with up to 1,000 recent posts without logging in, through public readers (FxTwitter, vxTwitter) and X's embed endpoint.
- **`x_audit` *(ready out of the box, no key or Grok needed)*** — when asked to evaluate an account, reports its follower count, posting rate, median and top views on recent original posts, likes per 1,000 followers, save and reply frequency, share of posts with links or media, and top posts ranked by views and by saves.
- **`x_search` *(needs a one-time Grok connection — see [Turn on X search](#turn-on-x-search))*** — searches X via xAI's Grok and returns the original posts with author, date, views, and link.

Every install option, tool parameter, cost, and limit is documented in [`docs/reference.md`](./docs/reference.md).

## Install

Requires Node 18 or newer.

- **Using claude.ai, the Claude desktop or phone app, or ChatGPT?** Jump to **[Claude app, claude.ai, phone & ChatGPT](#claude-app-claudeai-phone--chatgpt-custom-connector)** to deploy your personal connector on Cloudflare's free plan.
- **Using a coding agent?** Pick your client below.

### Claude Code

Install the plugin to get both the MCP tools and the agent skill. During install it asks for two optional values—your Grok endpoint and key—which you can leave blank and configure later with `setup`:

```text
/plugin marketplace add JunJayDev/x-scout
/plugin install x-scout@x-scout
```

### Codex

```bash
codex mcp add x-scout -- npx -y github:JunJayDev/x-scout mcp
```

### Cursor, VS Code & other MCP clients

Register a stdio server in your client's MCP settings:

```json
{
  "mcpServers": {
    "x-scout": {
      "command": "npx",
      "args": ["-y", "github:JunJayDev/x-scout", "mcp"]
    }
  }
}
```

### Agent skill only

```bash
npx skills add JunJayDev/x-scout -g
```

### Claude app, claude.ai, phone & ChatGPT (custom connector)

Deploy your own remote MCP server to Cloudflare (the free plan covers it):

```bash
npx -y github:JunJayDev/x-scout deploy
```

A browser tab opens once so you can sign in to Cloudflare, and the command prints your connector URL:

```text
https://x-scout.<your-subdomain>.workers.dev/mcp/<token>
```

Add that URL in **claude.ai** under **Settings → Connectors → Add custom connector**, or in **ChatGPT** as a developer-mode connector. Connectors added on the web appear in the phone apps automatically.

### Your first prompt

Check that everything works right away—both prompts below use `x_read` and need no Grok connection:

```text
Read https://x.com/karpathy/status/2039805659525644595 and summarize the post.
```

```text
What has @jack posted recently?
```

### Tell your agent to use it

Installing x-scout doesn't make your agent reach for it. Claude, ChatGPT and most other agents go to their built-in web search first, even when the question is about X. Fix that with one line in the instructions your agent reads before every chat:

```text
For anything on X (Twitter): reading a post, thread or profile, seeing what people say about a topic, or checking an account, use the x-scout tools (x_read, x_search, x_audit) instead of web search or fetching x.com.
```

Where the line goes:

| Agent | Where |
|---|---|
| Claude app, claude.ai, phone | Settings → your instructions for Claude (personal preferences in older versions), or a project's instructions |
| ChatGPT | Settings → Personalization → Custom instructions |
| Claude Code | `CLAUDE.md` (`~/.claude/CLAUDE.md` covers every project) |
| Codex | `AGENTS.md` (`~/.codex/AGENTS.md` covers every project) |
| Cursor | Settings → Rules |

Without the line, name it in the prompt: "Use x-scout to search X for …".

## Turn on X search

`x_search` uses Grok in one of two ways:

1. **The Grok included in your X subscription, behind a reverse proxy *(intended setup)*** — uses the Grok allowance you already pay for.
2. **An official xAI API key from [console.x.ai](https://console.x.ai)** — works as soon as you create it, with no proxy to run.

### Option 1: Your X subscription behind a reverse proxy

- **What you need and what it costs:** A paid X subscription. Since October 2026, every paid tier of the X Subscription includes Grok, starting with Plus at $8/month (Premium $30, Super $100, Ultra $200), while legacy X Premium, Premium+, and SuperGrok plans keep their Grok access ([x.ai/pricing](https://x.ai/pricing)). Searches through a proxy draw from your subscription's weekly-refreshing Grok allowance at no extra cost. By comparison, an official xAI API key is billed per use—about $5 per 1,000 fetched posts plus tokens—even if you subscribe to X, because API usage does not come out of your subscription.
- **How a reverse proxy works:** It is a small server that signs in with your Grok account (typically once in the browser via the official Grok CLI OAuth login, or with a `grok.com` session cookie) and serves it in xAI's Responses API format with Grok's `x_search` tool. `x-scout` only needs the proxy's base URL and whatever access key you set in the proxy. It uses `grok-4.7` by default; pass `--model <name>` to change it.
- **Ways to run one:**
  - **Self-hosted open-source proxies** (checked in their source code on 2026-12-04 to verify they serve the Responses API and handle `x_search`; not yet run live with `x-scout`):
    - [CLIProxyAPI](https://github.com/router-for-me/CLIProxyAPI) — sign in to Grok with its `--xai-login` flag (browser OAuth) and set the client key under `api-keys` in its config. It listens on port `8317` by default, giving you the base URL `http://127.0.0.1:8317/v1`.
    - [grok2api](https://github.com/chenyme/grok2api) — signs in with Grok OAuth or a `grok.com` session cookie and serves `/v1/responses`. Its notes mention that `grok-4.5` ignores search tools, so keep `x-scout`'s default `grok-4.7`.
  - **A relay service:** Someone else runs the proxy and gives you a base URL and key, routing your searches through their server (`x-scout`'s author uses a relay).
- **Local vs. public address:** `setup` accepts plain `http://` only for addresses on your own computer (`localhost`, `127.0.0.1`), which serves Claude Code, Codex, Cursor, and the Claude desktop app on that machine. Any other address must use `https://`. Because the Cloudflare connector for claude.ai, the phone apps, and ChatGPT runs on Cloudflare and cannot reach your computer, search there requires a public `https://` proxy address; when your endpoint is local, `deploy` leaves search off on the remote server and tells you.

### Save and test your search connection

Run `setup` to store your endpoint and key, then `doctor` to verify it. `setup` asks for the reverse proxy's base URL first (press **Enter** to use xAI's official API instead), followed by the key:

```bash
npx -y github:JunJayDev/x-scout setup
npx -y github:JunJayDev/x-scout doctor
```

Pass `--base-url` to skip the URL question when connecting a proxy:

```bash
npx -y github:JunJayDev/x-scout setup --base-url https://your-proxy.example/v1
npx -y github:JunJayDev/x-scout doctor
```

If you deployed a Cloudflare Worker for claude.ai or ChatGPT, run `npx -y github:JunJayDev/x-scout deploy` again afterwards to push the search settings to your remote server.

**What goes where:** `x-scout` sends only the search request to your Grok endpoint; it never asks for your X password and never logs in to X. The Claude Code plugin stores the URL and key in your system keychain. `setup` writes them to `~/.config/x-scout/config.env` (mode `600`, readable only by you). `deploy` uploads them as secrets to your own Cloudflare Worker. The `XAI_API_KEY` and `XAI_API_BASE` environment variables also work.

## CLI

Run `x-scout` straight from your terminal:

```bash
npx -y github:JunJayDev/x-scout read https://x.com/jack/status/20
npx -y github:JunJayDev/x-scout read @jack --posts 10
npx -y github:JunJayDev/x-scout search "Claude Code plugins"
```

## How search works

During `x_search`, Grok searches X on its own across at most five tool turns—combining keyword search with X's operators (Top or Latest), semantic search, user search, and thread lookups. It starts with core terms, runs follow-ups guided by what it finds, and stops early once new hits repeat earlier ones. It favors detailed original posts, X Articles, first-hand experience, and independent views over news recaps, translations, and copied summaries.

Grok hands back only the links it selected, without a summary. `x-scout` then fetches up to 10 of those original posts in parallel through public readers within an 8-second window.

## Documentation & License

- [`docs/reference.md`](./docs/reference.md) — every install option, tool parameter, cost, and limit
- [`skills/x-scout/SKILL.md`](./skills/x-scout/SKILL.md) — agent skill instructions and search policy
- [`INSTALL.md`](./INSTALL.md) — install guide written for AI agents

MIT License.
