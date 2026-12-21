import type { Area } from "react-easy-crop";
import { CHAT_ATTACHMENT_LIMIT_BYTES } from "@/api/portal";

export const cropTypes = ["image/jpeg", "image/png", "image/webp"];

export type PhotoSelection = {
  source: File | string;
  ratio?: number;
  // Percentages let the same selection reopen at a different viewport size.
  frame?: Area;
};

export type PhotoCrop = {
  selection: PhotoSelection;
  image: HTMLImageElement;
  pixels: Area;
};

function render(
  { image, pixels }: PhotoCrop,
  maxSide: number,
  opaque: boolean,
) {
  const { x, y, width, height } = pixels;
  if (!width || !height) throw new Error("invalid_photo");
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("invalid_photo");
  if (opaque) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, x, y, width, height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function profileOrPostPhoto(
  crop: PhotoCrop,
  purpose: "avatar" | "post",
) {
  const avatar = purpose === "avatar";
  const canvas = render(crop, avatar ? 320 : 1600, true);
  const limit = avatar ? 96000 : 2_000_000;
  for (const quality of avatar
    ? [0.9, 0.78, 0.6, 0.4]
    : [0.86, 0.72, 0.56, 0.4]) {
    const data = canvas.toDataURL("image/jpeg", quality);
    if (data.startsWith("data:image/jpeg;base64,") && data.length <= limit)
      return data;
  }
  throw new Error("invalid_photo");
}

// Preserve originals when the file matches its declared type. Otherwise export
// the decoded pixels so that the file name, MIME type and actual bytes agree.
async function matchesOriginal(file: File) {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const signature = String.fromCharCode(...header);
  switch (file.type) {
    case "image/jpeg":
      return (
        /\.jpe?g$/i.test(file.name) && signature.startsWith("\xff\xd8\xff")
      );
    case "image/png":
      return (
        /\.png$/i.test(file.name) && signature.startsWith("\x89PNG\r\n\x1a\n")
      );
    case "image/webp":
      return (
        /\.webp$/i.test(file.name) &&
        signature.startsWith("RIFF") &&
        signature.slice(8) === "WEBP"
      );
    default:
      return false;
  }
}

export async function chatPhoto(crop: PhotoCrop) {
  const {
    image,
    pixels,
    selection: { source },
  } = crop;
  if (typeof source === "string") throw new Error("invalid_photo");
  if (
    pixels.width === image.naturalWidth &&
    pixels.height === image.naturalHeight &&
    (await matchesOriginal(source))
  )
    return source;
  for (const maxSide of [2560, 1440]) {
    const canvas = render(crop, maxSide, source.type === "image/jpeg");
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, source.type, 0.92),
    );
    if (blob && blob.size <= CHAT_ATTACHMENT_LIMIT_BYTES) {
      const ext =
        blob.type === "image/jpeg"
          ? "jpg"
          : blob.type === "image/webp"
            ? "webp"
            : "png";
      const name = source.name.replace(/\.[^.]+$/, "") + "." + ext;
      return new File([blob], name, { type: blob.type });
    }
  }
  throw new Error("invalid_photo");
}
