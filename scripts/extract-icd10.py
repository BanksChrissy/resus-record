#!/usr/bin/env python3
"""Extract the supplied Section 111 workbook into the optional local catalogue.

Only the active FY2027 sheet is imported. Historical revision/deletion sheets
and the non-ICD Section 111 NOINJ sentinel are deliberately excluded. This
script reads the workbook with the standard library and never modifies it.
"""

import argparse
import hashlib
import json
import re
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile


NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
SHEET_NAME = "Valid ICD10 FY2027 & NF Exclude"
CATALOGUE_ID = "supplied-fy2027-section111-oct2026"
SHARD_SIZE = 4000


def extract(source):
    with ZipFile(source) as archive:
        strings = [
            "".join(node.text or "" for node in item.findall(".//m:t", NS))
            for item in ET.fromstring(archive.read("xl/sharedStrings.xml")).findall("m:si", NS)
        ]
        workbook = ET.fromstring(archive.read("xl/workbook.xml"))
        sheet = next((sheet for sheet in workbook.findall("m:sheets/m:sheet", NS)
                      if sheet.get("name") == SHEET_NAME), None)
        if sheet is None or sheet.get("state") == "hidden":
            raise ValueError("Expected visible FY2027 source sheet was not found")
        relationships = ET.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
        target = next(item.get("Target") for item in relationships
                      if item.get("Id") == sheet.get(f"{{{REL_NS}}}id"))
        sheet_path = target.lstrip("/") if target.startswith("/") else f"xl/{target}"
        rows = []
        changed_cells = 0
        for element in ET.fromstring(archive.read(sheet_path)).findall("m:sheetData/m:row", NS):
            row = {}
            for cell in element.findall("m:c", NS):
                value = cell.find("m:v", NS)
                value = value.text or "" if value is not None else ""
                if cell.get("t") == "s" and value:
                    value = strings[int(value)]
                if cell.get("t") == "inlineStr":
                    value = "".join(node.text or "" for node in cell.findall(".//m:t", NS))
                if value != value.strip():
                    changed_cells += 1
                row[re.sub(r"\d", "", cell.get("r", ""))] = value.strip()
            rows.append(row)
    expected = {"A": "CODE", "B": "SHORT DESCRIPTION (VALID ICD-10 FY2027)",
                "C": "LONG DESCRIPTION (VALID ICD-10 FY2027)", "D": "NF EXCL"}
    if not rows or rows[0] != expected:
        raise ValueError("The source headers changed; inspect the workbook before importing")

    records, excluded, fallback, seen = [], [], [], set()
    for row in rows[1:]:
        code = row.get("A", "")
        if code == "NOINJ":
            excluded.append({"code": code, "description": row.get("C") or row.get("B", ""),
                             "reason": "Section 111 no-injury reporting sentinel, not an ICD-10 code"})
            continue
        if not re.fullmatch(r"[A-Z][A-Z0-9]{2,6}", code):
            raise ValueError(f"Unexpected source code format: {code!r}")
        if code in seen:
            raise ValueError(f"Duplicate normalized source code: {code}")
        seen.add(code)
        short, long = row.get("B", ""), row.get("C", "")
        if not long:
            if not short:
                raise ValueError(f"No description for {code}")
            fallback.append(code)
            long = short
        flag = row.get("D", "")
        if flag not in ("", "Y"):
            raise ValueError(f"Unexpected NF EXCL flag for {code}: {flag!r}")
        records.append([code, long, short if short != long else "", flag])
    records.sort(key=lambda row: row[0])
    return records, {
        "sourceDataRows": len(rows) - 1,
        "excludedRows": excluded,
        "duplicateCodes": 0,
        "trimmedCells": changed_cells,
        "longDescriptionFallbackCodes": fallback,
        "nfExcludedRows": sum(row[3] == "Y" for row in records),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--output", type=Path,
                        default=Path(__file__).resolve().parents[1] / "data/icd10")
    args = parser.parse_args()
    records, audit = extract(args.source)
    args.output.mkdir(parents=True, exist_ok=True)
    shards = []
    for start in range(0, len(records), SHARD_SIZE):
        chunk = records[start:start + SHARD_SIZE]
        name = f"codes-{len(shards) + 1:02d}.json"
        payload = ("[\n" + ",\n".join(json.dumps(row, ensure_ascii=False, separators=(",", ":"))
                                   for row in chunk) + "\n]\n").encode("utf-8")
        (args.output / name).write_bytes(payload)
        shards.append({"file": name, "count": len(chunk), "bytes": len(payload),
                       "sha256": hashlib.sha256(payload).hexdigest()})
    manifest = {
        "schema": "resus-record.icd10-catalogue.v1",
        "id": CATALOGUE_ID,
        "shortLabel": "Supplied FY2027 list",
        "label": "ICD-10 — supplied FY2027 Section 111 list (October 2026)",
        "source": {
            "fileName": args.source.name,
            "sha256": hashlib.sha256(args.source.read_bytes()).hexdigest(),
            "sheet": SHEET_NAME,
            "version": "FY2027",
            "listMonth": "2026-10",
            "scope": "Supplied Section 111 valid diagnosis code list; not the complete ICD-10-CM catalogue.",
            "nfExclMeaning": "Source NF EXCL flag retained for provenance only; it never filters clinical differentials.",
            "historicalSheetsExcluded": ["Valid ICD10 Y2026 Changes", "Deleted for 2026"],
            "companionFile": "ICD10codes2026.numbers",
            "companionInspection": "Numbers internal table and column headers also identify the FY2027 table; rows are extracted once from the XLSX.",
        },
        "columns": ["code", "description", "shortDescriptionWhenDifferent", "nfExcl"],
        "count": len(records),
        "audit": audit,
        "shards": shards,
    }
    (args.output / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"count": len(records), "shards": len(shards),
                      "bytes": sum(item["bytes"] for item in shards), "audit": audit}, indent=2))


if __name__ == "__main__":
    main()
