"""Hisobotni Maxzan uslubidagi PDF fayl qilib yaratadi (ReportLab, qo'shimcha tizim kutubxonasisiz).

Shrift: DejaVu Sans (fayl bilan birga keladi), shuning uchun o'zbekcha belgilar har qanday kompyuterda to'g'ri chiqadi.
"""

from datetime import date
from io import BytesIO
from pathlib import Path

from django.utils import timezone
from reportlab.graphics.charts.barcharts import VerticalBarChart
from reportlab.graphics.shapes import Drawing, Polygon, PolyLine, Rect, String
from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    Frame as RLFrame,
    KeepTogether,
    NextPageTemplate,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

from . import analytics

FONT_DIR = Path(__file__).parent / "fonts"
pdfmetrics.registerFont(TTFont("Maxzan", str(FONT_DIR / "DejaVuSans.ttf")))
pdfmetrics.registerFont(TTFont("Maxzan-Bold", str(FONT_DIR / "DejaVuSans-Bold.ttf")))

GREEN = colors.HexColor("#087F5B")
DARK = colors.HexColor("#12372A")
LIGHT = colors.HexColor("#2ECC8A")
MINT = colors.HexColor("#7CC4A6")
SOFT = colors.HexColor("#EDF8F3")
BG = colors.HexColor("#F5F7F6")
BORDER = colors.HexColor("#E1E7E4")
MUTED = colors.HexColor("#56655E")
TEXT = colors.HexColor("#13221C")
RED = colors.HexColor("#B91C1C")
AMBER = colors.HexColor("#B45309")

PAGE_W, PAGE_H = A4
MARGIN = 16 * mm
CONTENT_W = PAGE_W - 2 * MARGIN
MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentyabr", "oktyabr", "noyabr", "dekabr"]


def money(n) -> str:
    return f"{int(n or 0):,}".replace(",", " ") + " so'm"


def num(n) -> str:
    return f"{int(n or 0):,}".replace(",", " ")


def short_money(n) -> str:
    n = int(n or 0)
    if n >= 1_000_000_000:
        return f"{n / 1e9:.1f}".replace(".0", "").replace(".", ",") + " mlrd"
    if n >= 1_000_000:
        return f"{n / 1e6:.1f}".replace(".0", "").replace(".", ",") + " mln"
    return num(n)


def uz_date(d: date) -> str:
    return f"{d.day}-{MONTHS[d.month - 1]}, {d.year}"


def style(name, size=9, bold=False, color=TEXT, **kw):
    kw.setdefault("leading", size * 1.35)
    return ParagraphStyle(name, fontName="Maxzan-Bold" if bold else "Maxzan", fontSize=size, textColor=color, **kw)


S_H2 = style("h2", 12.5, True, DARK, spaceBefore=6, spaceAfter=6)
S_BODY = style("body", 9)
S_MUTED = style("muted", 8, color=MUTED)
S_CELL = style("cell", 8.5)
S_CELL_B = style("cellb", 8.5, True)
S_CELL_R = style("cellr", 8.5, alignment=TA_RIGHT)


# ---------------------------------------------------------------- logo va sahifa ramkasi

def draw_logo(c, x, y, size):
    """Izometrik kub logosi (SVG logoning vektor nusxasi)."""
    s = size / 64.0

    def pts(*xy):
        out = []
        for i in range(0, len(xy), 2):
            out += [x + xy[i] * s, y + (64 - xy[i + 1]) * s]
        return out

    for points, fill in (
        (pts(32, 5, 57, 19, 32, 33, 7, 19), colors.HexColor("#5FDDA4")),
        (pts(7, 19, 32, 33, 32, 59, 7, 45), colors.HexColor("#14A06C")),
        (pts(32, 33, 57, 19, 57, 45, 32, 59), colors.HexColor("#0B5A43")),
    ):
        p = c.beginPath()
        p.moveTo(points[0], points[1])
        for i in range(2, len(points), 2):
            p.lineTo(points[i], points[i + 1])
        p.close()
        c.setFillColor(fill)
        c.drawPath(p, stroke=0, fill=1)
    # "M" harfi
    c.setStrokeColor(colors.white)
    c.setLineWidth(3.4 * s)
    c.setLineJoin(1)
    c.setLineCap(1)
    m = pts(11.6, 43, 11.6, 26.2, 20, 39.8, 28.4, 35.3, 28.4, 52.2)
    p = c.beginPath()
    p.moveTo(m[0], m[1])
    for i in range(2, len(m), 2):
        p.lineTo(m[i], m[i + 1])
    c.drawPath(p, stroke=1, fill=0)
    # futbolka (o'ng tomon)
    shirt = [(0.3, 0.2), (0.42, 0.15), (0.5, 0.21), (0.58, 0.15), (0.7, 0.2), (0.84, 0.35), (0.73, 0.43),
             (0.68, 0.38), (0.68, 0.76), (0.32, 0.76), (0.32, 0.38), (0.27, 0.43), (0.16, 0.35)]
    p = c.beginPath()
    for i, (u, v) in enumerate(shirt):
        px, py = 32 + 25 * u, 33 - 14 * u + 26 * v
        (p.moveTo if i == 0 else p.lineTo)(x + px * s, y + (64 - py) * s)
    p.close()
    c.setFillColor(colors.white)
    c.drawPath(p, stroke=0, fill=1)


