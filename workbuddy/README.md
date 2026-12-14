# WorkBuddy 用户手册｜Google Ads 报表下载

适用于 Windows 桌面版 WorkBuddy。使用你平时登录 Google Ads 的 Chrome，账号需要有目标子账户的报表查看和下载权限。

## 1. 安装技能

把下面这段话发给 WorkBuddy：

> 帮我安装这个 Skill：https://github.com/dreamy0429-amy/ads-report-skills/tree/main/workbuddy/google-ads-report 。如果你的内置安装只支持技能市场，请帮我下载 [安装包](https://raw.githubusercontent.com/dreamy0429-amy/ads-report-skills/main/workbuddy/google-ads-report-workbuddy.zip) 到本机，并告诉我文件位置。

GitHub 目录链接用于查看这个技能的来源。腾讯的桌面版指南将内置对话安装限定在技能市场。自定义包可以直接上传 ZIP，上传后在「已安装」中确认 `google-ads-report` 已启用。 [WorkBuddy 技能指南](https://free-plat-test.qcloudcdn.com/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Skills-Market)

如果 WorkBuddy 提示上传，打开左侧「专家 · 技能 · 连接器」，进入「技能」→「添加技能」→「上传技能」，选择完整的 `google-ads-report-workbuddy.zip`。也可用浏览器直接下载 ZIP。整个过程无需解压。 [下载 WorkBuddy 安装包](https://raw.githubusercontent.com/dreamy0429-amy/ads-report-skills/main/workbuddy/google-ads-report-workbuddy.zip)

## 2. 首次配置

安装后对 WorkBuddy 说：

> 用 google-ads-report 技能帮我打开首次配置页面。

1. **安装扩展。** 如果没检测到扩展，WorkBuddy 会尝试在 Chrome 打开扩展商店。切到你平时使用 Google Ads 的 Chrome 配置，安装微软 Playwright Extension 0.7 或更新版本，然后对 WorkBuddy 说「扩展已安装，重新打开配置页」。 [Playwright Extension](https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm)
2. **登录并进入子账户。** WorkBuddy 会尝试打开 Google Ads。需要登录或验证时，在 Chrome 网页中完成。进入要下载报表的子账户，记下客户号并复制「概览」页面的完整网址。该网址包含 `ocid=`。 [打开 Google Ads](https://ads.google.com/)
3. **保存配置。** 点击 Chrome 工具栏里的 Playwright 扩展，在 **Manage clients** 中复制令牌。回到本机配置页，选对应的 Chrome 配置，填写令牌、客户号和概览网址，再点击「保存并准备运行」。令牌只粘贴到本机配置页。若 Chrome 弹出连接授权，请核对请求后在 Chrome 内完成。
4. **回到 WorkBuddy。** 配置页面显示保存成功后，告诉 WorkBuddy「配置好了」。首次保存可能需要联网安装依赖。若提示缺少运行环境，请按提示准备 Python 3.11+ 或 Node.js 20+ 与 npm，再让 WorkBuddy 重开配置页。 [Python 下载](https://www.python.org/downloads/) · [Node.js 下载](https://nodejs.org/en/download)

配置页面大约等待 15 分钟。页面过期时，对 WorkBuddy 说「重新打开配置页」。

## 3. 下载报表

> 用 google-ads-report 下载客户 123-456-7890 在 2026-11-01 到 2026-11-07 的广告系列和广告组报表，按天拆分，给我 CSV 和 Excel。

把示例里的客户号、日期和报表换成你的实际需求。也可以说「按月汇总」或「只要 CSV」。Google Ads 页面支持英文或繁体中文。完成后，WorkBuddy 会给出文件位置和下载结果。首次下载可以先选一个已有投放数据的日期和一项报表。

## 4. 按广告系列筛选和加列

所有十种报表都会尝试选入基础成效、转化及视频指标。广告系列报表保留广告系列类型，方便筛选 Search、Display、Shopping、Performance Max、Demand Gen 和 Video。

- 「下载广告系列和设备报表，只要启用或暂停、名称包含 Brand 的广告系列。」
- 「名称精确等于 Brand HK，只要已移除的广告系列。」
- 「这次给广告系列报表加上曝光（顶部）百分比。」
- 「以后广告系列报表默认也加上曝光（顶部）百分比。」

状态和名称条件可一起使用。实际可选指标随 Google Ads 报表和日期拆分方式变化，交付时会列出未导出的列。配置会保存在当前电脑的 Windows 用户下。

## 常见问题

| 情况 | 操作 |
| --- | --- |
| 对话说找不到技能 | 在「技能 → 已安装」确认已启用 `google-ads-report`，再在新对话中调用它。 |
| 已安装扩展，配置页仍提示找不到 | 确认扩展装在日常登录 Google Ads 的 Chrome 配置，然后让 WorkBuddy 重新打开配置页。 |
| 登录过期 | 对 WorkBuddy 说「帮我打开客户 123-456-7890 的 Google Ads 登录页」。网页中登录完成后，回到 WorkBuddy 说「继续下载」。 |
| 要添加另一个客户 | 对 WorkBuddy 说「帮我添加 Google Ads 子账户」。打开配置页后输入新客户号和概览网址。继续使用同一 Chrome 配置时，令牌可留空。 |
| 浏览器询问每个文件的保存位置 | 如果希望批量下载自动继续，可在 Chrome 下载设置里关闭「下载前询问每个文件的保存位置」。 |
