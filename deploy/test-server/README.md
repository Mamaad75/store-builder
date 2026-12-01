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

> **آخرین به‌روزرسانی این راهنما: ۱۰ آذر ۱۴۰۵.** این نسخه شامل این بخش‌هاست:
> * دامنه‌ی اختصاصی فروشگاه‌ها (مرحله‌ی ۱۱)؛
> * جدول‌ها و تب‌های تازه‌ی پنل؛
> * منوی کناری گروه‌بندی‌شده.
>
> * mirror آروان برای ساختن ایمیج‌ها (`APT_MIRROR`، مرحله‌ی ۷)؛
> * انتقال به دامنه‌ی خودتان پشت ابرآروان (مرحله‌ی ۱۲، اختیاری).
>
> مهاجرت‌های پایگاه داده هنگام `up` خودکار اجرا می‌شوند.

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
همه‌ی دستورهای بعدی با `$DC` نوشته شده‌اند. `$DC` یک متغیر است و **با هر ورود تازه‌ی SSH پاک می‌شود**. هر بار که وارد سرور شدید، اول این دو دستور را بزنید:
```bash
cd ~/store-builder
```
```bash
DC="./deploy/test-server/dc.sh"
```
* اسکریپت `dc.sh` همان `docker compose` با فایل‌های این سرور است.
* اگر `$DC` را فراموش کنید، خطای `up: command not found` یا `Command 'logs' not found` می‌بینید؛ دو دستور بالا را دوباره بزنید.
* بدون متغیر هم کار می‌کند: `./deploy/test-server/dc.sh ps`
سرورهای داخل ایران به مخزن Debian (`deb.debian.org`) دسترسی ندارند و ساخت با خطای `Connection failed` و `Unable to locate package openssl` متوقف می‌شود. برای همین در `.env.production` باید mirror آروان تنظیم باشد. اول بررسی کنید که سرور به mirror دسترسی دارد (باید `200` چاپ شود):
```bash
curl -sL -o /dev/null -w "%{http_code} %{url_effective}\n" https://mirror.arvancloud.ir/debian/dists/bookworm/InRelease
```
اگر خط `APT_MIRROR` در `.env.production` نیست، اضافه‌اش کنید:
```bash
grep -q '^APT_MIRROR=' .env.production || echo 'APT_MIRROR=https://mirror.arvancloud.ir' >> .env.production
```

ایمیج‌ها را **یکی‌یکی** بسازید؛ ساختن هم‌زمان برای ۲ گیگابایت RAM زیاد است. هر کدام چند دقیقه طول می‌کشد.
```bash
$DC build api && $DC build migrate && $DC build app
```
اگر `pnpm install` یا `npm install` با خطای شبکه یا 403 متوقف شد، در `.env.production` مقدار `NPM_REGISTRY` را روی یک mirror (مثلاً `https://registry.npmmirror.com`) بگذارید و دوباره بسازید. اگر باز خطا داد، خروجی را برای من بفرستید.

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

## ۱۱. آزمایش دامنه‌ی اختصاصی فروشگاه (اختیاری؛ یک دامنه‌ی واقعی لازم است)
فروشنده‌ها برای اینماد و درگاه پرداخت باید فروشگاه را روی دامنه‌ی خودشان داشته باشند. برای آزمایش این بخش، یک دامنه یا زیردامنه‌ای لازم است که DNS آن دست شماست (مثلاً `test.yourdomain.ir` در ابرآروان).

**۱. افزودن دامنه در پنل.** در پنل فروشگاهی که منتشر شده و زیردامنه دارد، از منوی «سایت و ظاهر» به «دامنه‌ی اختصاصی» بروید. دامنه را بنویسید و «افزودن دامنه» را بزنید. پنل دو رکورد نشان می‌دهد.

**۲. ساختن رکوردها در پنل DNS** (مثلاً ابرآروان):

| نوع | نام | مقدار |
|---|---|---|
| TXT | `_storebuilder.<دامنه>` | `storebuilder-verify=…` (دقیقاً همان مقدار پنل) |
| CNAME | `<دامنه>` | `<زیردامنه‌ی فروشگاه>.95-38-176-68.sslip.io` |

* **دامنه‌ی بدون زیردامنه** (مثل `yourdomain.ir`) نمی‌تواند CNAME بگیرد. به‌جای آن یک رکورد **A** با مقدار `95.38.176.68` بسازید.
* **در ابرآروان، پروکسی (ابر نارنجی) را برای این رکورد خاموش کنید** (ابر خاکستری / فقط DNS). وقتی روشن باشد، دامنه به IP سرورهای آروان اشاره می‌کند، نه به سرور ما، و بررسی خطای «به سرور ما اشاره نمی‌کند» می‌دهد.

**۳. فعال کردن.** چند دقیقه صبر کنید و در پنل «بررسی رکوردها» را بزنید. وقتی هر دو رکورد درست باشند، وضعیت «فعال» می‌شود. از سرور هم می‌توانید ببینید رکوردها دیده می‌شوند:
```bash
$DC exec caddy nslookup -type=TXT _storebuilder.<دامنه>
```
```bash
$DC exec caddy nslookup <دامنه>
```