class Frame:
    """Har sahifadagi sarlavha banneri va pastki qator."""

    def __init__(self, shop_name, period, warehouse_name):
        self.shop_name, self.period, self.warehouse_name = shop_name, period, warehouse_name
        self.generated = timezone.localtime().strftime("%d.%m.%Y %H:%M")

    def __call__(self, c, doc):
        c.saveState()
        band_h = 30 * mm if doc.page == 1 else 16 * mm
        top = PAGE_H - band_h
        # gradientga yaqin banner: to'q yashildan yashilga
        steps = 40
        for i in range(steps):
            t = i / (steps - 1)
            r = 0x12 + (0x08 - 0x12) * t
            g = 0x37 + (0x7F - 0x37) * t
            b = 0x2A + (0x5B - 0x2A) * t
            c.setFillColorRGB(r / 255, g / 255, b / 255)
            c.rect(i * PAGE_W / steps, top, PAGE_W / steps + 1, band_h, stroke=0, fill=1)
        if doc.page == 1:
            draw_logo(c, MARGIN, top + 7 * mm, 17 * mm)
            c.setFillColor(colors.white)
            c.setFont("Maxzan-Bold", 20)
            c.drawString(MARGIN + 20 * mm, top + 17 * mm, "Maxzan")
            c.setFont("Maxzan", 8.5)
            c.setFillColor(colors.HexColor("#CFE9DE"))
            c.drawString(MARGIN + 20 * mm, top + 11.5 * mm, "Do'koningiz uchun aqlli yechim")
            c.setFillColor(colors.white)
            c.setFont("Maxzan-Bold", 13)
            c.drawRightString(PAGE_W - MARGIN, top + 18 * mm, "Savdo hisoboti")
            c.setFont("Maxzan", 9)
            c.setFillColor(colors.HexColor("#CFE9DE"))
            c.drawRightString(PAGE_W - MARGIN, top + 12.5 * mm, self.shop_name)
            c.drawRightString(PAGE_W - MARGIN, top + 7.5 * mm, f"{self.period} · {self.warehouse_name}")
        else:
            draw_logo(c, MARGIN, top + 3.5 * mm, 9 * mm)
            c.setFillColor(colors.white)
            c.setFont("Maxzan-Bold", 11)
            c.drawString(MARGIN + 11 * mm, top + 6 * mm, "Maxzan · Savdo hisoboti")
            c.setFont("Maxzan", 8.5)
            c.drawRightString(PAGE_W - MARGIN, top + 6 * mm, self.period)
        # pastki qator
        c.setStrokeColor(BORDER)
        c.setLineWidth(0.6)
        c.line(MARGIN, 13 * mm, PAGE_W - MARGIN, 13 * mm)
        c.setFont("Maxzan", 7.5)
        c.setFillColor(MUTED)
        c.drawString(MARGIN, 9 * mm, f"Yaratildi: {self.generated} · Maxzan")
        c.drawRightString(PAGE_W - MARGIN, 9 * mm, f"{doc.page}-sahifa")
        c.restoreState()


# ---------------------------------------------------------------- bloklar

def change_text(value):
    if value is None:
        return '<font color="#56655E">oldingi davrda savdo yo\'q</font>'
    color = "#087F5B" if value >= 0 else "#B91C1C"
    arrow = "▲" if value > 0 else "▼" if value < 0 else "■"
    return f'<font color="{color}"><b>{arrow} {abs(value)}%</b></font> <font color="#56655E">oldingi davrga nisbatan</font>'


