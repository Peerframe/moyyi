# Moyyi

一个轻量的 macOS 窗口：选一个文件夹，说一次要做什么，Claude Code 和 Codex 自己接力，做完或者要你决定时再来问你。

- 话里点了名就自动接力：“Claude Code 来改，改完给 Codex 检查，都好了再叫我”。
- 看得到过程和改动，能审批、停止、撤销、续接。
- 说一句“记住这个项目用 pnpm”，换哪个 Agent 都知道；以前改过什么、为什么改，也查得到。
- 一个的额度用完了，换另一个接着做，或者等恢复后自动继续。
- 模型、强度和权限都能选；自动审查可以少问你几次，删除、发布和动密钥文件照样每次都问。
- 看得到上下文用了多少，可以随时压缩；输入 / 选用技能，装一次，两个 Agent 都能用。
- Notion、Linear 这些服务连接一次，所有 Agent 都能用。
- 想要的小改动，说一句就做成插件。
- 界面有华文和英文。
- 用电脑上装好、登录好的 `claude` 和 `codex`，只走会员额度。没有依赖包，不开对外的网络端口。

## 安装

需要 macOS 14、Node 22 和 Xcode 命令行工具，以及已经登录的 `claude` 或 `codex`。

```sh
npm start        # 打包，装到 ~/Applications/Moyyi.app 并打开
npm run build    # 只打包，得到 build/Moyyi.app
npm test         # 核心测试：真的 claude 和 codex 程序 + 假模型，不花额度，不用登录
```

更新时先退出 Moyyi，再运行一次 `npm start`。

对话、图片和设置都在 `~/Library/Application Support/moyyi-app`，删掉这个文件夹就全清了。

## 文档

| 文档 | 内容 |
| --- | --- |
| [功能](docs/功能.md) | 每项功能怎么用、边界在哪里 |
| [结构](docs/结构.md) | 代码怎么拼起来，每个文件做什么 |
| [规划](docs/规划.md) | 接下来做什么，知道的缺口 |
| [更新记录](docs/更新.md) | 每一版改了什么 |
| [用词](docs/用词.md) | 界面用词和英文对照 |
| [AGENTS.md](AGENTS.md) | 改代码前先看：规矩和已经否掉的东西 |

## 许可

[Apache 2.0](LICENSE)。界面图标取自 [Lucide](https://lucide.dev)（ISC，部分来自 Feather，MIT），许可写在 `ui/icons.js` 开头。服务图标取自 [Lobe Icons](https://github.com/lobehub/lobe-icons)（MIT）和 [SVG Logos](https://github.com/gilbarbara/logos)（CC0），写在 `ui/logos.js`、`ui/logos2.js` 开头；名称和图标归各家所有。
