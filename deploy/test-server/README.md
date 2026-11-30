# استقرار آزمایشی روی یک سرور کوچک (بدون دامنه)

این راهنما برای **آزمایش** است: یک سرور با ۲ vCPU، ۲ گیگابایت RAM و ۲۵ گیگابایت دیسک (IP: `95.38.176.68`)، بدون دامنه و بدون فضای ذخیره‌سازی ابری.
**برای production نیست.** دلیل‌ها در بخش «محدودیت‌ها» در پایین آمده است.

## چه چیزی با production فرق دارد؟

| | آزمایش (این راهنما) | production |
|---|---|---|
| دامنه | `95-38-176-68.sslip.io`: سرویس رایگان sslip.io این نام و هر زیردامنه‌اش را به IP سرور برمی‌گرداند | دامنه‌ی خودمان |
| گواهی TLS | CA داخلی Caddy؛ گواهی ریشه را یک بار روی کامپیوتر خودتان نصب می‌کنید | گواهی عمومی wildcard (DNS-01) |
| تصاویر | MinIO روی همین سرور، فقط‌خواندنی در `https://media.<دامنه>` | فضای S3 بیرونی |
| Caddy | ایمیج رسمی + Caddyfile مخزن (بدون build؛ دانلود ماژول‌های Go از ایران معمولاً ممکن نیست) | ایمیج ساخته‌شده با ماژول DNS |
| حافظه | محدودیت‌های کوچک‌تر + swap | ۴ vCPU / ۸ GB |

فایل‌های این روش همه در `deploy/test-server/` هستند و چیزی در تنظیمات production تغییر نمی‌کند.

---

## ۰. پیش‌نیاز
* **سیستم‌عامل Ubuntu 24.04.** نسخه‌ی 22.04 هم کار می‌کند، ولی باید Docker Compose جدیدتر نصب کنید (مرحله‌ی ۳).
* **دسترسی SSH** با کاربری که `sudo` دارد. همه‌ی دستورها را **روی سرور** اجرا کنید.
* **امنیت:** ورود با کلید SSH امن‌تر از رمز است. رمز root را جایی ننویسید.

## ۱. فایروال
```bash
sudo ufw allow OpenSSH
```
```bash
sudo ufw allow 80,443/tcp
```
```bash
sudo ufw --force enable
```
فقط پورت‌های ۲۲، ۸۰ و ۴۴۳ باز می‌مانند. پایگاه داده، Valkey و MinIO هیچ پورتی بیرون نمی‌دهند.

## ۲. حافظه‌ی swap (۴ گیگابایت)
ساختن ایمیج‌ها (به‌خصوص Next.js) با ۲ گیگابایت RAM بدون swap به کمبود حافظه می‌خورد.
```bash
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
```
```bash
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```
```bash
free -h
```

## ۳. نصب Docker و Git
بسته‌ها از مخزن خود Ubuntu نصب می‌شوند (معمولاً از mirror ایرانی ارائه‌دهنده در دسترس است).
```bash
sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2 docker-buildx git openssl
```
```bash
sudo usermod -aG docker "$USER" && newgrp docker
```
```bash
docker compose version
```
**نسخه‌ی Compose باید 2.24 یا بالاتر باشد.**
اگر پایین‌تر بود (معمولاً روی Ubuntu 22.04)، افزونه‌ی Compose را از GitHub نصب کنید:
```bash
sudo mkdir -p /usr/local/lib/docker/cli-plugins && sudo curl -fsSL https://github.com/docker/compose/releases/download/v2.29.7/docker-compose-linux-x86_64 -o /usr/local/lib/docker/cli-plugins/docker-compose && sudo chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
```

## ۴. mirror برای Docker Hub
Docker Hub معمولاً به IPهای ایران پاسخ نمی‌دهد (خطای 403). یک mirror ایرانی تنظیم کنید.
* نمونه‌ی زیر mirror ابرآروان است.
* اگر ارائه‌دهنده‌ی سرورتان mirror خودش را دارد (مثلاً پارس‌پک)، نشانی آن را از مستندات خودشان بگذارید.
```bash
echo '{ "registry-mirrors": ["https://docker.arvancloud.ir"] }' | sudo tee /etc/docker/daemon.json && sudo systemctl restart docker
```
```bash
docker pull hello-world
```
اگر `hello-world` دانلود نشد، تا وقتی mirror درست کار نکند ادامه ندهید.

