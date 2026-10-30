# Maxzan: taqdimot nutqi (3 kishi)

Davomiyligi: taxminan 7 daqiqa + savol-javob. Rollar MOS jamoasi hujjatidagidek:

| Kim | Rol | Nima haqida gapiradi | Vaqt |
|---|---|---|---|
| **Sarvar** | PM, Product Owner, backend (tovar, kirim, astatka) | Muammo, yechim, bozor, reja, yakun | ~2,5 daq |
| **Xudoyshukur** | Frontend (React), Figma dizayn | Dizayn va jonli demo | ~2,5 daq |
| **Diyorbek** | Scrum Master, backend (auth, savdo, nasiya), QA | Ish jarayoni, arxitektura, sifat | ~2 daq |

Tartib: Sarvar ochadi → Xudoyshukur demo ko'rsatadi → Diyorbek texnik qism → Sarvar yakunlaydi.

---

## 1. Sarvar: kirish va muammo (~1,5 daq)

> Assalomu alaykum. Biz TATU Dasturiy injiniring fakultetidan MOS jamoasimiz. Men Sarvar Safarboyev, loyiha menejeri va product owner'man. Bugun sizga **Maxzan** loyihasini taqdim qilamiz.
>
> "Maxzan" so'zi xazina, g'azna degan ma'noga yaqin. Bizning nazarimizda do'konning xazinasi uning omboridagi tovar.
>
> Muammo shunday. O'zbekistonda kiyim, oyoq kiyim va sumka sotadigan kichik do'konlar ko'p. Ularda bitta model, masalan bitta ko'ylak, 3 xil rang va 5 xil o'lchamda keladi, ya'ni 15 ta alohida tovar bo'ladi. Ko'p do'konlar hisobni daftarda yoki Excel'da yuritadi. Natijada egasi qaysi o'lcham tugaganini, qaysi tovar oylab sotilmay pul muzlatib turganini va qaysi tovarning mavsumi o'tib ketayotganini vaqtida bilmaydi.
>
> Maxzan shu savollarga javob beradi: omborda nima bor, nima yaxshi sotilyapti, nima sotilmayapti va nima qilish kerak.

## 2. Sarvar: yechim va farqimiz (~1 daq)

> Bozorda BILLZ, MoySklad, UMAG kabi tizimlar bor. Biz ularning hamma funksiyasini takrorlamoqchi emasmiz. Maxzan uchta narsaga urg'u beradi:
>
> 1. **Rang × o'lcham variantlarini qulay hisoblash.** Bu kiyim do'koni uchun eng kerakli narsa.
> 2. **Astatka va mavsum tahlili.** Tizim uzoq sotilmagan tovarni va unda qancha pul turib qolganini ko'rsatadi.
> 3. **Sodda interfeys.** Kichik do'kon egasi o'qishsiz tushunadigan va telefondan ishlata oladigan bo'lsin.
>
> Hozir birinchi ishlaydigan versiya, ya'ni MVP tayyor. Uni Xudoyshukur ko'rsatib beradi.

---

## 3. Xudoyshukur: dizayn (~0,5 daq)

> Men Xudoyshukur, frontend va dizayn bo'yicha javobgarman.
>
> Dizaynda ikki asosiy rang bor: to'q yashil va yorqin yashil. Yashil o'sish va pulni bildiradi. Ogohlantirish uchun sariq, xavf uchun qizil rang ishlatamiz. Holat faqat rang bilan emas, yozuv va belgi bilan ham ko'rsatiladi, chunki hamma ham ranglarni bir xil ajratmaydi.
>
> Ilova veb-ilova (PWA). Uni alohida o'rnatish shart emas, lekin telefonda oddiy ilova kabi ishlaydi. Kompyuterda yon menyu, telefonda pastki menyu chiqadi.

## 4. Xudoyshukur: jonli demo (~2 daq)

*(Ekranda ilovani ochadi.)*

> **Kirish.** Tizimga telefon raqam va parol bilan kiramiz, chunki do'kon egalari uchun eng tanish usul shu.
>
> **Bosh sahifa.** Bu yerda nechta model va variant borligini, jami qoldiqni va ombordagi tovar tannarx bo'yicha qancha turishini ko'ramiz. Kam qolgan va tugagan variantlar soni ham shu yerda.
>
> **Yangi tovar qo'shamiz.** Nomini, artikulini, narxini yozamiz va ustama foizi o'zi hisoblanadi. Endi asosiysi: ranglarni tanlaymiz, masalan oq va qora. O'lchamlar uchun tayyor to'plam bor: kiyim, oyoq kiyim, shim. Bosamiz va tizim rang × o'lcham jadvalini o'zi yasaydi. Har bir katakka nechta kelganini yozamiz. Kerak bo'lmagan variantni o'chiramiz. Saqlaymiz.
>
> **Tovar kartochkasi.** Mana shu jadval eng muhim ko'rinish: qatorda rang, ustunda o'lcham, katakda qoldiq. Kam qolgani sariq, tugagani kulrang. Pastda har bir kirim va o'zgarish tarixi.
>
> **Kirim.** Yangi tovar kelganda shu oynada xuddi shunday jadvalga sonlarni yozamiz va qoldiq avtomatik oshadi.
>
> *(Telefonda yoki telefon o'lchamida ko'rsatadi.)* Telefonda ham xuddi shunday ishlaydi.

