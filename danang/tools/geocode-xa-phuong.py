"""Lấy toạ độ tâm cho 94 xã/phường từ OpenStreetMap (Nominatim).

Dùng cho chế độ xem 360° (Street View cần toạ độ để tìm panorama gần nhất).

Chạy lại khi danh sách đơn vị thay đổi:
    python danang/tools/geocode-xa-phuong.py
"""

import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA_JS = ROOT / "danang" / "da-nang-data.js"
OUT_JSON = ROOT / "danang" / "toa-do.json"

NOMINATIM = "https://nominatim.openstreetmap.org/search"
USER_AGENT = "trainghiem360-geocode/1.0 (module trai nghiem thong minh)"
PAUSE = 1.1


def read_units():
    source = DATA_JS.read_text(encoding="utf-8")
    blocks = re.findall(r"\n    (\d+): \{\n(.*?)\n    \}", source, re.S)

    units = []
    for raw_id, block in blocks:
        name = re.search(r'name: "([^"]+)"', block).group(1)
        units.append((int(raw_id), name))
    return units


def geocode(name: str):
    query = urllib.parse.urlencode({
        "q": f"{name}, Đà Nẵng",
        "format": "json",
        "limit": 1,
        "countrycodes": "vn",
    })
    request = urllib.request.Request(
        f"{NOMINATIM}?{query}",
        headers={"User-Agent": USER_AGENT},
    )

    with urllib.request.urlopen(request, timeout=25) as response:
        results = json.load(response)

    if not results:
        return None

    best = results[0]
    return {
        "lat": round(float(best["lat"]), 6),
        "lng": round(float(best["lon"]), 6),
        "display": best.get("display_name", ""),
    }


def main() -> int:
    units = read_units()
    existing = {}
    if OUT_JSON.exists():
        existing = json.loads(OUT_JSON.read_text(encoding="utf-8"))

    result = {}
    missing = []

    for index, (unit_id, name) in enumerate(units, start=1):
        key = str(unit_id)
        if key in existing and existing[key].get("lat"):
            result[key] = {**existing[key], "name": name}
            continue

        try:
            point = geocode(name)
        except Exception as error:
            print(f"[lỗi] {name}: {error}")
            point = None

        if point:
            result[key] = {"name": name, **point}
        else:
            missing.append(name)

        if index % 10 == 0:
            print(f"  ... {index}/{len(units)}")

        time.sleep(PAUSE)

    OUT_JSON.write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print(f"Đã lấy {len(result)}/{len(units)} toạ độ.")
    if missing:
        print("Không tìm thấy:", ", ".join(missing))
    return 0


if __name__ == "__main__":
    sys.exit(main())
