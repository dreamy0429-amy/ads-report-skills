# 默认工作表与字段口径

## Ad Detail

```text
Day | Country | Objective | Asset | Interest | Ad | Clicks | Impr. | CTR | Avg. CPC | Cost | Lead | Lead form opens | Views | Views @ 25% | Views @ 50% | Views @ 75% | Views Completions | Engagement | Frequency | Sends | Opens | Average video watch time | Campaign Name
```

以广告级成效数据为基础，每行代表日期 × 广告 × 来源支持的细分维度。处理中保留广告 ID 和 Campaign ID 作为核对键，默认 Excel 只输出请求的列。

缺少实际国家拆分时，按下述 Campaign 命名规则补充市场，保留日期 × 广告的成效粒度。

## Campaign Summary

```text
Day | Ad Format | Country | Clicks | Impr. | CTR | Avg. CPC | Cost | Project | Campaign name
```

`Ad Format` 每行固定写 `Linkedin`。目标粒度为日期 × Campaign × Country。优先使用粒度匹配的 Campaign 成效来源。使用广告明细汇总时，用日期、Campaign ID、已验证的 Country 分组，只累加同币种、覆盖范围一致且无重复的 Clicks、Impr.、Cost。用总 Clicks / 总 Impr. 算 CTR，用总 Cost / 总 Clicks 算 Avg. CPC。分母为零且无来源值时留空。无法获得实际国家拆分时，保留日期 × Campaign 粒度，按下述规则补充市场。

### 按 Campaign 名称补充市场

- `Campaign Summary` 和 `Ad Detail` 中缺少实测国家拆分的行均适用。两张表都读取 Campaign 名称列。用下划线或连字符拆分完整的 Campaign 名称，去除各段首尾空格并转为大写。名称开头、中间和末尾的独立段都可匹配，整段须与完整的 ISO 3166-1 alpha-2 国家和地区代码表精确匹配。可从公开的 [ISO 代码数据](https://raw.githubusercontent.com/pycountry/pycountry/main/src/pycountry/databases/iso3166-1.json) 取得 `alpha_2`。示例代码仅用于核对。
- 排除命名中可确认是其他用途的段，例如紧跟纯数字编号的 `no`，用来标记编号。优先采用用户确认的命名位置或映射，其次采用已核实的后缀格式，例如 `-linkedin-ph` 和 `_asiapac_sg`。否则，只有一个不同的有效代码才填入。多个代码之间无法判定、无有效代码，或已知市场段是 `ANZ` 等区域缩写时留空。
- 示例中，`26q3_Server_AU_Lead Campaign` 返回 `AU`，`26q3_Server_ID_Video Views Campaign` 返回 `ID`，`26q4_apj_comm_mult_always-on_cons_no_1118033_asiapac-linkedin-ph` 返回 `PH`。这些示例用于核对位置和排除规则。
- 将完整代码表保存在工作簿供 `Country` 公式引用。公式按上述规则检查所有独立段，可用文本拆分函数，也可用兼容目标 Excel 版本的辅助列。按表头定位 Campaign 名称列与 Country 列。后台测试中间段、末尾段、编号标记、区域缩写和歧义案例。

- 分别后台核对两张表的公式和匹配结果，并统计匹配及留空行数。保留真实国家值、原行粒度和指标。向用户说明公式得到的是命名市场。

## 两表共用规则

- Day 采用日级 CSV 的报告日期或同日区间起点。Campaign 名称和 Ad 采用经过层级核对的名称。Impr. 对应 Impressions，Lead 对应 Leads。Cost 使用已核实的 Total Spent 或等价支出列，保持账户币种。Views 及 25%、50%、75%、完成数映射到对应的视频指标，保留计数和百分比的真实口径。Engagement 用已核实的总互动量字段。Frequency、Sends、Opens 和 Average video watch time 保留源指标口径及单位。界面只有名称相似的字段时，先查导出的字段解释。
- Country 优先采用实际投放成效的国家拆分。若用户明确要求定向国家，可采用可核实的定向口径并标明。不要将跨国汇总复制到多个国家行。广告成效和人口统计汇总只在日期、实体、地理粒度和指标口径都匹配时合并。
- Objective 可取有来源的 Campaign 目标。Asset、Interest、Project 及未提供的维度只能从明确的来源字段、用户确认的映射或命名规则取得。通过稳定 ID 关联描述字段。名称可能重名，按名称关联前检查唯一性。
- 缺失或不适用的字段留空并说明。来源返回的真实零值保留为零。不按广告支持的指标猜测零值，不对 Frequency、CTR、Avg. CPC 或 Average video watch time 做简单求和或平均。统计重复键、核对行数和抽样检查数值。比例、金额、观看时长分别按正确单位读取，识别 CSV 的编码、区域数字格式及日期格式。
