import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AddRounded from "@mui/icons-material/AddRounded";
import ImageOutlined from "@mui/icons-material/ImageOutlined";
import ViewAgendaOutlined from "@mui/icons-material/ViewAgendaOutlined";
import CategoryOutlined from "@mui/icons-material/CategoryOutlined";
import ContactPhoneOutlined from "@mui/icons-material/ContactPhoneOutlined";
import CreditCardOutlined from "@mui/icons-material/CreditCardOutlined";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import GavelOutlined from "@mui/icons-material/GavelOutlined";
import GroupsOutlined from "@mui/icons-material/GroupsOutlined";
import LanguageOutlined from "@mui/icons-material/LanguageOutlined";
import RocketLaunchOutlined from "@mui/icons-material/RocketLaunchOutlined";
import LocalShippingOutlined from "@mui/icons-material/LocalShippingOutlined";
import ShareOutlined from "@mui/icons-material/ShareOutlined";
import SmsOutlined from "@mui/icons-material/SmsOutlined";
import StorefrontOutlined from "@mui/icons-material/StorefrontOutlined";
import VerifiedOutlined from "@mui/icons-material/VerifiedOutlined";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import SettingsNav from "@/components/SettingsNav";
import type { Permission } from "@store-builder/shared/modules/access/permissions";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import { LinkButton } from "@/components/NextLinks";
import { StoreLogoUploader } from "@/components/BoundForms";
import { mediaPublicUrl } from "@/lib/media-url";
import { BusinessCategoryForm, DeleteStoreForm, StoreSettingsForm } from "@/components/StoreForms";
import { pageUrl } from "@store-builder/shared/modules/pages/urls";
import { BUSINESS_CATEGORIES } from "@store-builder/shared/lib/business-categories";
import { requireUser } from "@/modules/auth/session";
import { NotFoundError } from "@store-builder/shared/modules/stores/errors";
import { getStore, getStoreAccess } from "@/gateway/stores";
import { templateSettingsSchema } from "@store-builder/shared/templates/sections";

function safeUrl(key: string): string | null {
  try {
    return mediaPublicUrl(key);
  } catch {
    return null;
  }
}

export const metadata: Metadata = { title: "تنظیمات فروشگاه" };

export default async function StorePage({ params }: { params: Promise<{ storeId: string }> }) {
  await requireUser();
  const { storeId } = await params;
  let store;
  try {
    store = await getStore(storeId); // ownership enforced here: missing and foreign are both 404
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  const settings = templateSettingsSchema.parse(store.settings);
  const access = await getStoreAccess(storeId).catch(() => null);
  const can = (p: Permission) => !access || access.permissions.includes(p);
  const base = `/dashboard/stores/${encodeURIComponent(store.id)}`;
  const sections = [
    { id: "settings-general", label: "اطلاعات فروشگاه", icon: <StorefrontOutlined /> },
    { id: "settings-contact", label: "اطلاعات تماس", icon: <ContactPhoneOutlined /> },
    { id: "settings-social", label: "شبکه‌های اجتماعی", icon: <ShareOutlined /> },
    { id: "settings-enamad", label: "نماد اعتماد", icon: <VerifiedOutlined /> },
    { id: "settings-business", label: "نوع کسب‌وکار", icon: <CategoryOutlined /> },
    { id: "store-brand", label: "لوگو", icon: <ImageOutlined /> },
    { id: "settings-danger", label: "حذف فروشگاه", icon: <DeleteOutlineRounded /> },
  ];
  const related = [
    { href: `${base}/payments`, label: "روش‌های پرداخت", icon: <CreditCardOutlined />, need: "store.settings" as Permission },
    { href: `${base}/shipping`, label: "روش‌های ارسال", icon: <LocalShippingOutlined />, need: "store.settings" as Permission },
    { href: `${base}/sms`, label: "پیامک سفارش", icon: <SmsOutlined />, need: "store.settings" as Permission },
    { href: `${base}/info-pages`, label: "قوانین و اطلاعات", icon: <GavelOutlined />, need: "store.settings" as Permission },
    { href: `${base}/publish`, label: "آدرس و انتشار", icon: <RocketLaunchOutlined />, need: "publish" as Permission },
    { href: `${base}/domain`, label: "دامنه‌ی اختصاصی", icon: <LanguageOutlined />, need: "domain.manage" as Permission },
    { href: `${base}/team`, label: "تیم و دسترسی‌ها", icon: <GroupsOutlined />, need: "members.manage" as Permission },
  ]
    .filter((r) => can(r.need))
    .map((r) => ({ href: r.href, label: r.label, icon: r.icon }));
  const card = { p: { xs: 2, md: 3.5 }, scrollMarginTop: 24 } as const;
  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ justifyContent: "space-between", alignItems: { sm: "center" } }}>
        <Box>
          <Typography variant="h2" component="h2" sx={{ fontSize: { xs: 22, md: 26 } }}>
            تنظیمات فروشگاه
          </Typography>
          <Typography color="text.secondary">اطلاعات، تماس، نماد اعتماد، لوگو و نوع کسب‌وکار فروشگاه.</Typography>
        </Box>
        <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 1 }}>
          <LinkButton href={pageUrl(store.id, "HOME")} variant="contained" startIcon={<ViewAgendaOutlined />}>ویرایش بخش‌های صفحهٔ خانه</LinkButton>
          <LinkButton href={`${base}/products/new`} variant="outlined" startIcon={<AddRounded />}>افزودن محصول</LinkButton>
        </Stack>
      </Stack>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "240px minmax(0, 1fr)" }, gap: 3, alignItems: "start" }}>
        <SettingsNav sections={sections} related={related} />
        <Stack spacing={3} sx={{ minWidth: 0 }}>
          <Paper variant="outlined" component="section" id="settings-general" aria-label="اطلاعات فروشگاه" sx={card}>
            <StoreSettingsForm store={{ id: store.id, name: store.name, primaryColor: settings.primaryColor, contact: settings.contact, social: settings.social, description: settings.description, enamad: settings.enamad, enamadVerify: settings.enamadVerify ?? null }} />
          </Paper>
          <Paper variant="outlined" component="section" id="settings-business" aria-label="نوع کسب‌وکار" sx={card}>
            <BusinessCategoryForm storeId={store.id} current={store.businessCategory} categories={BUSINESS_CATEGORIES.map((c) => ({ key: c.key, name: c.name }))} />
          </Paper>
          <Paper variant="outlined" component="section" id="store-brand" aria-label="لوگوی فروشگاه" sx={card}>
            <StoreLogoUploader
              title="لوگوی فروشگاه"
              aspects={["original", "1:1"]}
              help="برای لوگوی بدون پس‌زمینه از PNG استفاده کنید. لوگو در سربرگ فروشگاه نمایش داده می‌شود. هر کسی که نشانی تصویر را داشته باشد می‌تواند آن را ببیند؛ فایل خصوصی بارگذاری نکنید."
              testId="store-logo"
              hidden={{ storeId: store.id }}
              imageUrl={store.logo ? safeUrl(store.logo.key) : null}
              image={store.logo?.width && store.logo.height ? { width: store.logo.width, height: store.logo.height } : null}
            />
          </Paper>
          <Paper variant="outlined" component="section" id="settings-danger" aria-label="حذف فروشگاه" sx={{ ...card, borderColor: "error.light" }}>
            <DeleteStoreForm storeId={store.id} storeName={store.name} />
          </Paper>
        </Stack>
      </Box>
    </Stack>
  );
}
