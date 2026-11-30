import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Alert from "@mui/material/Alert";
import Typography from "@mui/material/Typography";
import AuthHeading from "@/components/AuthHeading";
import { TextLink } from "@/components/NextLinks";
import { getCurrentUser } from "@/modules/auth/session";
import { LoginForm } from "@/components/BoundForms";

export const metadata: Metadata = { title: "ورود", robots: { index: false, follow: false } };

const NOTICES: Record<string, string> = {
  "password-changed": "رمز عبور تغییر کرد. با رمز جدید وارد شوید.",
  "signed-out-everywhere": "از همه دستگاه‌ها خارج شدید.",
  recovered: "رمز عبور تازه ثبت شد. با رمز جدید وارد شوید.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ registered?: string; callbackUrl?: string; notice?: string }>;
}) {
  // Already signed in (validated by the API, so a stale cookie cannot loop): no second sign-in form.
  if (await getCurrentUser()) redirect("/dashboard");
  const { registered, callbackUrl, notice } = await searchParams;
  const noticeText = notice ? NOTICES[notice] : undefined;
  return (
    <>
      <AuthHeading title="ورود به حساب کاربری" subtitle="خوش برگشتید! برای مدیریت فروشگاهتان وارد شوید." />
      {registered && (
        <Alert severity="success" sx={{ mb: 2 }}>
          ثبت‌نام انجام شد. اکنون با نام کاربری و رمز عبور خود وارد شوید.
        </Alert>
      )}
      {noticeText && (
        <Alert severity="success" data-testid="login-notice" sx={{ mb: 2 }}>
          {noticeText}
        </Alert>
      )}
      <LoginForm callbackUrl={callbackUrl} />
      <Typography sx={{ mt: 3, textAlign: "center", color: "text.secondary" }}>
        حساب ندارید؟{" "}
        <TextLink href="/register">
          ثبت‌نام کنید
        </TextLink>
      </Typography>
    </>
  );
}
