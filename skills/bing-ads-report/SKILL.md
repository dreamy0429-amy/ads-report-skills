---
name: bing-ads-report
description: 从 Microsoft Advertising（Bing Ads）网页下载投放成效报表并整理为 Excel。默认按天导出过去三个完整日，包含 Campaign Summary、Ad Group、Ad Detail，以及有 Search Campaign 时的 Keyword。适用于 Bing Ads 日报和历史投放报表下载。
---

# Microsoft Advertising 广告报表

## 确认范围

- 使用本次请求指定的账户、日期、筛选、字段和输出位置。优先使用用户提供的直达链接，否则使用 [Microsoft Advertising Reporting 首页](https://ui.ads.microsoft.com/campaign/vnext/reporting/home)。进入后以页面显示的账户名称和 ID 核对范围。目标账户无法确定时，询问账户名、ID 或直达链接。
- 默认使用报表时区，以昨天为截止日，取过去三个完整日，包含起止日。所有报表使用同一绝对日期范围，按日拆分，覆盖期间有投放的全账户历史实体。检查状态筛选是否遗漏暂停或移除的 Campaign。

## 从网页下载

1. 优先复用已登录的 Microsoft Advertising 浏览器标签页。遇到登录或验证时由用户在该标签页完成。使用临时报表视图执行查看和下载。下载受阻时，可用用户从对应视图导出的原始文件。
2. 在 Reporting → Home 选择对应报表模板，或打开 Create report 配置拆分维度、指标与日期。按[网页导出与字段口径](references/reports.md)获取 Campaign 清单及日报、User location、Ad group、Ad performance。范围内有 Search Campaign 时获取 Keyword performance。使用表格上方 Download 下载 ZIP（CSV）或 XLSX。
3. Campaign Summary 优先用实际用户位置按国家拆分。Keyword 仅在相同关键词粒度的原生报表支持实际位置时填 Country。缺失的 Country 留空。Ad Detail 在广告 × 日期 × 受众无法同源导出时，使用广告日报，Audience 留空。

[微软报表生成与下载](https://help.ads.microsoft.com/apex/index/3/en-us/50833/)

## 交付 Excel

- 默认在当前工作区交付 `bing-ads_<账户ID>_<起始日期>_<截止日期>.xlsx`。工作表依次为 Campaign Summary、Ad Group、Ad Detail、Keyword。确认范围内没有 Search Campaign 时省略 Keyword。确无数据时保留相应表头。单份下载缺失时可保留该表表头并交付已取得的数据，在回复中标明下载失败与影响范围。
- 使用 `python scripts/write_workbook.py <已核对的JSON> <输出.xlsx>` 写表。脚本依赖 openpyxl，可用 Codex 工作区捆绑 Python。JSON 按工作表顺序包含 `name`、`columns` 和 `rows`；每行与表头对齐，Day 和 Date 用 ISO 日期，指标用数字，百分比用小数，缺失值用 `null`。
- 交付前回读最终 XLSX，核对表名、表头、行数、日期和样本指标。回复附文件链接、账户 ID、日期范围、币种和缺失字段。