**۴. بررسی اجازه‌ی صدور گواهی.** Caddy پیش از گرفتن گواهی از API می‌پرسد. برای یک دامنه‌ی فعال پاسخ باید `{"ok":true}` باشد و برای هر نام دیگری خطای 404:
```bash
$DC exec caddy wget -qO- "http://api:4000/api/internal/tls/ask?domain=<دامنه>"
```

**۵. دیدن فروشگاه.** `https://<دامنه>` را باز کنید.
* روی این سرور، گواهی از همان CA داخلی صادر می‌شود، پس مرورگر فقط با گواهی مرحله‌ی ۸ به آن اعتماد می‌کند. در production همین دامنه گواهی عمومی Let's Encrypt می‌گیرد.
* نشانی زیردامنه‌ی فروشگاه حالا خودکار به این دامنه منتقل می‌شود (۳۰۱).
* در «روش‌های پرداخت»، نشانی بازگشت درگاه با همین دامنه نوشته می‌شود.

**اگر فعال نشد:**

| پیام پنل | دلیل معمول |
|---|---|
| رکورد TXT پیدا نشد | رکورد هنوز در DNS دیده نمی‌شود (تا چند ساعت)، یا نام یا مقدار آن با پنل یکی نیست |
| به سرور ما اشاره نمی‌کند | پروکسی آروان روشن است، یا CNAME یا A به جای دیگری اشاره می‌کند |
| خطای DNS | سرور به DNS دسترسی ندارد. خروجی `$DC exec api node -e "require('dns').promises.resolve4('google.com').then(console.log, console.error)"` را برای من بفرستید |

* **محدودیت بررسی:** بررسی‌ها محدود به ۲۰ بار در هر ۱۰ دقیقه برای هر فروشگاه است.
* **تأخیر cache:** هر تغییر در دامنه تا ۳۰ ثانیه طول می‌کشد تا همه‌جا دیده شود.

## ۱۲. انتقال به دامنه‌ی خودتان پشت ابرآروان (اختیاری)
با این کار، سایت روی دامنه‌ی خودتان (مثلاً `yourdomain.ir`) با گواهی معتبر آروان باز می‌شود. دیگر نصب گواهی مرحله‌ی ۸ روی کامپیوترها لازم نیست.

**چطور کار می‌کند:**
* **دامنه‌ی پلتفرم و زیردامنه‌ی فروشگاه‌ها:** از پروکسی آروان رد می‌شوند و گواهی‌شان را آروان می‌دهد.
* **دامنه‌ی اختصاصی فروشنده‌ها:** از آروان شما رد **نمی‌شوند**. فروشنده رکورد A را مستقیم به IP سرور می‌زند و Caddy از Let's Encrypt برایش گواهی می‌گیرد.

در مثال‌های زیر، به‌جای `yourdomain.ir` دامنه‌ی خودتان را بنویسید.

**۱. رکوردهای DNS در پنل آروان:**

| نوع | نام | مقدار | پروکسی (ابر) |
|---|---|---|---|
| A | `@` | `95.38.176.68` | روشن |
| A | `*` | `95.38.176.68` | روشن |

رکورد `*` زیردامنه‌ی همه‌ی فروشگاه‌ها، `www` و `media` (تصاویر) را پوشش می‌دهد.

**۲. تنظیمات آروان برای این دامنه:**
* **SSL:** گواهی را برای `yourdomain.ir` و `*.yourdomain.ir` فعال کنید.
* **اتصال آروان به سرور اصلی (origin):** HTTPS باشد، **بدون** بررسی سخت‌گیرانه‌ی گواهی، چون سرور ما گواهی CA داخلی Caddy دارد.
* **cache:** برای این دامنه cache صفحه‌ها را خاموش کنید، یا روی «پیروی از هدرهای سرور اصلی» بگذارید. اگر آروان صفحه‌ها را cache کند، ممکن است صفحه‌ی یک کاربر به کاربر دیگری نشان داده شود.

**۳. فهرست IPهای آروان.** سرور باید بداند کدام درخواست‌ها از آروان می‌آید تا IP واقعی کاربر را بخواند. وگرنه محدودیت ورود همه‌ی کاربرها را یک نفر حساب می‌کند. بررسی کنید فهرست از سایت آروان گرفته می‌شود:
```bash
curl -s https://www.arvancloud.ir/fa/ips.txt | grep -E '^[0-9.]+/[0-9]+$'
```
باید چند خط مثل `185.143.232.0/22` چاپ شود. اگر چیزی چاپ نشد، فهرست را از صفحه‌ی «IPهای ابرآروان» در سایت آروان پیدا کنید و برای من بفرستید.

