"""归档 Google Ads 原始 CSV，生成工作簿和下载状态。"""

import argparse
import csv
import hashlib
import json
import re
import sys
import unicodedata
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from shutil import copyfileobj
from tempfile import NamedTemporaryFile
from time import monotonic, sleep


REPORTS = {
    "campaign": ("Campaign Performance", "廣告活動成效", ("廣告活動", "廣告活動類型")),
    "ad_group": ("Ad Group Performance", "廣告群組成效", ("廣告活動", "廣告群組")),
    "creative": ("Creative Performance", "廣告成效", ("廣告活動", "廣告類型")),
    "keyword": ("Keyword Performance", "搜尋關鍵字", ("搜尋關鍵字", "搜尋關鍵字比對類型")),
    "audience": ("Audience Segments", "目標對象", ("目標對象區隔", "指定目標設定")),
    "age": ("Age Performance", "年齡層報表", ("年齡層",)),
    "gender": ("Gender Performance", "性別報表", ("性別",)),
    "geo_target": ("Geographic Targets", "地區報表", ("地區",)),
    "device": ("Device Performance", "裝置報表", ("裝置",)),
    "placement": ("Placement Performance", "內容比對刊登位置報表", ("刊登位置",)),
}
METRICS = "曝光 點擊 互動 費用 轉換 轉換次數 轉換價值 平均單次點擊出價 平均千次曝光出價 平均費用 單次轉換費用 瀏覽後轉換".split()
RATES = {"轉換率", "點閱率", "互動率", "曝光 (絕對頂端) 百分比", "曝光 (頂端) 百分比"}
TOTAL_LABELS = {"總計：帳戶", "總計: 帳戶", "Total: Account"}
ENGLISH = {
    "campaign": (("Campaign performance",), (("Campaign",), ("Campaign type",))),
    "ad_group": (("Ad group performance",), (("Campaign",), ("Ad group",))),
    "creative": (("Ads performance", "Ad performance"), (("Campaign",), ("Ad type",))),
    "keyword": (("Search keyword", "Search keywords"),
                (("Keyword", "Search keyword"), ("Match type", "Keyword match type", "Search keyword match type"))),
    "audience": (("Audiences", "Audience segments"), (("Audience segment",), ("Targeting setting", "Targeting settings"))),
    "age": (("Age report",), (("Age", "Age range"),)),
    "gender": (("Gender report",), (("Gender",),)),
    "geo_target": (("Location report", "Locations report", "Targeted locations report"), (("Location", "Targeted location"),)),
    "device": (("Device report", "Devices report"), (("Device",),)),
    "placement": (("Automatic placements report", "Content matching placement report", "Content match placement report", "Where ads showed report"),
                  (("Placement", "Where ads showed"),)),
}
ENGLISH_METRICS = {
    "Impr.": "曝光", "Impressions": "曝光", "Clicks": "點擊", "Interactions": "互動",
    "Cost": "費用", "Conversions": "轉換", "Conv. value": "轉換價值", "Avg. CPC": "平均單次點擊出價",
    "Avg. CPM": "平均千次曝光出價", "Avg. cost": "平均費用", "Cost / conv.": "單次轉換費用",
    "View-through conv.": "瀏覽後轉換", "Conv. rate": "轉換率", "CTR": "點閱率",
    "Interaction rate": "互動率", "Impr. (Abs. Top) %": "曝光 (絕對頂端) 百分比",
    "Impr. (Top) %": "曝光 (頂端) 百分比",
}
for labels in (
    ("Conv. value / cost", "Conv. value/cost", "轉換價值/費用", "每次費用的轉換價值"),
    ("TrueView views", "Views", "Video views", "TrueView 觀看次數", "觀看次數", "影片觀看次數"),
    ("Avg. CPV", "Average CPV", "平均單次觀看費用", "平均單次觀看出價"),
):
    METRICS.extend(labels)
