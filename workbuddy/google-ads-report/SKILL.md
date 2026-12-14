---
name: google-ads-report
description: 在 WorkBuddy 中配置 Google Ads 报表下载，通过 Playwright Chrome 扩展复用日常 Chrome 登录状态，下载指定账户和日期的报表，交付 CSV、日明细和 Excel 汇总。用户要求首次配置、添加账户、重新登录或下载 Google Ads 报表时使用。
---

# Google Ads 报表下载

从用户的话中取得子账户 Customer ID（`123-456-7890`）、起止日期（含首尾）和所需报表。用户信息齐全即可执行。相对日期按账户时区解析；无法核实且影响日期时询问。区间汇总用 `range`，单月汇总用 `month`，逐日明细用 `day`。跨月分别汇总时按自然月拆成多个任务。

## 首次准备

在 Windows 本机执行已安装技能目录中的入口。用户要求首次配置或添加账户时直接运行 `--setup`。收到下载请求时先运行 `--check`，已知客户号时传入它。退出码 0 表示本机配置就绪，2 表示应运行 `--setup`。其他退出码按终端错误处理。本机检查不会验证登录状态。

```text
"<技能目录>\setup.cmd" --check 123-456-7890
"<技能目录>\setup.cmd" --setup
"<技能目录>\setup.cmd" --login 123-456-7890
```

启动 `--setup` 后保留进程，向用户说明浏览器中的下一步。配置页最多等待 15 分钟。脚本检测不到扩展时会尝试在 Chrome 打开扩展商店。请用户切换到日常使用的 Chrome 配置，安装微软 Playwright Extension 0.7 或更新版本，然后让 WorkBuddy 重新打开配置页。重开前结束原配置进程。检测到扩展时脚本会尝试打开 Google Ads。

请用户在日常 Chrome 完成 Google 登录、切换到目标子账户的「概览」，并在 Playwright 扩展的 **Manage clients** 中复制令牌。让用户把令牌、客户号和概览完整网址填入本机配置页，点击「保存并准备运行」。同一 Chrome 配置新增账户可沿用已保存的令牌。令牌仅填浏览器表单，聊天中不要索取、读取或打印令牌和配置文件。缺少运行环境时按终端或页面提示处理。

Chrome 会话过期时运行 `--login`，在配置的 Chrome 资料中打开该账户的 Google Ads 网页。等待用户确认登录及必要的浏览器授权后，重新执行原下载。若客户端无法打开本机窗口，提供脚本输出的配置页地址或对应的官方网页链接，让用户在本机 Chrome 打开。配置保存后再次运行 `--check`，原下载所需信息齐全时继续执行。

## 配置指标和广告系列筛选

- 十种报表均尝试选入预设指标，包括基础成效、转化价值与实际 ROAS（`Conv. value / cost`）、TrueView 观看次数和观看率、平均 CPV，以及四个播放进度。广告系列报表保留 `Campaign type`。Google Ads 提供的列会随报表和拆分方式变化。
- 「这次加列」只写进本次请求的 `metricsByReport`，键为报表标识，值为原生列名数组。遇到预设以外的指标，用当前 Google Ads 页面对应的英文或繁中列名。只有用户明确说以后默认加列时，调用 `"<技能目录>\setup.cmd" --metrics --add campaign "Impr. (Top) %"`。保存只影响当前 Windows 用户，下载时自动读取。
- 仅在用户指定时设置 `campaignFilters`。状态用 `enabled`、`paused`、`removed`，可多选。名称默认用 `contains`，用户说精确匹配时用 `equals`。两个条件同时提供时须同时生效。报表未识别筛选控件或无法核实时，说明受影响的报表，不交付未筛选的替代文件。
- 列表页按广告系列状态导出时，脚本先核验广告系列清单，再套用匹配名称。页码、筛选条件或名称唯一性无法核实时停止该报表。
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

## 执行命令

在工作区写 UTF-8 的 `request.json`，按下面结构传入实际值，再调用本地脚本。给浏览器操作和批量导出留足终端超时，并等待进程结束。需要跟踪进度时读取该进程的输出。

```json
{
  "customerId": "123-456-7890",
  "start": "2026-11-01",
  "end": "2026-11-30",
  "granularity": "day",
  "reportIds": ["campaign", "ad_group", "device"],
  "accountTimezone": "Asia/Hong_Kong",
  "currency": "HKD",
  "csvOnly": false
}
```

```text
"<技能目录>\setup.cmd" --run "<工作区>\request.json" "<工作区>"
```

币种和时区未核实可省略。脚本使用该 Chrome 配置的原生下载位置。若实际目录不同，可在本机配置中填 `downloads` 的绝对路径。若希望下载无需盯守，在 Chrome 的下载设置中关闭每次询问保存位置。英文和繁体中文界面可用。默认交付 CSV 和 Excel，只要 CSV 时设置 `csvOnly: true`。报表编辑器和列表视图都有待下载项时使用两个任务标签页并行，同一标签页内串行。按天优先用日期维度，无法区隔的范围逐日导出。仅查看、筛选、下载，禁止修改广告或账户设置、保存共享报表、访问非目标客户或调用 Google Ads API。

| 标识 | 报表 |
|---|---|
| `campaign` | 广告系列成效 |
| `ad_group` | 广告组成效 |
| `creative` | 广告级成效 |
| `keyword` | 搜索关键词 |
| `audience` | 受众细分及指定目标设置 |
| `age` | 年龄 |
| `gender` | 性别 |
| `geo_target` | 指定地区 |
| `device` | 设备 |
| `placement` | 实际广告展示位置 |

搜索关键词需要先确认请求范围内有 Search 广告活动，可使用已核验的同账户同日期广告系列 CSV（查看 Campaign type／廣告活動類型），或由用户确认。确认后设置 `searchConfirmed: true`。未能确认时，其他报表仍继续执行，说明关键词缺项。

## 续跑与交付

同一个工作区、账户、日期、粒度和报表集合再次执行，会重新核验已有文件并续跑，已完成项可复用。待确认的下载默认保持待确认。上一轮脚本退出后，核查任务的下载目录与校验清单，确认需要重试才设置 `retryPending: true`。需要全新下载时使用新的工作区目录。

脚本最后输出结果目录、状态文件和续跑清单路径。同一任务的每次归档使用独立输出目录。对照请求的报表清单检查状态文件，按天任务另检查 `missingDays`。交付 `raw/` 中核验过的原始 CSV、`daily/` 中按天明细、Excel（如请求）与 `download-status.json`，说明实际覆盖范围和缺项。
