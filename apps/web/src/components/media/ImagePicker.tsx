"use client";

import { useCallback, useId, useRef, useState } from "react";
import Cropper from "react-easy-crop";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import Slider from "@mui/material/Slider";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import AddPhotoAlternateOutlined from "@mui/icons-material/AddPhotoAlternateOutlined";
import RotateLeft from "@mui/icons-material/RotateLeft";
import RotateRight from "@mui/icons-material/RotateRight";
import ZoomIn from "@mui/icons-material/ZoomIn";
import ZoomOut from "@mui/icons-material/ZoomOut";
import RestartAlt from "@mui/icons-material/RestartAlt";
import { color, radius } from "@/theme/tokens";
import { ACCEPT_ATTR, ASPECT_LABELS, type AspectKey, type Area, aspectValue, checkSource, isUntouched, outputSize, renderCrop, rotatedBox } from "./image-edit";

const fa = (n: number) => n.toLocaleString("fa-IR");

export interface ImagePickerProps {
  /** Names the file input for assistive technology (and tests). */
  inputLabel: string;
  /** Called with the edited (or untouched) file; the caller uploads it. */
  onFile: (file: File) => void;
  busy?: boolean;
  disabled?: boolean;
  /** Crop shapes offered in the editor; the first is preselected. */
  aspects?: AspectKey[];
  /** The main line inside the drop area. */
  prompt?: string;
  hint?: string;
  dense?: boolean;
}

interface Picked {
  file: File;
  url: string;
  natural: { width: number; height: number };
}

/**
 * The one image picker of the dashboard: drop a file, paste one, or choose it from the device; then crop, zoom and turn it in the editor
 * before it is sent. Nothing is uploaded until "ذخیرهٔ تصویر". The server still checks and re-encodes every byte.
 */
export default function ImagePicker({ inputLabel, onFile, busy, disabled, aspects = ["original", "1:1", "4:3", "16:9"], prompt, hint, dense }: ImagePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const hintId = useId();
  const off = disabled || busy;

  const take = useCallback((file: File | undefined | null) => {
    if (!file) return;
    const clear = () => {
      if (inputRef.current) inputRef.current.value = ""; // the same file can be chosen again
    };
    const why = checkSource(file);
    if (why) {
      clear();
      return setError(why);
    }
    setError(null);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => setPicked({ file, url, natural: { width: img.naturalWidth, height: img.naturalHeight } });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      clear();
      setError("این فایل تصویر قابل خواندن نیست.");
    };
    img.src = url;
  }, []);

  const close = () => {
    if (picked) URL.revokeObjectURL(picked.url);
    setPicked(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <Box>
      <Box
        data-testid="image-dropzone"
        onDragOver={(e) => {
          if (off) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (!off) take(e.dataTransfer.files?.[0]);
        }}
        onPaste={(e) => {
          if (off) return;
          const f = Array.from(e.clipboardData.files).find((x) => x.type.startsWith("image/"));
          if (f) {
            e.preventDefault();
            take(f);
          }
        }}
        onClick={(e) => {
          if (off || (e.target as HTMLElement).closest("button,input")) return;
          inputRef.current?.click();
        }}
        sx={{
          position: "relative",
          border: "2px dashed",
          borderColor: over ? "primary.main" : "divider",
          bgcolor: over ? "action.selected" : "action.hover",
          borderRadius: `${radius.lg}px`,
          px: 2,
          py: dense ? 2 : 3,
          textAlign: "center",
          cursor: off ? "default" : "pointer",
          opacity: off ? 0.7 : 1,
          transition: "border-color .15s, background-color .15s",
          "&:hover": off ? undefined : { borderColor: "primary.main" },
          "&:focus-within": { borderColor: "primary.main" },
        }}
      >
        <Stack spacing={1} sx={{ alignItems: "center" }}>
          <Box sx={{ width: 48, height: 48, borderRadius: "50%", display: "grid", placeItems: "center", bgcolor: "background.paper", color: "primary.main", boxShadow: 1 }} aria-hidden>
            <AddPhotoAlternateOutlined />
          </Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>
            {busy ? "در حال ارسال تصویر…" : (prompt ?? "تصویر را اینجا رها کنید")}
          </Typography>
          <Button variant="contained" size="small" disabled={off} onClick={() => inputRef.current?.click()} sx={{ borderRadius: `${radius.pill}px`, px: 2.5 }}>
            انتخاب از دستگاه
          </Button>
          <Typography id={hintId} variant="caption" color="text.secondary">
            {hint ?? "JPEG، PNG یا WebP؛ می‌توانید تصویر را با Ctrl+V هم بچسبانید. پس از انتخاب: برش، زوم و چرخش."}
          </Typography>
        </Stack>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT_ATTR}
          aria-label={inputLabel}
          aria-describedby={hintId}
          disabled={off}
          onChange={(e) => take(e.target.files?.[0])}
          style={{ position: "absolute", width: 1, height: 1, opacity: 0, overflow: "hidden", clip: "rect(0 0 0 0)", pointerEvents: "none" }}
        />
      </Box>
      {error && (
        <Alert severity="error" role="alert" sx={{ mt: 1 }}>
          {error}
        </Alert>
      )}
      {picked && (
        <ImageEditor
          picked={picked}
          aspects={aspects}
          onCancel={close}
          onDone={(file) => {
            close();
            onFile(file);
          }}
        />
      )}
    </Box>
  );
}