RATES.update(("TrueView view rate", "View rate", "TrueView 觀看率", "觀看率", "影片觀看率"))
for percent in (25, 50, 75, 100):
    RATES.update((f"Video played to {percent}%", f"影片播放至 {percent}%", f"影片播放到 {percent}%"))
MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")


DAY_FIELDS = {"day", "date", "日期", "天", "日"}


def report_key(entry):
    return entry["id"], entry.get("start"), entry.get("end"), entry.get("daySegment", False)


def field_key(name):
    return re.sub(r"[\s.]", "", unicodedata.normalize("NFKC", name).casefold())


def column_coverage(fields, entry):
    requested = entry.get("requestedColumns")
    if not requested:
        return {}
    headers = {field_key(name): name for name in fields}
    exported, missing = {}, []
    for aliases in requested:
        actual = next((headers[field_key(name)] for name in aliases if field_key(name) in headers), None)
        if actual:
            exported[aliases[0]] = actual
        else:
            missing.append(aliases[0])
    return {"exportedColumns": exported, "missingColumns": missing}


def verify_campaign_scope(fields, rows, manifest):
    name = (manifest.get("campaignFilters") or {}).get("name")
    if not name:
        return
    headers = [field_key(field) for field in fields]
    campaign_fields = {field_key(field) for field in ("Campaign", "Campaign name", "廣告活動", "廣告活動名稱")}
    found = [index for index, field in enumerate(headers) if field in campaign_fields]
    if not found:
        return
    value = name["value"].strip().casefold()
    for row in rows:
        if any(cell == "Total" or cell.startswith(("總計：", "總計:", "Total:")) for cell in row):
            continue
        campaign = row[found[0]].strip().casefold()
        if (name["match"] == "equals" and campaign != value or
                name["match"] == "contains" and value not in campaign):
            raise ValueError("CSV 出现不符合名称筛选条件的广告系列")


def dates_between(start, end):
    return (start + timedelta(days=i) for i in range((end - start).days + 1))


def part_dates(entry, start, end, daily):
    if not daily:
        if "start" in entry or "end" in entry:
            raise ValueError("区间汇总清单不能包含按天切片")
        return start, end
    raw_start, raw_end = entry["start"], entry["end"]
    first, last = date.fromisoformat(raw_start), date.fromisoformat(raw_end)
    segmented = entry.get("daySegment")
    if (first.isoformat() != raw_start or last.isoformat() != raw_end or
            not start <= first <= last <= end or not isinstance(segmented, bool) or
            segmented != (first != last)):
        raise ValueError("按天切片范围或日期列要求无效")
    return first, last


def parse_manifest(path):
    manifest = json.load(sys.stdin) if path == Path("-") else json.loads(path.read_text(encoding="utf-8-sig"))
    customer = manifest["customerId"]
    if not re.fullmatch(r"\d{3}-\d{3}-\d{4}", customer):
        raise ValueError("Customer ID 格式错误")
    raw_start, raw_end = manifest["start"], manifest["end"]
    start, end = date.fromisoformat(raw_start), date.fromisoformat(raw_end)
    if start.isoformat() != raw_start or end.isoformat() != raw_end or start > end:
        raise ValueError("请求日期错误")
    entries = manifest["reports"]
    granularity = manifest.get("granularity", "range")
    if granularity not in {"range", "month", "day"}:
        raise ValueError("未知日期粒度")
    daily = granularity == "day"
    ids = [item["id"] for item in entries]
    keys = [report_key(item) for item in entries] if daily else ids
    if not ids or len(keys) != len(set(keys)) or any(item not in REPORTS for item in ids):
        raise ValueError("请求的报表标识或切片为空、未知或重复")
    for entry in entries:
        part_dates(entry, start, end, daily)
    targets = manifest.get("reportIds")
    if targets is not None and (not isinstance(targets, list) or not set(ids) <= set(targets) or
            len(targets) != len(set(targets)) or not set(targets) <= REPORTS.keys()):
        raise ValueError("报表清单包含未知或重复的标识")
    return manifest, start, end


