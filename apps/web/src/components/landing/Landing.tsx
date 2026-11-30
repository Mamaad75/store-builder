import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CreditCardIcon from "@mui/icons-material/CreditCard";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import GroupsIcon from "@mui/icons-material/Groups";
import InsightsIcon from "@mui/icons-material/Insights";
import Inventory2Icon from "@mui/icons-material/Inventory2";
import LocalOfferIcon from "@mui/icons-material/LocalOffer";
import LocalShippingIcon from "@mui/icons-material/LocalShipping";
import NotificationsActiveIcon from "@mui/icons-material/NotificationsActive";
import PaletteIcon from "@mui/icons-material/Palette";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import ShoppingBagIcon from "@mui/icons-material/ShoppingBag";
import StorefrontIcon from "@mui/icons-material/Storefront";
import TravelExploreIcon from "@mui/icons-material/TravelExplore";
import VerifiedUserIcon from "@mui/icons-material/VerifiedUser";
import { LinkButton } from "@/components/NextLinks";
import { color, gradient, palette, radius, shadow } from "@/theme/tokens";

/**
 * The platform's public landing page (host `/`). Server-rendered; the only per-visitor part is the signed-in state, which swaps the
 * header and call-to-action buttons for a way back to the dashboard. Every claim here describes a feature that exists in the product.
 */

const INDIGO = color.primary;
const INK = color.text;

export interface LandingProps {
  /** The signed-in person (validated by the API), or null for a visitor. */
  user: { name: string } | null;
}

const THEMES: { key: string; name: string; kind: string }[] = [
  { key: "bazaar", name: "بازار", kind: "فروشگاه عمومی" },
  { key: "dookht", name: "دوخت", kind: "پوشاک و مد" },
  { key: "circuit", name: "مدار", kind: "کالای دیجیتال" },
  { key: "sormeh", name: "سرمه", kind: "آرایشی و مراقبتی" },
  { key: "khaneh", name: "خانه", kind: "لوازم خانگی و دکور" },
  { key: "sofreh", name: "سفره", kind: "کافه و خوراکی" },
  { key: "golkhaneh", name: "گلخانه", kind: "گل و گیاه" },
  { key: "arcade", name: "آرکید", kind: "گیفت‌کارت و اشتراک" },
];

const FEATURES: { icon: ReactNode; title: string; text: string }[] = [
  { icon: <PaletteIcon />, title: "قالب‌های فارسی و راست‌چین", text: "قالبی متناسب با کسب‌وکارتان انتخاب کنید و رنگ، فونت، لوگو و بخش‌های صفحه را بدون کدنویسی تغییر دهید." },
  { icon: <Inventory2Icon />, title: "محصول با تنوع و گالری", text: "رنگ و سایز، تا شش تصویر برای هر محصول، موجودی دقیق و قیمتی که می‌تواند به نرخ دلار یا طلا وصل باشد." },
  { icon: <CreditCardIcon />, title: "پرداخت آنلاین و کارت‌به‌کارت", text: "درگاه پرداخت به حساب خودتان، کارت‌به‌کارت با بارگذاری رسید و تأیید شما، یا پرداخت در محل." },
  { icon: <LocalShippingIcon />, title: "روش‌های ارسال", text: "هزینه‌ی ارسال بر اساس استان و وزن، با چند روش ارسال دلخواه برای هر فروشگاه." },
  { icon: <ReceiptLongIcon />, title: "مدیریت سفارش", text: "جست‌وجو و پیگیری سفارش، کد رهگیری، فاکتور و برگه‌ی بسته‌بندی چاپی و خروجی اکسل." },
  { icon: <LocalOfferIcon />, title: "کد تخفیف", text: "کدهای تخفیف درصدی یا مبلغی با سقف استفاده و تاریخ اعتبار بسازید." },
  { icon: <GroupsIcon />, title: "تیم و دسترسی‌ها", text: "همکارانتان را با نقش مدیر یا اپراتور دعوت کنید و هر کار را در گزارش فعالیت ببینید." },
  { icon: <InsightsIcon />, title: "گزارش فروش", text: "نمودار فروش، سفارش‌ها و بازدیدها را ببینید و بدانید فروشگاهتان چطور پیش می‌رود." },
  { icon: <TravelExploreIcon />, title: "دیده شدن در جست‌وجو", text: "عنوان، توضیحات و نقشه‌ی سایت خودکار، به‌همراه وبلاگ و نظرات مشتریان برای هر محصول." },
];