**۴. تنظیمات `.env.production`.** اول مقدارهای قبلی این متغیرها را پاک کنید:
```bash
sed -i '/^APP_ROOT_DOMAIN=/d;/^S3_PUBLIC_BASE_URL=/d;/^EDGE_TRUSTED_PROXIES=/d;/^CUSTOM_DOMAIN_ORIGIN_IPS=/d;/^CUSTOM_DOMAIN_ISSUER=/d' .env.production
```
دامنه‌ی خودتان را در متغیر `D` بگذارید:
```bash
D=yourdomain.ir
```
بعد این پنج خط را یکی‌یکی بزنید:
```bash
echo "APP_ROOT_DOMAIN=$D" >> .env.production
```
```bash
echo "S3_PUBLIC_BASE_URL=https://media.$D/storebuilder-media" >> .env.production
```
```bash
echo "EDGE_TRUSTED_PROXIES=$(curl -s https://www.arvancloud.ir/fa/ips.txt | grep -E '^[0-9.]+/[0-9]+$' | tr '\n' ' ')" >> .env.production
```
```bash
echo "CUSTOM_DOMAIN_ORIGIN_IPS=95.38.176.68" >> .env.production
```
```bash
echo "CUSTOM_DOMAIN_ISSUER=acme" >> .env.production
```
بررسی (رمزها چاپ نمی‌شوند):
```bash
grep -E '^(APP_ROOT_DOMAIN|S3_PUBLIC_BASE_URL|EDGE_TRUSTED_PROXIES|CUSTOM_DOMAIN_ORIGIN_IPS|CUSTOM_DOMAIN_ISSUER)=' .env.production
```
* `EDGE_TRUSTED_PROXIES`: IPهای آروان. Caddy فقط از این IPها هدر `X-Forwarded-For` را می‌پذیرد.
* `CUSTOM_DOMAIN_ORIGIN_IPS`: IP سرور. پنل به فروشنده‌ها رکورد A با همین IP نشان می‌دهد و بررسی DNS با آن مقایسه می‌کند، نه با IP آروان.
* `CUSTOM_DOMAIN_ISSUER=acme`: دامنه‌ی فروشنده‌ها گواهی Let's Encrypt می‌گیرد.

**۵. اجرا.** ایمیج‌ها لازم نیست دوباره ساخته شوند:
```bash
$DC up -d
```
```bash
$DC exec caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
```
باید `Valid configuration` چاپ شود. بعد، این بار بدون `-k`:
```bash
curl -s https://$D/api/ready
```
پاسخ باید `{"status":"ready",...}` باشد.

**۶. بررسی IP واقعی.** یک بار در سایت وارد شوید، بعد:
```bash
$DC logs --since 5m caddy | grep -o '"client_ip":"[^"]*"' | sort | uniq -c
```
باید IP خودتان دیده شود (همانی که سایتی مثل `ifconfig.me` نشان می‌دهد)، نه IPهای آروان.

**نکته‌ها:**
* زیردامنه‌ی فروشگاه‌هایی که قبلاً ساخته‌اید خودکار روی دامنه‌ی تازه کار می‌کند (`<زیردامنه>.yourdomain.ir`).
* تصویرهایی که قبلاً آپلود شده‌اند ممکن است هنوز نشانی `sslip.io` داشته باشند. برای آزمایش، تصویر تازه آپلود کنید.
* اگر ورود کار نکرد، یک بار cookieهای مرورگر را برای این دامنه پاک کنید.

## به‌روزرسانی به آخرین کد
۱. پیش از به‌روزرسانی، یک نسخه‌ی پشتیبان از پایگاه داده بگیرید (در `/root` یا هر پوشه‌ای که می‌خواهید):
```bash
BACKUP_MODE=compose COMPOSE_ARGS="-f docker-compose.prod.yml -f deploy/test-server/docker-compose.test-server.yml --env-file .env.production" BACKUP_DIR=$HOME/backups bash scripts/backup.sh
```
۲. کد تازه را بگیرید و ببینید چه تغییرهایی آمده است:
```bash
git fetch origin claude/confident-davinci-mcf5d0 && git log --oneline HEAD..FETCH_HEAD | head -20
```
```bash
git merge --ff-only FETCH_HEAD
```
۳. ایمیج‌ها را یکی‌یکی بسازید و سرویس‌ها را دوباره بالا بیاورید. سرویس `migrate` مهاجرت‌های تازه‌ی پایگاه داده را خودکار اجرا می‌کند:
```bash
$DC build api && $DC build migrate && $DC build app && $DC up -d
```
۴. بررسی کنید و جای خالی دیسک را آزاد کنید:
```bash
$DC ps -a --format '{{.Service}} {{.Status}}'
```
* `migrate` باید با کد `0` تمام شده باشد و بقیه `healthy` باشند.
* اگر `migrate` خطا داد، خروجی `$DC logs migrate` را بفرستید. پشتیبان مرحله‌ی ۱ آماده‌ی بازگردانی است.
```bash
docker builder prune -af && docker image prune -f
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
