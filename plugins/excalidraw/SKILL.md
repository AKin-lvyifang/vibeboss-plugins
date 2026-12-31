---
name: vibeboss-excalidraw
description: 用户希望绘制架构图、流程图、示意图，或需要调整已经画好的白板时使用。
---

使用 vibeboss_plugin_call，正式编号为 vibeboss.excalidraw。本机试用时使用已安装列表中的 trial. 编号。

1. 先调用 format 查看示例。新图调用 create_board，传 title 和 elements。为节点设置短编号，用 text 标注，按阅读顺序布局，箭头留在图形边缘。没有依据的关系不要自行添加。
2. 改图先 read_board。未指定白板时默认读取本项目最近修改的一张，有歧义时用 list_boards 核对。返回 nextOffset 时继续读取，确保版本一致。
3. 用 edit_board 传 id、expectedRevision（刚读到的 revision）与 add、update、remove 中需要的项。只改用户指定的部分，保留手动调整的位置和文字。收到 conflict 必须重读后重新判断，不直接重放。
4. 新建和修改成功后，回答中会出现只读预览。用户可点卡片右上角的面板按钮继续编辑。超限时建议拆成多张白板，不要声称已保存。