def parse_range(label):
    zh = re.fullmatch(
        r"(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日"
        r"(?:\s*[-–—至到]\s*(?:(\d{4})年\s*)?(?:(\d{1,2})月\s*)?(\d{1,2})日)?", label,
    )
    if zh:
        year, month, day, last_year, last_month, last_day = zh.groups()
        return (
            date(int(year), int(month), int(day)),
            date(int(last_year or year), int(last_month or month), int(last_day or day)),
        )
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", label):
        day = date.fromisoformat(label)
        return day, day
    single = re.fullmatch(
        r"(?:[A-Za-z]+,\s*)?(?:([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})|"
        r"(\d{1,2})\s+([A-Za-z]+)\.?\s+(\d{4}))", label,
    )
    if single:
        month, day, year, day_first, month_second, year_second = single.groups()
        result = date(int(year or year_second), MONTHS.index((month or month_second)[:3].title()) + 1,
                      int(day or day_first))
        return result, result
    en = re.fullmatch(
        r"([A-Za-z]+)\.? (\d{1,2})(?:,? (\d{4}))?\s*[-–—]\s*"
        r"(?:([A-Za-z]+)\.? )?(\d{1,2})(?:,? (\d{4}))?", label,
    )
    if en:
        first_month, first_day, first_year, last_month, last_day, last_year = en.groups()
    else:
        day_first = re.fullmatch(
            r"(\d{1,2})(?: ([A-Za-z]+)\.?)?(?: (\d{4}))?\s*[-–—]\s*"
            r"(\d{1,2}) ([A-Za-z]+)\.?(?: (\d{4}))?", label,
        )
        if not day_first:
            return ()
        first_day, first_month, first_year, last_day, last_month, last_year = day_first.groups()
    return (
        date(int(first_year or last_year or 0), MONTHS.index((first_month or last_month)[:3]) + 1, int(first_day)),
        date(int(last_year or first_year or 0), MONTHS.index((last_month or first_month)[:3]) + 1, int(last_day)),
    )


def read_report(path, report_id, start, end):
    _, expected_title, required_columns = REPORTS[report_id]
    with path.open("rb") as probe:
        excel_csv = probe.read(2) in {b"\xff\xfe", b"\xfe\xff"}
    # Google Ads 的 Excel CSV 采用带 BOM 的 UTF-16 和制表符，仍按原字节归档。
    with path.open(encoding="utf-16" if excel_csv else "utf-8-sig", newline="") as source:
        reader = csv.reader(source, delimiter="\t" if excel_csv else ",")
        title, span, fields = (next(reader, []) for _ in range(3))
        # 英文日期含逗号，兼容导出器未引用整行日期的情况。
        if parse_range(",".join(span).strip()) != (start, end):
            raise ValueError("CSV 缺少可核对的日期，或日期不符")
        en_titles, en_columns = ENGLISH[report_id]
        valid_zh = title == [expected_title] and all(column in fields for column in required_columns)
        normalized_fields = {column.casefold() for column in fields}
        valid_en = len(title) == 1 and title[0].casefold() in {name.casefold() for name in en_titles}
        valid_en = valid_en and all(any(column.casefold() in normalized_fields for column in alternatives) for alternatives in en_columns)
        if not (valid_zh or valid_en):
            raise ValueError("CSV 报表名称或必要维度不符")
        if len(set(fields)) != len(fields):
            raise ValueError("CSV 表头有重复列")
        rows = [row for row in reader if any(row)]
    if any(len(row) != len(fields) for row in rows):
        raise ValueError("CSV 中存在宽度异常的记录")
    return fields, rows


def convert_metric(header, value):
    header = ENGLISH_METRICS.get(header, header)
    if not value.strip() or value in {"—", "--"}:
        return None
    cleaned = value.replace(",", "")
    if header in RATES and re.fullmatch(r"-?\d+(\.\d+)?%", cleaned):
        return Decimal(cleaned[:-1]) / 100
    if header in METRICS and re.fullmatch(r"-?\d+(\.\d+)?", cleaned):
        return Decimal(cleaned)
    return value


