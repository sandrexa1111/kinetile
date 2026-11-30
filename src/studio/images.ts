export interface InlineImage {
  mimeType: "image/png" | "image/jpeg";
  base64: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const size = 0x8000;
  for (let index = 0; index < bytes.length; index += size) {
    binary += String.fromCharCode(...bytes.subarray(index, index + size));
  }
  return btoa(binary);
}

/** Shrink a PNG or JPEG before it is handed to on-device Nano. */
export async function fileToInlineImage(file: Blob, mimeHint: string): Promise<InlineImage> {
  const mimeType = mimeHint === "image/jpg" || mimeHint === "image/jpeg" ? "image/jpeg" : mimeHint === "image/png" ? "image/png" : null;
  if (!mimeType) throw new Error("Photographs must be PNG or JPEG.");
  const bitmap = await createImageBitmap(file);
  const maxEdge = 1024;
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser could not read the image.");
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => (result ? resolve(result) : reject(new Error("Could not encode the image."))), mimeType, 0.92);
  });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { mimeType, base64: bytesToBase64(bytes) };
}
