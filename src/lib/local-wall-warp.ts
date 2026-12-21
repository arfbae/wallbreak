// Deterministic last-resort fallback: when every AI image service fails with a
// request-level or credential-level rejection (bad request, no usable key, no
// credits), the browser can still produce a rough placement estimate by
// perspective-warping the artwork onto the wall photo with plain canvas —
// no network, no model. The UI labels these panels "Local Wall Warp" so they
// are never mistaken for an AI render.
//
// Policy refusals never reach this path: a content-rule decline is reported to
// the user instead of silently replaced by a local composite.

export interface Quad {
  /** Four [x, y] corners in destination order: top-left, top-right, bottom-right, bottom-left. */
  points: [number, number][];
}

/**
 * Where the mural goes on a wall photo, as a fraction-free pixel quad.
 * A frontal plane with mild perspective (top edge slightly narrower) —
 * deterministic, no measurements needed, works for any wall aspect ratio.
 */
export function planWallQuad(wallWidth: number, wallHeight: number): Quad {
  const w = Math.max(1, wallWidth);
  const h = Math.max(1, wallHeight);
  const left = w * 0.2;
  const right = w * 0.8;
  const top = h * 0.18;
  const bottom = h * 0.86;
  const inset = w * 0.03;
  return {
    points: [
      [left + inset, top],
      [right - inset, top],
      [right, bottom],
      [left, bottom],
    ],
  };
}

/**
 * Bilinear interpolation of a unit-square point onto a quad.
 * Exported for tests; the warp grid uses it to subdivide the quad.
 */
export function quadAt(quad: Quad, u: number, v: number): [number, number] {
  const [tl, tr, br, bl] = quad.points;
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const top: [number, number] = [lerp(tl[0], tr[0], u), lerp(tl[1], tr[1], u)];
  const bottom: [number, number] = [lerp(bl[0], br[0], u), lerp(bl[1], br[1], u)];
  return [lerp(top[0], bottom[0], v), lerp(top[1], bottom[1], v)];
}

/**
 * Affine matrix (a, b, c, d, e, f) mapping source triangle to destination
 * triangle, for canvas setTransform. Exported for tests.
 */
export function affineFor(
  src: [number, number][],
  dst: [number, number][],
): [number, number, number, number, number, number] {
  const [x1, y1] = src[0]!;
  const [x2, y2] = src[1]!;
  const [x3, y3] = src[2]!;
  const [u1, v1] = dst[0]!;
  const [u2, v2] = dst[1]!;
  const [u3, v3] = dst[2]!;
  const det = (x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1);
  if (det === 0) return [1, 0, 0, 1, u1 - x1, v1 - y1];
  const a = ((u2 - u1) * (y3 - y1) - (u3 - u1) * (y2 - y1)) / det;
  const b = ((v2 - v1) * (y3 - y1) - (v3 - v1) * (y2 - y1)) / det;
  const c = ((x2 - x1) * (u3 - u1) - (x3 - x1) * (u2 - u1)) / det;
  const d = ((x2 - x1) * (v3 - v1) - (x3 - x1) * (v2 - v1)) / det;
  const e = u1 - a * x1 - c * y1;
  const f = v1 - b * x1 - d * y1;
  return [a, b, c, d, e, f];
}

/** Shape of a mural panel the UI route hands to the fallback. */
export interface WarpMural {
  id: string;
  imageUrl?: string | null;
  wallUrl?: string | null;
  /** Router failure kind (bad_request, auth, credits, model_unavailable, policy, …). */
  failure?: string;
  /** Provenance badge shown by MuralTriptych when the panel is locally warped. */
  source?: string;
  /** Which artwork slot the panel was rendered from (separate mode). */
  index?: number;
}

export type MuralModeLite = "separate" | "combined" | "multiwall";

/**
 * Failure kinds the Local Wall Warp may replace. Only hard request-level and
 * credential-level rejections qualify (bad request, rejected key, empty
 * credits) — retrying them right away reproduces the same answer.
 *
 * Transient and availability failures (rate_limit, model_unavailable, timeout,
 * server, network, no_image) are explicitly excluded: their documented UX is
 * an error message inviting a retry, and the next attempt usually reaches a
 * real provider render. Compositing a raw artwork paste over those failures
 * presented a sticker-paste as if it were a mockup.
 * Safety (policy) refusals are also never replaced.
 */
export const FALLBACK_ELIGIBLE_FAILURES: ReadonlySet<string> = new Set([
  "bad_request",
  "auth",
  "credits",
]);

