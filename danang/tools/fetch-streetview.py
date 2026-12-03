"""Lấy ảnh Street View công khai tại điểm nổi bật của từng xã/phường.

Dùng endpoint nội bộ của Google Maps (không cần API key) để tìm panorama
gần nhất quanh toạ độ điểm nổi bật (LANDMARKS). Với các đơn vị chưa khai
báo điểm nổi bật, script lấy panorama gần tâm đơn vị. Kết quả lưu vào
/danang/toa-do-360.json và được trang /danang/xa-phuong.html dùng cho
chế độ "Xem 360°".

Chạy lại khi danh sách đơn vị hoặc điểm nổi bật thay đổi:
    python danang/tools/fetch-streetview.py
"""

import json
import math
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
COORDS_JSON = ROOT / "danang" / "toa-do.json"
OUT_JSON = ROOT / "danang" / "toa-do-360.json"

SEARCH_URL = (
    "https://maps.googleapis.com/$rpc/"
    "google.internal.maps.mapsjs.v1.MapsJsInternalService/SingleImageSearch"
)
SEARCH_RADII_M = (300, 1000, 3000, 10000)
MAX_KM_FROM_LANDMARK = 5.0
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"
)

# Điểm nổi bật của 31 xã/phường đang có hồ sơ chi tiết: (tên, lat, lng).
LANDMARKS = {
    1: ("Bảo tàng Mỹ thuật Đà Nẵng", 16.071302, 108.217720),
    2: ("Công viên Châu Á", 16.038153, 108.225404),
    3: ("Công viên Biển Hà Khê", 16.072790, 108.191900),
    4: ("Chợ Hòa An", 16.058906, 108.176341),
    5: ("Cầu Rồng", 16.061104, 108.227693),
    6: ("Chùa Linh Ứng Bãi Bụt", 16.100157, 108.278411),
    7: ("Danh thắng Ngũ Hành Sơn", 16.003710, 108.263160),
    8: ("Bến xe Trung tâm Đà Nẵng", 16.056536, 108.172545),
    9: ("Bãi biển Nam Ô", 16.119015, 108.130302),
    10: ("Khu Công nghệ cao Đà Nẵng", 16.093511, 108.085743),
    11: ("Cầu Cẩm Lệ", 16.008923, 108.206820),
    12: ("Khu đô thị Hòa Xuân", 16.018794, 108.230047),
    13: ("Chợ Tam Kỳ", 15.566855, 108.494719),
    14: ("Tượng đài Mẹ Việt Nam Anh hùng", 15.583901, 108.510822),
    15: ("Làng sinh thái Hương Trà", 15.554938, 108.511946),
    16: ("Khu công nghiệp Tam Thăng", 15.619946, 108.468421),
    17: ("Bảo tàng Điện Bàn", 15.888332, 108.254604),
    18: ("Bãi biển Hà My", 15.927401, 108.322312),
    19: ("Làng Thanh Quýt", 15.929502, 108.225210),
    20: ("Di tích Bồ Bồ", 15.922059, 108.165309),
    21: ("Chùa Cầu", 15.877087, 108.326070),
    22: ("Rừng dừa Bảy Mẫu", 15.878298, 108.372455),
    23: ("Làng gốm Thanh Hà", 15.877925, 108.300239),
    24: ("Khu du lịch Núi Thần Tài", 15.967851, 108.019805),
    25: ("Chợ Hòa Tiến", 15.957888, 108.173922),
    26: ("Khu vực Bà Nà Hills", 16.025900, 108.034000),
    27: ("Cảng Kỳ Hà", 15.473530, 108.683846),
    28: ("Chợ Tam Mỹ", 15.414530, 108.640026),
    29: ("Khu công nghiệp Tam Anh", 15.489459, 108.548913),
    30: ("Hồ Phú Ninh", 15.440216, 108.471442),
    31: ("Bãi biển Tam Tiến", 15.548229, 108.587586),
}


def search_panorama(lat: float, lng: float, radius: int):
    body = [
        ["apiv3", None, None, None, "US"],
        [[None, None, lat, lng], radius],
        [None, ["vi", "VN"], None, None, None, None, None, None, [2], None, [[[2, True, 2]]]],
        [[1, 2, 3, 4, 6, 8, 12], None, None, None, [], []],
    ]
    request = urllib.request.Request(
        SEARCH_URL,
        data=json.dumps(body).encode("utf-8"),
        headers={
            "content-type": "application/json+protobuf",
            "User-Agent": USER_AGENT,
            "Referer": "https://www.google.com/",
        },
    )

    with urllib.request.urlopen(request, timeout=25) as response:
        payload = json.load(response)

    if not payload or not payload[0] or payload[0][0] != 0:
        return None

    try:
        return {
            "id": payload[1][1][1],
            "lat": round(payload[1][5][0][1][0][2], 6),
            "lng": round(payload[1][5][0][1][0][3], 6),
            "address": payload[1][3][2][0][0] if payload[1][3] and payload[1][3][2] else "",
            "date": payload[1][6][7] if len(payload[1]) > 6 and payload[1][6] else None,
        }
    except (IndexError, TypeError):
        return None


def distance_km(from_lat, from_lng, to_lat, to_lng):
    radius = 6371
    rad = math.pi / 180
    d_lat = (to_lat - from_lat) * rad
    d_lng = (to_lng - from_lng) * rad
    h = (
        math.sin(d_lat / 2) ** 2
        + math.cos(from_lat * rad) * math.cos(to_lat * rad) * math.sin(d_lng / 2) ** 2
    )
    return 2 * radius * math.asin(math.sqrt(h))


def find_near(lat, lng):
    for radius in SEARCH_RADII_M:
        pano = search_panorama(lat, lng, radius)
        if pano:
            return pano
    return None


def main() -> int:
    coords = json.loads(COORDS_JSON.read_text(encoding="utf-8"))

    result = {}
    skipped = []

    for key, point in coords.items():
        if not point.get("lat"):
            skipped.append(point.get("name", key))
            continue

        landmark = LANDMARKS.get(int(key))
        if landmark:
            label, spot_lat, spot_lng = landmark
            pano = find_near(spot_lat, spot_lng)
            if pano:
                km = distance_km(spot_lat, spot_lng, pano["lat"], pano["lng"])
                if km <= MAX_KM_FROM_LANDMARK:
                    result[key] = {**pano, "landmark": label, "distanceKm": round(km, 2)}
                    print(f'{point.get("name", key)} — {label}: {km:.2f} km')
                    time.sleep(0.15)
                    continue
            # Không có ảnh gần điểm nổi bật: lùi về panorama gần tâm đơn vị.
            print(f'{point.get("name", key)} — {label}: không có ảnh gần, lùi về tâm đơn vị')

        pano = find_near(point["lat"], point["lng"])
        if not pano:
            skipped.append(point.get("name", key))
            time.sleep(0.15)
            continue

        km = distance_km(point["lat"], point["lng"], pano["lat"], pano["lng"])
        result[key] = {**pano, "distanceKm": round(km, 2)}
        print(f'{point.get("name", key)}: {km:.2f} km — {pano["address"] or "không rõ địa chỉ"}')
        time.sleep(0.15)

    OUT_JSON.write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print(f"Đã lưu {len(result)}/{len(coords)} đơn vị vào {OUT_JSON.name}.")
    if skipped:
        print("Chưa có ảnh 360°:", ", ".join(skipped))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
