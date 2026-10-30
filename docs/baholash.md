# Maxzan: xalqaro mezonlar bo'yicha baholash

Sana: 23-oktyabr, 2026 · Versiya: MVP (dizayn v4)

Baholash beshta mezon bo'yicha o'tkazildi. Har bir xulosa o'lchov yoki tekshiruv natijasiga tayanadi; raqamlar shu sanada olingan.

| Mezon | Nimani o'lchaydi | Vosita |
|---|---|---|
| **ISO/IEC 25010:2023** | Dasturiy mahsulot sifati (8 xususiyat) | Quyidagi dalillar asosida ekspert bahosi |
| **WCAG 2.1, AA darajasi** | Qulaylik (nogironligi bor foydalanuvchilar ham ishlata olishi) | axe-core 4.10, Lighthouse |
| **Core Web Vitals / Lighthouse** | Tezlik, eng yaxshi amaliyotlar, SEO | Google Lighthouse 13 (production build) |
| **Nielsen'ning 10 evristikasi** | Foydalanish qulayligi (UX) | Ekspert ko'rigi |
| **OWASP ASVS (1-daraja)** | Asosiy xavfsizlik talablari | Kod ko'rigi |

---

## 1. Lighthouse natijalari (tizimga kirgan holatda)

Telefon rejimi (sekinlashtirilgan 4G va protsessor). Chapda o'zgarishdan oldin, o'ngda keyin:

| Sahifa | Tezlik | Qulaylik | Amaliyot | SEO | LCP | CLS |
|---|---|---|---|---|---|---|
| Kirish | 82 → **95** | 100 | 100 | 91 → **100** | 3,5 s → **2,9 s** | 0,006 |
| Bosh sahifa | 100 → **99** | 100 | 100 | 91 → **100** | 1,2 s | 0,044 |
| Tovarlar | 100 | 100 | 100 | 91 → **100** | 1,2 s | 0,018 |
| Savdo | 100 | 100 | 100 | 91 → **100** | 1,0 s | 0,006 |
| Astatka | 100 | 100 | 100 | 91 → **100** | 1,1 s | 0,006 |
| Hisobotlar | 100 | 100 | 100 | 91 → **100** | 1,0 s | 0,018 |

Kompyuter rejimida oltita sahifaning barchasi **100 / 100 / 100 / 100**, LCP 0,3–0,5 s.

Google'ning "yaxshi" chegaralari: LCP 2,5 s dan kam (kompyuterda bajarildi, telefonda kirish sahifasi 2,9 s), CLS 0,1 dan kam (hammasida bajarildi), TBT 0 ms.

**Nima tuzatildi:** shrift endi sahifa chizilishini to'xtatmaydi; kirish sahifasidagi animatsiya birinchi ko'rinishni kechiktirmaydi; `robots.txt` qo'shildi; mobil logo havolasining nomi ko'rinadigan matnga moslandi; jadvaldagi bo'sh sarlavha nomlandi.

## 2. WCAG 2.1 AA (axe-core)

11 ta oyna tekshirildi: Kirish, Bosh sahifa, Tovarlar, Tovar kartochkasi, Yangi tovar, Savdo, Kirim, Astatka, Ombor, Hisobotlar, Sozlamalar. **Natija: 0 ta buzilish.**

| Talab | Holat |
|---|---|
| 1.4.3 Kontrast (4,5:1) | Bajarildi. Sariq va qizil matnlar to'qlashtirildi, och yashil fon ochroq qilindi |
| 1.4.1 Faqat rang bilan bermaslik | Bajarildi. Holatlar rang, matn va ikonka bilan ko'rsatiladi |
| 2.1.1 Klaviatura | Bajarildi. Hamma amal klaviaturada; Ctrl+K qidiruv strelkalar bilan ishlaydi |
| 2.4.1 Bloklarni o'tkazib yuborish | "Asosiy qismga o'tish" havolasi |
| 2.4.7 Ko'rinadigan fokus | Bajarildi (yashil 3px chiziq) |
| 2.3.3 / prefers-reduced-motion | Tizimda harakat kamaytirilgan bo'lsa, animatsiyalar o'chadi |
| 4.1.2 Nom, rol, qiymat | Formalar nomlangan; modal oynalar `role="dialog"`, Esc bilan yopiladi, fokus ichida aylanadi |
| 2.5.5 Nishon o'lchami | Sensorli ekranlarda tugmalar kamida 44×44 px |

## 3. ISO/IEC 25010 bo'yicha baho