def write_values(sheet, row_number, values, headers=None):
    for index, value in enumerate(values):
        cell = sheet.cell(row_number, index + 1, value)
        # 搜索词、广告名称等来自网页导出，保留为普通文本，避免被 Excel 当作公式执行。
        if isinstance(cell.value, str):
            cell.data_type = "s"
        elif headers and ENGLISH_METRICS.get(headers[index], headers[index]) in RATES and cell.value is not None:
            cell.number_format = "0.00%"


def append_values(sheet, values):
    row_number = sheet.max_row + 1 if sheet["A1"].value is not None else 1
    write_values(sheet, row_number, values)


def style_sheet(sheet, header_row, columns):
    from openpyxl.styles import Font, PatternFill
    from openpyxl.utils import get_column_letter
    sheet.freeze_panes = f"A{header_row + 1}"
    sheet.auto_filter.ref = f"A{header_row}:{get_column_letter(len(columns))}{sheet.max_row}"
    for cell in sheet[header_row]:
        cell.fill = PatternFill("solid", fgColor="233B50")
        cell.font = Font(bold=True, color="FFFFFF")
    for index, title in enumerate(columns, start=1):
        minimum = 26 if index == 1 else 14
        width = 52 if title in {"說明", "说明", "来源", "原始报表"} else max(minimum, len(title) * 2 + 4)
        sheet.column_dimensions[get_column_letter(index)].width = min(width, 52)


def archive(source, target):
    if not source.is_absolute() or source.suffix.lower() != ".csv" or not source.is_file():
        raise ValueError("Chrome 下载文件路径不可读，或文件不是 CSV")
    with source.open("rb") as reader, target.open("xb") as writer:
        copyfileobj(reader, writer)
    with source.open("rb") as reader, target.open("rb") as copied:
        digest = hashlib.file_digest(copied, "sha256").hexdigest()
        if digest != hashlib.file_digest(reader, "sha256").hexdigest():
            raise ValueError("原始 CSV 与归档副本不一致")
    return digest


def scope(manifest):
    result = {key: manifest.get(key, "") for key in ("customerId", "start", "end", "accountTimezone", "currency")}
    result.update((key, manifest[key]) for key in ("granularity", "reportIds", "selection", "campaignFilters") if key in manifest)
    return result


def same_request(first, second):
    return (all(first[key] == second[key] for key in ("customerId", "start", "end")) and
            first.get("selection") == second.get("selection") and
            (first.get("granularity") == "day") == (second.get("granularity") == "day") and
            (not first.get("reportIds") or not second.get("reportIds") or
             set(first["reportIds"]) == set(second["reportIds"])))


def atomic_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(mode="w", encoding="utf-8", newline="\n", dir=path.parent, delete=False) as temp:
        json.dump(value, temp, ensure_ascii=False, indent=2)
        temp.write("\n")
        temporary_path = Path(temp.name)
    try:
        temporary_path.replace(path)
    finally:
        temporary_path.unlink(missing_ok=True)


def merge_checkpoint(path, manifest, start, end):
    entries = {}
    daily = manifest.get("granularity") == "day"
    output_scope = scope(manifest)
    if path.exists():
        previous, _, _ = parse_manifest(path)
        if not same_request(previous, manifest):
            raise ValueError("续跑清单属于另一账户或日期")
        output_scope = {**scope(previous), **output_scope}
        entries.update((report_key(entry), entry) for entry in previous["reports"])
    entries.update((report_key(entry), entry) for entry in manifest["reports"])
    for key, entry in entries.items():
        if entry["status"] != "downloaded":
            continue
        try:
            source = Path(entry["path"])
            if not source.is_absolute() or source.suffix.lower() != ".csv":
                raise ValueError("下载路径无效")
            if datetime.fromisoformat(entry["extractedAt"]).utcoffset() is None:
                raise ValueError("下载时间缺少时区")
            # 文件被替换、移走或清理后，恢复时必须重新验证。
            with source.open("rb") as file:
                digest = hashlib.file_digest(file, "sha256").hexdigest()
            if digest != entry.get("sha256"):
                validate_part(source, entry, start, end, daily)
            entries[key] = {**entry, "sha256": digest}
        except (OSError, ValueError, KeyError, csv.Error) as error:
            entries[key] = {
                **entry, "status": "unavailable", "step": "续跑核验", "reason": str(error),
            }
    order = {name: index for index, name in enumerate(REPORTS)}
    result = {**output_scope, "reports": sorted(entries.values(), key=lambda item: (order[item["id"]], *report_key(item)[1:]))}
    atomic_json(path, result)
    return result


