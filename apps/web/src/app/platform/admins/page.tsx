import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import { GrantAdminForm, RevokeAdminButton } from "@/components/platform/PlatformForms";
import { getPlatformAdmins } from "@/gateway/platform";
import { requireUser } from "@/modules/auth/session";
import DataTable from "@/components/ui/DataTable";

export default async function PlatformAdminsPage() {
  const [me, admins] = await Promise.all([requireUser(), getPlatformAdmins()]);
  return (
    <>
      <Typography component="h1" variant="h5" sx={{ fontWeight: 800, mb: 1 }}>
        مدیران پلتفرم
      </Typography>
      <Typography sx={{ color: "text.secondary", mb: 3 }}>
        هر حساب کاربری موجود را می‌توانید سوپرادمین کنید. حذف دسترسی فوری است؛ خودتان و آخرین مدیر را نمی‌توان حذف کرد. همه‌ی تغییرها در گزارش فعالیت ثبت می‌شوند.
      </Typography>
      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent>
          <Typography component="h2" variant="h6" sx={{ fontWeight: 800, mb: 2 }}>
            افزودن مدیر
          </Typography>
          <GrantAdminForm />
        </CardContent>
      </Card>
      <DataTable
        ariaLabel="مدیران پلتفرم"
        columns={[
          { key: "name", label: "نام", primary: true },
          { key: "username", label: "نام کاربری", nowrap: true },
          { key: "since", label: "از تاریخ", nowrap: true },
          { key: "actions", label: "عملیات", align: "end", noMobileLabel: true },
        ]}
        rows={admins.map((a) => ({
          id: a.userId,
          cells: {
            name: a.name,
            username: <span dir="ltr">{a.username}</span>,
            since: new Date(a.grantedAt).toLocaleDateString("fa-IR"),
            actions: <RevokeAdminButton userId={a.userId} username={a.username} self={a.userId === me.id} />,
          },
        }))}
        emptyText="مدیری ثبت نشده است."
      />
    </>
  );
}
