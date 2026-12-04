# 广告报表技能

这四个 Codex 技能从广告后台下载投放成效数据，并整理成 Excel。默认按平台的报表日期口径，导出截至昨天的最近三个完整日，按天拆分。请求中可以指定账户、日期、筛选条件和输出目录。

## 功能

| 技能 | 平台 | 默认 Excel 工作表 | 数据口径 |
| --- | --- | --- | --- |
| [`bing-ads-report`](skills/bing-ads-report/SKILL.md) | Microsoft Advertising（Bing Ads） | Campaign Summary、Ad Group、Ad Detail，有搜索广告系列时加 Keyword | Campaign 汇总优先按用户实际所在国家拆分。 |
| [`facebook-ads-report`](skills/facebook-ads-report/SKILL.md) | Meta Ads Manager（Facebook、Instagram 等） | Campaign Summary、Ad Group、Ad Detail、Platform | Platform 按日期、广告组和发布平台拆分。VTR 为完整播放次数除以展示次数。 |
| [`google-ads-report`](skills/google-ads-report/SKILL.md) | Google Ads | Campaign Summary、Ad Group、Ad Detail，有搜索广告系列时加 Keyword | Campaign 汇总按用户实际所在国家或地区拆分。管理账户下需选定目标子账户。 |
| [`linkedin-ad-report`](skills/linkedin-ad-report/SKILL.md) | LinkedIn Campaign Manager | Ad Detail、Campaign Summary | 可指定日、月或全期间粒度。实际国家拆分缺失时，可从 Campaign 名称识别市场代码，并在交付中注明来源。 |

## 安装和使用

1. 用有仓库访问权限的 GitHub 账号克隆仓库。

   ```bash
   git clone https://github.com/dreamy0429-amy/ads-report-skills.git
   ```

2. 把所需技能的完整目录（例如 `skills/google-ads-report`）复制到 Codex 的个人技能目录。本工作区的 Windows 安装位置为 `%USERPROFILE%\.codex\skills`。保留目录中的 `SKILL.md`、`references/` 和 `scripts/`。已有同名技能时，先核对是否有尚未同步的改动。
3. 在浏览器登录对应的广告后台，确保有查询和下载报表的权限。写入 Excel 的脚本依赖 Python 和 `openpyxl`，可使用已包含该依赖的 Codex 工作区 Python。
4. 在 Codex 中说明要使用的技能和目标广告账户。可提供账户 ID 或后台直达链接。省略日期时使用默认范围，省略输出目录时将 Excel 保存到当前工作区。

### 示例请求

- **Bing Ads**　用 `bing-ads-report` 导出账户 `<账户 ID>` 最近三个完整日的投放日报。
- **Meta Ads**　用 `facebook-ads-report` 导出账户 `<广告账户 ID>` 最近三个完整日的日报，包含发布平台拆分。
- **Google Ads**　用 `google-ads-report` 导出客户 `<客户 ID>` 在 2026-11-01 至 2026-11-07 的日报，Campaign Summary 按用户实际位置拆分。
- **LinkedIn Ads**　用 `linkedin-ad-report` 导出账户 `<账户 ID>` 在 2026-11-01 至 2026-11-30 的月度报表，包含广告明细和 Campaign 汇总。

遇到登录或验证时，在对应后台的浏览器标签页完成。网页导出受阻时，可提供在平台导出的原始报表文件，让 Codex 继续整理。各技能的 `references/` 记录了导出字段、拆分和汇总规则。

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
