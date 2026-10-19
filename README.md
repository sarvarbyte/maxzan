# Maxzan

Kiyim, oyoq kiyim va sumka do'konlari uchun tovar va ombor hisobi.
Bu birinchi ishlaydigan skelet (MVP, 1-sprint): kirish, rang × o'lcham variantli tovarlar, kirim va qoldiq.

| Qism | Texnologiya |
|---|---|
| Backend | Django 5.2 + Django REST Framework, JWT (telefon + parol) |
| Baza | PostgreSQL 17 (Docker'da). `DATABASE_URL` berilmasa SQLite |
| Frontend | React 19 + TypeScript (Vite), mobilga moslangan PWA |

## Tez ishga tushirish

Kerak: Python 3.13+, [uv](https://docs.astral.sh/uv/), Node 22, Docker.

Ilova belgisini bir marta o'rnating (Beatframe Studio kabi):

```bash
./maxzan.sh --install
```

Shundan keyin ilovalar menyusida **Maxzan** belgisi paydo bo'ladi (dock'ga qadab qo'yish mumkin), terminalda esa `maxzan` buyrug'i ishlaydi. Belgi bosilganda Postgres, backend (http://localhost:8010) va frontend (http://localhost:5173) yonadi va brauzer o'zi ochiladi. Terminal oynasini yopsangiz, ilova to'xtaydi. Ilova allaqachon ishlayotgan bo'lsa, belgi faqat brauzerni ochadi.

Backend 8010-portda ishlaydi, shunda Beatframe (8000 va 8001) bilan to'qnashmaydi.

Demo ma'lumot kerak bo'lsa (6 ta tovar, 2 ta ombor), boshqa terminalda:

```bash
cd backend && uv run python manage.py seed_demo
```

Demo kirish: **+998 90 111 22 33**, parol **maxzan2026**.

Telefondan ochish: kompyuter bilan bir Wi-Fi'da `http://<kompyuter-IP>:5173` ga kiring. Vite terminalda "Network" manzilini ko'rsatadi.

## Qadamma-qadam (alohida terminallarda)

```bash
# 1. Baza
./scripts/db.sh

# 2. Backend
cd backend
cp .env.example .env          # bir marta
uv sync
uv run python manage.py migrate
uv run python manage.py createsuperuser   # ixtiyoriy, /admin uchun
uv run python manage.py runserver 8010

# 3. Frontend
cd frontend
npm install
npm run dev
```

`docker compose` plagini o'rnatilgan bo'lsa, hammasi bitta buyruq bilan: `docker compose up --build`.

## Testlar

```bash
cd backend && uv run pytest        # 17 ta API testi (SQLite)
cd frontend && npm run build       # TypeScript tekshiruvi + build
```

Postgres bilan sinash: `DATABASE_URL=postgres://maxzan:maxzan@localhost:5432/maxzan uv run pytest`.

## Nima bor

**Oynalar:** Kirish, Ro'yxatdan o'tish, Bosh sahifa, Tovarlar ro'yxati (filtr, qidiruv, variantlarni ochish), Yangi tovar / Tahrirlash (rang × o'lcham matritsasi va boshlang'ich qoldiq), Tovar kartochkasi (qoldiq matritsasi, omborlar bo'yicha, harakatlar tarixi), Kirim (qo'lda, matritsa orqali), Sozlamalar (omborlar, kategoriyalar).

**Ma'lumot modeli:**

```
Shop (biznes) ─┬─ User (telefon + parol, egasi/sotuvchi)
               ├─ Warehouse (do'kon / ombor)
               ├─ Category
               └─ Product (model: nom, artikul, mavsum, tannarx, narx)
                    └─ Variant (rang × o'lcham, shtrix-kod)
                         └─ Stock (har ombordagi qoldiq)
StockMovement: qoldiqdagi har bir o'zgarish (kirim, savdo, tuzatish, ko'chirish)
Receipt + ReceiptItem: kirim hujjati
```

Qoldiq faqat `inventory/services.py` orqali o'zgaradi va har o'zgarish tarixga yoziladi. Har biznes faqat o'z ma'lumotini ko'radi.

**API** (`/api/`, `Authorization: Bearer <token>`):

| Yo'l | Vazifa |
|---|---|
| `POST auth/register/`, `auth/login/`, `auth/refresh/`, `GET auth/me/` | Kirish |
| `products/` | Tovarlar CRUD, variantlar ichida. Filtr: `search`, `category`, `season`, `status=ok\|low\|out`, `archived=1` |
| `warehouses/`, `categories/` | CRUD |
| `receipts/` | Kirim (yaratish va ro'yxat) |
| `stock/adjust/` | Sanashdan keyin qoldiqni aniq songa keltirish |
| `movements/?product=` | Harakatlar tarixi |
| `dashboard/` | Bosh sahifa raqamlari |

## Keyingi qadamlar

1. Savdo (kassa): variant tanlash, savat, to'lov turlari, qoldiqdan ayirish.
2. Astatka: sotilmagan kunlar, mavsum, tavsiyalar.
3. Omborlararo ko'chirish va inventarizatsiya oynasi.
4. Nakladnoy rasmidan kirim, tovar rasmlari, Excel'dan yuklash.
5. Production: gunicorn, statik fayllar, HTTPS, zaxira nusxa.