const STEPS: { title: string; text: string }[] = [
  { title: "ثبت‌نام و انتخاب قالب", text: "حساب بسازید، نوع کسب‌وکار را مشخص کنید و از میان قالب‌ها یکی را برگزینید." },
  { title: "محصولات، پرداخت و ارسال", text: "محصولاتتان را اضافه کنید و روش‌های پرداخت و ارسال را با فهرست راه‌اندازی قدم‌به‌قدم تنظیم کنید." },
  { title: "انتشار و شروع فروش", text: "فروشگاه را روی آدرس اختصاصی منتشر کنید؛ تا پیش از انتشار، همه‌چیز پیش‌نویس می‌ماند." },
];

const LOCAL: string[] = [
  "قیمت‌ها به تومان و تاریخ‌ها به شمسی",
  "درگاه‌های پرداخت ایرانی و کارت‌به‌کارت",
  "ارسال بر اساس استان‌های ایران",
  "نمایش نماد اعتماد الکترونیکی در فروشگاه",
  "صفحه‌های قوانین، ارسال، مرجوعی و حریم خصوصی",
  "اطلاع‌رسانی پیامکی وضعیت سفارش",
];

const FAQ: [string, string][] = [
  ["برای ساخت فروشگاه به برنامه‌نویسی نیاز دارم؟", "خیر. قالب را انتخاب می‌کنید، محصولات را از داشبورد اضافه می‌کنید و با یک دکمه منتشر می‌کنید. همه‌ی تنظیمات از طریق فرم‌های فارسی انجام می‌شود."],
  ["مشتریان من چطور پرداخت می‌کنند؟", "با درگاه پرداخت آنلاین که به حساب خود شما متصل است، با کارت‌به‌کارت و بارگذاری رسید که شما تأیید می‌کنید، یا با پرداخت در محل. هر روش را جداگانه روشن یا خاموش کنید."],
  ["فروشگاه با چه آدرسی منتشر می‌شود؟", "هر فروشگاه یک زیردامنه‌ی اختصاصی می‌گیرد. تا زمانی که دکمه‌ی انتشار را نزنید، تغییرات شما فقط در پیش‌نمایش دیده می‌شود."],
  ["می‌توانم همکارانم را هم اضافه کنم؟", "بله. اعضای تیم را با نقش مدیر یا اپراتور دعوت کنید؛ کارهای حساس مثل کارت‌های بانکی فقط در دست مالک فروشگاه است."],
];

function SectionHeading({ eyebrow, title, text, id }: { eyebrow: string; title: string; text?: string; id: string }) {
  return (
    <Stack spacing={1.5} sx={{ alignItems: "center", textAlign: "center", mb: { xs: 5, md: 7 }, maxWidth: 680, mx: "auto" }}>
      <Typography sx={{ color: INDIGO, fontWeight: 700, fontSize: 14 }}>{eyebrow}</Typography>
      <Typography id={id} variant="h4" component="h2" sx={{ fontWeight: 800, color: INK, fontSize: { xs: 26, md: 34 }, lineHeight: 1.5 }}>
        {title}
      </Typography>
      {text && (
        <Typography color="text.secondary" sx={{ fontSize: { xs: 15, md: 17 }, lineHeight: 2 }}>
          {text}
        </Typography>
      )}
    </Stack>
  );
}

