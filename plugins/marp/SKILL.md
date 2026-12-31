---
name: vibeboss-marp
description: 把材料写成 Marp Markdown 幻灯片，支持用户与智能体接续编辑。Create and revise a slide deck in Marp Markdown.
---

使用 vibeboss_plugin_call 调用 vibeboss.marp。本机试装时使用 trial. 编号。
1. create 提交 title 和 source。用独占一行的 --- 分页，每页一个主题，保留用户给出的数据。不要编造数字。
2. 文首可写 YAML，支持 marp: true 和 theme: default、gaia 或 uncover。页面可用 <!-- _class: lead invert -->。不使用外部资源或自定义 CSS。
3. 修改先 list、read，保留手动改动。update 提交 id、expectedRevision 和完整 source。版本冲突后先重读。
4. Markdown 可编辑，HTML 可离线放映。PDF、PPTX 为图片版，文字不可编辑。

Use vibeboss_plugin_call with vibeboss.marp or the installed trial id.
1. Create with title and source. Separate slides with --- on a line of its own. Use one idea per slide and do not invent numbers.
2. Optional front matter supports marp: true and theme: default, gaia or uncover. Per-slide classes include lead and invert. Avoid external assets and custom CSS.
3. List and read before editing. Preserve manual edits. Update with id, expectedRevision and full source. Read again after a conflict.
4. Markdown is editable. HTML works offline. PDF and PPTX are image-based with non-editable text.
