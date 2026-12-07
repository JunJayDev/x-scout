# x-scout — X (Twitter) MCP Server、Claude 连接器、Agent Skill 与 CLI

[English](./README.md) | 简体中文 · [参考文档](./docs/reference.zh-CN.md) · [Agent Skill](./skills/x-scout/SKILL.md) · [Agent 安装指南](./INSTALL.md)

`x-scout` 是一个只读的 X (Twitter) MCP Server、Claude Code 插件、Agent Skill 和 CLI 工具，支持 **Claude 聊天**（claude.ai 网页版、桌面端与手机端）、**ChatGPT**、**Claude Code**、**Codex**、**Cursor**、**VS Code** 以及其他 MCP 客户端。

**不仅支持编程 Agent，在日常 Claude 聊天和手机上同样可用：** 作者每天都在日常 Claude 聊天里使用 `x-scout`。只需一行命令（`npx -y github:JunJayDev/x-scout deploy`），就能在 Cloudflare 免费套餐上部署一套你自己的服务。在 claude.ai（或 ChatGPT 开发者模式）里添加一次自定义连接器，它就会自动出现在 Claude 手机应用中——在手机上把 X 链接粘贴给 Claude，当场就能读出帖子内容。

- **免登录读推文 *(安装即用，无需配置密钥或 Grok)*** — 粘贴任意 X 链接，agent 就能打开完整的单条帖子、连载长推（Thread）、评论回复或 X 长文（X Article）。
- **“@某人 这周发了什么？” *(安装即用，无需配置密钥或 Grok)*** — 读取任意账号的个人简介与近期动态（最多 1,000 条）；你也可以让它评估账号表现，分析粉丝触达情况、发帖节奏与热门帖子。
- **“对于今天早上的新品发布，X 上都在聊什么？” *(需一次性连接 Grok)*** — 通过 Grok 在 X 上执行多轮搜索，拉取原帖并附上每位作者的完整正文、发布时间、浏览量和原链接。在连接 Grok 之前，Agent Skill 会退而通过网页搜索查找 `site:x.com` 链接，再用 `x_read` 读取找到的帖子。

## 为什么要把 Grok 和公开阅读器结合起来？

从 Claude 调用 X 官方 API 搜索 X，拿到的结果往往很差。Grok 虽然具备原生的多轮 X 搜索能力，但直接向 Grok 提问，得到的只是它转述后的二手总结。`x-scout` 的核心思路是将两步分工：让 Grok 负责检索、筛选相关帖子并只返回链接，再由 `x-scout` 加载作者发布的真实原帖，交给 Claude 或其他 agent 直接阅读。

| 方式 | 如何搜索 X | agent 拿到的内容 |
|---|---|---|
| 自带的网页搜索 / X 官方 API | 单次网页或关键词查询 | 召回率低，容易遗漏活跃讨论串和最新帖子 |
| 直接询问 Grok | 多轮原生 X 搜索 | Grok 转述的摘要，而非作者原话 |
| **`x-scout`** | Grok 筛选链接 + 公开阅读器抓取原帖 | **每位作者的完整原帖正文**、发布时间、浏览量及链接 |

### 三个只读工具

`x-scout` 只读取公开数据。它绝不会索要你的 X 密码，不会登录 X 账号，也不会执行点赞、关注、屏蔽、回复或发帖等操作。

