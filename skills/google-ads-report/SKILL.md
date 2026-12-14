---
name: google-ads-report
description: 在 Codex 内用 Playwright 连接用户已授权的 Chrome 标签页，批量下载 Google Ads 指定客户和日期的成效 CSV。自动识别繁体中文或英文，支持按月汇总、按天拆分、断点续跑、仅 CSV 和 Excel 汇总。
---

# Google Ads 浏览器报表下载

开始前取得并核对目标广告子账户 Customer ID（`123-456-7890` 格式）、起止日期（含首尾）和所需报表。使用用户已经授权的 Chrome 标签页。遇到登录或验证，请在该标签页交给用户本人操作。核对界面显示的客户 ID 后才可继续。按账户原始币种和时区输出，仅查看、筛选和导出。禁止修改广告或账户设置、保存共享报表、访问其他客户或调用 Google Ads API。

## 选择日期粒度

- 「按月汇总」「整月合计」使用 `granularity: 'month'`（按请求的单个月范围汇总）。既有 `range` 或省略粒度继续按指定区间汇总。跨多个自然月且要求每月分别汇总时，为每个自然月分别创建任务，日期首尾依请求截取。
- 「按天拆分」「逐日明细」使用 `granularity: 'day'`。报表编辑器优先一次添加「天」维度并导出，列表视图按最多 16 天一段应用「时间 → 天」。某段界面没有可用的天维度时，仅将该段逐日导出。直接请求单日（例如昨天）时不加天维度，归档时从单日范围统一写入 `Day`。
- 日期和数据粒度应分别确定。「11 月按天」选择 11 月整月的起止日期并传 `day`。「只下载昨天」按广告账户时区确定同一开始、结束日期。用户只给日期范围且未要求拆分时按区间汇总。

## 配置指标和广告系列筛选

- 十种报表均尝试选入预设指标，包括基础成效、转化价值与实际 ROAS（`Conv. value / cost`）、TrueView 观看次数和观看率、平均 CPV，以及四个播放进度。广告系列报表保留 `Campaign type`。Google Ads 提供的列会随报表和拆分方式变化。
- 「这次加列」只写进本次请求的 `metricsByReport`，键为报表标识，值为原生列名数组。同一任务的每批清单必须保留 `selection: googleAdsRun.selection` 和本次 `campaignFilters`。指标或筛选改变时，使用新的续跑清单。遇到预设以外的指标，用当前 Google Ads 页面对应的英文或繁中列名。只有用户明确说以后默认加列时，执行 `python scripts/metric_defaults.py codex --add campaign "Impr. (Top) %"`。每次下载前执行 `python scripts/metric_defaults.py codex`，按报表合并返回的默认清单和本次新增项，将结果传入 `googleAdsExport.create`。保存只影响当前客户端的本机用户。
- 仅在用户指定时设置 `campaignFilters`。状态用 `enabled`、`paused`、`removed`，可多选。名称默认用 `contains`，用户说精确匹配时用 `equals`。两个条件同时提供时须同时生效。报表未识别筛选控件或无法核实时，说明受影响的报表，不交付未筛选的替代文件。
- 使用独立任务标签页处理筛选，保留用户正在编辑的报表。列表页按广告系列状态导出时，脚本先核验广告系列清单，再套用匹配名称。页码、筛选条件或名称唯一性无法核实时停止该报表。
- 交付时读取状态文件里的 `exportedColumns` 和 `missingColumns`，按天还要核对每个切片。说明实际新增列和缺项，保留原始空值。

```json
{
  "metricsByReport": {"campaign": ["Conv. value", "Impr. (Top) %"]},
  "campaignFilters": {
    "states": ["enabled", "paused"],
    "name": {"match": "contains", "value": "Brand"}
  }
}
```

## 下载

