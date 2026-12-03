"""Tách hồ sơ 94 xã/phường từ file Word sang JSON + ảnh WebP.

Chạy lại mỗi khi file Word được cập nhật:
    python danang/tools/extract-xa-phuong.py

Mã đơn vị lấy theo bản đồ SVG (da-nang-data.js), không theo số thứ tự
trong file Word, vì hai nguồn sắp xếp khác nhau.
"""

import io
import json
import re
import sys
import unicodedata
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DOCX = ROOT / "exports" / "Ho_So_94_Xa_Phuong_Da_Nang_Chuan_Hoa.docx"
DATA_JS = ROOT / "danang" / "da-nang-data.js"
OUT_JSON = ROOT / "danang" / "xa-phuong.json"
OUT_IMG = ROOT / "assets" / "images" / "xa-phuong"

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"

MAX_WIDTH = 1400
QUALITY = 82

UNIT_RE = re.compile(r"^(\d{1,2})\.\s+(Phường|Xã|Đặc khu)\s+(.+)$")
CAPTION_RE = re.compile(r"^(Hình\s+\d+\.\d+)\s*:\s*(.+)$")
MERGE_CUT = (
    ", là ", ", nằm", ", tọa lạc", ", gắn", ", giữ", ", hội tụ", ", sở hữu",
    ", có ", ", phát triển", ", trải dài", ", tạo thành", ", định hướng",
    ", nổi tiếng", ", cầu nối", ", hình thành",
)
PREFIXES = (
    "các phường ", "các xã ", "phường ", "xã ", "thị trấn ", "các ",
)
QUALIFIERS = ("một phần ", "phần còn lại của ")


def slugify(value: str) -> str:
    text = value.replace("Đ", "D").replace("đ", "d")
    text = unicodedata.normalize("NFD", text)
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    text = re.sub(r"[^a-zA-Z0-9]+", "-", text).strip("-").lower()
    return text


def read_map_ids():
    source = DATA_JS.read_text(encoding="utf-8")
    blocks = re.findall(r"\n    (\d+): \{\n(.*?)\n    \}", source, re.S)
    mapping = {}

    for raw_id, block in blocks:
        name = re.search(r'name: "([^"]+)"', block).group(1)
        mapping[name] = int(raw_id)

    return mapping


def paragraphs(docx_path: Path):
    with zipfile.ZipFile(docx_path) as archive:
        rels = {
            rel.get("Id"): "word/" + rel.get("Target")
            for rel in ET.fromstring(archive.read("word/_rels/document.xml.rels"))
            if "image" in rel.get("Type", "")
        }
        root = ET.fromstring(archive.read("word/document.xml"))

        for para in root.iter(W + "p"):
            text = "".join(t.text or "" for t in para.iter(W + "t")).strip()
            images = []
            for blip in para.iter(A + "blip"):
                media = rels.get(blip.get(R + "embed"))
                if media:
                    images.append(media)
            if text or images:
                yield text, images


def parse_units(blocks):
    units = []
    current = None

    for text, images in blocks:
        heading = UNIT_RE.match(text)
        if heading:
            current = {
                "no": int(heading.group(1)),
                "type": heading.group(2),
                "name": f"{heading.group(2)} {heading.group(3)}".strip(),
                "images": [],
                "lines": [],
            }
            units.append(current)
            continue

        if current is None:
            continue

        current["lines"].append(text)
        current["images"].extend(images)

    for unit in units:
        unit["images"] = list(dict.fromkeys(unit["images"]))
    return units


def split_merged(intro: str):
    match = re.search(r"được sáp nhập từ (.+)", intro)
    if not match:
        return []

    tail = match.group(1)
    cut = len(tail)
    for marker in MERGE_CUT:
        pos = tail.find(marker)
        if pos != -1:
            cut = min(cut, pos)

    phrase = tail[:cut].strip().rstrip(".").strip()
    parts = re.split(r",\s*|\s+và\s+|\s+cùng\s+", phrase)

    merged = []
    for part in parts:
        item = part.strip().strip(".").strip()
        if not item:
            continue

        qualifier = ""
        for qualifiers in QUALIFIERS:
            if item.lower().startswith(qualifiers):
                qualifier = item[:len(qualifiers)]
                item = item[len(qualifiers):]
                break

        while True:
            stripped = False
            for prefix in PREFIXES:
                if item.lower().startswith(prefix):
                    item = item[len(prefix):]
                    stripped = True
                    break
            if not stripped:
                break

        item = qualifier + item
        if item:
            merged.append(item)
    return merged


