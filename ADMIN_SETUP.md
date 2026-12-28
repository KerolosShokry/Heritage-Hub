# إعداد لوحة تحكم Heritage Hub (آمنة وبدون قاعدة بيانات تتوقف)

تم بناء لوحة التحكم في `/admin.html` بحيث:
- **لا تعتمد على Supabase أو أي قاعدة بيانات تنام (Zero Auto-Pause)**.
- **الدخول محمي على السيرفر فقط** (Vercel Serverless Functions + `scrypt` Hash + `HTTP-only` Cookie موقَّعة بـ `HMAC-SHA256` + حماية CSRF).
- **البيانات تُحفَظ مباشرة داخل مستودع GitHub** في `data/places.json` والصور المرفوعة في `assets/Pics/`، ويقوم Vercel بنشر كل تعديل تلقائيًا خلال ~15–30 ثانية.

## خطوات التفعيل لمرة واحدة (5 دقائق)

### 1. توليد كلمة المرور المشفرة ومفتاح الجلسة
افتح الطرفية (Terminal) داخل مجلد المشروع وشغّل:
```bash
node scripts/hash-password.js "اكتب-كلمة-مرور-قوية-جداً"
```
سيطبع لك قيمتين: `ADMIN_PASSWORD_HASH` و`SESSION_SECRET`.

### 2. إنشاء GitHub Fine-Grained Token
1. ادخل على **GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. اختر **Repository access → Only select repositories** ثم اختر مستودع **Heritage-Hub** فقط.
3. تحت **Repository permissions → Contents** اختر **Read and write**.
4. انسخ الـ Token (يبدأ بـ `github_pat_`).

### 3. إضافة متغيرات البيئة في Vercel
من **Vercel → Project → Settings → Environment Variables** أضف:

| المتغير | القيمة |
|---|---|
| `ADMIN_USERNAME` | اسم المستخدم الخاص بك (مثال: `kerolos`) |
| `ADMIN_PASSWORD_HASH` | القيمة الناتجة من السكريبت (`salt:hash`) |
| `SESSION_SECRET` | المفتاح العشوائي الناتج من السكريبت |
| `GITHUB_REPO` | بصيغة `OWNER/REPO` (مثال: `KerolosShokry/Heritage-Hub`) |
| `GITHUB_BRANCH` | `main` (أو اسم الفرع المستخدم للنشر) |
| `GITHUB_TOKEN` | الـ Fine-grained Token من الخطوة 2 |

> [!WARNING]
> **لا تكتب أي من هذه القيم داخل ملفات HTML أو JS أو ترفعها على GitHub.** مكانها الوحيد هو Vercel Environment Variables.

### 4. إعادة النشر (Redeploy) والدخول
بعد حفظ المتغيرات في Vercel، اعمل **Redeploy** مرة واحدة، ثم افتح:
```
https://www.heritage-hub-eg.site/admin.html
```
ومنها تقدر:
- إضافة أو تعديل أو حذف **المتاحف** و**Open Air Sites** (ورفع الصور مباشرة إلى `assets/Pics/`).
- إنشاء تصنيفات جديدة في أي وقت وتظهر تلقائيًا كفلاتر في `places.html`.
- أي مكان جديد يحصل فورًا على صفحته الخاصة عبر `place.html?id=<slug>` بينما تبقى صفحات المتاحف الـ 12 القديمة شغالة كما هي.