function ImageEditor({ picked, aspects, onCancel, onDone }: { picked: Picked; aspects: AspectKey[]; onCancel: () => void; onDone: (f: File) => void }) {
  const small = useMediaQuery("(max-width:600px)");
  const [aspect, setAspect] = useState<AspectKey>(aspects[0] ?? "original");
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [area, setArea] = useState<Area | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // "original" follows the picture as it is turned (a quarter turn swaps its sides)
  const box = rotatedBox(picked.natural.width, picked.natural.height, rotation);
  const ratio = aspectValue(aspect, box);
  const out = area ? outputSize(area.width, area.height) : null;

  const reset = () => {
    setZoom(1);
    setRotation(0);
    setCrop({ x: 0, y: 0 });
  };

  async function save() {
    if (!area) return;
    setSaving(true);
    setError(null);
    try {
      if (isUntouched(area, picked.natural, rotation, picked.file.size)) return onDone(picked.file);
      onDone(await renderCrop(picked.url, picked.file.type, area, rotation, picked.file.name));
    } catch {
      setError("آماده‌سازی تصویر ممکن نشد. تصویر کوچک‌تری انتخاب کنید.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onClose={saving ? undefined : onCancel} fullScreen={small} fullWidth maxWidth="md" aria-labelledby="image-editor-title" data-testid="image-editor">
      <DialogTitle id="image-editor-title" sx={{ fontWeight: 800 }}>
        ویرایش تصویر
      </DialogTitle>
      <DialogContent sx={{ pb: 1 }}>
        <Box dir="ltr" sx={{ position: "relative", height: small ? "52vh" : 400, borderRadius: `${radius.md}px`, overflow: "hidden", bgcolor: color.surfaceInverse }}>
          <Cropper
            image={picked.url}
            crop={crop}
            zoom={zoom}
            rotation={rotation}
            aspect={ratio}
            minZoom={1}
            maxZoom={5}
            zoomSpeed={0.2}
            restrictPosition
            objectFit="contain"
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onRotationChange={setRotation}
            onCropComplete={(_, px) => setArea(px)}
            showGrid
          />
        </Box>
        <Stack spacing={2} sx={{ mt: 2 }}>
          {aspects.length > 1 && (
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ alignItems: { sm: "center" } }}>
              <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 56 }} id="aspect-label">
                برش
              </Typography>
              <ToggleButtonGroup
                exclusive
                size="small"
                value={aspect}
                onChange={(_, v: AspectKey | null) => {
                  if (!v) return;
                  setAspect(v);
                  setCrop({ x: 0, y: 0 });
                }}
                aria-labelledby="aspect-label"
                sx={{ flexWrap: "wrap", "& .MuiToggleButton-root": { px: 1.5, borderRadius: `${radius.pill}px !important`, mx: 0.25, border: 1, borderColor: "divider" } }}
              >
                {aspects.map((a) => (
                  <ToggleButton key={a} value={a}>
                    {ASPECT_LABELS[a]}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Stack>
          )}
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 56 }} id="zoom-label">
              زوم
            </Typography>
            <IconButton size="small" aria-label="کوچک‌نمایی" onClick={() => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))}>
              <ZoomOut />
            </IconButton>
            <Slider
              value={zoom}
              min={1}
              max={5}
              step={0.05}
              onChange={(_, v) => setZoom(v as number)}
              aria-labelledby="zoom-label"
              getAriaValueText={(v) => `${fa(Math.round(v * 100))} درصد`}
              sx={{ flex: 1, mx: 1 }}
            />
            <IconButton size="small" aria-label="بزرگ‌نمایی" onClick={() => setZoom((z) => Math.min(5, +(z + 0.25).toFixed(2)))}>
              <ZoomIn />
            </IconButton>
          </Stack>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 56 }}>
              چرخش
            </Typography>
            <Tooltip title="۹۰ درجه به چپ">
              <IconButton size="small" aria-label="چرخش ۹۰ درجه به چپ" onClick={() => setRotation((r) => (r + 270) % 360)}>
                <RotateLeft />
              </IconButton>
            </Tooltip>
            <Tooltip title="۹۰ درجه به راست">
              <IconButton size="small" aria-label="چرخش ۹۰ درجه به راست" onClick={() => setRotation((r) => (r + 90) % 360)}>
                <RotateRight />
              </IconButton>
            </Tooltip>
            <Button size="small" startIcon={<RestartAlt />} onClick={reset}>
              بازنشانی
            </Button>
            <Box sx={{ flex: 1 }} />
            {out && (
              <Typography variant="caption" color="text.secondary" data-testid="image-editor-size">
                خروجی: <bdi dir="ltr">{fa(out.width)} × {fa(out.height)}</bdi> پیکسل
              </Typography>
            )}
          </Stack>
          <Typography variant="caption" color="text.secondary">
            برای جابه‌جایی، تصویر را بکشید؛ با چرخ ماوس یا دو انگشت هم زوم می‌شود.
          </Typography>
          {error && (
            <Alert severity="error" role="alert">
              {error}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onCancel} disabled={saving}>
          انصراف
        </Button>
        <Button variant="contained" onClick={save} disabled={saving || !area}>
          {saving ? "در حال آماده‌سازی…" : "ذخیرهٔ تصویر"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
