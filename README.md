# 广告报表技能

这四个 Codex 技能从广告后台下载投放成效数据。Bing、Meta 和 LinkedIn 默认按平台的报表日期口径，导出截至昨天的最近三个完整日，按天拆分。Google Ads 需要指定客户 ID、日期范围和所需报表，支持按月汇总、按天拆分，以及仅交付 CSV 或生成 Excel 汇总。

## 功能

| 技能 | 平台 | 默认 Excel 工作表 | 数据口径 |
| --- | --- | --- | --- |
| [`bing-ads-report`](skills/bing-ads-report/SKILL.md) | Microsoft Advertising（Bing Ads） | Campaign Summary、Ad Group、Ad Detail，有搜索广告系列时加 Keyword | Campaign 汇总优先按用户实际所在国家拆分。 |
| [`facebook-ads-report`](skills/facebook-ads-report/SKILL.md) | Meta Ads Manager（Facebook、Instagram 等） | Campaign Summary、Ad Group、Ad Detail、Platform | Platform 按日期、广告组和发布平台拆分。VTR 为完整播放次数除以展示次数。 |
| [`google-ads-report`](skills/google-ads-report/SKILL.md) | Google Ads | 按请求的报表类型生成工作表，也可仅交付 CSV | 支持广告活动、广告组、广告、搜索关键词、受众、年龄、性别、指定地区、设备、实际展示位置。使用 Google Ads 原生列，管理账户下需选定目标子账户。 |
| [`linkedin-ad-report`](skills/linkedin-ad-report/SKILL.md) | LinkedIn Campaign Manager | Ad Detail、Campaign Summary | 可指定日、月或全期间粒度。实际国家拆分缺失时，可从 Campaign 名称识别市场代码，并在交付中注明来源。 |

## 安装和使用

1. 用有仓库访问权限的 GitHub 账号克隆仓库。

   ```bash
   git clone https://github.com/dreamy0429-amy/ads-report-skills.git
   ```

2. 把所需技能的完整目录（例如 `skills/google-ads-report`）复制到项目的 `.agents/skills/`，或用户目录下的 `.agents/skills/`。保留 `SKILL.md` 和随附的子目录。已有同名技能时，先核对是否有尚未同步的改动。
3. 在浏览器登录对应的广告后台，确保有查询和下载报表的权限。写入 Excel 的脚本依赖 Python 和 `openpyxl`，可使用已包含该依赖的 Codex 工作区 Python。
4. 在 Codex 中说明要使用的技能和目标广告账户。可提供账户 ID 或后台直达链接。Bing、Meta 和 LinkedIn 省略日期时使用各自的默认范围，省略输出目录时将 Excel 保存到当前工作区。

Google Ads 使用 Codex 桌面端连接已授权的 Chrome 标签页，支持繁体中文和英文页面。下载后使用 Python 3.11+ 校验和归档，生成 Excel 时才需要 `openpyxl`。启用本地自动恢复时，需提供 Chrome 的实际下载目录。请求中请写明要导出的日期、报表类型和日期粒度。按天优先导出带日期列的报表，列表视图按最多 16 天分段。仅当对应报表无法应用日期维度时才逐日下载。

### 示例请求

- **Bing Ads**　用 `bing-ads-report` 导出账户 `<账户 ID>` 最近三个完整日的投放日报。
- **Meta Ads**　用 `facebook-ads-report` 导出账户 `<广告账户 ID>` 最近三个完整日的日报，包含发布平台拆分。
- **Google Ads 月汇总**　用 `google-ads-report` 导出客户 `<客户 ID>` 的 2026 年 11 月 `campaign`，按月汇总。
- **Google Ads 按天拆分**　用 `google-ads-report` 导出客户 `<客户 ID>` 的 2026 年 11 月 `campaign` 和 `keyword`，按天拆分并保留日期列。
- **Google Ads 单日下载**　用 `google-ads-report` 按账户时区只下载昨天的 `campaign` 和 `keyword`，仅交付 CSV，记录耗时。
- **LinkedIn Ads**　用 `linkedin-ad-report` 导出账户 `<账户 ID>` 在 2026-11-01 至 2026-11-30 的月度报表，包含广告明细和 Campaign 汇总。

遇到登录或验证时，在对应后台的浏览器标签页完成。网页导出受阻时，可提供在平台导出的原始报表文件，让 Codex 继续整理。导出字段、拆分和汇总规则见对应技能的 `SKILL.md` 及随附的参考文档。

## 更新与推送

在仓库中修改 `skills/<技能名>/`。如果先改了 Codex 已安装的技能，把更新后的文件同步回仓库对应目录，再提交和推送。下面以 Google Ads 为例。

```bash
git status --short
git diff -- skills/google-ads-report
git add -- skills/google-ads-report
git diff --cached
git commit -m "更新 Google Ads 报表技能"
git push
```

将报表、临时导出和登录信息保存在仓库目录外。在另一台电脑上获取更新时，先在克隆目录执行 `git pull --ff-only`，然后把更新后的技能目录同步到该设备的 Codex 安装目录。
