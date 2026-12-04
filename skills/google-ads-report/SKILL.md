---
name: google-ads-report
description: 从 Google Ads 网页后台下载投放成效报表并整理成 Excel。默认按天导出过去三个完整日，包含按用户实际所在国家或地区拆分的 Campaign Summary、Ad Group、Ad Detail，以及有 Search Campaign 时的 Keyword。适用于 Google Ads 日报和历史投放报表下载。
---

# Google Ads 广告报表

## 确认范围

- 使用本次请求指定的账户、日期、筛选、字段和输出路径。缺少账户时询问账户名、客户 ID 或直达链接。优先使用用户提供的直达链接，否则从 [Google Ads Report Editor](https://ads.google.com/aw/reporteditor) 打开报表。进入后用界面显示的客户 ID 核对账户。管理员账户下先进入目标广告子账户。
- 默认使用广告账户时区，以昨天为截止日，取过去三个完整日，包含起止日。所有导出使用同一绝对日期范围，按 Day 拆分。默认覆盖报告期间的全账户历史投放，检查筛选是否排除了当前暂停、已移除等历史投放实体。

## 从网页下载

1. 优先复用已登录的 Google Ads 浏览器标签页，执行只读查看和下载。需要用户登录或验证时，由用户在当前界面完成。只在当前页面构建临时报表或调整导出视图，避免保存共享报表。下载受阻时，可使用用户从对应视图导出的原始文件继续整理。
2. 按[网页导出与字段口径](references/reports.md)下载 Campaign 清单及日报、User Location、Ad Group、Ad Detail，并在范围内存在 Search Campaign 时下载 Keyword 日报。先确认实际导出支持所需维度，再决定能否使用该文件。优先下载 CSV，界面仅支持 XLSX 时也可使用。
3. Campaign Summary 的 Country 取自 Google Ads 的用户实际位置国家或地区。Ad Format 取自 Campaign type。Ad Detail 优先使用源报表的广告 × 受众细分 × 日期数据。该组合无法导出时，交付逐广告逐日明细，Audience 留空。

## 交付 Excel

- 默认在当前工作区交付 `google-ads_<客户ID>_<起始日期>_<截止日期>.xlsx`。工作表按 Campaign Summary、Ad Group、Ad Detail、Keyword 排列。确认范围内没有 Search Campaign 时省略 Keyword。有 Search Campaign 但所选日期确无关键词数据时，保留 Keyword 表头。下载失败或覆盖不全时，在交付说明中写明原因及影响范围。
- 按参考文档清理源文件和核对数据。可用 `python scripts/write_workbook.py <已核对的JSON> <输出.xlsx>` 写表。脚本依赖 openpyxl，可使用工作区捆绑 Python。JSON 是按表顺序排列的数组，每项含 `name`、`columns`、`rows`，行是与列对齐的数组。Day 用 ISO 日期，指标用数字，百分比用小数，空值用 `null`。
- 后台回读最终 XLSX，核对表名、表头、行数、日期范围和样本指标。交付时给出文件链接、客户 ID、日期范围及任何缺失或降级的字段。