export function LandingHeader({ user }: LandingProps) {
  return (
    <Box
      component="header"
      sx={{
        position: "sticky",
        top: 0,
        zIndex: 10,
        bgcolor: "rgba(255,255,255,0.82)",
        backdropFilter: "saturate(180%) blur(12px)",
        borderBottom: "1px solid rgba(15,23,42,0.06)",
      }}
    >
      <Container sx={{ py: 1.5 }}>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 2 }}>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
            <Box
              aria-hidden
              sx={{
                width: 36,
                height: 36,
                borderRadius: "10px",
                display: "grid",
                placeItems: "center",
                color: "#fff",
                background: gradient.brand,
                boxShadow: "0 6px 16px rgba(79,70,229,0.35)",
              }}
            >
              <StorefrontIcon fontSize="small" />
            </Box>
            <Typography sx={{ fontWeight: 800, color: INK, fontSize: { xs: 15, sm: 17 } }}>سایت‌ساز فروشگاهی</Typography>
          </Stack>
          <Stack component="nav" aria-label="بخش‌های صفحه" direction="row" spacing={3} sx={{ display: { xs: "none", md: "flex" } }}>
            {[
              ["#features", "امکانات"],
              ["#themes", "قالب‌ها"],
              ["#how", "روش کار"],
              ["#faq", "پرسش‌ها"],
            ].map(([href, label]) => (
              <Box
                key={href}
                component="a"
                href={href}
                sx={{ color: palette.slate[700], textDecoration: "none", fontWeight: 600, fontSize: 15, "&:hover": { color: INDIGO }, "&:focus-visible": { outline: `3px solid ${INDIGO}`, outlineOffset: 2, borderRadius: 1 } }}
              >
                {label}
              </Box>
            ))}
          </Stack>
          <Stack component="nav" aria-label="حساب کاربری" direction="row" spacing={1} sx={{ alignItems: "center" }}>
            {user ? (
              <LinkButton href="/dashboard" variant="contained" data-testid="landing-dashboard" sx={{ borderRadius: radius.pill, px: 2.5 }}>
                داشبورد من
              </LinkButton>
            ) : (
              <>
                <LinkButton href="/login" sx={{ borderRadius: radius.pill }}>
                  ورود
                </LinkButton>
                <LinkButton href="/register" variant="contained" sx={{ borderRadius: radius.pill, px: 2.5 }}>
                  ثبت‌نام
                </LinkButton>
              </>
            )}
          </Stack>
        </Stack>
      </Container>
    </Box>
  );
}

function HeroVisual() {
  const floating = {
    position: "absolute" as const,
    bgcolor: color.surface,
    borderRadius: "14px",
    boxShadow: "0 18px 40px rgba(15,23,42,0.16)",
    px: 2,
    py: 1.5,
    display: { xs: "none", sm: "flex" },
    alignItems: "center",
    gap: 1.25,
  };
  return (
    <Box aria-hidden sx={{ position: "relative", mx: { xs: 0, md: 2 }, mt: { xs: 2, md: 0 } }}>
      <Box
        sx={{
          position: "absolute",
          inset: "-8% -6%",
          background: "radial-gradient(closest-side, rgba(124,58,237,0.22), transparent), radial-gradient(closest-side at 20% 80%, rgba(20,184,166,0.18), transparent)",
          filter: "blur(10px)",
        }}
      />
      <Box sx={{ position: "relative", borderRadius: "16px", overflow: "hidden", bgcolor: color.surface, boxShadow: shadow.xl, border: `1px solid ${color.border}` }}>
        <Stack direction="row" spacing={0.75} sx={{ px: 1.5, py: 1.1, bgcolor: palette.slate[100], alignItems: "center", direction: "ltr" }}>
          {["#f87171", "#fbbf24", palette.turquoise[500]].map((c) => (
            <Box key={c} sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: c }} />
          ))}
          <Box sx={{ flexGrow: 1, mx: 1.5, height: 22, borderRadius: radius.pill, bgcolor: color.surface, fontSize: 12, color: color.textMuted, display: "flex", alignItems: "center", px: 1.5 }}>
            your-store.example
          </Box>
        </Stack>
        <Box component="img" src="/theme-demos/bazaar-layout.webp" alt="" width={640} height={400} fetchPriority="high" sx={{ display: "block", width: "100%", height: "auto" }} />
      </Box>
      <Box sx={{ ...floating, top: { sm: "58%" }, insetInlineEnd: { sm: -24, md: -36 } }}>
        <Box sx={{ width: 36, height: 36, borderRadius: "10px", bgcolor: color.successSoft, color: color.success, display: "grid", placeItems: "center" }}>
          <ShoppingBagIcon fontSize="small" />
        </Box>
        <Box>
          <Typography sx={{ fontWeight: 800, fontSize: 14, color: INK }}>سفارش تازه ثبت شد</Typography>
          <Typography sx={{ fontSize: 12, color: color.textMuted }}>پرداخت آنلاین · ۲ قلم</Typography>
        </Box>
      </Box>
      <Box sx={{ ...floating, top: { sm: "16%" }, insetInlineStart: { sm: -20, md: -40 } }}>
        <Box sx={{ width: 36, height: 36, borderRadius: "10px", bgcolor: color.primarySoft, color: INDIGO, display: "grid", placeItems: "center" }}>
          <NotificationsActiveIcon fontSize="small" />
        </Box>
        <Box>
          <Typography sx={{ fontWeight: 800, fontSize: 14, color: INK }}>رسید کارت‌به‌کارت رسید</Typography>
          <Typography sx={{ fontSize: 12, color: color.textMuted }}>منتظر تأیید شما</Typography>
        </Box>
      </Box>
    </Box>
  );
}