1. 用 Codex 的 Chrome 浏览器工具定位已授权标签页并读取 Playwright 文档。在浏览器 JavaScript 会话执行 [浏览器脚本](scripts/browser-export.js) 一次。用 `googleAdsExport.create(tab, {customerId, start, end, accountTimezone, granularity})` 创建任务，把目标范围和清单直接交给脚本，避免逐页编写浏览器操作。语言根据页面自动识别，保留用户当前设置。时区使用已核实的 IANA 时区，例如 `Asia/Hong_Kong`。上一个完整月和昨天优先用预设，其余范围通过起止输入框设置。导出前始终复核页面日期。日期控件自动设置失败时，按提示在当前页应用准确日期后继续。
2. 对同一任务优先使用已核验的续跑清单。先用下面的 `--checkpoint` 命令检查文件，再把该清单的 `reports` 作为 `resume`。只在明确要求重下时传 `force: true`，并为本轮使用新的续跑清单。全部报表可省略 `ids`，搜索关键词下载前先确认范围内有 Search 活动。
3. 调用 `await googleAdsRun.runBatch(ids, {resume, onResult: item => nodeRepl.write(item)})`。工具超时时间允许时一次执行全部，较短时用 `limit` 控制每批新增下载数，通常每批 2–4 份。脚本共用标签页、按页面分组串行下载，并在每份结束时记录结果。新增执行的报表记录各自的 `elapsedMs`，`runBatch` 返回本批总耗时。实测整批时，从第一批启动前计到最后一份文件完成，归档和校验另行记录。保留 `runOne(id)` 用于单项排查。按天模式中 `limit` 计切片尝试数，`more: true` 表示有待处理切片或待确认下载。强制重跑使用全新清单，已完成的本轮切片用已校验的清单续跑，续跑时不要重复强制下载。
4. 每批把返回记录写入 JSON，结构为 `{customerId, start, end, accountTimezone, currency, granularity, reportIds, reports}`，再合并到同一续跑清单。`reportIds` 保留用户请求的完整清单，按天切片保留记录自带的 `id、start、end、daySegment` 四个字段（如自行合并记录，使用 `googleAdsExport.reportKey(item)` 做键，不能只按报表 ID 覆盖）。`unsupported` 是按天回退的计划记录，需要一并保存。币种和时区无法独立核实时留空。账户核验失败必须停止。遇到 `download_pending`，先按下方流程核查磁盘，再继续后续报表。遇到异常时查看当前页面状态再决定是否重试。

已核实 Chrome 下载目录且有 Python 3.11+ 时，加载 [本地文件校验器](scripts/disk-recovery.mjs) 并启用自动恢复：

```js
const recoverDownload = createDiskRecovery({python: pythonPath, downloads: chromeDownloadDir});
const googleAdsRun = googleAdsExport.create(tab, {...request, recoverDownload});
```

导出脚本同时等待浏览器回执和本地校验。清单中的 `source` 标记完成来源（`browser` 或 `disk`）。本地恢复只接受导出发起后落地、名称和日期匹配、通过字段校验的唯一 CSV，Chrome 有未完成下载时继续等待。两路都无法确认时保留 `download_pending`，仍可用下方命令复核。

| 标识 | Google Ads 报表 |
|---|---|
| `campaign` | 广告活动成效 |
| `ad_group` | 广告组成效 |
| `creative` | 广告成效（广告级） |
| `keyword` | 搜索关键词，下载前先确认请求范围有 Search 活动 |
| `audience` | 受众细分表现和「指定目標設定」 |
| `age` | 年龄表现 |
| `gender` | 性别表现 |
| `geo_target` | 广告配置的指定地区 |
| `device` | 设备成效 |
| `placement` | 实际展示位置（如适用） |

前五项走报表编辑器的原生预定义报表，其余走列表视图。年龄和性别共用客层页面，设备和展示位置共用「广告显示时间和位置」。按平台原生列下载。额外维度可在当前页面构建临时视图，按实际可用列导出。实际用户所在地、搜索字词、Asset Group 和独立素材级成效没有已验证的脚本路径。

## 整理与交付

用 Python 3.11+ 执行以下命令。每批输入清单可只包含该批新增记录，续跑清单只用于同一账户和日期。再次运行时可把续跑清单同时作为输入与输出以重新验证其文件。已有同范围且已归档的报表也可用对应原始 CSV 路径和下载时间初始化续跑清单。

```text
python scripts/archive_reports.py batch.json --checkpoint checkpoint.json
python scripts/archive_reports.py checkpoint.json --checkpoint checkpoint.json --recover placement --downloads "F:/Downloads"
python scripts/archive_reports.py checkpoint.json output
python scripts/archive_reports.py checkpoint.json output-csv --csv-only
```

`--recover` 示例中的报表和目录按实际情况替换。Chrome 已落地唯一匹配文件时，以续跑清单中更新的记录调用 `googleAdsRun.resolvePending(id, recoveredEntry)`，按天也可用待确认切片对象替代 `id`。确认没有符合条件的文件时，调用 `googleAdsRun.resolvePending(id)` 后重试一次。仍在下载或有多个候选文件时，先在 Chrome 下载界面核对，避免重复导出。重新创建任务时直接使用更新后的续跑清单即可。

默认输出 `raw/`、`google-ads-performance.xlsx` 和 `download-status.json`。生成 Excel 需要 `openpyxl`。仅 CSV 模式跳过工作簿生成，仍逐份核对日期、报表名、必需字段和归档副本的 SHA-256。繁体和英文原件均逐字节保留。

按天模式输出 `raw/` 中的原件和 `daily/<报表>.csv` 中带 ISO 日期的明细，Excel 使用同一日明细。原件保留原生汇总行，合并后的日明细只包含逐行数据。检查 `download-status.json` 的 `missingDays`；已核验且确实无数据的日期属于已覆盖，下载失败或缺少切片的日期则列为缺失。Excel 超过单表行数限制时使用日明细 CSV。

区间汇总 Excel 保留原生汇总行。仅用平台独立标记的「帳戶」总计对照 Campaign 加总，不将多个拆分维度相加。核对数据状态和源文件后再交付，并说明字段、日期和导出覆盖情况。
