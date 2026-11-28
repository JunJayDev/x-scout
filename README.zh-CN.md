# x-scout — 为 Claude、ChatGPT 与编程 Agent 提供 X (Twitter) 实时数据的 MCP 服务器、Agent Skill 及命令行工具

[English](README.md) | 简体中文 · [参考文档](./docs/reference.zh-CN.md) · [Skill](./skills/x-scout/SKILL.md) · [Agent 安装指南](./INSTALL.md)

AI 自带的联网搜索基本抓不到 X 上的内容。发过去一条推文链接，或者问问十分钟前某场发布会大家都在聊什么，助手往往两手空空。

`x-scout` 让 Claude、ChatGPT、Claude Code、Codex 和 Cursor 直接获取 X 上的真实数据——拿到和 Grok 所见一致的实时帖子：

- **粘贴 X 链接**：免登录直接读取完整推文、连续推文串（Thread）、评论区回复，或是 X 长文章（Article）。
- **“今天早上的发布会，X 上都在聊什么？”**——通过 xAI 的 Grok 搜索 X，带回过去几小时内的原帖，每条均包含作者、时间戳、浏览量和原帖链接。
- **“@handle 这周发了什么？”**——按需读取任意公开账号的个人简介、近期推文或账号数据指标。

```text
$ x-scout read https://x.com/karpathy/status/2039805659525644595

[1] @karpathy · Andrej Karpathy · 2026-04-02 20:42Z
https://x.com/karpathy/status/2039805659525644595
22M views · 61k likes · 2.9k replies · 7.4k reposts · 2.2k quotes · 108k bookmarks

LLM Knowledge Bases
...
```

它提供 `x_read`、`x_search` 和 `x_audit` 三个工具，并且严格保持只读：从不登录 X 账号，也绝不会执行点赞、关注、回复或发帖操作。读取推文和用户主页完全免费，无需配置 API Key，直接通过公开解析服务（FxTwitter、vxTwitter）和 X 官方嵌入接口获取数据；搜索功能则调用你的 xAI API Key，先由 Grok 找出相关链接，再由 `x-scout` 加载原帖全文。

## 工作原理

读取推文、推文串和用户主页完全不经过 Grok。但搜索是另一码事：让 Claude 直接对接 X 官方 API 搜出来的结果惨不忍睹；反观 Grok，不管它在其他方面表现如何，唯独原生支持对 X 进行多轮检索。`x-scout` 将这项工作一分为二：由 Grok 负责滤除噪音，再把挑出来的原帖交给 Claude 阅读。

当你的助手执行搜索时，`x-scout` 会调用 xAI 的 Responses API（以低推理强度运行 Grok 4.5 至 4.7），并启用 Grok 内置的 `x_search` 工具。Grok 会先从核心关键词入手，根据返回内容动态调整后续查询，最多连续执行五轮工具调用——期间会综合运用 X 搜索指令（按热门或最新）、语义搜索、用户查询或推文串拉取，一旦发现新结果开始与已有结果重复便立即停止。提示词会引导它优先挑选内容详实的原创推文、X 长文章（Article）、当事人一手消息和独立观点，避开新闻复读、搬运翻译和复制粘贴的摘要。

最关键的设计在于，Grok 只返回它挑出的链接，绝不生成总结。随后，`x-scout` 会在 8 秒内通过公开解析服务并发抓取其中最多 10 条原帖，将未经删减的作者原文连同作者信息、发布日期、浏览量和原帖链接一并交给 Claude，而不是给它看一段经 Grok 二次转述的内容。

## 安装

需要 Node.js 18 或更高版本。

### Claude 桌面端、claude.ai、手机端与 ChatGPT（自定义连接器）

`x-scout` 不止能给编程 Agent 用。只需一条命令，就能把你自己的远程 MCP 服务器部署到 Cloudflare Workers（免费套餐即可满足需求）：

```bash
npx -y github:JunJayDev/x-scout deploy
```

浏览器会弹出一次窗口供你登录 Cloudflare，随后终端会输出你的专属连接器地址：

```text
https://x-scout.<your-subdomain>.workers.dev/mcp/<token>
```

在 **claude.ai** 中打开 **Settings → Connectors → Add custom connector** 填入该地址，或者在 **ChatGPT** 中将其添加为开发者模式连接器。在网页端添加完毕后，Claude 和 ChatGPT 的手机 App 中也会自动同步出现。

### Claude Code

安装 Claude Code 插件（同时包含 MCP 工具与 Agent Skill；安装时会提示输入可选的 xAI API Key，并将其保存在系统钥匙串中）：

```text
/plugin marketplace add JunJayDev/x-scout
/plugin install x-scout@x-scout
```

### Codex

```bash
codex mcp add x-scout -- npx -y github:JunJayDev/x-scout mcp
```

### Cursor、VS Code 及其他 MCP 客户端

在你的 MCP 配置文件中添加 stdio 服务器：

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

## 开启 X 搜索

读取推文、推文串和用户主页无需配置 Grok 即可直接使用。如需开启搜索功能，你需要将 `x-scout` 接入 Grok：既可以使用在 [console.x.ai](https://console.x.ai) 创建的官方 xAI API Key（xAI 按每拉取 1,000 条帖子约 5 美元外加 Token 用量计费），也可以接入支持 xAI Responses API 且开启了 `x_search` 工具的中转或反代服务。

使用官方 xAI 密钥时，保存密钥并测试连接：

```bash
npx -y github:JunJayDev/x-scout setup
npx -y github:JunJayDev/x-scout doctor
```

使用中转或反代服务时，请传入 `--base-url`（如果该接口提供的模型不是 `grok-4.7`，请额外加上 `--model <name>`）：

```bash
npx -y github:JunJayDev/x-scout setup --base-url https://your-relay.example/v1
npx -y github:JunJayDev/x-scout doctor
```

如果你之前部署了远程连接器，请再次运行 `npx -y github:JunJayDev/x-scout deploy`，将新配置同步到你的服务器上。

## CLI

你也可以直接在终端中使用 `x-scout`：

```bash
npx -y github:JunJayDev/x-scout read https://x.com/jack/status/20
npx -y github:JunJayDev/x-scout read @jack --posts 10
npx -y github:JunJayDev/x-scout search "bun 1.3 production"
```

## 文档与开源协议

- [`docs/reference.zh-CN.md`](./docs/reference.zh-CN.md) — 所有安装选项、工具参数、费用明细与限制说明
- [`skills/x-scout/SKILL.md`](./skills/x-scout/SKILL.md) — Agent Skill 定义文件
- [`INSTALL.md`](./INSTALL.md) — 专供 AI Agent 阅读的安装步骤

MIT License.
