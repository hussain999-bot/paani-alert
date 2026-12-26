/**
 * Prepare a photo for upload.
 *
 * Vercel Functions accept request bodies up to 4.5 MB and phone photos are often
 * larger, so big photos are resized (max 1600 px) and re-encoded as JPEG in the
 * browser before upload. Small photos are sent untouched. The Python backend
 * still validates and re-encodes every upload, so this is purely an optimization.
 */

const SKIP_BELOW_BYTES = 1_000_000;
const KEEP_ORIGINAL_UNDER_BYTES = 4 * 1024 * 1024;
const MAX_EDGE = 1600;
const JPEG_QUALITY = 0.82;

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

async function decodeImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close(),
      };
    } catch {
      /* fall through to the <img> path (older browsers / unusual files) */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      release: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export async function preparePhotoForUpload(file: File): Promise<File> {
  if (file.size <= SKIP_BELOW_BYTES) return file;

  let decoded: DecodedImage | null = null;
  try {
    decoded = await decodeImage(file);
    if (!decoded.width || !decoded.height) return file;

    const scale = Math.min(1, MAX_EDGE / Math.max(decoded.width, decoded.height));
    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return file;

    // JPEG has no alpha channel: flatten transparency onto white (same as the backend).
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(decoded.source, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
    if (!blob) return file;
    if (blob.size >= file.size && file.size <= KEEP_ORIGINAL_UNDER_BYTES) return file;

    const name = `${file.name.replace(/\.[^.]+$/, "") || "photo"}.jpg`;
    return new File([blob], name, { type: "image/jpeg", lastModified: Date.now() });
  } catch {
    // If anything goes wrong, send the original and let the backend validate it.
    return file;
  } finally {
    decoded?.release();
  }
}
