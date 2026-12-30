---
name: vibeboss-table-chart
description: 用户想将项目内的 Excel 或 CSV 数据汇总成图表时使用。
---

用 vibeboss_plugin_call 调用 vibeboss.table-chart-panel 的 chart。

- file 填当前项目内的相对路径。首行为表头，Excel 读取第一张工作表。
- group 和 value 分别填分组列、数值列的表头，默认取前两列。多组对比可加 series，例如「年份」。
- 列名或数值不明确时先确认。根据返回的行数和分组说明图表，读取失败时不要编造结果。