- **`x_read` *(开箱即用，无需配置密钥或 Grok)*** — 无需登录，通过公开阅读器（FxTwitter、vxTwitter）和 X 的嵌入接口（embed endpoint），即可打开任意 X 帖子、讨论串（Thread）、回复链、X 长文，或读取任意账号主页及最多 1,000 条近期帖子。
- **`x_audit` *(开箱即用，无需配置密钥或 Grok)*** — 当你要求评估某个账号时，统计并报告其粉丝数、发帖频率、近期原创帖的浏览量中位数与最高值、每千名粉丝点赞数、收藏与回复频次、含链接或媒体内容的帖子占比，以及按浏览量和收藏量排序的热门帖子。
- **`x_search` *(需一次性连接 Grok —— 详见[开启 X 搜索](#开启-x-搜索))*** — 借助 xAI 的 Grok 搜索 X，返回带有作者、日期、浏览量和链接的原始帖子。

所有安装选项、工具参数、费用与限制说明均记录在 [`docs/reference.zh-CN.md`](./docs/reference.zh-CN.md) 中。

## 安装

需要 Node 18 或更高版本。

- **使用 claude.ai、Claude 桌面端或手机应用，或是 ChatGPT？** 请跳至 **[Claude 应用、claude.ai、手机与 ChatGPT](#claude-应用claudeai手机与-chatgpt自定义连接器)**，在 Cloudflare 免费套餐上部署你的个人连接器。
- **使用编程 Agent？** 请在下方选择你的客户端。

### Claude Code

安装插件即可同时获得 MCP 工具和 Agent Skill。安装过程中会提示输入两个可选值——你的 Grok 接口地址（endpoint）和密钥（key），你可以先留空，稍后通过 `setup` 命令配置：

```text
/plugin marketplace add JunJayDev/x-scout
/plugin install x-scout@x-scout
```

### Codex

```bash
codex mcp add x-scout -- npx -y github:JunJayDev/x-scout mcp
```

### Cursor、VS Code 及其他 MCP 客户端

在客户端的 MCP 设置中注册一个 stdio 服务：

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

### 仅安装 Agent Skill

```bash
npx skills add JunJayDev/x-scout -g
```

### Claude 应用、claude.ai、手机与 ChatGPT（自定义连接器）

将你自己的远程 MCP 服务部署到 Cloudflare（免费套餐即可满足）：

```bash
npx -y github:JunJayDev/x-scout deploy
```

命令会打开一次浏览器标签页供你登录 Cloudflare，随后输出你的连接器地址：

```text
https://x-scout.<your-subdomain>.workers.dev/mcp/<token>
```

在 **claude.ai** 中依次进入 **Settings → Connectors → Add custom connector** 添加该地址，或在 **ChatGPT** 中将其添加为开发者模式连接器。在网页端添加的连接器会自动同步到手机端应用中。

### 试试第一条指令

安装后可以立即验证是否工作正常——下面两条指令都使用 `x_read`，无需连接 Grok：

```text
Read https://x.com/karpathy/status/2039805659525644595 and summarize the post.
```

```text
What has @jack posted recently?
```

### 让 agent 主动用它

装好 x-scout，agent 也不会自己去用。Claude、ChatGPT 和大多数 agent 遇到问题先用自带的网页搜索，问的是 X 上的事也一样。办法是在 agent 每次对话前都会读的指令里加一句：

```text
凡是 X（Twitter）上的事，比如读帖子、长串或主页，看大家怎么谈一个话题，查一个账号，都用 x-scout 的工具（x_read、x_search、x_audit），不要用网页搜索，也不要直接打开 x.com。
```

这句加在哪：

| Agent | 位置 |
|---|---|
| Claude 应用、claude.ai、手机 | 设置里给 Claude 的指令（旧版叫个人偏好，即“回复时应考虑的个人偏好”），或某个项目的指令 |
| ChatGPT | 设置 → 个性化 → 自定义指令 |
| Claude Code | `CLAUDE.md`（写在 `~/.claude/CLAUDE.md` 对所有项目生效） |
| Codex | `AGENTS.md`（写在 `~/.codex/AGENTS.md` 对所有项目生效） |
| Cursor | 设置 → Rules |

没加这句时，就在指令里点名：“用 x-scout 在 X 上搜一下……”。

## 开启 X 搜索

`x_search` 支持通过以下两种方式之一使用 Grok：

1. **通过反向代理使用你 X 订阅自带的 Grok *(推荐配置方式)*** — 直接使用你已经付费获得的 Grok 额度。
2. **使用来自 [console.x.ai](https://console.x.ai) 的官方 xAI API 密钥** — 创建后立即可用，无需运行代理服务。

### 方式一：通过反向代理使用你的 X 订阅

- **所需条件与费用：** 一个付费 X 订阅账号。自 2026 年 10 月起，X 订阅的所有付费档位均包含 Grok，最低档 Plus 为每月 8 美元（Premium 30 美元、Super 100 美元、Ultra 200 美元），旧版 X Premium、Premium+ 和 SuperGrok 套餐也保留了 Grok 访问权限（[x.ai/pricing](https://x.ai/pricing)）。通过代理发起的搜索直接消耗订阅套餐内每周刷新的 Grok 额度，无额外费用。相比之下，即便你订阅了 X，使用官方 xAI API 密钥依然按量计费——每抓取 1,000 条帖子约 5 美元外加 Token 费用——因为 API 用量不会从你的订阅额度中扣除。
- **反向代理的工作原理：** 它是一个小型服务，用于登录你的 Grok 账号（通常是在浏览器里通过官方 Grok CLI OAuth 登录一次，或使用 `grok.com` 的会话 Cookie），并将其转换为带有 Grok `x_search` 工具的 xAI Responses API 格式。`x-scout` 只需要该代理的 Base URL 以及你在代理中设置的访问密钥。默认使用 `grok-4.7` 模型；传入 `--model <name>` 可更改模型。
- **运行方式：**
  - **自建开源代理**（已于 2026-12-04 核对过源码，确认它们支持 Responses API 并能处理 `x_search`，但尚未与 `x-scout` 进行过实机联调）：
    - [CLIProxyAPI](https://github.com/router-for-me/CLIProxyAPI) — 使用 `--xai-login` 参数登录 Grok（浏览器 OAuth），并在配置文件的 `api-keys` 下设置客户端密钥。默认监听 `8317` 端口，对应的 Base URL 为 `http://127.0.0.1:8317/v1`。
    - [grok2api](https://github.com/chenyme/grok2api) — 通过 Grok OAuth 或 `grok.com` 会话 Cookie 登录，并提供 `/v1/responses` 接口。其说明文档提到 `grok-4.5` 会忽略搜索工具，因此请保持 `x-scout` 默认的 `grok-4.7`。
  - **中转服务（Relay）：** 由他人运行代理并提供 Base URL 和密钥，将你的搜索请求经由对方的服务器转发（`x-scout` 的作者本人使用的就是中转服务）。
- **本地地址与公网地址：** `setup` 仅对本机地址（`localhost`、`127.0.0.1`）接受明文 `http://`，可用于服务同一台电脑上的 Claude Code、Codex、Cursor 和 Claude 桌面端。其他任何地址都必须使用 `https://`。由于供 claude.ai、手机应用和 ChatGPT 使用的 Cloudflare 连接器运行在 Cloudflare 上，无法访问你的本地电脑，在这些平台上使用搜索功能必须具备公网 `https://` 代理地址；当你的接口地址为本地地址时，`deploy` 会在远程服务上保持搜索功能关闭并提示你。

### 保存并测试搜索连接

运行 `setup` 保存你的接口地址和密钥，再运行 `doctor` 进行验证。`setup` 会先询问反向代理的 Base URL（直接按 **Enter** 则使用 xAI 官方 API），随后询问密钥：

```bash
npx -y github:JunJayDev/x-scout setup
npx -y github:JunJayDev/x-scout doctor
```

连接代理时，传入 `--base-url` 可跳过地址询问步骤：

```bash
npx -y github:JunJayDev/x-scout setup --base-url https://your-proxy.example/v1
npx -y github:JunJayDev/x-scout doctor
```

如果你为 claude.ai 或 ChatGPT 部署了 Cloudflare Worker，配置完成后请再次运行 `npx -y github:JunJayDev/x-scout deploy`，将搜索设置推送到你的远程服务。

**数据流向与存储位置：** `x-scout` 只会将搜索请求发送到你的 Grok 接口地址；它绝不会索要你的 X 密码，也从不登录 X。Claude Code 插件将地址和密钥存储在系统钥匙串中。`setup` 将它们写入 `~/.config/x-scout/config.env`（权限模式 `600`，仅你本人可读）。`deploy` 将它们作为机密（Secrets）上传到你自己的 Cloudflare Worker。`XAI_API_KEY` 和 `XAI_API_BASE` 环境变量也同样有效。

## CLI

直接在终端运行 `x-scout`：

```bash
npx -y github:JunJayDev/x-scout read https://x.com/jack/status/20
npx -y github:JunJayDev/x-scout read @jack --posts 10
npx -y github:JunJayDev/x-scout search "Claude Code plugins"
```

## 搜索的工作原理

在执行 `x_search` 期间，Grok 会在最多五轮工具调用中自主搜索 X——将带 X 搜索操作符（Top 或 Latest）的关键词搜索、语义搜索、用户搜索以及讨论串查询结合起来。它会从核心词入手，根据查到的内容发起后续追踪，一旦新结果与已有结果重复便提前停止。相比新闻简报、翻译内容和复制粘贴的摘要，它更倾向于挑选详实的原创帖、X 长文、一手经验和独立观点。

Grok 只返回它挑选出的链接，不附带摘要。随后 `x-scout` 会在 8 秒窗口期内，通过公开阅读器并行抓取其中最多 10 条原始帖子。

## 文档与开源协议

- [`docs/reference.zh-CN.md`](./docs/reference.zh-CN.md) — 所有安装选项、工具参数、费用与限制说明
- [`skills/x-scout/SKILL.md`](./skills/x-scout/SKILL.md) — Agent Skill 说明与搜索策略
- [`INSTALL.md`](./INSTALL.md) — 面向 AI Agent 编写的安装指南

MIT License.
