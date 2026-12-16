"use client";

import { startTransition, useActionState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { MediaFormState } from "@/app/dashboard/media-actions";
import ImagePicker from "@/components/media/ImagePicker";
import type { AspectKey } from "@/components/media/image-edit";

type Action = (prev: MediaFormState, fd: FormData) => Promise<MediaFormState>;

interface Props {
  title: string;
  help: string;
  testId: string;
  hidden: Record<string, string>;
  /** Public URL of the current image (built on the server), or null. */
  imageUrl: string | null;
  image: { width: number; height: number } | null;
  uploadAction: Action;
  removeAction: Action;
  /** Crop shapes offered in the editor; the first is preselected (default: the picture's own shape). */
  aspects?: AspectKey[];
}

/**
 * One uploader for every kind of image (product image, store logo). The file input is the only thing the browser
 * contributes; the server decides everything else. The accept list is a convenience: the server validates the bytes.
 */
export default function ImageUploader({ title, help, testId, hidden, imageUrl, image, uploadAction, removeAction, aspects }: Props) {
  // One state for both buttons, so the message always reflects the LAST action (upload or remove).
  const [state, act, pending] = useActionState(
    async (prev: MediaFormState, fd: FormData) => (fd.get("intent") === "remove" ? removeAction(prev, fd) : uploadAction(prev, fd)),
    {},
  );
  return (
    <Stack spacing={1.5} data-testid={testId}>
      <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
        {title}
      </Typography>
      {state.error && <Alert severity="error">{state.error}</Alert>}
      {state.success && <Alert severity="success">{state.success}</Alert>}
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: { sm: "flex-start" } }}>
        <Box
          sx={{ width: { xs: "100%", sm: 168 }, height: 168, flexShrink: 0, borderRadius: 3, border: 1, borderColor: "divider", overflow: "hidden", display: "grid", placeItems: "center", bgcolor: "action.hover" }}
        >
          {imageUrl && image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt="" width={image.width} height={image.height} data-testid={`${testId}-image`} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
          ) : (
            <Typography variant="caption" color="text.secondary">
              بدون تصویر
            </Typography>
          )}
        </Box>
        <Stack spacing={1.5} sx={{ flex: 1, minWidth: 0 }}>
          <ImagePicker
            inputLabel={`${title}: انتخاب فایل`}
            busy={pending}
            aspects={aspects}
            prompt={imageUrl ? "برای جایگزینی، تصویر تازه را اینجا رها کنید" : "تصویر را اینجا رها کنید"}
            onFile={(file) => {
              const fd = new FormData();
              for (const [k, v] of Object.entries(hidden)) fd.set(k, v);
              fd.set("file", file);
              startTransition(() => act(fd));
            }}
          />
          {imageUrl && (
            <form action={act}>
              <input type="hidden" name="intent" value="remove" />
              {Object.entries(hidden).map(([k, v]) => (
                <input key={k} type="hidden" name={k} value={v} />
              ))}
              <Button type="submit" color="error" size="small" disabled={pending}>
                حذف تصویر
              </Button>
            </form>
          )}
          <Typography variant="caption" color="text.secondary">
            {help}
          </Typography>
        </Stack>
      </Stack>
    </Stack>
  );
}
