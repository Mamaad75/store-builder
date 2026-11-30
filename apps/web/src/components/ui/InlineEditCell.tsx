"use client";

import { useState, type ReactNode } from "react";
import CheckRounded from "@mui/icons-material/CheckRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import EditOutlined from "@mui/icons-material/EditOutlined";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";

/**
 * A value that can be changed right in a table row: the pencil opens a small field, Enter or the tick saves, Escape or the cross cancels.
 * `onSave` returns an error text to show, or null when saved. With `lockedReason` there is no pencil, only the reason why.
 */
export default function InlineEditCell({
  display,
  initial,
  label,
  onSave,
  lockedReason,
  lockedTestId,
  inputWidth = 120,
  numeric = false,
  ltr = false,
}: {
  display: ReactNode;
  initial: string;
  /** What is edited, for screen readers, e.g. «قیمت «چای»». */
  label: string;
  onSave: (draft: string) => Promise<string | null>;
  lockedReason?: string;
  lockedTestId?: string;
  inputWidth?: number;
  numeric?: boolean;
  ltr?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cancel = () => {
    setEditing(false);
    setError(null);
  };
  async function save() {
    setBusy(true);
    setError(null);
    try {
      const err = await onSave(draft);
      if (err) setError(err);
      else setEditing(false);
    } finally {
      setBusy(false);
    }
  }

  if (!editing) {
    return (
      <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, flexWrap: "wrap" }}>
        <span>{display}</span>
        {lockedReason ? (
          <Typography component="span" variant="caption" color="text.secondary" data-testid={lockedTestId}>
            ({lockedReason})
          </Typography>
        ) : (
          <Tooltip title="ویرایش سریع">
            <IconButton
              size="small"
              aria-label={`ویرایش سریع ${label}`}
              onClick={() => {
                setDraft(initial);
                setEditing(true);
              }}
              sx={{ color: "text.secondary", "&:hover": { color: "primary.main" } }}
            >
              <EditOutlined fontSize="inherit" />
            </IconButton>
          </Tooltip>
        )}
      </Box>
    );
  }
  return (
    <Box
      component="form"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      onKeyDown={(e) => e.key === "Escape" && cancel()}
      sx={{ display: "inline-flex", alignItems: "flex-start", gap: 0.5 }}
    >
      <TextField
        size="small"
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        error={!!error}
        helperText={error ?? " "}
        sx={{ width: inputWidth }}
        slotProps={{ htmlInput: { inputMode: numeric ? "numeric" : undefined, dir: ltr || numeric ? "ltr" : undefined, "aria-label": label } }}
      />
      <IconButton type="submit" size="small" color="primary" disabled={busy} aria-label={`ذخیرهٔ ${label}`}>
        <CheckRounded fontSize="small" />
      </IconButton>
      <IconButton size="small" onClick={cancel} aria-label="انصراف">
        <CloseRounded fontSize="small" />
      </IconButton>
    </Box>
  );
}
