r"""Fetch KanjiVG SVG stroke paths & number coordinates for all 92 Gojuon kana
(46 Hiragana + 46 Katakana) and bundle into kana/kana_strokes.js.

Source: KanjiVG (https://github.com/KanjiVG/kanjivg), CC BY-SA 3.0.
Usage:
  .\.venv\Scripts\python.exe kana/build_kana_strokes.py
"""

from __future__ import annotations

import concurrent.futures
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

KANA_DIR = Path(__file__).resolve().parent
DATA_JS = KANA_DIR / "kana_data.js"
OUT_JS = KANA_DIR / "kana_strokes.js"
KANJIVG_RAW = "https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji"


def extract_92_kana(js_text: str) -> list[str]:
    # Extract Seion block only (46 hira + 46 kata)
    seion_part = js_text.split("var DAKUON")[0]
    chars: list[str] = []
    for m in re.finditer(r'hira:\s*"([^"]+)",\s*kata:\s*"([^"]+)"', seion_part):
        chars.append(m.group(1))
        chars.append(m.group(2))
    return chars


def parse_kanjivg_svg(svg_text: str) -> dict:
    # Strip DOCTYPE if present so ElementTree parses cleanly
    cleaned = re.sub(r"<!DOCTYPE[^>]*\[.*?\]>", "", svg_text, flags=re.S)
    cleaned = re.sub(r"<!DOCTYPE[^>]*>", "", cleaned, flags=re.S)
    root = ET.fromstring(cleaned)

    paths: list[str] = []
    nums: list[list[float]] = []

    for elem in root.iter():
        tag = elem.tag.split("}")[-1]
        if tag == "path":
            d = elem.attrib.get("d", "").strip()
            if d:
                paths.append(d)
        elif tag == "text":
            tr = elem.attrib.get("transform", "")
            # e.g. matrix(1 0 0 1 28.50 32.50)
            m = re.search(r"matrix\(\s*[\d.\-]+\s+[\d.\-]+\s+[\d.\-]+\s+[\d.\-]+\s+([\d.\-]+)\s+([\d.\-]+)\s*\)", tr)
            if m:
                nums.append([round(float(m.group(1)), 1), round(float(m.group(2)), 1)])

    return {"p": paths, "n": nums}


def fetch_one(ch: str) -> tuple[str, dict]:
    code = f"{ord(ch):05x}"
    url = f"{KANJIVG_RAW}/{code}.svg"
    req = urllib.request.Request(url, headers={"User-Agent": "jp-daily-duo-kana/1.0"})
    svg_text = urllib.request.urlopen(req, timeout=20).read().decode("utf-8")
    parsed = parse_kanjivg_svg(svg_text)
    if not parsed["p"]:
        raise ValueError(f"No stroke paths found for {ch} ({code})")
    return ch, parsed


def main() -> None:
    js_text = DATA_JS.read_text(encoding="utf-8")
    chars = extract_92_kana(js_text)
    assert len(chars) == 92, f"Expected 92 kana, got {len(chars)}"
    print(f"[kanjivg] Fetching {len(chars)} kana SVG stroke files...")

    strokes_map: dict[str, dict] = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        for ch, parsed in ex.map(fetch_one, chars):
            strokes_map[ch] = parsed

    code = (
        "/* Auto-generated from KanjiVG (CC BY-SA 3.0) by kana/build_kana_strokes.py */\n"
        "/* viewBox: 0 0 109 109 | p: SVG stroke paths | n: [x,y] stroke number coords */\n"
        "(function (global) {\n"
        '  "use strict";\n'
        "  global.KANA_STROKES = "
        + json.dumps(strokes_map, ensure_ascii=False, separators=(",", ":"))
        + ";\n"
        "})(window);\n"
    )
    OUT_JS.write_text(code, encoding="utf-8")
    print(f"[kanjivg] Done! {len(strokes_map)}/92 kana bundled -> {OUT_JS.name} ({OUT_JS.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
