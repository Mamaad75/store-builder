"use client";

import { useActionState, useState, type ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import BadgeOutlinedIcon from "@mui/icons-material/BadgeOutlined";
import KeyOutlinedIcon from "@mui/icons-material/KeyOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import PersonOutlinedIcon from "@mui/icons-material/PersonOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { color } from "@/theme/tokens";
import type { FormState } from "@/app/actions-auth";

interface Props {
  mode: "login" | "register";
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  callbackUrl?: string;
  /** MVP item 2: sign-up is invite-only; the field is prefilled from the invitation link (?invite=). */
  invite?: { required: boolean; code: string };
}

/** A decorative icon at the start of a field (the label names the field). */
const lead = (icon: ReactNode) => (
  <InputAdornment position="start" sx={{ color: color.textMuted }}>
    {icon}
  </InputAdornment>
);

export default function AuthForm({ mode, action, callbackUrl, invite }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const [showPassword, setShowPassword] = useState(false);
  const isRegister = mode === "register";
  const fe = state.fieldErrors ?? {};
  return (
    <form action={formAction} noValidate>
      <Stack spacing={2.25}>
        {state.error && <Alert severity="error">{state.error}</Alert>}
        {callbackUrl && <input type="hidden" name="callbackUrl" value={callbackUrl} />}
        {isRegister && invite?.required && (
          <TextField
            name="inviteCode"
            label="کد دعوت"
            defaultValue={invite.code}
            required
            error={!!fe.inviteCode}
            helperText={fe.inviteCode?.[0] ?? "ثبت‌نام فعلاً فقط با دعوت است؛ کد را از پشتیبانی بگیرید."}
            fullWidth
            slotProps={{ input: { startAdornment: lead(<KeyOutlinedIcon fontSize="small" />) }, htmlInput: { dir: "ltr", autoComplete: "off", spellCheck: false, maxLength: 64 } }}
          />
        )}
        {isRegister && (
          <TextField
            name="name"
            label="نام"
            autoComplete="name"
            required
            fullWidth
            error={!!fe.name}
            helperText={fe.name?.[0]}
            slotProps={{ input: { startAdornment: lead(<BadgeOutlinedIcon fontSize="small" />) } }}
          />
        )}
        <TextField
          name="username"
          label="نام کاربری"
          autoComplete="username"
          required
          error={!!fe.username}
          helperText={fe.username?.[0] ?? (isRegister ? "حروف انگلیسی، عدد و _ ؛ شروع با حرف؛ ۳ تا ۳۰ کاراکتر" : undefined)}
          fullWidth
          slotProps={{ input: { startAdornment: lead(<PersonOutlinedIcon fontSize="small" />) }, htmlInput: { dir: "ltr", autoCapitalize: "none", autoCorrect: "off", spellCheck: false, maxLength: 30 } }}
        />
        <TextField
          name="password"
          type={showPassword ? "text" : "password"}
          label="رمز عبور"
          autoComplete={isRegister ? "new-password" : "current-password"}
          required
          error={!!fe.password}
          helperText={fe.password?.[0] ?? (isRegister ? "حداقل ۸ کاراکتر" : undefined)}
          fullWidth
          slotProps={{
            input: {
              startAdornment: lead(<LockOutlinedIcon fontSize="small" />),
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    edge="end"
                    aria-label={showPassword ? "پنهان کردن رمز" : "نمایش رمز"}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? <VisibilityOffOutlinedIcon fontSize="small" /> : <VisibilityOutlinedIcon fontSize="small" />}
                  </IconButton>
                </InputAdornment>
              ),
            },
            htmlInput: { dir: "ltr" },
          }}
        />
        <Button type="submit" variant="contained" size="large" fullWidth disabled={pending} sx={{ py: 1.4, mt: 0.5 }}>
          {isRegister ? "ثبت‌نام" : "ورود"}
        </Button>
      </Stack>
    </form>
  );
}
