# 拾阅 PageShelf

> Collect pages. Understand your reading.

拾阅（PageShelf）是一款**本地优先**的浏览器扩展（Chrome / Edge，Manifest V3）：一键把网页完整收藏到你指定的本地文件夹，离线也能随时查看；自动整理收藏简介与本地摘要，并可选调用 DeepSeek 生成个人阅读报告。

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/popup-mine.png" width="235" alt="拾阅 - 我的页面"><br><sub>我的 · 收藏列表</sub></td>
    <td align="center"><img src="docs/screenshots/popup-collect.png" width="235" alt="拾阅 - 收集页面"><br><sub>收集 · 完整保存与本地摘要</sub></td>
    <td align="center"><img src="docs/screenshots/popup-report.png" width="235" alt="拾阅 - 汇总页面"><br><sub>汇总 · AI 阅读报告（示例数据）</sub></td>
  </tr>
</table>

## 功能特性

- **一键完整收藏**：把当前网页连同图片、样式保存为 `.mhtml` 离线文件；捕获失败时自动降级为 HTML 快照。
- **保存到自己的文件夹**：通过 File System Access API 选择任意本地目录，文件按「标题 + 时间」命名，直接写入指定文件夹。
- **我的书房**：收藏列表每页 5 条，展示标题、简略介绍、来源、保存时间与文件大小；支持跳转原网页和删除收藏。
- **删除即清理**：删除收藏前二次确认，并尝试同步删除文件夹中的离线文件。
- **本地页面摘要**：提取正文并对中文关键句打分，完全离线生成简略摘要，可一键复制。
- **AI 个人阅读报告**：汇总收藏内容，调用 DeepSeek 生成阅读画像、喜欢的内容板块、内容偏好与盲区、建议关注方向；报告保存在本地，可随时重新生成。
- **轻量小窗体验**：384×600 工具栏弹窗，包含「我的 / 收集 / 汇总」三个页面，以及空状态、加载动画、确认弹窗和完整的错误提示。

## 安装

1. 克隆或下载本仓库：

   ```bash
   git clone https://github.com/NOICE4456/PageShelf.git
   ```

2. 打开 `chrome://extensions`（Edge 为 `edge://extensions`），启用「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择本仓库目录。
4. 在任意普通网页点击工具栏中的「拾阅」图标开始使用。

> 运行环境：Chrome / Edge 109+。

## 使用指南

1. 在网页上点击扩展图标，小窗会自动定位当前网页。
2. 在「收集」页点击「设置」选择保存文件夹。系统文件夹选择框会在一个独立小窗中打开，完成后重新点开扩展即可继续。
3. 点击「收集本页」保存完整离线网页，或点击「总结本页」生成本地摘要。
4. 在「我的」页查看收藏、打开原网页或删除记录（同页可翻页，每页 5 条）。
5. 在「汇总」页点击「生成个人报告」，获得专属阅读分析。

### 配置 DeepSeek API

仓库**不包含任何 API Key**。首次使用 AI 报告前：

1. 前往 [DeepSeek 开放平台](https://platform.deepseek.com/) 创建 API Key。
2. 打开扩展的「汇总 → API 设置」，填入 Key（模型默认 `deepseek-chat`）。
3. 保存后即可生成报告。

Key 只保存在浏览器本地的扩展存储中，不会写入源码或随仓库分发。请勿在提交、Issue 或截图中暴露自己的 Key。

## 隐私说明

- 收藏文件、收藏列表、本地摘要与阅读报告默认只保存在本机。
- 只有生成 AI 阅读报告时，才会把收藏的**标题、来源和简介**发送给 DeepSeek，不会发送完整网页文件。
- 「总结本页」完全在本地完成，不联网。
- API Key 存储在本机扩展存储中（非加密），请不要在共享电脑上使用。

## 技术实现

- Chrome Extension Manifest V3，原生 JavaScript / HTML / CSS，无框架、无构建步骤。
- Chrome APIs：`tabs`、`scripting`、`pageCapture`、`windows`。
- File System Access API：任意目录授权、文件写入与删除、文件夹句柄持久化。
- IndexedDB：文件夹句柄、收藏记录（最多 200 条）、API 设置与最近一次阅读报告。
- MHTML 完整页面捕获 + HTML 快照降级方案。
- 本地中文摘要：正文抽取 + 二元词组频率关键句评分。
- DeepSeek Chat Completions API，带超时控制与错误分类提示。
- 开发过程中使用 Puppeteer + Chrome 对收藏、摘要、分页、删除和报告流程进行了端到端验证。

### 权限说明

| 权限 | 用途 |
| --- | --- |
| `tabs` | 获取当前网页的标题、地址与图标 |
| `scripting` | 读取页面正文用于本地摘要与收藏简介 |
| `pageCapture` | 将网页保存为完整的 MHTML 离线文件 |
| `<all_urls>` | 允许在任意普通网页上使用上述能力 |

## 项目结构

```text
.
├── manifest.json
├── popup.html / popup.css / popup.js    # 主弹窗与三个页面
├── folder.html / folder.css / folder.js # 文件夹授权小窗
├── db.js                                # IndexedDB 封装
├── icons/                               # 扩展图标
├── docs/screenshots/                    # 界面截图
├── tools/make-icons.js                  # 图标生成脚本
└── README.md
```

## 本地开发

- 无构建步骤：修改代码后，在扩展管理页点击「重新加载」即可。
- 重新生成图标：`node tools/make-icons.js`。
- 项目无运行时依赖，所有界面与逻辑均为原生实现。

## 已知限制

- 不支持浏览器内置页、Chrome 应用商店页面及 PDF 的完整收藏与总结。
- 保存的 `.mhtml` 建议使用 Chrome / Edge 打开。
- AI 阅读报告依赖网络与 DeepSeek 服务，需要有效的 API Key。
- 收藏记录最多保留 200 条。

## 版本

当前版本：`1.4.0`

---

如果这个项目对你有帮助，欢迎 Star 或提出建议。提交代码或反馈问题时，请勿包含任何 API Key。
