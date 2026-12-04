# Meta Ads 网页导出和字段口径

## 网页导出

- 在目标广告账户的 Ads Reporting 新建临时报表，或使用 Ads Manager 的 Campaigns、Ad sets、Ads 表。设置日期、列和拆分后检查预览并下载。优先 CSV，也可用 XLSX。同一粒度无法同时按 Day 拆分时，可逐日筛选并下载。保留源文件里的 Campaign ID、Ad set ID 和 Ad ID，供关联与核对。
- **Campaign Summary** 使用 Day × Campaign × Country。Country 取 Meta 的投放国家拆分，保留源报表的国家或未知值。某个 Day × Campaign 完全缺少国家明细时，可用未拆分的 Campaign 日数据保留一行，Country 留空。只有部分国家可用时保留已返回的行并说明覆盖差异。
- **Ad Group** 使用 Day × Ad set。Meta 中广告组称为 Ad set。
- **Ad Detail** 使用 Day × Ad，带所属广告组。广告名缺失且源文件有 Ad ID 时，可用该 ID 并说明。
- **Platform** 使用 Day × Ad set × Platform，对应 Meta 的发布平台（`publisher_platform`）。保留 Facebook、Instagram、Messenger、Audience Network 等实际返回的平台值。Feed、Stories、Reels 属于版位拆分。表中带 Campaign 名称。Country 独立导出，避免将国家和平台的成效行拼接。如果 Platform 拆分不可用，保留表头并说明原因。
- Objective 使用 Campaign 设置的广告目标，可按 Campaign ID 补入。各表采用相同筛选和可比的归因设置。指标在特定拆分下不可用时留空并说明。

官方参考见 [Ads Manager 导出说明](https://en-gb.facebook.com/business/m/ads-manager-guide/getting-around)和 [Meta 成效拆分](https://developers.facebook.com/docs/marketing-api/insights/breakdowns/v19.0)。

## Interest

- 在 Ad set 层级读取已发布的 Audience / Detailed targeting 配置，记录纳入条件中的兴趣名称。多个兴趣用 `、` 合并在一个单元格。按账户 ID 和 Ad set ID 补入 Ad Group、Ad Detail 和 Platform。缺少 ID 时，仅在账户和 Campaign 范围内名称唯一且归属能够核实时用名称关联。
- 若实际配置的是 Advantage+ Audience 兴趣建议，在值前加 `Advantage+ 建议：`。没有兴趣、权限不足或配置无法核实的单元格留空，交付时说明缺失原因。
- 有明确历史配置时按报告日使用对应的已发布设置。仅能读取当前设置时，在交付时标注 Interest 的读取时点。若一天内存在多次配置变更，说明涉及的日期及广告组，避免按配置复制成效行。
- Campaign Summary 预留 Interest 列并留空，因为同一 Campaign 可含多个广告组。Interest 描述广告组配置，成效仍来自报表实体及其原生拆分。

官方参考见 [Meta Ads Manager 受众设置](https://business.secure.facebook.com/business/m/small-business/am-advertiser-success-center/ad-creation/audience)。

## 默认 Excel 表头

四张表按下列维度列顺序排列，再追加相同的指标列。

| 工作表 | 维度列顺序 |
| --- | --- |
| Campaign Summary | Day, Country, Objective, Campaign name, Interest |
| Ad Group | Day, Objective, Campaign name, Ad set name, Interest |
| Ad Detail | Day, Objective, Campaign name, Ad set name, Ad name, Interest |
| Platform | Day, Objective, Campaign name, Ad set name, Platform, Interest |

```text
Link clicks | Impressions | CTR | CPC | Amount spent | Post engagements | Reach | Post saves | Post reactions | Post shares | Frequency | Video plays at 25% | Video plays at 50% | Video plays at 75% | Video plays at 100% | Video plays | VTR
```

## 指标和核对

- CTR 使用链接点击率，CPC 使用单次链接点击费用。优先采用 Meta 对应的同粒度列。需要计算时，CTR = Link clicks ÷ Impressions，CPC = Amount spent ÷ Link clicks。互动、保存、心情/表情回应、分享及各视频指标分别使用同名或口径等价的 Meta 指标。
- VTR = Video plays at 100% ÷ Impressions。例如 25 次完播、1,000 次展示时，Excel 写入 `0.025`，显示 `2.50%`。分母为零或计算所需数据缺失时留空。保留源报表的明确零值，缺失或不适用占位符留空。
- Reach 和 Frequency 采用原生目标粒度，避免跨国家、平台、广告或日期相加或平均。Amount spent 和 CPC 使用广告账户币种。跳过标题说明、总计和小计，按导出语言解析日期、千位符、小数和百分比。
- 对照未拆分的同日 Campaign 或 Ad Group 行，抽查国家和平台的展示、花费、链接点击覆盖。检查重复行、层级与 ID 关联、日期和币种，确认关联前后成效行数和指标一致。交付前重算样本 VTR 并确认 Excel 百分比显示。
