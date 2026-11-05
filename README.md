# Maxzan

Kiyim, oyoq kiyim va sumka do'konlari uchun tovar va ombor hisobi.
MVP: kirish, rang × o'lcham variantli tovarlar, kirim, savdo (kassa), qoldiq, astatka va mavsum tahlili,
omborlararo ko'chirish, hisobotlar, nasiya, mijozlar, xodimlar va rollar (egasi / sotuvchi).

| Qism | Texnologiya |
|---|---|
| Backend | Django 5.2 + Django REST Framework, JWT (telefon + parol) |
| Baza | PostgreSQL 17 (Docker'da). `DATABASE_URL` berilmasa SQLite |
| Frontend | React 19 + TypeScript (Vite), mobilga moslangan PWA |

## Tez ishga tushirish

### Docker'siz (Mac, Windows, Linux) — eng oson yo'l

Kerak: [Git](https://git-scm.com), [uv](https://docs.astral.sh/uv/) (Python'ni o'zi o'rnatadi), [Node.js 22](https://nodejs.org).

```bash
git clone https://github.com/sarvarbyte/maxzan.git
cd maxzan/backend
cp .env.example .env            # Windows: copy .env.example .env
```

`backend/.env` faylida `DATABASE_URL=` qatori boshiga `#` qo'ying. Shunda baza oddiy `db.sqlite3` fayl bo'ladi, Docker kerak emas.

```bash
# 1-oyna: backend
cd maxzan/backend
uv sync
uv run python manage.py migrate
uv run python manage.py seed_demo      # demo ma'lumot (bir marta)
uv run python manage.py runserver 8010

# 2-oyna: frontend
cd maxzan/frontend
npm install
npm run dev
```

Brauzerda: http://localhost:5173. Demo kirish: **+998 90 111 22 33**, parol **maxzan2026**.

**Yangilanishni olish** (har safar `git pull` dan keyin):

```bash
git checkout main && git pull
cd backend && uv sync && uv run python manage.py migrate
cd ../frontend && npm install
```

`migrate` ni o'tkazib yubormang: yangi jadval qo'shilgan bo'lsa, usiz sahifa xato beradi.

### Linux (Ubuntu) da noldan ishga tushirish

Ubuntu 26.04 da sinab ko'rilgan (Docker'siz, SQLite bilan). `backend/.env` yaratmasangiz ham baza SQLite bo'ladi.

**1. Dasturlar**

```bash
sudo apt update && sudo apt install -y git nodejs npm
curl -LsSf https://astral.sh/uv/install.sh | sh
source $HOME/.local/bin/env
```

**2. Git va SSH kalit** (repo private, shuning uchun SSH kerak)

```bash
git config --global user.name "Ismingiz"
git config --global user.email "github-email@example.com"   # GitHub'da tasdiqlangan email
ssh-keygen -t ed25519 -C "github-email@example.com"
cat ~/.ssh/id_ed25519.pub
```

Chiqqan matnni GitHub → Settings → SSH and GPG keys → New SSH key ga qo'shing, keyin tekshiring: `ssh -T git@github.com`.

**3. Loyihani yuklash**

```bash
mkdir -p ~/projects && cd ~/projects
git clone git@github.com:sarvarbyte/maxzan.git
```

**4. Backend** (1-terminal)

```bash
cd ~/projects/maxzan/backend
uv sync
uv run python manage.py migrate
uv run python manage.py seed_demo
uv run python manage.py runserver 8010
```

**5. Frontend** (2-terminal)

```bash
cd ~/projects/maxzan/frontend
npm install --no-audit --no-fund
npm run dev
```

Brauzerda http://localhost:5173 ni oching. Demo kirish: **+998 90 111 22 33**, parol **maxzan2026**.

**6. Testlar** (3-terminal)

```bash
cd ~/projects/maxzan/backend && uv run pytest    # 78 passed
```

#### Tez-tez uchraydigan xatolar

| Xato | Yechim |
|---|---|
| `uv: command not found` | `source $HOME/.local/bin/env` yoki yangi terminal oching |
| `npm ERR! code ERR_SOCKET_TIMEOUT` (`npm install` paytida) | `npm install --no-audit --no-fund` ni qayta ishga tushiring |
| `npm run dev` yoki `npx vite` da `Bus error (core dumped)` | `cd frontend && rm -rf node_modules && npm ci --no-audit --no-fund`, keyin `npm run dev`. Bizda bu birinchi `npm install` timeout bergandan keyin chiqdi, toza o'rnatish hal qildi |

### Linux: ilova belgisi va Docker'dagi PostgreSQL bilan

Kerak: Python 3.13+, [uv](https://docs.astral.sh/uv/), Node 22, Docker.

Ilova belgisini bir marta o'rnating (Beatframe Studio kabi):

```bash
./maxzan.sh --install
```

Shundan keyin ilovalar menyusida **Maxzan** belgisi paydo bo'ladi (dock'ga qadab qo'yish mumkin), terminalda esa `maxzan` buyrug'i ishlaydi. Belgi bosilganda Postgres, backend (http://localhost:8010) va frontend (http://localhost:5173) yonadi va brauzer o'zi ochiladi. Terminal oynasini yopsangiz, ilova to'xtaydi. Ilova allaqachon ishlayotgan bo'lsa, belgi faqat brauzerni ochadi.

Backend 8010-portda ishlaydi, shunda Beatframe (8000 va 8001) bilan to'qnashmaydi.

Demo ma'lumot (100 ta tovar, 760 variant, 3 ta do'kon, 28 ta mijoz, 4 oylik kirim, ~2 000 ta savdo va nasiyalar):

```bash
cd backend && uv run python manage.py seed_demo           # bo'lmasa yaratadi
cd backend && uv run python manage.py seed_demo --reset   # qaytadan yaratadi
```

Demo tarixi ataylab shunday tuzilgan: yozgi tovarlar avgustdan beri sotilmayapti (mavsumi o'tgan),
qishkilari endi boshlanmoqda (kuzatish), ba'zi tovarlar umuman sotilmagan (yuqori xavf),
tez sotiladiganlarning ayrim o'lchamlari tugab qolgan (kam qolgan).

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
cd backend && uv run pytest        # 78 ta API testi (AI soxta server bilan sinaladi)
cd frontend && npm run check       # TypeScript (strict) + lint + 7 ta unit test
cd frontend && npm run build && npm run preview   # production build: http://localhost:4173
```

Postgres bilan sinash: `DATABASE_URL=postgres://maxzan:maxzan@localhost:5432/maxzan uv run pytest`.

Sifat baholashi (ISO/IEC 25010, WCAG 2.1 AA, Lighthouse, Nielsen, OWASP): [docs/baholash.md](docs/baholash.md)

## Nima bor

**Oynalar** (dizayn: `dizayn/oynalar-struktura-v1.md`):

| Oyna | Nima qiladi |
|---|---|
| Bosh sahifa | "Bugun e'tibor bering", bugungi tushum va foyda, tushum/foyda grafigi, kam qolgan tovarlar, astatka jadvali, ombor holati, mavsumiy ogohlantirish |
| Savdo (kassa) | Qidiruv, kategoriya, rang va o'lcham tanlash (faqat bor variantlar), savat, chegirma, to'lov turi (naqd, karta, Click/Payme, nasiya), mijoz tanlash, **chek chop etish** (80 mm termoprinter) |
| Tovarlar | Model bo'yicha ro'yxat, filtrlar (kategoriya, mavsum, kam qolgan, astatka, tugagan), variantlarni ochish |
| Tovar kartochkasi | Rang × o'lcham matritsasi, do'konlar bo'yicha qoldiq, 30 kunlik sotuv, harakatlar tarixi, chegirma, sanashdan keyin qoldiqni to'g'rilash |
| Kirim | Tovarni topib, matritsaga sonlarni yozish |
| Astatka | Xavf darajalari (yuqori, o'rtacha, kuzatish), "Nega xavfli?" izohi, bir bosishda chegirma |
| Ombor | Do'kon kartochkalari, ko'chirish tavsiyalari, omborlararo ko'chirish |
| Hisobotlar | Davr bo'yicha tushum, foyda (tannarx bo'lmasa "taxminiy"), oldingi davrga nisbatan o'sish/kamayish, eng ko'p va eng kam sotilganlar, kategoriyalar, to'lov turlari, **PDF yuklab olish** (logo va brend ranglarida) va **Excel (.xlsx)** eksport (6 varaq, raqamlar raqam bo'lib) |
| Sozlamalar | Mavsum oylari, astatka chegaralari, do'konlar, kategoriyalar |
| Nasiya | Mijozlar bo'yicha qarz, nima olgani, qisman to'lov, yopilgan nasiyalar. 30 kundan oshgan qarz qizil belgi bilan |
| Mijozlar | Ism yoki telefon bo'yicha qidiruv, xaridlar soni va summasi, oxirgi xarid, qarz, xaridlar tarixi. Savdoda mijoz tanlanadi yoki avtomatik qo'shiladi |
| Xodimlar | Sotuvchi qo'shish, bloklash (o'chirilmaydi, cheklar tarixi qoladi), parolni yangilash |

**Rollar** (`accounts/permissions.py`): **egasi** hamma narsani ko'radi. **Sotuvchi** faqat Bosh sahifa, Tovarlar,
Savdo, Nasiya va Mijozlar bo'limlarini ko'radi; tannarx, foyda, kirim, hisobotlar, astatka va sozlamalar unga yopiq
(API 403 qaytaradi, tannarx javobdan olib tashlanadi). Sotuvchi faqat o'z cheklarini ko'radi.

**Kirish xavfsizligi:** bitta raqamga 5 marta noto'g'ri parol kiritilsa, raqam 15 daqiqaga bloklanadi.
Kirish tokeni 15 daqiqa amal qiladi, frontend uni refresh token bilan o'zi yangilaydi.

Tepadagi **"Barcha do'konlar"** tanlagichi bosh sahifa, tovarlar, astatka va hisobotlarni bitta do'kon bo'yicha ko'rsatadi.

**Astatka qoidasi** (`backend/insights/analytics.py`): mavsumi 2 oy ichida boshlanadigan tovar "Kuzatish";
mavsumi o'tgan va qoldig'i bor tovar "Yuqori xavf"; qolganlari oxirgi savdodan beri o'tgan kun bo'yicha
(standart 30 kun "O'rtacha", 60 kun "Yuqori"). Chegaralar va mavsum oylari Sozlamalarda o'zgaradi.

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
Sale + SaleItem: chek (sotilgan narx va o'sha paytdagi tannarx saqlanadi)
Transfer + TransferItem: omborlararo ko'chirish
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
| `sales/` | Savdo (chek yaratish va ro'yxat) |
| `transfers/` | Omborlararo ko'chirish |
| `dashboard/?warehouse=` | Bosh sahifa ma'lumotlari |
| `stale/`, `stale/discount/` | Astatka ro'yxati va chegirma qo'yish |
| `reports/?from=&to=&warehouse=` | Hisobot (oldingi davr bilan solishtirish `compare` ichida) |
| `reports/pdf/?from=&to=&warehouse=` | Hisobot PDF fayli |
| `reports/xlsx/?from=&to=&warehouse=` | Hisobot Excel fayli |
| `products/{id}/sales/` | Tovarning kunlik savdosi |
| `auth/shop/` | Do'kon sozlamalari (mavsumlar, chegaralar) |
| `auth/staff/` | Xodimlar: ro'yxat, qo'shish, bloklash (`PATCH {"is_active": false}`). Faqat egasi |
| `customers/`, `customers/{id}/sales/` | Mijozlar (`?search=`), statistika va xaridlar tarixi |
| `debts/?status=open\|closed\|all`, `debts/{id}/pay/` | Nasiyalar va to'lov qabul qilish |

## Aqlli tavsiyalar (AI)

Tekin AI API'lar bilan ishlaydi. Navbat bilan zaxira: **Groq → Gemini → OpenRouter → qoidaga asoslangan tavsiya**.
Model "band" (429/5xx) yoki 8 soniyada javob bermasa, boshqa model yoki provayderga o'tiladi; band model 90 soniya chetlab o'tiladi.

Ulash: `backend/.env` fayliga bitta yoki bir nechta kalit yozing va ilovani qayta oching.

```
GROQ_API_KEY=...        # console.groq.com
GEMINI_API_KEY=...      # aistudio.google.com
OPENROUTER_API_KEY=...  # openrouter.ai
# Ixtiyoriy: o'z modelingizni birinchi o'ringa qo'yish: GROQ_MODEL, GEMINI_MODEL, OPENROUTER_MODEL
```

Model nomlari tez-tez o'zgaradi, shuning uchun har provayderda bir nechta model bor (`config/settings.py`).
Model yo'qolsa (404) keyingisi sinaladi, ro'yxat tugasa provayderning `/models` ro'yxatidan mosi avtomatik topiladi.
Bitta model band bo'lsa (429/503), shu provayderning boshqa modeli sinaladi, keyin navbatdagi provayderga o'tiladi.

| Imkoniyat | Qayerda | AI bo'lmasa |
|---|---|---|
| Astatka bo'yicha tavsiya (chegirma, ko'chirish, aksiya, kutish, qaytarish) | Astatka → "Nega xavfli?" | Qoida bo'yicha tavsiya |
| Buyurtma rejasi: qachon tugaydi, nechta olish kerak | "Buyurtma rejasi" oynasi | Hisob o'zi o'zgarmaydi, xulosa qoida bo'yicha yoziladi |
| Tovar nomidan kategoriya, mavsum, rang va o'lcham taklifi | Yangi tovar → "To'ldirish" | Nomdagi kalit so'zlar bo'yicha |
| Savol-javob yordamchisi | Har sahifada "Yordamchi" tugmasi | "Hozir javob bera olmadi" xabari |

Astatka va buyurtma tavsiyalari **fonda** (har 3 soatda) tayyorlanib bazaga yoziladi, sahifa AI'ni kutmaydi.
Cron uchun: `uv run python manage.py refresh_advice`. Holatni Sozlamalar → "Aqlli tavsiyalar" kartasida ko'rasiz.
Raqamlar (sotuv tezligi, qoldiq, buyurtma soni) har doim bazadan hisoblanadi; AI faqat tushuntiradi va tavsiya beradi.

## Keyingi qadamlar

1. To'liq inventarizatsiya oynasi.
2. Chekni Telegram yoki SMS orqali mijozga yuborish.
3. Nakladnoy rasmidan kirim, tovar rasmlari, Excel'dan yuklash.
4. Mijozlar uchun bonus va chegirma tizimi.
5. Production: gunicorn, statik fayllar, HTTPS, zaxira nusxa, login hisoblagichi uchun umumiy cache (Redis).