## ۵. دریافت کد
```bash
git clone https://github.com/mamaad75/store-builder.git && cd store-builder
```
```bash
git checkout claude/confident-davinci-mcf5d0
```

## ۶. فایل تنظیمات (رمزها روی خود سرور ساخته می‌شوند)
```bash
cp deploy/test-server/env.test-server.example .env.production && chmod 600 .env.production
```
```bash
for k in POSTGRES_PASSWORD VALKEY_PASSWORD S3_SECRET_ACCESS_KEY; do sed -i "s|^$k=.*|$k=$(openssl rand -hex 24)|" .env.production; done
```
```bash
sed -i "s|^S3_ACCESS_KEY_ID=.*|S3_ACCESS_KEY_ID=$(openssl rand -hex 8)|; s|^AUTH_SECRET=.*|AUTH_SECRET=$(openssl rand -base64 32)|" .env.production
```
```bash
grep -c '<generate>' .env.production
```
خروجی آخر باید `0` باشد. محتوای این فایل را جایی نفرستید.

## ۷. ساختن ایمیج‌ها و اجرا
یک میان‌بُر برای همه‌ی دستورهای بعدی:
```bash
DC="docker compose -f docker-compose.prod.yml -f deploy/test-server/docker-compose.test-server.yml --env-file .env.production"
```
ایمیج‌ها را **یکی‌یکی** بسازید؛ ساختن هم‌زمان برای ۲ گیگابایت RAM زیاد است. هر کدام چند دقیقه طول می‌کشد.
```bash
$DC build api && $DC build migrate && $DC build app
```
اگر `pnpm install` با خطای شبکه یا 403 متوقف شد، خروجی را برای من بفرستید تا mirror مخزن npm را اضافه کنم.

ایمیج‌ها حدود ۵ گیگابایت جا می‌گیرند و cache ساخت هم چند گیگابایت دیگر. بعد از ساختن، cache را پاک کنید تا دیسک ۲۵ گیگابایتی پر نشود:
```bash
docker builder prune -af
```

بالا آوردن سرویس‌ها:
```bash
$DC up -d
```
```bash
$DC ps
```
پس از یکی‌دو دقیقه، `postgres`، `api` و `app` باید `healthy` باشند و `migrate` و `minio-init` با کد `0` تمام شده باشند.

بررسی‌ها:
```bash
curl -ks https://95-38-176-68.sslip.io/api/ready
```
پاسخ باید `{"status":"ready",...}` باشد.
```bash
$DC logs api | grep api.listening
```
باید `"environment":"production"` را نشان دهد.
```bash
$DC logs --since 10m | grep '"level":"error"'
```
این یکی باید خالی باشد.

**آزموده‌شده:** این روش با همین فایل‌ها و همین تنظیمات (`95-38-176-68.sslip.io`، MinIO، CA داخلی) پیش از شما روی یک ماشین آزمایشی اجرا شد.
* همه‌ی سرویس‌ها `healthy` شدند و `/api/ready` گزارش `ready` داد.
* مدیر اول با کد دعوت ساخته شد؛ استفاده‌ی دوباره از همان کد رد شد.
* فروشگاه، محصول با تصویر و انتشار روی `testshop.95-38-176-68.sslip.io` کار کرد و تصویر از `media.` در مرورگر بدون خطای امنیتی (CSP) نمایش داده شد.
* مصرف حافظه در حالت بی‌کاری حدود ۶۰۰ مگابایت بود.

