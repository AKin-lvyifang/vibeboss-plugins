---
name: vibeboss-markmap
description: 将内容整理为可交互的思维导图，或根据用户编辑后的大纲继续修改。Create and revise an interactive mind map from a Markdown outline.
---

通过 vibeboss_plugin_call 调用 vibeboss.markmap。本机试用时使用已安装列表中的 trial. 编号。

1. 新建时调用 create，提交 title 和 source。用一个一级标题表示中心，下级标题或缩进列表表示分支。不要添加没有依据的信息。
2. 修改时先用 list 确认目标，再 read 读取 id、revision 和最新 source。保留用户的编辑，update 提交 id、expectedRevision 和完整 source。冲突后重新读取。
3. 生成的导图可在回答中展开、收起。右侧面板和整页支持修改大纲，导出 PNG、SVG 和 Markdown。单份原文转为 JSON 后最多 200 KiB。

Call vibeboss.markmap through vibeboss_plugin_call. Use the installed trial id for local trials.
1. Call create with title and source. Use one H1 for the topic and headings or indented lists for branches. Use only information the user provided.
2. To revise, list and read the target, preserve manual edits, then update with id, expectedRevision and full source. Read again on conflict.
3. Expand and collapse the preview. Edit in the panel or full page and export PNG, SVG or Markdown. The encoded source limit is 200 KiB.