def recover_download(manifest, report_id, directory, start, end, *, wait_for_idle=False):
    candidates = [item for item in manifest["reports"] if item["id"] == report_id and item["status"] == "download_pending"]
    if len(candidates) != 1:
        raise ValueError("指定报表必须有且只有一份待确认切片")
    entry = candidates[0]
    daily = manifest.get("granularity") == "day"
    since = datetime.fromisoformat(entry["requestedAt"])
    if since.utcoffset() is None:
        raise ValueError("下载请求时间缺少时区")
    names = (REPORTS[report_id][1], *ENGLISH[report_id][0])
    pattern = re.compile(r"(?:" + "|".join(map(re.escape, names)) + r")(?: \(\d+\))?\.csv", re.I)
    matches = []
    for candidate in directory.glob("*.csv"):
        if not pattern.fullmatch(candidate.name):
            continue
        try:
            info = candidate.stat()
            modified = datetime.fromtimestamp(info.st_mtime, timezone.utc)
            if modified < since:
                continue
            fields, rows = validate_part(candidate, entry, start, end, daily)
            verify_campaign_scope(fields, rows, manifest)
            current = candidate.stat()
            if (current.st_size, current.st_mtime_ns) != (info.st_size, info.st_mtime_ns):
                continue
        except (OSError, ValueError, csv.Error):
            continue
        match = {
            "id": report_id, "status": "downloaded", "path": str(candidate.resolve()),
            "extractedAt": modified.isoformat(), "language": entry.get("language"),
        }
        match.update((key, entry[key]) for key in ("selection", "requestedColumns") if key in entry)
        if daily:
            match.update((key, entry[key]) for key in ("start", "end", "daySegment"))
        matches.append(match)
    # 自动恢复时，等待暂存文件消失，避免另一个候选仍在下载。
    active = any(directory.glob("*.crdownload")) if wait_for_idle or len(matches) != 1 else False
    if len(matches) == 1 and not active:
        return matches[0]
    # 有尚未落地的 Chrome 下载或多个符合条件的 CSV 时，保持待确认状态。
    if active or matches:
        return {**entry, "reason": "Chrome 下载尚未结束，或发现多个符合条件的候选文件"}
    return {**entry, "status": "unavailable", "step": "确认未落地", "reason": "未发现符合条件的 CSV，可重试"}


def validate_part(path, entry, start, end, daily):
    first, last = part_dates(entry, start, end, daily)
    fields, rows = read_report(path, entry["id"], first, last)
    if not daily:
        return fields, rows
    date_columns = [index for index, name in enumerate(fields) if name.strip().casefold() in DAY_FIELDS]
    if len(date_columns) > 1 or entry["daySegment"] and not date_columns:
        raise ValueError("日拆分报表必须有唯一的日期列")
    date_index = next(iter(date_columns), None)
    indices = [index for index in range(len(fields)) if index != date_index]
    normalized = []
    for row in rows:
        # 独立的平台总计保留在原件，日明细不能混入跨天或跨维度的汇总行。
        dimensions = (row[index] for index in indices[:2])
        if any(value == "Total" or value.startswith(("總計：", "總計:", "Total:")) for value in dimensions):
            continue
        if date_index is None:
            day = first
        else:
            span = parse_range(row[date_index].strip())
            if not span or span[0] != span[1] or not first <= span[0] <= last:
                raise ValueError("日明细含缺失或超出切片范围的日期")
            day = span[0]
        normalized.append([day.isoformat(), *(row[index] for index in indices)])
    return ["Day", *(fields[index] for index in indices)], normalized