def to_number(value: str, thousand_sep: str) -> float:
    return float(value.replace(thousand_sep, "").replace(",", "."))


def build_unit(unit, source: zipfile.ZipFile, map_ids):
    name = unit["name"]
    slug = slugify(name)
    body = [line for line in unit["lines"] if line]

    intro = next((line for line in body if len(line) > 80), "")

    captions = []
    for line in body:
        match = CAPTION_RE.match(line)
        if match:
            caption = {"label": match.group(1), "caption": match.group(2).strip()}
            if captions and captions[-1] == caption:
                continue
            captions.append(caption)

    facts = []
    for line in body:
        for label in ("Diện tích tự nhiên", "Quy mô dân số", "Đặc điểm hành chính"):
            if line.startswith(label + ":"):
                facts.append({"label": label + ":", "value": line.split(":", 1)[1].strip()})

    geography = []
    for line in body:
        if re.match(r"^Phía (Đông|Tây|Nam|Bắc):", line):
            label, value = line.split(":", 1)
            geography.append({"label": label.strip() + ":", "value": value.strip()})

    area = next((f["value"] for f in facts if f["label"].startswith("Diện tích")), "")
    population = next((f["value"] for f in facts if f["label"].startswith("Quy mô")), "")

    area_km2 = to_number(re.sub(r"[^\d,.]", "", area), ".")
    population_digits = re.sub(r"[^\d,.]", "", population)

    if population_digits:
        population_count = int(to_number(population_digits, "."))
        density = round(population_count / area_km2)
    else:
        population_count = None
        density = None

    gallery = []
    for media in unit["images"]:
        image = Image.open(io.BytesIO(source.read(media)))
        # File Word có ảnh 1x1 px dùng làm điểm neo, bỏ qua.
        if image.width < 200 or image.height < 150:
            continue

        caption = captions[len(gallery)] if len(gallery) < len(captions) else {"label": "", "caption": ""}
        folder = OUT_IMG / slug
        folder.mkdir(parents=True, exist_ok=True)
        target = folder / f"{len(gallery) + 1}.webp"

        image = image.convert("RGB")
        if image.width > MAX_WIDTH:
            height = round(image.height * MAX_WIDTH / image.width)
            image = image.resize((MAX_WIDTH, height), Image.LANCZOS)
        image.save(target, "WEBP", quality=QUALITY, method=6)

        gallery.append({
            "src": f"/assets/images/xa-phuong/{slug}/{len(gallery) + 1}.webp",
            "label": caption["label"],
            "caption": caption["caption"],
            "alt": caption["caption"],
        })

    return {
        "id": map_ids.get(name, unit["no"]),
        "mapId": map_ids.get(name, unit["no"]),
        "docNo": unit["no"],
        "slug": slug,
        "name": name,
        "type": unit["type"],
        "title": f"{name} - Đà Nẵng",
        "introduction": intro,
        "mergedFrom": split_merged(intro),
        "areaKm2": area_km2,
        "population": population_count,
        "density": density,
        "facts": facts,
        "geography": geography,
        "gallery": gallery,
    }


def main() -> int:
    if not DOCX.exists():
        print(f"Không tìm thấy file: {DOCX}")
        return 1

    map_ids = read_map_ids()
    units = parse_units(paragraphs(DOCX))

    with zipfile.ZipFile(DOCX) as archive:
        records = [build_unit(unit, archive, map_ids) for unit in units]

    unmatched = [r["name"] for r in records if r["name"] not in map_ids]
    records.sort(key=lambda r: r["id"])

    missing = [
        r["name"] for r in records
        if not r["introduction"] or len(r["facts"]) < 3 or len(r["geography"]) != 4
        or len(r["gallery"]) != 2
    ]

    OUT_JSON.write_text(
        json.dumps(records, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    total_images = sum(len(r["gallery"]) for r in records)
    print(f"Đơn vị: {len(records)} | Ảnh: {total_images} | Thiếu trường: {missing or 'không'}")
    print(f"Không khớp mã bản đồ: {unmatched or 'không'}")
    print(f"JSON: {OUT_JSON.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
