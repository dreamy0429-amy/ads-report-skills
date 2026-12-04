---
name: facebook-ads-report
description: 从 Meta Ads Manager 网页下载 Facebook、Instagram 等平台的广告成效报表并整理成 Excel。默认按广告账户时区导出过去三个完整日，包含 Campaign Summary、Ad Group、Ad Detail 和 Platform。适用于 Meta 广告日报及历史投放报表。
---

# Facebook / Meta Ads 广告报表

## 确认范围

- 使用本次请求指定的广告账户、日期、筛选、字段和输出路径。可复用已明确指向目标账户的登录标签页。目标账户无法唯一确定时，询问账户名、广告账户 ID 或直达链接。进入后核对广告账户 ID、时区和币种。
- 默认按广告账户时区，以昨天为截止日，取过去三个完整日，包含起止日。所有报表使用同一绝对日期范围，按天拆分。默认覆盖期间历史投放，检查当前状态筛选是否遗漏暂停或归档的实体。

## 从网页下载

1. 优先使用用户提供的直达链接或已登录的目标账户标签页，否则打开 [Meta Ads Reporting 报表管理](https://adsmanager.facebook.com/adsmanager/reporting/manage/)。用临时报表或当前视图配置列、拆分和筛选，直接下载。登录或验证由用户在浏览器完成。只读查看广告组受众设置，避免保存共享报表或改动广告设置。
2. 按[网页导出和字段口径](references/reports.md)下载四张报表。Platform 使用发布平台拆分，粒度为日期 × 广告组 × 发布平台，并带 Campaign 名称。Interest 取自广告组实际配置的兴趣。VTR 使用同一行的 100% 播放次数除以展示次数。
3. 网页导出受阻时，可使用用户从对应视图导出的原始文件继续整理。

## 交付 Excel

- 默认在当前工作区交付 `facebook-ads_<广告账户ID>_<起始日期>_<截止日期>.xlsx`。表顺序为 Campaign Summary、Ad Group、Ad Detail、Platform。无数据的表保留表头，说明是确认无数据、下载失败还是拆分不可用。
- 可用 `python scripts/write_workbook.py <已核对的JSON> <输出.xlsx>` 写表。脚本依赖 openpyxl，可使用工作区捆绑 Python。JSON 为按表顺序排列的数组，每项含 `name`、`columns`、`rows`。每行是与表头对齐的数组，Day 用 ISO 日期，指标用数字，百分比用小数，空值用 `null`。同时提供完播次数和展示次数时，脚本会重算 VTR。
- 回读最终 Excel，核对表名、表头、行数、日期范围和样本指标。交付时给出文件链接、账户 ID、日期范围及字段或覆盖差异。