function Hero({ user }: LandingProps) {
  return (
    <Box
      component="section"
      aria-labelledby="hero-title"
      sx={{
        position: "relative",
        overflow: "hidden",
        background: gradient.heroWash,
      }}
    >
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          inset: 0,
          backgroundImage: "radial-gradient(rgba(79,70,229,0.12) 1px, transparent 1px)",
          backgroundSize: "22px 22px",
          maskImage: "linear-gradient(180deg, #000 0%, transparent 85%)",
        }}
      />
      <Container sx={{ position: "relative", py: { xs: 6, md: 11 } }}>
        <Grid container spacing={{ xs: 5, md: 6 }} sx={{ alignItems: "center" }}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Stack spacing={3} sx={{ alignItems: { xs: "center", md: "flex-start" }, textAlign: { xs: "center", md: "start" } }}>
              <Stack
                direction="row"
                spacing={1}
                sx={{ alignItems: "center", bgcolor: color.surface, border: "1px solid #e0e7ff", borderRadius: radius.pill, px: 1.75, py: 0.6, color: color.primaryHover, fontWeight: 700, fontSize: 13 }}
              >
                <AutoAwesomeIcon sx={{ fontSize: 16 }} />
                <span>فروشگاه‌ساز فارسی، برای کسب‌وکارهای ایرانی</span>
              </Stack>
              <Typography
                id="hero-title"
                variant="h2"
                component="h1"
                sx={{ fontWeight: 900, color: INK, fontSize: { xs: 34, sm: 44, md: 52 }, lineHeight: 1.45 }}
              >
                فروشگاه اینترنتی خود را{" "}
                <Box component="span" sx={{ whiteSpace: "nowrap", background: `linear-gradient(90deg, ${color.primary}, ${palette.violet[600]})`, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>
                  در چند دقیقه
                </Box>{" "}
                بسازید
              </Typography>
              <Typography sx={{ color: color.textSecondary, fontSize: { xs: 16, md: 19 }, lineHeight: 2, maxWidth: 540 }}>
                قالب را انتخاب کنید، محصولاتتان را اضافه کنید و فروش را شروع کنید. پرداخت آنلاین، کارت‌به‌کارت، ارسال و مدیریت سفارش،
                همه در یک داشبورد ساده.
              </Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ width: { xs: "100%", sm: "auto" } }}>
                {user ? (
                  <LinkButton href="/dashboard" variant="contained" size="large" sx={{ borderRadius: radius.pill, px: 4, py: 1.4, fontSize: 16, boxShadow: shadow.brand }}>
                    ادامه در داشبورد
                  </LinkButton>
                ) : (
                  <LinkButton href="/register" variant="contained" size="large" sx={{ borderRadius: radius.pill, px: 4, py: 1.4, fontSize: 16, boxShadow: shadow.brand }}>
                    ساخت فروشگاه
                  </LinkButton>
                )}
                <LinkButton href="#themes" variant="outlined" size="large" sx={{ borderRadius: radius.pill, px: 4, py: 1.4, fontSize: 16, bgcolor: color.surface }}>
                  دیدن قالب‌ها
                </LinkButton>
              </Stack>
              {user && (
                <Typography sx={{ color: color.textSecondary, fontSize: 14 }} data-testid="landing-signed-in">
                  {user.name}، شما وارد حساب خود شده‌اید.
                </Typography>
              )}
              <Stack direction="row" sx={{ flexWrap: "wrap", gap: 2, justifyContent: { xs: "center", md: "flex-start" }, color: palette.slate[700], fontSize: 14 }}>
                {["بدون کدنویسی", "پرداخت به حساب خودتان", "پیش‌نویس تا زمان انتشار"].map((t) => (
                  <Stack key={t} direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                    <CheckCircleIcon sx={{ fontSize: 18, color: color.success }} />
                    <span>{t}</span>
                  </Stack>
                ))}
              </Stack>
            </Stack>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <HeroVisual />
          </Grid>
        </Grid>
      </Container>
    </Box>
  );
}