def write_report(workbook, name, fields, rows, metadata):
    sheet = workbook.create_sheet(name)
    for line in metadata:
        append_values(sheet, line)
    append_values(sheet, fields)
    for row_number, row in enumerate(rows, start=len(metadata) + 2):
        write_values(sheet, row_number, [convert_metric(key, value) for key, value in zip(fields, row)], fields)
    style_sheet(sheet, len(metadata) + 1, fields)


def write_reconciliation(qa, campaign_sums, account_totals):
    if not campaign_sums or not account_totals:
        append_values(qa, ["Campaign 对账", "Unavailable", "缺少活动汇总或独立的平台账户总计"])
        return
    # 同一指标若在不同报表的原生账户总计中不同，保留来源，避免挑选单个值作为真值。
    for source, totals in account_totals.items():
        for key, total in totals.items():
            if key in campaign_sums:
                detail = campaign_sums[key]
                append_values(qa, ["Campaign 对账", "一致" if detail == total else "差异",
                                   f"{key}，Campaign {detail}，{source} 账户总计 {total}，差 {detail - total}"])


def build(manifest, start, end, output, csv_only=False):
    output.mkdir(parents=True, exist_ok=False)
    raw = output / "raw"
    raw.mkdir()
    if not csv_only:
        from openpyxl import Workbook, load_workbook

        workbook = Workbook()
        qa = workbook.active
        qa.title = "Data QA"
        append_values(qa, ["范围", "状态", "说明"])
    receipts, campaign_sums, account_totals = [], {}, {}
    for info in manifest["reports"]:
        report_id = info["id"]
        name = REPORTS[report_id][0]
        receipt = {"id": report_id, "status": info["status"]}
        if info["status"] == "downloaded":
            target = raw / f"{report_id}.csv"
            try:
                timestamp = datetime.fromisoformat(info["extractedAt"])
                if timestamp.utcoffset() is None:
                    raise ValueError("提取时间缺少时区")
                path = Path(info["path"])
                fields, rows = read_report(path, report_id, start, end)
                verify_campaign_scope(fields, rows, manifest)
                receipt["sha256"] = archive(path, target)
                receipt["original"] = path.name
                receipt["raw"] = target.relative_to(output).as_posix()
                receipt.update(column_coverage(fields, info))
                crosscheck = {}
                detail_rows = [row for row in rows if not any(
                    value == "Total" or value.startswith(("總計：", "Total:")) for value in row[:2]
                )]
                currency_index = next((fields.index(label) for label in ("貨幣代碼", "Currency code") if label in fields), None)
                currencies = Counter(row[currency_index] for row in detail_rows) if currency_index is not None else Counter()
                currency = ", ".join(sorted(code for code in currencies if code)) or manifest.get("currency") or "未核实"
                if manifest.get("currency") and any(code and code != manifest["currency"] for code in currencies):
                    raise ValueError("CSV 中出现与已核对账户币种不符的金额")
                if len(set(currencies) - {""}) > 1:
                    raise ValueError("同报表出现多币种，须先核实")
                if not csv_only:
                    write_report(workbook, name, fields, rows, [
                        ["Customer ID",manifest["customerId"]], ["日期",f"{start} 至 {end}"],
                        ["币种",currency], ["账户时区",manifest.get("accountTimezone") or "未核实"],
                        ["提取时间",timestamp.isoformat()], ["原始报表",receipt["raw"]],
                    ])
                for index, key in enumerate(fields):
                    metric = ENGLISH_METRICS.get(key, key)
                    if csv_only or manifest.get("campaignFilters") or metric not in {"曝光", "點擊", "費用", "轉換", "轉換次數"}:
                        continue
                    metric = "轉換" if metric == "轉換次數" else metric
                    if report_id == "campaign" and detail_rows:
                        amounts = [convert_metric(key,row[index]) for row in detail_rows]
                        if all(isinstance(value,Decimal) for value in amounts):
                            campaign_sums[metric] = sum(amounts,Decimal(0))
                    totals = [convert_metric(key,row[index]) for row in rows if set(row[:2]) & TOTAL_LABELS]
                    if len(totals) == 1 and isinstance(totals[0], Decimal):
                        crosscheck[metric] = totals[0]
                if crosscheck and report_id != "campaign":
                    account_totals[name] = crosscheck
                receipt.update(status="verified",rowCount=len(detail_rows),currency=currency)
            except (OSError, ValueError, KeyError, csv.Error) as error:
                receipt.update(status="unavailable",step="归档和验证",reason=str(error))
        elif info["status"] in {"unavailable", "download_pending"}:
            receipt.update(step=info.get("step","浏览器"),reason=info.get("reason","未取得文件"))
        else:
            receipt.update(status="unavailable",step="读取状态",reason="浏览器返回状态无效")
        receipts.append(receipt)
        message = f"{receipt['rowCount']:,} 行，{receipt['raw']}" if receipt["status"] == "verified" else f"{receipt['step']}。{receipt['reason']}"
        if not csv_only:
            append_values(qa, [name,receipt["status"],message])
    result = {**scope(manifest), "reports": receipts}
    result_path = output / "download-status.json"
    with result_path.open("x",encoding="utf-8",newline="\n") as file:
        json.dump(result,file,ensure_ascii=False,indent=2)
    if not csv_only:
        write_reconciliation(qa,campaign_sums,account_totals)
        style_sheet(qa,1,["范围","状态","说明"])
        workbook_file = output / "google-ads-performance.xlsx"
        workbook.save(workbook_file)
        saved = load_workbook(workbook_file,read_only=True)
        try:
            assert saved.sheetnames == workbook.sheetnames
        finally:
            saved.close()
    print(result_path)


