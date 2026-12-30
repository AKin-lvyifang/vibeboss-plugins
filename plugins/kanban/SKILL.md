---
name: vibeboss-kanban
description: 用户想整理项目任务、分配负责人、修改进度或查看看板时使用。
---

使用 vibeboss_plugin_call，id 为 vibeboss.kanban。

1. 先调用 list_tasks 查看当前项目，避免重复添加。
2. 新增用 save_task，传 title。可选 owner、due（YYYY-MM-DD）、status（todo、doing、done）。没有提到的负责人和日期留空。
3. 修改传原任务的 id、expectedRevision（来自 revision）和变化字段。恢复传 restore 为 true。冲突时重新读取后再判断。
4. 确认返回结果后说明改了哪些任务。
