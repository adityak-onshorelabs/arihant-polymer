#!/usr/bin/env python3
"""
Snapshot the four client workbooks (brief D01) into data/workbooks/raw-rows.json.

Every non-empty cell is kept with its workbook, tab, row and column, the value as text
exactly as stored, the cell type, and the number format. Codes that a spreadsheet turned
into numbers (6.57E+05, 6319.0) or links (2022.BW -> http://2022.bw) are therefore
visible as such instead of being silently "fixed".

Usage:
  python3 scripts/extract-workbooks.py <dir with ldpe.xlsx mixed.xlsx raffia.xlsx gradelist.xlsx>
Needs openpyxl (pip install openpyxl). Fetch the files with scripts/fetch-workbooks.sh.
"""
import json, sys, datetime
from pathlib import Path
import openpyxl

FILES = {
    "ldpe": "LDPE workbook",
    "mixed": "Mixed polymer workbook",
    "raffia": "PP Raffia workbook",
    "gradelist": "Grade List for Website",
}

src = Path(sys.argv[1])
out = {"extracted": datetime.date.today().isoformat(), "workbooks": []}
for key, name in FILES.items():
    wb = openpyxl.load_workbook(src / f"{key}.xlsx")
    book = {"key": key, "name": name, "tabs": []}
    for ws in wb.worksheets:
        rows = []
        for r in ws.iter_rows():
            cells = {}
            for c in r:
                if c.value is None or (isinstance(c.value, str) and not c.value.strip()):
                    continue
                v = c.value
                cell = {"v": v if isinstance(v, str) else repr(v) if isinstance(v, float) else str(v), "t": type(v).__name__}
                if c.number_format and c.number_format != "General":
                    cell["fmt"] = c.number_format
                if c.hyperlink:
                    cell["link"] = c.hyperlink.target
                cells[c.column_letter] = cell
            if cells:
                rows.append({"row": r[0].row, "cells": cells})
        book["tabs"].append({"tab": ws.title, "rows": rows})
    out["workbooks"].append(book)

dest = Path(__file__).resolve().parent.parent / "data/workbooks/raw-rows.json"
dest.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")
print(f"wrote {dest}")