/**
 * UI wiring for the full-outage fallback: given the panels returned by the
 * server, give every failed panel a deterministic on-device estimate instead
 * of leaving a dead-end slot.
 *
 * Rules (mirrored by tests):
 * - Panels that already have an image, no wall photo, or no failure pass through untouched.
 * - Only hard request-level / credential-level rejections are replaced
 *   (bad_request, auth, credits — see FALLBACK_ELIGIBLE_FAILURES).
 * - Policy refusals are NEVER replaced: a content-rule decline is reported, not composited.
 * - Transient/availability failures (rate_limit, model_unavailable, timeout, server,
 *   network, no_image) keep their error so the retry path reaches a real provider render.
 * - Separate mode warps the artwork from the panel's own slot; combined/multiwall
 *   warps the first filled artwork.
 * - Each successful warp carries source "Local Wall Warp" so MuralTriptych
 *   shows the amber provenance badge.
 */
export async function applyLocalWallFallback<T extends WarpMural>(
  murals: T[],
  options: {
    mode: MuralModeLite;
    /** All artwork slot values (nulls included) — used for slot mapping in separate mode. */
    artworks: (string | null)[];
    /** Indices of the filled artwork slots, in upload order (separate mode). */
    artworkSlots: number[];
    /** Filled artworks only — used in combined/multiwall mode. */
    filledArtworks: string[];
  },
  /** Injectable for tests; defaults to the real canvas warp. */
  warp: (wallUrl: string, artworkUrl: string) => Promise<string | null> = localWallWarp,
): Promise<T[]> {
  return Promise.all(
    murals.map(async (m) => {
      if (m.imageUrl || !m.wallUrl || !m.failure) return m;
      if (!FALLBACK_ELIGIBLE_FAILURES.has(m.failure)) return m;
      const art =
        options.mode === "separate"
          ? (options.artworks[options.artworkSlots[m.index ?? 0] ?? 0] ?? null)
          : (options.filledArtworks[0] ?? null);
      if (!art) return m;
      const local = await warp(m.wallUrl, art);
      return local ? { ...m, imageUrl: local, source: "Local Wall Warp" } : m;
    }),
  );
}

const GRID = 8; // subdivisions per axis: small enough to be fast, smooth enough to hide seams

/**
 * Draw `artwork` warped onto `ctx` so it fills `quad`, using an NxN grid of
 * affine triangles (a standard two-pass perspective approximation).
 */
function drawWarped(
  ctx: CanvasRenderingContext2D,
  artwork: CanvasImageSource,
  artWidth: number,
  artHeight: number,
  quad: Quad,
) {
  for (let i = 0; i < GRID; i++) {
    for (let j = 0; j < GRID; j++) {
      const u0 = i / GRID;
      const u1 = (i + 1) / GRID;
      const v0 = j / GRID;
      const v1 = (j + 1) / GRID;
      // Destination quad cell (two triangles).
      const dTL = quadAt(quad, u0, v0);
      const dTR = quadAt(quad, u1, v0);
      const dBR = quadAt(quad, u1, v1);
      const dBL = quadAt(quad, u0, v1);
      // Source image cell in pixels.
      const sTL: [number, number] = [u0 * artWidth, v0 * artHeight];
      const sTR: [number, number] = [u1 * artWidth, v0 * artHeight];
      const sBR: [number, number] = [u1 * artWidth, v1 * artHeight];
      const sBL: [number, number] = [u0 * artWidth, v1 * artHeight];
      const pairs: Array<[[number, number], [number, number], [number, number]][]> = [
        [
          [sTL, sTR, sBR],
          [dTL, dTR, dBR],
        ],
        [
          [sTL, sBR, sBL],
          [dTL, dBR, dBL],
        ],
      ];
      for (const pair of pairs) {
        const src = pair[0] as [number, number][];
        const dst = pair[1] as [number, number][];
        const [a, b, c, dd, e, f] = affineFor(src, dst);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(dst[0]![0]!, dst[0]![1]!);
        ctx.lineTo(dst[1]![0]!, dst[1]![1]!);
        ctx.lineTo(dst[2]![0]!, dst[2]![1]!);
        ctx.closePath();
        ctx.clip();
        ctx.transform(a, b, c, dd, e, f);
        ctx.drawImage(artwork, 0, 0);
        ctx.restore();
      }
    }
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image failed to load"));
    img.src = src;
  });
}

/**
 * Build the local estimate. Returns a JPEG data URL, or null when the browser
 * can't load the images or canvas is unavailable (e.g. tests, SSR).
 */
export async function localWallWarp(wallUrl: string, artworkUrl: string): Promise<string | null> {
  try {
    if (typeof document === "undefined") return null;
    const [wall, artwork] = await Promise.all([loadImage(wallUrl), loadImage(artworkUrl)]);
    const canvas = document.createElement("canvas");
    const maxEdge = 1600;
    const scale = Math.min(1, maxEdge / Math.max(wall.naturalWidth, wall.naturalHeight));
    canvas.width = Math.max(1, Math.round(wall.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(wall.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(wall, 0, 0, canvas.width, canvas.height);
    const quad = planWallQuad(canvas.width, canvas.height);
    drawWarped(ctx, artwork, artwork.naturalWidth, artwork.naturalHeight, quad);
    return canvas.toDataURL("image/jpeg", 0.85);
  } catch {
    return null;
  }
}
