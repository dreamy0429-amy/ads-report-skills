"""Write verified Meta Ads report rows to an Excel workbook."""

import argparse
import json
import re
from datetime import date
from pathlib import Path
from uuid import uuid4

from openpyxl import Workbook, load_workbook


def write_workbook(sheets, output):
    if not sheets or output.suffix.lower() != ".xlsx":
        raise ValueError("Provide at least one worksheet and an .xlsx output path.")

    workbook = Workbook()
    workbook.remove(workbook.active)
    names = set()
    for sheet in sheets:
        name = sheet["name"]
        columns = sheet["columns"]
        rows = sheet["rows"]
        if not name or len(name) > 31 or name.casefold() in names:
            raise ValueError(f"Invalid or duplicate worksheet name: {name!r}")
        if not columns or len(columns) != len(set(columns)):
            raise ValueError(f"{name!r} needs unique column headers.")
        names.add(name.casefold())
        worksheet = workbook.create_sheet(name)
        worksheet.append(columns)
        for cell in worksheet[1]:
            cell.data_type = "s"
        vtr_columns = ("VTR", "Video plays at 100%", "Impressions")
        vtr_indexes = [columns.index(column) for column in vtr_columns] if all(
            column in columns for column in vtr_columns
        ) else None
        for row_number, row in enumerate(rows, start=2):
            if len(row) != len(columns):
                raise ValueError(f"Row {row_number} in {name!r} has the wrong column count.")
            if vtr_indexes is not None:
                vtr_index, completed_index, impressions_index = vtr_indexes
                completed = row[completed_index]
                impressions = row[impressions_index]
                row = list(row)
                row[vtr_index] = completed / impressions if completed is not None and impressions else None
            for index, (column, value) in enumerate(zip(columns, row), start=1):
                cell = worksheet.cell(row_number, index)
                if column == "Day" and isinstance(value, str):
                    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
                        raise ValueError(f"Invalid Day in {name!r} at row {row_number}: {value!r}")
                    cell.value = date.fromisoformat(value)
                    cell.number_format = "yyyy-mm-dd"
                else:
                    cell.value = value
                    if isinstance(value, str):
                        cell.data_type = "s"
                    if column in ("CTR", "VTR") and isinstance(value, (int, float)):
                        cell.number_format = "0.00%"
        worksheet.freeze_panes = "A2"
        worksheet.auto_filter.ref = worksheet.dimensions

    if output.exists():
        raise FileExistsError(output)
    temporary_path = output.with_name(f".{uuid4().hex}.xlsx")
    # 在交付目录用普通文件方式创建，确保 Excel 所在的 Windows 用户能继承目录的访问权限。
    temporary_file = temporary_path.open("xb")
    try:
        with temporary_file:
            workbook.save(temporary_file)
        verified = load_workbook(temporary_path, read_only=True)
        try:
            for sheet in sheets:
                worksheet = verified[sheet["name"]]
                if list(next(worksheet.values)) != sheet["columns"] or worksheet.max_row != len(sheet["rows"]) + 1:
                    raise ValueError(f"Saved worksheet verification failed: {sheet['name']!r}")
        finally:
            verified.close()
        temporary_path.rename(output)
    finally:
        temporary_path.unlink(missing_ok=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    with args.source.open(encoding="utf-8-sig") as source:
        write_workbook(json.load(source), args.output)
