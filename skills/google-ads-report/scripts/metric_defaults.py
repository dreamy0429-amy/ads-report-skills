"""读取或追加当前用户在指定客户端保存的 Google Ads 指标列。"""

import argparse
import json
import os
import sqlite3
from contextlib import closing
from pathlib import Path


REPORTS = ("campaign", "ad_group", "creative", "keyword", "audience",
           "age", "gender", "geo_target", "device", "placement")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("platform", choices=("workbuddy", "codex"))
    parser.add_argument("--add", choices=REPORTS)
    parser.add_argument("names", nargs="*")
    args = parser.parse_intermixed_args()
    if bool(args.add) != bool(args.names) or any(not name.strip() for name in args.names):
        parser.error("追加时须同时提供报表标识和非空列名")
    root = Path(os.environ.get("LOCALAPPDATA") or Path.home())
    storage = root / ("WorkBuddy-Google-Ads" if args.platform == "workbuddy" else "Codex-Google-Ads")
    path = storage / "metric-defaults.sqlite3"
    if not args.add and not path.is_file():
        print("{}")
        return
    storage.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS columns (report TEXT, name TEXT, UNIQUE(report, name))")
        if args.add:
            db.executemany("INSERT OR IGNORE INTO columns VALUES (?, ?)",
                           ((args.add, name.strip()) for name in args.names))
        defaults = {}
        for report, name in db.execute("SELECT report, name FROM columns ORDER BY rowid"):
            defaults.setdefault(report, []).append(name)
    print(json.dumps(defaults, ensure_ascii=False))


if __name__ == "__main__":
    main()