def build_daily(manifest, start, end, output, csv_only=False):
    output.mkdir(parents=True, exist_ok=False)
    raw, daily = output / "raw", output / "daily"
    raw.mkdir()
    daily.mkdir()
    if not csv_only:
        from openpyxl import Workbook
        workbook = Workbook()
        qa = workbook.active
        qa.title = "Data QA"
        append_values(qa, ["报表", "状态", "缺少的日期", "Excel"])

    expected = set(dates_between(start, end))
    receipts = []
    targets = manifest.get("reportIds") or dict.fromkeys(entry["id"] for entry in manifest["reports"])
    for report_id in targets:
        parts = sorted((entry for entry in manifest["reports"] if entry["id"] == report_id), key=report_key)
        covered, rows, columns, checks = set(), [], {}, []
        for entry in parts:
            first, last = part_dates(entry, start, end, True)
            check = {key: entry[key] for key in ("start", "end", "daySegment", "status")}
            if entry.get("reason"):
                check["reason"] = entry["reason"]
            if entry["status"] == "downloaded":
                try:
                    days = set(dates_between(first,last))
                    if days & covered:
                        raise ValueError("已核验切片的日期有重叠")
                    source = Path(entry["path"])
                    if datetime.fromisoformat(entry["extractedAt"]).utcoffset() is None:
                        raise ValueError("提取时间缺少时区")
                    fields, detail = validate_part(source,entry,start,end,True)
                    verify_campaign_scope(fields, detail, manifest)
                    target = raw / f"{report_id}_{first}_{last}.csv"
                    digest = archive(source,target)
                    columns.update(dict.fromkeys(fields))
                    rows.extend(dict(zip(fields,row)) for row in detail)
                    covered.update(days)
                    check.update(status="verified",sha256=digest,raw=target.relative_to(output).as_posix())
                    check.update(column_coverage(fields, entry))
                except (OSError, ValueError, KeyError, csv.Error) as error:
                    check.update(status="unavailable",reason=str(error))
            checks.append(check)
        missing = sorted(day.isoformat() for day in expected - covered)
        status = "verified" if not missing else "partial" if covered else "unavailable"
        result = dict(id=report_id,status=status,missingDays=missing,rowCount=len(rows),parts=checks)
        excel = "未生成"
        if covered:
            target = daily / f"{report_id}.csv"
            with target.open("x",encoding="utf-8-sig",newline="") as file:
                writer = csv.DictWriter(file,fieldnames=list(columns),lineterminator="\n")
                writer.writeheader()
                writer.writerows(rows)
            result["daily"] = target.relative_to(output).as_posix()
            if not csv_only and len(rows) <= 1048573:
                write_report(workbook,REPORTS[report_id][0],list(columns),
                             ([row.get(column,"") for column in columns] for row in rows),
                             [["Customer ID",manifest["customerId"]],["日期",f"{start} 至 {end}"]])
                excel = "已生成"
            elif not csv_only:
                excel = "超出单个 Excel 工作表行数，使用 CSV"
        if not csv_only:
            append_values(qa,[report_id,status,", ".join(missing),excel])
        receipts.append(result)
    result_path = output / "download-status.json"
    atomic_json(result_path,{**scope(manifest),"reports":receipts})
    if not csv_only:
        style_sheet(qa,1,["报表","状态","缺少的日期","Excel"])
        workbook.save(output / "google-ads-performance.xlsx")
    print(result_path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest",type=Path)
    parser.add_argument("output",type=Path,nargs="?",help="本次运行的新目录")
    parser.add_argument("--csv-only",action="store_true",help="只归档原始 CSV 并输出核验清单")
    parser.add_argument("--checkpoint",type=Path,help="合并并核验可续跑的下载清单")
    parser.add_argument("--recover",choices=REPORTS,help="从 Chrome 下载目录核对待确认报表")
    parser.add_argument("--downloads",type=Path,help="Chrome 当前使用的下载目录")
    parser.add_argument("--watch-download",type=float,metavar="SECONDS",help="等待唯一的本地 CSV，输出校验结果 JSON")
    args = parser.parse_args()
    manifest,start,end = parse_manifest(args.manifest)
    if args.watch_download is not None:
        if (not args.recover or not args.downloads or not args.downloads.is_dir() or
                args.checkpoint or args.output or not 0 <= args.watch_download <= 120):
            parser.error("--watch-download 需要 --recover、有效的 --downloads 和 0–120 秒等待时间")
        deadline = monotonic() + args.watch_download
        while True:
            result = recover_download(manifest, args.recover, args.downloads, start, end, wait_for_idle=True)
            remaining = deadline - monotonic()
            if result["status"] == "downloaded" or remaining <= 0:
                print(json.dumps(result))
                break
            sleep(min(0.5, remaining))
        sys.exit(0)
    if args.recover:
        if not args.downloads or not args.downloads.is_dir() or not args.checkpoint:
            parser.error("--recover 需要 --checkpoint 和有效的 --downloads 目录")
        recovered = recover_download(manifest, args.recover, args.downloads, start, end)
        manifest = {**scope(manifest), "reports": [recovered]}
    if args.checkpoint:
        manifest = merge_checkpoint(args.checkpoint, manifest, start, end)
        if not args.output:
            print(json.dumps({
                "reusable": [entry["id"] for entry in manifest["reports"] if entry["status"] == "downloaded"],
                "pending": [entry["id"] for entry in manifest["reports"] if entry["status"] == "download_pending"],
            }, ensure_ascii=False))
    if args.output:
        builder = build_daily if manifest.get("granularity") == "day" else build
        builder(manifest, start, end, args.output, csv_only=args.csv_only)
    elif not args.checkpoint:
        parser.error("请指定输出目录或 --checkpoint")
