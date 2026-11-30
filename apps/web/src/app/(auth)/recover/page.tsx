import type { Metadata } from "next";
import AuthHeading from "@/components/AuthHeading";
import RecoverForm from "@/components/RecoverForm";

export const metadata: Metadata = { title: "بازیابی حساب", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** MVP item 2: the recovery link from platform support (single use, 24 h). The token stays in this page only (no referrer). */
export default async function RecoverPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <>
      <AuthHeading title="تعیین رمز عبور تازه" subtitle="پشتیبانی این پیوند را برایتان فرستاده است. رمز تازه‌ای انتخاب کنید؛ پیوند فقط یک بار کار می‌کند." />
      <RecoverForm token={typeof token === "string" ? token : ""} />
    </>
  );
}