function Features() {
  return (
    <Box component="section" aria-labelledby="features-title" id="features" sx={{ py: { xs: 8, md: 12 }, scrollMarginTop: 72 }}>
      <Container>
        <SectionHeading id="features-title" eyebrow="امکانات" title="هر آنچه برای فروش آنلاین لازم دارید" text="از ساخت ویترین تا تحویل سفارش، ابزارهای لازم در یک داشبورد فارسی کنار هم هستند." />
        <Grid container spacing={2.5}>
          {FEATURES.map((f) => (
            <Grid key={f.title} size={{ xs: 12, sm: 6, md: 4 }}>
              <Box
                sx={{
                  height: "100%",
                  p: 3,
                  bgcolor: color.surface,
                  borderRadius: "18px",
                  border: `1px solid ${color.border}`,
                  transition: "transform .2s ease, box-shadow .2s ease",
                  "&:hover": { transform: "translateY(-3px)", boxShadow: shadow.md },
                  "@media (prefers-reduced-motion: reduce)": { transition: "none", "&:hover": { transform: "none" } },
                }}
              >
                <Box aria-hidden sx={{ width: 46, height: 46, borderRadius: "12px", bgcolor: color.primarySoft, color: INDIGO, display: "grid", placeItems: "center", mb: 2 }}>
                  {f.icon}
                </Box>
                <Typography component="h3" sx={{ fontWeight: 800, color: INK, fontSize: 17, mb: 1 }}>
                  {f.title}
                </Typography>
                <Typography sx={{ color: color.textSecondary, lineHeight: 1.95, fontSize: 15 }}>{f.text}</Typography>
              </Box>
            </Grid>
          ))}
        </Grid>
      </Container>
    </Box>
  );
}

function Themes({ user }: LandingProps) {
  return (
    <Box component="section" aria-labelledby="themes-title" id="themes" sx={{ py: { xs: 8, md: 12 }, bgcolor: color.surface, scrollMarginTop: 72 }}>
      <Container>
        <SectionHeading id="themes-title" eyebrow="قالب‌ها" title="قالبی که به کسب‌وکار شما می‌آید" text="هر قالب برای یک نوع فروشگاه طراحی شده و روی موبایل هم خوش‌دست است. بعد از انتخاب، رنگ و محتوا را به سلیقه‌ی خودتان تغییر دهید." />
        <Grid container spacing={2.5} component="ul" sx={{ listStyle: "none", p: 0, m: 0 }}>
          {THEMES.map((t) => (
            <Grid key={t.key} size={{ xs: 12, sm: 6, md: 3 }} component="li">
              <Box
                sx={{
                  borderRadius: "16px",
                  overflow: "hidden",
                  border: `1px solid ${color.border}`,
                  bgcolor: color.surfaceMuted,
                  transition: "box-shadow .2s ease",
                  "&:hover": { boxShadow: shadow.lg },
                  "&:hover img": { transform: "scale(1.04)" },
                  "@media (prefers-reduced-motion: reduce)": { "&:hover img": { transform: "none" } },
                }}
              >
                <Box sx={{ aspectRatio: "16 / 10", overflow: "hidden" }}>
                  <Box
                    component="img"
                    src={`/theme-demos/${t.key}-layout.webp`}
                    alt={`نمای صفحه‌ی اصلی قالب ${t.name}`}
                    width={640}
                    height={400}
                    loading="lazy"
                    decoding="async"
                    sx={{ display: "block", width: "100%", height: "100%", objectFit: "cover", objectPosition: "top", transition: "transform .4s ease" }}
                  />
                </Box>
                <Stack direction="row" sx={{ px: 2, py: 1.5, alignItems: "center", justifyContent: "space-between" }}>
                  <Typography component="h3" sx={{ fontWeight: 800, color: INK }}>
                    {t.name}
                  </Typography>
                  <Typography sx={{ fontSize: 13, color: color.textSecondary }}>{t.kind}</Typography>
                </Stack>
              </Box>
            </Grid>
          ))}
        </Grid>
        <Stack sx={{ alignItems: "center", mt: 5 }}>
          <LinkButton href={user ? "/dashboard/stores/new" : "/register"} variant="contained" size="large" sx={{ borderRadius: radius.pill, px: 4 }}>
            {user ? "ساخت فروشگاه با یکی از این قالب‌ها" : "شروع با یکی از این قالب‌ها"}
          </LinkButton>
        </Stack>
      </Container>
    </Box>
  );
}

