# 网页导出与字段口径

## 网页导出

- 所有报表核对同一账户、报表时区、绝对起止日、业务筛选和可用粒度。可导出时保留 Campaign ID、Ad group ID、Ad ID、Keyword ID 及币种供核对。所需报表只能按单日运行时，逐日导出后合并。
- **Campaign Summary**。使用 Campaign performance 日报和全范围 Campaign 清单核对活动类型及覆盖。使用 User location 同期日报尝试获取日期 × Campaign × 实际国家，包括指标。保留微软原生 Campaign type 作为 Ad Format。实际位置使用 User location 的 Country，或经 Location type 确认为 Physical location 的地理数据。兴趣位置、定向国家和活动名称不可作为来源。按日和 Campaign ID 对账，整组没有地理数据时使用未拆分日报且 Country 留空；部分国家行可用时，保留有效行并说明覆盖差异，避免叠加全天总计。
- **Ad Group**。使用 Ad group performance 日报，保留 Campaign、Ad group 及可用 ID。单独记录只支持 Asset group 等层级的 Campaign 及其覆盖限制。
- **Ad Detail**。优先检查 Ad performance 或报表生成器是否能在同一来源返回广告、日期和 Audience。无法同源获取时使用原生广告日报，Audience 留空。广告标签不明时可用 Ad ID，并在交付中说明。受众分段可能有重叠，不能直接加总成广告日报。
- **Keyword**。确认范围有 Search Campaign 后，从 Keyword performance 按日导出 Search 活动的投放关键词及其指标。排除搜索字词、否定关键词和搜索主题。Country 仅用实际位置且可在同一关键词粒度获取的报表；普通关键词导出缺少该组合时留空。用户位置数据若只到广告组层级，不能回填关键词。

[微软报告模板与字段说明](https://help.ads.microsoft.com/apex/index/3/en-us/50833/) · [用户位置字段](https://learn.microsoft.com/en-us/advertising/reporting-service/userlocationperformancereportcolumn?view=bingads-13) · [关键词字段](https://learn.microsoft.com/en-us/advertising/reporting-service/keywordperformancereportcolumn?view=bingads-13)

## Excel 默认表头

### Campaign Summary

```text
Day | Ad Format | Country | Clicks | Impr. | CTR | Avg. CPC | Cost | Project | Campaign name
```

Project 仅填来源字段或用户提供的映射，缺失时留空。

### Ad Group

```text
Day | Campaign | Ad Group | Clicks | Impr. | CTR | Avg. CPC | Cost | Conversions | Cost / conv. | Conv. rate
```

### Ad Detail

```text
Day | Audience | Ad | Clicks | Impr. | CTR | Avg. CPC | Cost | Conversions | Cost / conv. | Conv. rate | Campaign
```

### Keyword

```text
Date | Country | Ad group | Keyword | Impressions | Clicks | CTR | Avg. CPC | Cost | Campaign name | Campaign
```

Keyword 的 Campaign name 为活动名称，末列 Campaign 默认保存 Campaign ID 字符串。Ad Group 和 Ad Detail 的 Campaign 使用活动名称，稳定 ID 在处理阶段保留。

## 清理与核对

- 检查原始表头、粒度、范围和币种，跳过元数据、合计、小计和页脚。Day 或 Date 来自日级 Time period 或等价日期。Impr. 和 Impressions 取展示次数，Cost 取 Spend，Avg. CPC 取 Average CPC。使用网页当前标准 Conversions 及同口径的 Cost per conversion、Conversion rate。缺失保留为空，真实零保留为零。百分比和金额按导出语言及单元格格式解析。
- 先按稳定 ID 对账；缺少 ID 时，确认同账户内相关层级的名称唯一。合并后检查行数和指标是否放大。仅对无重复、互斥、同币种且覆盖可核实的细分行汇总。需要重算时，用总点击 ÷ 总展示计算 CTR，用总费用 ÷ 总点击计算 Avg. CPC。分母为零或来源缺失时留空。转化比率优先保留同粒度的原生值，重算须先核实对应的分子和分母。