---

## 5. Diyorbek: ish jarayoni (~0,5 daq)

> Men Diyorbek, jamoada Scrum Master'man, backend va sifat nazorati bo'yicha ishlayman.
>
> Biz Scrum bo'yicha ikki haftalik sprintlarda ishlaymiz. Birinchi sprint maqsadi rang va o'lcham variantli tovar qo'shish edi va u bugun siz ko'rgan ko'rinishda ishlayapti.

## 6. Diyorbek: arxitektura va xavfsizlik (~1 daq)

> Texnik tomondan backend Django va Django REST Framework'da, ma'lumotlar bazasi PostgreSQL, frontend React va TypeScript'da. Hammasi Docker'da ishga tushadi.
>
> Ikki muhim qaror bor. Birinchisi: **qoldiq to'g'ridan-to'g'ri o'zgartirilmaydi.** Har bir o'zgarish (kirim, savdo, tuzatish) alohida harakat sifatida yoziladi. Shuning uchun istalgan vaqtda "bu 5 dona qayerdan keldi?" degan savolga javob bor va qoldiq manfiy bo'lib qolmaydi.
>
> Ikkinchisi: **har bir do'kon faqat o'z ma'lumotini ko'radi.** Kelajakda yuzlab do'kon bitta tizimda ishlaganda bu juda muhim.

## 7. Diyorbek: sifat (~0,5 daq)

> Sifat uchun avtomatik testlar yozdik: hozir 76 ta backend testi bor. Ular ro'yxatdan o'tish, kirish, tovar va variantlar, kirim, qoldiq manfiy bo'lmasligi, do'konlar bir-birining ma'lumotini ko'ra olmasligi, sotuvchi tannarx va foydani ko'rmasligi, login blokirovkasi, nasiya to'lovlari va mijozlarni tekshiradi. Testlar har ikki bazada, SQLite va PostgreSQL'da o'tadi.

---

## 8. Sarvar: reja va yakun (~1 daq)

> Keyingi sprintlarda quyidagilarni qo'shamiz:
>
> - **Savdo (kassa):** tez sotish va qoldiqdan avtomatik ayirish.
> - **Astatka:** qaysi tovar necha kundan beri sotilmayapti, unda qancha pul turibdi va nima qilish kerak (chegirma, ko'chirish).
> - **Nasiya va hisobotlar:** qarzlar, tushum va foyda alohida-alohida.
> - **Nakladnoy rasmidan kirim:** rasm yuklanadi, tizim qatorlarni o'qiydi, foydalanuvchi tekshirib tasdiqlaydi.
>
> Maqsadimiz yanvar oyigacha 5 ta haqiqiy do'konda sinovdan o'tkazish va ularning fikri asosida mahsulotni yaxshilash.
>
> Maxzan do'kon egasiga shunchaki hisob emas, to'g'ri qaror qabul qilishga yordam beradigan vosita bo'lishini xohlaymiz. E'tiboringiz uchun rahmat, savollaringizga tayyormiz.

---

## Savol-javobda kim javob beradi

| Savol mavzusi | Javob beradi |
|---|---|
| G'oya, bozor, raqobatchilar, narx, reja | Sarvar |
| Dizayn, ekranlar, telefonda ishlash, foydalanish qulayligi | Xudoyshukur |
| Texnologiyalar, xavfsizlik, testlar, jamoa ishi | Diyorbek |
| Tovar, kirim, qoldiq qanday hisoblanadi | Sarvar |
| Savdo, nasiya, kirish (auth) | Diyorbek |

## Tayyorlanish uchun eslatma

- Demodan oldin ilovani oching va demo hisob bilan kiring: **+998 90 111 22 33**, parol **maxzan2026**.
- Yangi tovarni demo paytida qo'shish uchun nomini oldindan tanlab qo'ying (masalan, "Polo futbolka").
- Raqobatchilar haqidagi fikrlar hali to'liq tekshirilmagan. Shuning uchun "ularda yo'q" demang, "biz bunga ko'proq urg'u beramiz" deng.