def kpi_cards(totals, compare):
    ch = compare["change"]
    profit_label = "Foyda (taxminiy)" if totals["missing_cost"] else "Foyda"
    cards = [
        ("Tushum", money(totals["revenue"]), change_text(ch["revenue"])),
        (profit_label, money(totals["profit"]), change_text(ch["profit"])),
        ("Sotilgan", f"{num(totals['units'])} dona", f"{num(totals['checks'])} ta chek · {change_text(ch['units'])}"),
        ("O'rtacha chek", money(totals["avg_check"]), change_text(ch["avg_check"])),
    ]
    cells = [[Paragraph(f'<font color="#56655E" size="8">{t}</font><br/><font name="Maxzan-Bold" size="13.5" color="#12372A">{v}</font><br/><font size="7.5">{c}</font>',
                        style("kpi", 9, leading=14)) for t, v, c in cards[:2]],
             [Paragraph(f'<font color="#56655E" size="8">{t}</font><br/><font name="Maxzan-Bold" size="13.5" color="#12372A">{v}</font><br/><font size="7.5">{c}</font>',
                        style("kpi", 9, leading=14)) for t, v, c in cards[2:]]]
    t = Table(cells, colWidths=[CONTENT_W / 2 - 3 * mm] * 2, rowHeights=[21 * mm] * 2, hAlign="LEFT")
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colors.white),
        ("BOX", (0, 0), (0, 0), 0.7, BORDER), ("BOX", (1, 0), (1, 0), 0.7, BORDER),
        ("BOX", (0, 1), (0, 1), 0.7, BORDER), ("BOX", (1, 1), (1, 1), 0.7, BORDER),
        ("LINEBEFORE", (0, 0), (0, -1), 3, GREEN),
        ("LINEBEFORE", (1, 0), (1, -1), 3, LIGHT),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 10), ("TOPPADDING", (0, 0), (-1, -1), 6),
    ]))
    return t