function Steps() {
  return (
    <Box component="section" aria-labelledby="how-title" id="how" sx={{ py: { xs: 8, md: 12 }, scrollMarginTop: 72 }}>
      <Container>
        <SectionHeading id="how-title" eyebrow="روش کار" title="در سه قدم، آماده‌ی فروش" />
        <Grid container spacing={3} component="ol" sx={{ listStyle: "none", p: 0, m: 0 }}>
          {STEPS.map((s, i) => (
            <Grid key={s.title} size={{ xs: 12, md: 4 }} component="li">
              <Box sx={{ position: "relative", height: "100%", p: 3.5, borderRadius: "20px", bgcolor: color.surface, border: `1px solid ${color.border}` }}>
                <Box
                  aria-hidden
                  sx={{
                    width: 48,
                    height: 48,
                    borderRadius: "50%",
                    display: "grid",
                    placeItems: "center",
                    fontWeight: 900,
                    fontSize: 20,
                    color: "#fff",
                    background: gradient.brand,
                    mb: 2.5,
                  }}
                >
                  {(i + 1).toLocaleString("fa-IR")}
                </Box>
                <Typography component="h3" sx={{ fontWeight: 800, color: INK, fontSize: 18, mb: 1 }}>
                  {s.title}
                </Typography>
                <Typography sx={{ color: color.textSecondary, lineHeight: 1.95 }}>{s.text}</Typography>
              </Box>
            </Grid>
          ))}
        </Grid>
      </Container>
    </Box>
  );
}

function MadeForIran() {
  return (
    <Box component="section" aria-labelledby="local-title" sx={{ py: { xs: 8, md: 11 }, bgcolor: INK, color: "#fff", position: "relative", overflow: "hidden" }}>
      <Box aria-hidden sx={{ position: "absolute", width: 520, height: 520, borderRadius: "50%", insetInlineEnd: -160, top: -220, background: "radial-gradient(closest-side, rgba(124,58,237,0.45), transparent)" }} />
      <Container sx={{ position: "relative" }}>
        <Grid container spacing={{ xs: 4, md: 8 }} sx={{ alignItems: "center" }}>
          <Grid size={{ xs: 12, md: 5 }}>
            <Stack spacing={2}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", color: palette.indigo[300], fontWeight: 700, fontSize: 14 }}>
                <VerifiedUserIcon sx={{ fontSize: 18 }} />
                <span>ساخته‌شده برای بازار ایران</span>
              </Stack>
              <Typography id="local-title" variant="h4" component="h2" sx={{ fontWeight: 800, fontSize: { xs: 26, md: 34 }, lineHeight: 1.5 }}>
                جزئیاتی که فروش آنلاین در ایران لازم دارد، از قبل آماده است
              </Typography>
              <Typography sx={{ color: color.textInverseMuted, lineHeight: 2 }}>
                لازم نیست چیزی را از قالب‌های خارجی بومی کنید؛ از واحد پول و تقویم تا درگاه پرداخت و نماد اعتماد، همه از روز اول در نظر گرفته
                شده است.
              </Typography>
            </Stack>
          </Grid>
          <Grid size={{ xs: 12, md: 7 }}>
            <Grid container spacing={1.5} component="ul" sx={{ listStyle: "none", p: 0, m: 0 }}>
              {LOCAL.map((t) => (
                <Grid key={t} size={{ xs: 12, sm: 6 }} component="li">
                  <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", p: 2, borderRadius: "14px", bgcolor: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>
                    <CheckCircleIcon sx={{ color: palette.turquoise[500], fontSize: 20 }} />
                    <Typography sx={{ fontSize: 15 }}>{t}</Typography>
                  </Stack>
                </Grid>
              ))}
            </Grid>
          </Grid>
        </Grid>
      </Container>
    </Box>
  );
}

