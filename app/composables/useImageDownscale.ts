/** Longest edge, in pixels, an uploaded image is reduced to. */
const MAX_EDGE = 1600;
/** JPEG quality for the re-encode — visually clean, roughly a tenth the bytes. */
const QUALITY = 0.82;

/**
 * Shrinks an image before it is uploaded.
 *
 * A phone photo is several megabytes; a comment thread with ten of them is
 * unusable, and nothing in that thread is displayed larger than a thumbnail
 * until it is clicked. Re-encoding also bakes in EXIF orientation, which is
 * why photos taken in portrait stop arriving sideways.
 *
 * Returns the original file untouched when the browser cannot decode it (HEIC
 * outside Safari, most commonly) or when the result would not be smaller —
 * uploading something slightly too big beats refusing the upload.
 */
export async function downscaleImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;

  try {
    // 'from-image' applies the EXIF orientation rather than leaving it as
    // metadata the canvas would discard.
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);

    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", QUALITY),
    );
    if (!blob || blob.size >= file.size) return file;

    return new File([blob], jpegName(file.name), { type: "image/jpeg" });
  } catch {
    return file;
  }
}

/** Keeps the original stem so the file is still recognisable in the drive. */
function jpegName(name: string): string {
  const stem = name.replace(/\.[^./\\]+$/, "") || "photo";
  return `${stem}.jpg`;
}