Har bir xususiyat 1–5 shkalada baholandi (5 = to'liq javob beradi).

| Xususiyat | Baho | Dalil | Qolgan kamchilik |
|---|---|---|---|
| Funksional moslik | **4** | Variantli tovar, kirim, savdo, ko'chirish, astatka, hisobot, nasiya, mijozlar, xodimlar ishlaydi; 76 ta backend testi | Inventarizatsiya, nakladnoy rasmidan kirim, Excel eksport hali yo'q |
| Samaradorlik | **5** | Lighthouse tezlik 95–100; API javoblari 0,2–0,7 s (100 tovar, 2 000+ savdo) | Ma'lumot 10 barobar ko'paysa, astatka hisobini keshlash kerak bo'ladi |
| Moslashuvchanlik | **4** | Bitta kod: kompyuter, planshet, telefon (PWA); Docker'da ishga tushadi | Oflayn savdo hali yo'q |
| Foydalanish qulayligi | **5** | WCAG AA 0 buzilish; Ctrl+K, toast xabarlar, bo'sh holatlar, o'zbekcha matnlar | Real do'kon egalari bilan foydalanish testi o'tkazilmagan |
| Ishonchlilik | **4** | Qoldiq faqat harakat orqali o'zgaradi, manfiy bo'la olmaydi; tranzaksiyalar; server xatosida foydalanuvchi chiqarib yuborilmaydi | Zaxira nusxa (backup) va monitoring yo'q |
| Xavfsizlik | **3** | JWT, parol tekshiruvi, har do'kon faqat o'z ma'lumotini ko'radi (test bor) | Pastdagi 5-bo'limga qarang |
| Qo'llab-quvvatlash (maintainability) | **4** | TypeScript `strict`, lint 0 ogohlantirish, 76 backend + 7 frontend test, qoldiq mantig'i bitta joyda (`services.py`) | `styles.css` bitta katta fayl (635 qator); komponent testlari kam |
| Ko'chiriluvchanlik (portability) | **4** | `.env` orqali sozlanadi, SQLite yoki PostgreSQL, Docker | Production sozlamalari (gunicorn, HTTPS) hali yo'q |

**O'rtacha: 4,1 / 5.**

## 4. Nielsen'ning 10 evristikasi

| # | Evristika | Qanday bajarilgan |
|---|---|---|
| 1 | Tizim holati ko'rinadi | Skelet yuklanish, toast xabarlar, savatdagi son, "Saqlanmoqda…" holatlari |
| 2 | Real dunyoga moslik | Do'kon tili: kirim, astatka, nasiya, rang × o'lcham jadvali |
| 3 | Foydalanuvchi nazorati | Esc bilan yopish, "Bekor qilish", chegirmani olib tashlash, tarixi bor tovar o'chirilmaydi, arxivlanadi |
| 4 | Izchillik | Bitta dizayn tizimi: ranglar, radius, tugmalar, ikonkalar |
| 5 | Xatoning oldini olish | Qoldiqdan ko'p sotib/ko'chirib bo'lmaydi; tugagan variant tanlanmaydi; takroriy artikul rad etiladi |
| 6 | Eslab qolish emas, tanib olish | Tovar plitkalari, rang/o'lcham tugmalari, Ctrl+K qidiruv |
| 7 | Moslashuvchanlik va tezlik | Tezkor amallar, Ctrl+K, tayyor o'lcham to'plamlari |
| 8 | Minimalist dizayn | Bosh sahifada faqat qaror uchun kerakli ma'lumot |
| 9 | Xatoni tushunish va tuzatish | Xatolar o'zbekcha va aniq ("omborda yetarli emas (bor: 3)") |
| 10 | Yordam | Astatka qoidasi tushuntirilgan, "Nega xavfli?" paneli; to'liq qo'llanma hali yo'q |

## 5. Xavfsizlik (OWASP ASVS, 1-daraja)

| Bajarilgan | Hali qilinishi kerak (production'dan oldin) |
|---|---|
| Parol xeshlanadi, minimal uzunlik va faqat raqam taqiqlanadi | Login hisoblagichini production'da umumiy cache'ga (Redis) o'tkazish |
| Brute-force himoyasi: 5 noto'g'ri urinish → 15 daqiqa blok (test bor) | |
| Har so'rov foydalanuvchi do'koniga cheklangan (avtomatik test bor) | `DJANGO_DEBUG=false` va kuchli `DJANGO_SECRET_KEY` production'da majburiy |
| JWT: 15 daqiqalik kirish tokeni, 30 kunlik yangilash tokeni | Tokenni `localStorage` o'rniga HttpOnly cookie'da saqlash (XSS xavfini kamaytiradi) |
| SQL so'rovlar faqat Django ORM orqali | HTTPS, xavfsizlik sarlavhalari (CSP, HSTS) |
| Rollar: sotuvchi tannarx, foyda, kirim, hisobot va sozlamalarni ko'rmaydi (API 403, test bor) | Harakatlar jurnali (kim nimani o'zgartirdi) foydalanuvchi interfeysida |

## 6. Dizayn va animatsiya bo'yicha o'zgarishlar (v4)

- Sahifa endi butun ekran kengligini egallaydi; 2K/4K ekranlarda 1840 px dan keng bo'lsa markazda turadi.
- Bosh sahifada salomlashuv banneri: vaqtga qarab "Xayrli tong/kun/kech", bugungi tushum sanalib chiqadi, fonda suzib yuruvchi kub logolar va 14 kunlik tushum chizig'i.
- KPI kartalarda 14 kunlik trend chiziqlari chizilib chiqadi; ikonka kursor kelganda "sakraydi", kartadan yorug'lik o'tadi.
- Grafik ustuniga kursor kelganda kun, tushum va foyda ko'rinadi.
- Donut grafigi bo'laklari navbat bilan chizilib chiqadi.
- Amallardan keyin pastki burchakda toast xabar chiqadi (savdo, kirim, chegirma, ko'chirish, sozlamalar).
- Savdo saqlanganda tasdiq belgisi chizilib chiqadi; savatdagi son o'zgarganda sakraydi.

## 7. Tavsiyalar (keyingi qadamlar, muhimligi bo'yicha)

1. Production xavfsizligi: kirishni cheklash, DEBUG o'chirish, HTTPS, HttpOnly cookie.
2. 3–5 ta haqiqiy do'kon egasi bilan foydalanish testi (SUS so'rovnomasi bilan) va natijaga qarab tuzatish.
3. Zaxira nusxa va xatolarni kuzatish (masalan, Sentry).
4. `styles.css` ni komponentlar bo'yicha bo'lish va komponent testlarini qo'shish.
5. Nasiya va inventarizatsiya oynalari.

## Qayta o'lchash

```bash
cd backend && uv run pytest                    # 76 ta backend testi
cd frontend && npm run check                   # TypeScript strict + lint + 7 ta unit test
cd frontend && npm run build && npm run preview  # keyin Lighthouse: http://localhost:4173
```