function Faq() {
  return (
    <Box component="section" aria-labelledby="faq-title" id="faq" sx={{ py: { xs: 8, md: 12 }, scrollMarginTop: 72 }}>
      <Container maxWidth="md">
        <SectionHeading id="faq-title" eyebrow="پرسش‌های پرتکرار" title="پاسخ پرسش‌های شما" />
        <Stack spacing={1.5}>
          {FAQ.map(([q, a]) => (
            <Box
              key={q}
              component="details"
              sx={{
                bgcolor: color.surface,
                borderRadius: "14px",
                border: `1px solid ${color.border}`,
                "&[open] .faq-icon": { transform: "rotate(180deg)" },
              }}
            >
              <Box
                component="summary"
                sx={{
                  listStyle: "none",
                  "&::-webkit-details-marker": { display: "none" },
                  cursor: "pointer",
                  p: 2.5,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 2,
                  fontWeight: 700,
                  color: INK,
                  borderRadius: "14px",
                  "&:focus-visible": { outline: `3px solid ${INDIGO}`, outlineOffset: 2 },
                }}
              >
                {q}
                <ExpandMoreIcon className="faq-icon" aria-hidden sx={{ color: color.textMuted, transition: "transform .2s ease" }} />
              </Box>
              <Typography sx={{ px: 2.5, pb: 2.5, color: color.textSecondary, lineHeight: 2 }}>{a}</Typography>
            </Box>
          ))}
        </Stack>
      </Container>
    </Box>
  );
}

function FinalCta({ user }: LandingProps) {
  return (
    <Box component="section" aria-labelledby="cta-title" sx={{ pb: { xs: 8, md: 12 } }}>
      <Container>
        <Box
          sx={{
            position: "relative",
            overflow: "hidden",
            borderRadius: "28px",
            px: { xs: 3, md: 8 },
            py: { xs: 6, md: 8 },
            textAlign: "center",
            color: "#fff",
            background: gradient.brand,
          }}
        >
          <Box aria-hidden sx={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(rgba(255,255,255,0.14) 1px, transparent 1px)", backgroundSize: "20px 20px" }} />
          <Stack spacing={2.5} sx={{ position: "relative", alignItems: "center" }}>
            <Typography id="cta-title" variant="h4" component="h2" sx={{ fontWeight: 900, fontSize: { xs: 26, md: 36 }, lineHeight: 1.5 }}>
              {user ? "فروشگاهتان منتظر شماست" : "همین امروز فروشگاهتان را راه بیندازید"}
            </Typography>
            <Typography sx={{ color: palette.indigo[100], fontSize: { xs: 15, md: 18 }, maxWidth: 560, lineHeight: 2 }}>
              {user ? "به داشبورد برگردید و کار را از همان‌جا که مانده بود ادامه دهید." : "ثبت‌نام کنید، قالب را انتخاب کنید و اولین محصولتان را اضافه کنید."}
            </Typography>
            <LinkButton
              href={user ? "/dashboard" : "/register"}
              variant="contained"
              size="large"
              sx={{ borderRadius: radius.pill, px: 5, py: 1.4, fontSize: 16, bgcolor: color.surface, color: color.primaryActive, "&:hover": { bgcolor: color.primarySoft } }}
            >
              {user ? "رفتن به داشبورد" : "ساخت فروشگاه"}
            </LinkButton>
          </Stack>
        </Box>
      </Container>
    </Box>
  );
}

/** The page body: every section of the landing. `src/app/page.tsx` wraps it in the page's <main id="main"> landmark. */
export function LandingSections({ user }: LandingProps) {
  return (
    <>
      <Hero user={user} />
      <Features />
      <Themes user={user} />
      <MadeForIran />
      <Steps />
      <Faq />
      <FinalCta user={user} />
    </>
  );
}
