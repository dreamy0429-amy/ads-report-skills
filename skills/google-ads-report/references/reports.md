# Google Ads 网页导出与字段口径

## 网页导出

- 在 Campaigns → Insights and reports → Report editor 中检查可用的预定义报表，或新建临时表格并直接下载。普通 Campaign、Ad groups、Ads 和 Search keywords 表也可设置列后，从下载菜单的 More options 添加 Day 拆分。检查实际导出文件。若报表支持所需实体和字段但不能直接按 Day 拆分，可逐个日历日导出后合并，每份文件的粒度由其单日筛选确认。保留源文件中的 ID，供关联与核对。
- **Campaign**。导出 Campaign ID、Campaign、Campaign type 与同范围的 Campaign 日报。用全范围 Campaign 清单和期间历史投放数据确认 Search 是否存在。报表能在同一表导出 Campaign type 时直接使用，否则按 Campaign ID 补入。用平台实际 Campaign type 值，保留 Search、Display、Video、Performance Max、Demand Gen、Shopping 等类型的区别。
- **Country**。在 Report editor 选择预定义的 User Location，添加 Day、Campaign、用户位置的 Country/Territory 和成效指标，能导出时加 Campaign ID。Country 保留 Google Ads 返回的国家或地区。用实际位置专用维度，目标市场、Campaign 名称、兴趣位置和混合 Matched locations 均不能作此维度的来源。如果实际位置报表无法覆盖一部分 Campaign 或完全无法导出，逐日 Campaign 汇总只用于填补已确认缺少地理明细的整个 Day × Campaign，Country 留空。部分国家有数据的 Day × Campaign 保留原始国家行，并报告覆盖差异。地理源中明确标为未知或未指定的行保留其原有指标。
- **Ad Group**。从 Ad groups 表或 Report editor 的 Ad group 报表按天导出。使用 Campaign、Ad group 及可用 ID。Performance Max 使用 Asset groups 层级，报告中注明这类 Campaign 的 Ad Group 覆盖限制。
- **Ad Detail**。优先在同一原生报表验证 Day、Campaign、Ad、Audience segment 与所需指标可共同导出。同一广告同一天可对应多条平台返回的受众细分数据。受众可能重叠，因此这些行的简单相加可能超过广告当天总值。维度组合不支持时从 Ads 表导出 Day × Ad 成效，Audience 留空。Campaign 或 Ad group 层级的受众指标无法用于填充广告行。Ad 使用 Google Ads 广告字段，广告显示名缺失时可用 Ad ID 并说明。注明原生 Ads 报表实际覆盖的 Campaign 类型。
- **Keyword**。仅在范围内确认存在 Campaign type 为 Search 时下载。使用 Search keywords 成效报表，保留 Day、Campaign、Ad group、Keyword 和 Match type，筛选到 Search Campaign。排除否定关键词、搜索字词、Performance Max 搜索主题和展示或视频内容关键词。Campaign 缺少类型时先查清单，类型无法确认时说明 Keyword 覆盖仍待核实。

官方参考见[创建和管理报表](https://support.google.com/google-ads/answer/6201327)、[下载成效数据](https://support.google.com/google-ads/answer/2404036)、[Report Editor Glossary](https://support.google.com/google-ads/table/13845063)和[地理成效](https://support.google.com/google-ads/answer/2453994)。

## 默认 Excel 表头

### Campaign Summary

```text
Day | Ad Format | Country | Clicks | Impr. | CTR | Avg. CPC | Cost | Project | Campaign name
```

与 LinkedIn 的列名和顺序一致。目标粒度为 Day × Campaign × 用户实际所在国家或地区。Project 仅用明确来源字段或用户提供的映射，缺失时留空。Campaign name 使用 Google Ads 的 Campaign 名称。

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
Day | Campaign | Ad Group | Keyword | Match type | Clicks | Impr. | CTR | Avg. CPC | Cost | Conversions | Cost / conv. | Conv. rate
```

## 核对和整形

- 检查账户、时区、起止日、筛选条件、源报表粒度和币种。跳过标题说明、总计、小计等非明细行。按导出所用语言解析日期、千位符、小数和百分比。保留小数转化次数，使用默认 Conversions 口径。Google Ads 导出的缺失占位符写为空，明确的零保留为零。
- Campaign ID 优先用于类型关联和地理对账。缺少 ID 时，需在同账户范围证实名称唯一后才能用名称关联。广告组、广告、关键词以其完整层级和可用 ID 识别。合并单日导出时检查范围重叠及重复行，维度表关联后检查是否改变成效行数或放大指标。
- 优先保留 Google Ads 同一粒度的比率。确需汇总无重复、互斥的明细时，对 Clicks、Impr.、Cost 与 Conversions 求和，CTR = Clicks ÷ Impr.，Avg. CPC = Cost ÷ Clicks。Cost / conv. 和 Conv. rate 仅在分别能核实可跟踪互动的费用和次数时重算，分母为零或所需数据缺失时留空。[Google Ads 转化指标口径](https://support.google.com/google-ads/answer/6270625/)
- 对照未拆分的 Campaign 日报检查 Clicks、Impr.、Cost 的国家覆盖。记录不可归属或无法对齐的差异，保留 Google Ads 的实际国家行及指标。受众拆分可用时，核对广告标识、日期和受众字段来自同一源报表。