## ۸. اعتماد به گواهی آزمایشی روی کامپیوتر خودتان
گواهی ریشه‌ی Caddy را از سرور بیرون بیاورید:
```bash
$DC cp caddy:/data/caddy/pki/authorities/local/root.crt ./caddy-test-root.crt
```
فایل `caddy-test-root.crt` را با `scp` به کامپیوتر خودتان بیاورید و نصب کنید:
* **Windows:** دوبار کلیک ← Install Certificate ← Local Machine ← «Trusted Root Certification Authorities».
* **macOS:** در Keychain Access وارد کنید ← روی گواهی دوبار کلیک کنید ← Trust ← Always Trust.
* **Firefox:** گواهی را جداگانه وارد کنید: Settings ← Certificates ← Import.

بدون این مرحله، مرورگر هشدار امنیتی می‌دهد و تصاویر (از `media.…`) نمایش داده نمی‌شوند.
**پس از پایان آزمایش، این گواهی را از کامپیوترتان پاک کنید.**

## ۹. اولین مدیر (ثبت‌نام فقط با کد دعوت است)
```bash
$DC run --rm --no-deps worker pnpm --silent platform:admin invite "first admin"
```
پیوند ثبت‌نامی که چاپ می‌شود را باز کنید و حساب بسازید. سپس:
```bash
$DC run --rm --no-deps worker pnpm --silent platform:admin grant <نام-کاربری>
```
حالا پنل پلتفرم در `https://95-38-176-68.sslip.io/platform` در دسترس است.
* **دعوت فروشنده‌ها:** صفحه‌ی «دسترسی و بازیابی».
* **ثبت‌نام آزاد برای آزمایش:** کلید همان صفحه.

## ۱۰. چه چیزهایی را آزمایش کنید
* **فروشگاه:** ساخت فروشگاه، چند محصول با تصویر، انتشار با یک زیردامنه. بعد فروشگاه را در `https://<زیردامنه>.95-38-176-68.sslip.io` ببینید.
* **خرید:** یک خرید پرداخت در محل یا کارت‌به‌کارت از گوشی. پرداخت آنلاین و پیامک تا وقتی کلیدهای واقعی‌شان وارد نشده خاموش‌اند.
* **حافظه:** هنگام استفاده، با `docker stats --no-stream` ببینید هیچ سرویسی به سقف حافظه‌اش نزدیک نشده باشد.

## دامنه‌ی اختصاصی روی سرور آزمایشی
* اگر یک دامنه‌ی واقعی به این سرور اشاره کند (رکوردهای TXT و CNAME یا A طبق صفحه‌ی «دامنه‌ی اختصاصی»)، پس از «بررسی رکوردها» فعال می‌شود.
* روی این سرور گواهی‌اش از همان CA داخلی صادر می‌شود، پس مرورگر فقط با گواهی مرحله‌ی ۸ به آن اعتماد می‌کند.
* در production همین دامنه گواهی عمومی Let's Encrypt می‌گیرد.

## به‌روزرسانی به آخرین کد
```bash
git pull && $DC build api && $DC build migrate && $DC build app && $DC up -d
```
```bash
docker image prune -f
```

## خاموش کردن و پاک کردن
خاموش کردن (داده‌ها نگه داشته می‌شوند):
```bash
$DC down
```
پاک کردن همه‌چیز، شامل پایگاه داده و تصاویر:
```bash
$DC down -v
```

## محدودیت‌ها (چرا این production نیست)
* **حافظه:** ۲ گیگابایت RAM برای همه‌ی سرویس‌ها کم است. زیر بار واقعی کند می‌شود یا سرویسی از کار می‌افتد. اندازه‌ی پیشنهادی production در `docs/production/PRODUCTION_READINESS_CHECKLIST.md` (بخش A3) آمده است.
* **گواهی:** گواهی آزمایشی برای خریدار واقعی قابل‌قبول نیست؛ production دامنه و گواهی عمومی می‌خواهد.
* **پشتیبان‌گیری:** تصاویر و پایگاه داده روی یک دیسک‌اند و هیچ پشتیبان بیرونی‌ای ندارند. پشتیبان‌گیری production در `docs/runbook.md` آمده است.
* **وابستگی به sslip.io:** این سرویس شخص ثالث است. اگر در دسترس نباشد، نام‌ها resolve نمی‌شوند.
