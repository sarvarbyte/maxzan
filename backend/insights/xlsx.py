"""Hisobotni Excel (.xlsx) fayliga eksport qilish (FR-12).

Har bir bo'lim alohida varaqda: Umumiy, Kunlar, Eng ko'p sotilgan, Kam sotilgan, Kategoriyalar, To'lov turlari.
Raqamlar Excel'da raqam bo'lib qoladi (matn emas), shuning uchun egasi ularni o'zi qo'shishi, saralashi mumkin.
"""

from io import BytesIO

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from . import analytics

MONEY = '# ##0" so\'m"'
COUNT = "# ##0"
HEADER_FILL = PatternFill("solid", fgColor="087F5B")  # Maxzan asosiy yashil rangi
HEADER_FONT = Font(bold=True, color="FFFFFF")


def _sheet(wb, title, headers, rows, formats, widths):
    ws = wb.create_sheet(title)
    ws.append(headers)
    for cell in ws[1]:
        cell.fill, cell.font = HEADER_FILL, HEADER_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center")
    for row in rows:
        ws.append(row)
    for col, fmt in enumerate(formats, start=1):
        if fmt:
            for (cell,) in ws.iter_rows(min_row=2, min_col=col, max_col=col):
                cell.number_format = fmt
    for col, width in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(col)].width = width
    ws.freeze_panes = "A2"
    return ws


def build_report_xlsx(shop, start, end, warehouse=None) -> bytes:
    data = analytics.report(shop, start, end, warehouse)
    t = data["totals"]
    estimated = " (taxminiy)" if t["missing_cost"] else ""

    wb = Workbook()
    ws = wb.active
    ws.title = "Umumiy"
    ws.append([f"{shop.name}: hisobot"])
    ws["A1"].font = Font(bold=True, size=14)
    ws.append([f"Davr: {start:%d.%m.%Y} – {end:%d.%m.%Y}" + (f" · {warehouse.name}" if warehouse else " · barcha do'konlar")])
    ws.append([])
    rows = [
        ("Tushum", t["revenue"], MONEY),
        (f"Foyda{estimated}", t["profit"], MONEY),
        ("Cheklar soni", t["checks"], COUNT),
        ("O'rtacha chek", t["avg_check"], MONEY),
        ("Sotilgan dona", t["units"], COUNT),
    ]
    for label, value, fmt in rows:
        ws.append([label, value])
        ws.cell(ws.max_row, 1).font = Font(bold=True)
        ws.cell(ws.max_row, 2).number_format = fmt
    if t["missing_cost"]:
        ws.append([])
        ws.append([f"{t['missing_cost']} ta tovarda tannarx kiritilmagan, shuning uchun foyda taxminiy."])
    ws.column_dimensions["A"].width = 28
    ws.column_dimensions["B"].width = 20

    _sheet(wb, "Kunlar", ["Sana", "Tushum", "Foyda"],
           [(d["date"], d["revenue"], d["profit"]) for d in data["series"]],
           [None, MONEY, MONEY], [14, 18, 18])
    _sheet(wb, "Eng ko'p sotilgan", ["Tovar", "Artikul", "Sotilgan (dona)", "Tushum"],
           [(r["name"], r["sku"], r["units"], r["revenue"]) for r in data["top"]],
           [None, None, COUNT, MONEY], [34, 14, 16, 18])
    _sheet(wb, "Kam sotilgan", ["Tovar", "Artikul", "Sotilgan (dona)", "Qoldiq (dona)"],
           [(r["name"], r["sku"], r["units"], r["stock"]) for r in data["bottom"]],
           [None, None, COUNT, COUNT], [34, 14, 16, 16])
    _sheet(wb, "Kategoriyalar", ["Kategoriya", "Tushum"],
           [(r["name"], r["revenue"]) for r in data["categories"]],
           [None, MONEY], [28, 18])
    _sheet(wb, "To'lov turlari", ["To'lov turi", "Cheklar soni"],
           [(r["label"], r["count"]) for r in data["payments"]],
           [None, COUNT], [20, 14])

    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()