def revenue_chart(series, trend=None):
    w, h = CONTENT_W, 62 * mm
    d = Drawing(w, h)
    chart = VerticalBarChart()
    chart.x, chart.y, chart.width, chart.height = 14 * mm, 12 * mm, w - 18 * mm, h - 22 * mm
    rev = [p["revenue"] / 1e6 for p in series]
    prof = [max(p["profit"], 0) / 1e6 for p in series]
    chart.data = [rev, prof]
    chart.bars[0].fillColor = DARK
    chart.bars[1].fillColor = MINT
    chart.bars.strokeColor = None
    chart.barSpacing = 0.5
    chart.groupSpacing = 3 if len(series) < 20 else 1.5
    chart.valueAxis.valueMin = 0
    chart.valueAxis.valueMax = vmax = nice_ceiling(max(rev + [0.001]))
    chart.valueAxis.labels.fontName = "Maxzan"
    chart.valueAxis.labels.fontSize = 6.5
    chart.valueAxis.labelTextFormat = lambda v: f"{v:g}"
    chart.valueAxis.gridStrokeColor = BORDER
    chart.valueAxis.visibleGrid = True
    chart.valueAxis.strokeColor = BORDER
    every = max(1, len(series) // 12)
    chart.categoryAxis.categoryNames = [p["date"][8:10] + "." + p["date"][5:7] if i % every == 0 else "" for i, p in enumerate(series)]
    chart.categoryAxis.labels.fontName = "Maxzan"
    chart.categoryAxis.labels.fontSize = 6.5
    chart.categoryAxis.strokeColor = BORDER
    d.add(chart)
    # Trend chizig'i: tushumning 3 kunlik o'rtachasi (o'sish yoki pasayish yo'nalishini ko'rsatadi)
    if len(rev) >= 3:
        win = 7 if len(rev) > 30 else 3
        avg = [sum(rev[max(0, i - win + 1): i + 1]) / len(rev[max(0, i - win + 1): i + 1]) for i in range(len(rev))]
        step = chart.width / len(rev)
        pts = []
        for i, v in enumerate(avg):
            pts += [chart.x + step * (i + 0.5), chart.y + chart.height * (v / vmax)]
        d.add(PolyLine(pts, strokeColor=AMBER, strokeWidth=1.4, strokeDashArray=[3, 2]))
    # legenda
    lx = 14 * mm
    direction = {"up": "o'smoqda", "flat": "barqaror", "down": "pasaymoqda"}[(trend or {}).get("direction", "flat")]
    trend_label = f"Trend ({7 if len(series) > 30 else 3} kunlik o'rtacha): {direction}"
    for label, color in (("Tushum", DARK), ("Foyda", MINT), (trend_label, AMBER)):
        d.add(Polygon([lx, h - 5, lx + 7, h - 5, lx + 7, h - 12, lx, h - 12], fillColor=color, strokeColor=None))
        d.add(String(lx + 10, h - 11.5, label, fontName="Maxzan", fontSize=7.5, fillColor=MUTED))
        lx += 10 + len(label) * 4.2 + 14
    d.add(String(chart.x - 2, chart.y + chart.height + 4, "mln so'm", fontName="Maxzan", fontSize=6.5, fillColor=MUTED, textAnchor="end"))
    return d


def nice_ceiling(x: float) -> float:
    """Grafik o'qi uchun chiroyli yuqori chegara: 1, 2, 2.5, 5, 10 × 10^n."""
    import math

    exp = 10 ** math.floor(math.log10(x))
    for m in (1, 2, 2.5, 5, 10):
        if x <= m * exp:
            return m * exp
    return 10 * exp


def simple_table(header, rows, widths, align_right=()):
    data = [[Paragraph(f"<b>{h}</b>", style("th", 7.5, color=MUTED)) for h in header]]
    for r in rows:
        data.append([v if isinstance(v, Drawing) else Paragraph(str(v), S_CELL_R if i in align_right else (S_CELL_B if i == 0 else S_CELL))
                     for i, v in enumerate(r)])
    t = Table(data, colWidths=widths, repeatRows=1, hAlign="LEFT")
    t.setStyle(TableStyle([
        ("LINEBELOW", (0, 0), (-1, 0), 0.8, BORDER),
        ("LINEBELOW", (0, 1), (-1, -1), 0.4, BORDER),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, BG]),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    return t


def share_bar(pct: float, width: float) -> Drawing:
    d = Drawing(width, 8)
    d.add(Rect(0, 1, width, 6, fillColor=BG, strokeColor=None, rx=3, ry=3))
    d.add(Rect(0, 1, max(width * pct / 100, 3), 6, fillColor=GREEN, strokeColor=None, rx=3, ry=3))
    return d


def share_rows(rows, value_key, fmt, bar_w):
    total = sum(r[value_key] for r in rows) or 1
    return [[r["label"], fmt(r[value_key]), f"{round(r[value_key] * 100 / total)}%", share_bar(r[value_key] * 100 / total, bar_w)]
            for r in rows]


# ---------------------------------------------------------------- asosiy funksiya

def build_report_pdf(shop, start_day: date, end_day: date, warehouse=None) -> bytes:
    from advisor.services import reorder_plan  # aylanma importdan saqlanish uchun

    rep = analytics.report(shop, start_day, end_day, warehouse)
    totals, compare = rep["totals"], rep["compare"]
    period = f"{uz_date(start_day)} — {uz_date(end_day)}"
    wh_name = warehouse.name if warehouse else "Barcha do'konlar"

    buf = BytesIO()
    doc = BaseDocTemplate(buf, pagesize=A4, title=f"Maxzan hisobot {start_day} - {end_day}", author="Maxzan", subject=shop.name)
    frame = Frame(shop.name, period, wh_name)
    bottom_margin = 18 * mm
    first = RLFrame(MARGIN, bottom_margin, CONTENT_W, PAGE_H - 36 * mm - bottom_margin, id="first")
    later = RLFrame(MARGIN, bottom_margin, CONTENT_W, PAGE_H - 22 * mm - bottom_margin, id="later")
    doc.addPageTemplates([PageTemplate("first", [first], onPage=frame), PageTemplate("later", [later], onPage=frame)])
    story = [NextPageTemplate("later")]

    prev = compare["previous"]
    rc = compare["change"]["revenue"]
    summary = (
        f"<b>{period}</b> davrida tushum <b>{money(totals['revenue'])}</b>, foyda <b>{money(totals['profit'])}</b>. "
        + (f"Oldingi {compare['days']} kunlik davrga ({money(prev['revenue'])}) nisbatan tushum "
           f"<b>{"o'sdi" if rc >= 0 else 'kamaydi'} ({'+' if rc >= 0 else '−'}{abs(rc)}%)</b>." if rc is not None
           else "Oldingi davrda savdo bo'lmagani uchun solishtirib bo'lmaydi.")
        + (" <i>Diqqat: oldingi davrning bir qismida hali savdo bo'lmagan, shuning uchun foizlar haqiqiydan katta.</i>"
           if compare.get("partial") and rc is not None else "")
    )
    story += [Paragraph("Umumiy ko'rsatkichlar", S_H2), Paragraph(summary, S_BODY), Spacer(1, 4 * mm), kpi_cards(totals, compare)]
    if totals["missing_cost"]:
        story.append(Spacer(1, 1.5 * mm))
        story.append(Paragraph(f"{totals['missing_cost']} ta tovarda tannarx kiritilmagan, shuning uchun foyda taxminiy.", S_MUTED))

    story += [Spacer(1, 3 * mm), KeepTogether([Paragraph("Tushum va foyda (kunlar bo'yicha)", S_H2), revenue_chart(rep["series"], rep["trend"])])]

    half = CONTENT_W / 2 - 3 * mm
    top = simple_table(["Tovar", "Sotildi", "Tushum"],
                       [[r["name"], f"{r['units']} dona", short_money(r["revenue"])] for r in rep["top"]],
                       [half * 0.5, half * 0.22, half * 0.28], align_right=(1, 2))
    bottom = simple_table(["Tovar", "Sotildi", "Qoldiq"],
                          [[r["name"], f"{r['units']} dona", f"{r['stock']} dona"] for r in rep["bottom"]],
                          [half * 0.5, half * 0.25, half * 0.25], align_right=(1, 2))
    two = Table([[[Paragraph("Eng ko'p sotilgan", S_H2), top], [Paragraph("Eng kam sotilgan", S_H2), bottom]]],
                colWidths=[half + 3 * mm, half + 3 * mm])
    two.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0)]))
    story += [Spacer(1, 2 * mm), two]

    cats = [{"label": c["name"], "v": c["revenue"]} for c in rep["categories"]]
    pays = [{"label": p["label"], "v": p["count"]} for p in rep["payments"]]
    cat_t = simple_table(["Kategoriya", "Tushum", "Ulush", ""], share_rows(cats, "v", short_money, half * 0.2),
                         [half * 0.38, half * 0.24, half * 0.14, half * 0.24], align_right=(1, 2))
    pay_t = simple_table(["To'lov turi", "Cheklar", "Ulush", ""], share_rows(pays, "v", num, half * 0.24),
                         [half * 0.38, half * 0.2, half * 0.14, half * 0.28], align_right=(1, 2))
    two2 = Table([[[Paragraph("Kategoriyalar bo'yicha", S_H2), cat_t], [Paragraph("To'lov turlari", S_H2), pay_t]]],
                 colWidths=[half + 3 * mm, half + 3 * mm])
    two2.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0)]))
    story += [Spacer(1, 2 * mm), two2]

    stale = [s for s in analytics.stale_items(shop, warehouse) if s.level != "watch"][:8]
    if stale:
        level = {"high": '<font color="#B91C1C">Yuqori</font>', "medium": '<font color="#B45309">O\'rtacha</font>'}
        story += [Spacer(1, 2 * mm), KeepTogether([
            Paragraph("Astatka xavfidagi tovarlar (bugungi holat)", S_H2),
            simple_table(["Tovar", "Sotilmagan kun", "Qoldiq", "Qiymat (tannarx)", "Xavf", "Tavsiya"],
                         [[s.product.name, s.days, f"{s.quantity} dona", money(s.value), level[s.level], s.action_label] for s in stale],
                         [CONTENT_W * w for w in (0.27, 0.13, 0.11, 0.19, 0.11, 0.19)], align_right=(1, 2, 3)),
        ])]

    plan = reorder_plan(shop, warehouse, limit=8)
    if plan:
        story += [Spacer(1, 2 * mm), KeepTogether([
            Paragraph("Buyurtma kerak (sotuv tezligi bo'yicha)", S_H2),
            simple_table(["Tovar", "Variant", "Qoldiq", "Yetadi", "Olish kerak", "Summa"],
                         [[r["name"], r["variant_label"] or "—", r["quantity"], f"{round(r['days_left'])} kun",
                           f"{r['order_qty']} dona", short_money(r["cost"])] for r in plan],
                         [CONTENT_W * w for w in (0.27, 0.18, 0.1, 0.12, 0.15, 0.18)], align_right=(2, 3, 4, 5)),
        ])]

    story += [Spacer(1, 6 * mm), Paragraph(
        "Izoh: tushum = sotilgan narxlar yig'indisi minus chek chegirmalari; foyda = tushum minus sotilgan paytdagi tannarx. "
        "Solishtirish xuddi shuncha kunlik oldingi davr bilan qilingan.", S_MUTED)]

    doc.build(story)
    return buf.getvalue()
