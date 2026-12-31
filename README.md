# VibeBoss 官方插件

在 [VibeBoss](https://github.com/AKin-lvyifang/vibeboss) 的「开发者社区」中浏览和安装插件。欢迎通过 Issue 或 PR 改进本仓库的官方插件。自己的插件请发布到你名下的 GitHub 公开仓库，无需向本仓库提 PR。

## 发布自己的插件

1. 在「设置 → 版本控制与 issue」登录 GitHub。打开「开发者社区 → 创建 → 创建插件」，在本机项目的主会话里试装插件，满意后告诉智能体要公开发布。
2. 请智能体在项目的独立子目录中准备下列文件，写好中文和英文两份介绍。移除密钥和个人资料，核对公开文件清单后再确认。
3. 智能体调用 `vibeboss_community_publish`，`kind` 填 `plugin`，`dir` 填相对项目的子目录。确认后，工具在你的 GitHub 账号下创建公开仓库，上传文件、添加版本标签和社区标记，等待自动检查。
4. 请智能体调用 `vibeboss_community_result` 查询收录结果，`kind` 填 `plugin`，`repoId` 和 `version` 使用回执中的值。修改后再次发布时，提高版本号并带上原 `repoId`。

| 必备文件 | 内容 |
| --- | --- |
| `plugin.json` | `id` 为小写 GitHub 用户名、英文点和插件短名，`version` 从 `1.0.0` 开始。`name`、`summary`、`example`、工具的 `description` 和权限的 `reason` 均需填写 `zh` 和 `en`。 |
| `tools.js`、`panel.html`、`SKILL.md` | 工具代码、插件页面和使用说明。页面跟随 VibeBoss 的语言切换，中文界面显示中文，其他语言显示英文。 |
| `market/about.md`、`market/about.en.md` | 分别写中文和英文详细说明。 |
| `market/icon.png`、`market/screenshots/` | 一张 PNG 图标和 1 至 10 张静态截图（PNG、JPEG 或 WebP）。 |
| `LICENSE` | MIT 或 Apache-2.0 许可证全文。 |

「VibeBoss」的名称和图标不在 MIT 许可范围内，见[名称与品牌说明](https://github.com/AKin-lvyifang/vibeboss/blob/main/TRADEMARK.md)。

插件里的第三方名称和图标归各自权利人所有，说明见主仓 [TRADEMARK.md](https://github.com/AKin-lvyifang/vibeboss/blob/main/TRADEMARK.md)。

---

## Publish your own plugin

Browse and install plugins in the [VibeBoss](https://github.com/AKin-lvyifang/vibeboss) Developer community. Issues and pull requests for official plugins are welcome here. Publish your own plugin in a public GitHub repository under your account. No pull request to this repository is needed.

1. Sign in to GitHub under **Settings → Source control & issues**. Choose **Developer community → Create → Create plugin**. Try the plugin in a local project's main conversation, then ask the agent to publish it publicly.
2. Ask the agent to prepare the files below in a separate project subfolder and write both Chinese and English copy. Remove secrets and personal information. Review the file list before confirming.
3. The agent calls `vibeboss_community_publish` with `kind` set to `plugin` and `dir` set to the project-relative subfolder. Once you confirm, the tool creates a public repository under your GitHub account, uploads the files and adds a version tag and a community topic for automated checks.
4. Ask the agent to check the listing status by calling `vibeboss_community_result` with `kind` set to `plugin` and the returned `repoId` and `version`. For updates or fixes, increase the version and reuse the original `repoId`.

| Required files | Contents |
| --- | --- |
| `plugin.json` | Set `id` to your lowercase GitHub username, a dot and the plugin's short name. Start `version` at `1.0.0`. Provide both `zh` and `en` for `name`, `summary`, `example`, each tool's `description` and each permission's `reason`. |
| `tools.js`, `panel.html`, `SKILL.md` | Tool code, the plugin page and usage instructions. Update the page when the VibeBoss language changes. Use Chinese for Chinese locales and English for all others. |
| `market/about.md`, `market/about.en.md` | Write the full description in Chinese and English, respectively. |
| `market/icon.png`, `market/screenshots/` | A PNG icon and 1–10 static screenshots (PNG, JPEG or WebP). |
| `LICENSE` | Full MIT or Apache-2.0 license text. |

Third-party names and icons in plugins belong to their respective owners. See [TRADEMARK.md](https://github.com/AKin-lvyifang/vibeboss/blob/main/TRADEMARK.md) in the main repository.
