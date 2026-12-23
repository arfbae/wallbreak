import { useCallback, useEffect, useRef } from "react";
import type { ImageAsset } from "@/store/useMuralStore";

const MAX_EDGE = 1600;
const QUALITY = 0.75;
const MAX_BYTES = 50 * 1024 * 1024;
const MAX_PIXELS = 80_000_000;
const ACCEPTED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/bmp", "image/heic", "image/heif"]);
type Kind = "wall" | "artwork";

async function readImage(file: File, preserveAlpha: boolean): Promise<ImageAsset> {
  if (!ACCEPTED.has(file.type.toLowerCase()) && !/\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name)) throw new Error("Choose a JPG, PNG, WebP, GIF, BMP, or HEIC image.");
  if (file.size > MAX_BYTES) throw new Error("That image is larger than 50 MB. Choose a smaller source file.");
  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = new Image(); image.decoding = "async"; image.src = sourceUrl;
    await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error("The image could not be decoded. HEIC may not be supported by this browser.")); });
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("The image has no usable dimensions.");
    if (image.naturalWidth * image.naturalHeight > MAX_PIXELS) throw new Error("That image is too large to process safely. Use an image under 80 megapixels.");
    const ratio = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * ratio)); const height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: preserveAlpha }); if (!ctx) throw new Error("Canvas rendering is unavailable in this browser.");
    if (!preserveAlpha) { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, width, height); }
    ctx.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, preserveAlpha ? "image/png" : "image/jpeg", preserveAlpha ? undefined : QUALITY));
    if (!blob) throw new Error("The image could not be compressed.");
    const objectUrl = URL.createObjectURL(blob); return { src: objectUrl, objectUrl, name: file.name, width, height };
  } finally { URL.revokeObjectURL(sourceUrl); }
}

export function useImageLoader() {
  const current = useRef<Record<Kind, ImageAsset | null>>({ wall: null, artwork: null });
  const generation = useRef<Record<Kind, number>>({ wall: 0, artwork: 0 });
  useEffect(() => () => { (Object.keys(generation.current) as Kind[]).forEach((kind) => { generation.current[kind] += 1; const asset = current.current[kind]; if (asset?.objectUrl) URL.revokeObjectURL(asset.objectUrl); }); }, []);
  const load = useCallback(async (file: File, kind: Kind) => {
    const token = ++generation.current[kind]; const asset = await readImage(file, kind === "artwork");
    if (token !== generation.current[kind]) { if (asset.objectUrl) URL.revokeObjectURL(asset.objectUrl); throw new Error("A newer upload replaced this image."); }
    if (current.current[kind]?.objectUrl) URL.revokeObjectURL(current.current[kind]!.objectUrl!);
    current.current[kind] = asset; return asset;
  }, []);
  return { load };
}
