---
name: linkedin-ad-report
description: 从 LinkedIn Campaign Manager 下载指定广告账户的成效报表，默认按天导出过去三个完整日的数据，并整理为包含广告明细和 Campaign 汇总的 Excel。适用于 LinkedIn 广告投放报表、日报和自定义字段导出。
---

# LinkedIn 广告报表

## 确认下载范围

- 从本次请求提取广告账户、绝对日期或相对范围、时间粒度、输出字段和筛选范围。已明确的信息直接使用。缺少信息时，一次询问账户和需要覆盖默认值的设置，例如“这次下载哪个广告账户？时间范围、粒度或列名有特殊要求吗？默认过去三个完整日、Daily、两张标准表。”
- 用户给出直达某个账户的链接时，在页面核对账户名称或 ID。给出账户列表或 Business Manager 入口时，用用户指定的账户名或 ID 选择。账户同名时用 ID 消除歧义。通用入口为 [LinkedIn Campaign Manager](https://www.linkedin.com/campaignmanager/)。选中并核对指定账户后，进入 Advertise → Export。
- 按 Campaign Manager 报表日期口径，以昨天为截止日、往前共三个日历日，两端包含。日期、粒度、列名和筛选条件支持覆盖。使用用户指定的输出路径，默认当前工作区。

## 下载 CSV

1. 通过浏览器下载报表时，优先使用现有的 Campaign Manager 标签页，也可以在当前浏览器窗口打开新标签页。能在后台操作时优先在后台完成。需要切换前台窗口或接管鼠标、键盘时，先征得用户同意。遇到登录或验证时，请用户在当前报表标签页完成。浏览器无法完成导出时，可使用已授权的连接器，或请用户提供导出的 CSV。只读取报表和下载数据。
2. 在账户内打开 Advertise，核对所选账户、绝对日期范围和 Campaign/广告筛选。默认覆盖全账户在该期间的 Campaign，检查状态或选择过滤器是否漏掉历史投放。点击右上角 Export。账户列表页的 Export 没有时间拆分设置。
3. 广告明细选择 Ad performance。能在同一次导出覆盖所需列时选择合适的 Column view，否则用 All columns。时间拆分默认选 Daily。Campaign 汇总优先使用 Campaign 层级可用的成效报表，检查导出的实际粒度。界面使用 Campaign、Ad set 时，检查层级和 CSV 的 ID、名称，确认哪个字段对应用户说的 Campaign。
4. 读取真实 CSV，检查时间、行粒度、指标、币种和字段是否符合要求。参考 [字段与汇总口径](references/schema.md) 完成两张表。若某项数据在当前报表粒度中缺失，检查已授权且支持同一粒度的报表来源，按可核实的键匹配。Professional Demographics 无时间拆分选项，按单天查到的汇总也须核实是否包含所需广告/Campaign、地理和各项指标，再决定能否使用。无法获取可用 CSV 时，说明具体原因并请用户提供从对应界面导出的文件。

[LinkedIn 官方导出步骤](https://www.linkedin.com/help/lms/answer/a441785/export-reports-in-campaign-manager)

## 交付 Excel

- 默认一个 `.xlsx`，分别使用 `Ad Detail` 和 `Campaign Summary`，文件名包含账户 ID 和起止日期。用户可指定工作表和列名。日期粒度改为月度或全期间时，按实际覆盖日期标识周期。未指定自定义表头时，分别用 Month 或 Period 代替 Day。
- `Campaign Summary` 和 `Ad Detail` 缺少实际国家拆分时，均按 [Campaign 命名市场规则](references/schema.md#按-campaign-名称补充市场) 用 Excel 公式识别 Campaign 名称任意位置的独立国家代码段，并在交付时说明这些值来自 Campaign 命名。
- 如需重复生成同一格式，可用 `scripts/write_workbook.py <整理后的 JSON> <输出.xlsx>`。输入是按工作表顺序排列的数组，每个元素包含 `name`、`columns` 和 `rows`，行使用与列一一对齐的数组。日期写成 ISO 日期，数值写成 JSON 数字，CTR 按小数表示，缺失值写成 `null`。脚本使用 openpyxl，可用工作区捆绑 Python 或已有该依赖的 Python 执行。
- 在 Windows 的目标目录用普通文件方式创建报表，使文件继承该目录的访问权限。使用其他导出工具时也适用。产物若先写入临时目录，校验后复制字节到目标目录新建的文件。遇到“文件格式或文件扩展名无效”时，先检查最终文件是否继承了当前用户的读取权限，再判断是否需要重建。
- 交付前在后台检查最终 `.xlsx` 的 ZIP/XML 结构，用 Python 回读核对两张工作表的名称、表头、行数、日期范围和样本指标。不启动或操控桌面 Excel。源报表无数据时保留表头，并区分确实无数据与下载失败。
- 如果后台校验失败，或用户反馈 Excel 打开报错，用另一种方式从已核对的数据重新生成文件（例如用 XlsxWriter），并重复后台检查。交付时按实际完成的检查说明验证结果。
- 向用户提供已核对的最终文件链接、账户、日期范围和粒度，并指出缺失字段或实际达不到的行粒度。
