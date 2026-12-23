import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { savedImageServiceStatus } from "@/lib/image-service-status";

export default defineTool({
  name: "generate_mural_mockups",
  title: "Generate mural mockups",
  description:
    "Render photorealistic mural mockups: one per artwork (separate), all artworks in one mural (combined), or one artwork on 1-3 wall photos (multiwall).",
  inputSchema: {
    artworkUrls: z
      .array(z.string().url())
      .min(1)
      .max(3)
      .describe(
        "1-3 signed HTTPS URLs of artwork images from your saved library. One mockup is rendered per artwork.",
      ),
    wallUrl: z
      .string()
      .url()
      .optional()
      .describe(
        "Optional signed HTTPS URL of a saved-library wall photo used as the background for every mockup.",
      ),
    wallUrls: z
      .array(z.string().url())
      .min(1)
      .max(3)
      .optional()
      .describe(
        "1-3 signed HTTPS URLs of saved-library wall photos for 'multiwall' mode. One mockup per wall.",
      ),
    variant: z
      .enum(["base", "retry"])
      .default("base")
      .describe("'base' for default composition, 'retry' to recompose lighting/angle."),
    mode: z
      .enum(["separate", "combined", "multiwall"])
      .default("separate")
      .describe(
        "'separate' renders one mural per artwork; 'combined' incorporates all artworks into a single mural; 'multiwall' paints the first artwork on each wall in wallUrls.",
      ),
    count: z
      .number()
      .int()
      .min(1)
      .max(3)
      .default(1)
      .describe("Number of mockups to render in 'combined' mode (ignored in 'separate' mode)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: false, openWorldHint: true },
  handler: async ({ artworkUrls, wallUrl, wallUrls, variant, mode, count }, ctx) => {
    const userId = ctx.isAuthenticated() ? ctx.getUserId() : null;
    if (!userId) {
      return { content: [{ type: "text", text: "Sign-in required." }], isError: true };
    }
    const { isOwner } = await import("@/lib/owner");
    if (!isOwner(userId)) {
      return {
        content: [{ type: "text", text: "This studio is private to its owner." }],
        isError: true,
      };
    }
    if (
      !savedImageServiceStatus(process.env).some((service) => service.mural && service.configured)
    ) {
      return {
        content: [{ type: "text", text: "No account-saved mural service is configured." }],
        isError: true,
      };
    }

    const { checkServerKeyQuota, recordServerKeyUsage } = await import("@/lib/gen-guard.server");
    const planned =
      mode === "combined"
        ? count
        : mode === "multiwall"
          ? (wallUrls?.length ?? 1)
          : artworkUrls.length;
    const quota = await checkServerKeyQuota(userId);
    if (!quota.allowed || quota.remaining < planned) {
      return {
        content: [{ type: "text", text: "Daily mockup limit reached. Try again later." }],
        isError: true,
      };
    }

    const { isTrustedLibraryImageUrl } = await import("@/lib/mcp/url-guard");
    const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"];
    const trustedStorageBaseUrls = [
      process.env["SUPABASE_URL"],
      import.meta.env["VITE_SUPABASE_URL"],
      projectRef ? `https://${projectRef}.supabase.co` : undefined,
    ];
    const MAX_BYTES = 10 * 1024 * 1024;
    async function toDataUrl(url: string): Promise<string> {
      if (!isTrustedLibraryImageUrl(url, trustedStorageBaseUrls)) {
        throw new Error("Use a signed image link from your saved library.");
      }
      const r = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error("Could not download one of the images.");
      const ct = r.headers.get("content-type") ?? "";
      if (!ct.startsWith("image/")) throw new Error("One of the URLs is not an image.");
      const len = Number(r.headers.get("content-length") ?? 0);
      if (len > MAX_BYTES) throw new Error("One of the images is too large (max 10 MB).");
      const buf = new Uint8Array(await r.arrayBuffer());
      if (buf.length > MAX_BYTES) throw new Error("One of the images is too large (max 10 MB).");
      let bin = "";
      for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
      return `data:${ct};base64,${btoa(bin)}`;
    }

    if (mode === "multiwall" && !wallUrls?.length && !wallUrl) {
      return {
        content: [{ type: "text", text: "multiwall mode needs at least one wall photo URL." }],
        isError: true,
      };
    }
    let artworkDataUrls: string[];
    let wallDataUrl: string | null;
    let wallDataUrls: string[] | null;
    try {
      [artworkDataUrls, wallDataUrl, wallDataUrls] = await Promise.all([
        Promise.all(artworkUrls.map(toDataUrl)),
        wallUrl ? toDataUrl(wallUrl) : Promise.resolve(null),
        mode === "multiwall" && wallUrls?.length
          ? Promise.all(wallUrls.map(toDataUrl))
          : Promise.resolve(null),
      ]);
    } catch (err) {
      return {
        content: [
          { type: "text", text: err instanceof Error ? err.message : "Could not fetch an image." },
        ],
        isError: true,
      };
    }

    const { generateMurals } = await import("@/lib/mural.functions");
    const result = await generateMurals({
      data: { artworkDataUrls, wallDataUrl, wallDataUrls, variant, mode, count, apiKey: null },
    });
    const made = result.murals.filter((m) => m.imageUrl && !m.error).length;
    await recordServerKeyUsage(userId, made);

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            result.murals.map((m) => ({
              id: m.id,
              name: m.name,
              imageUrl: m.imageUrl,
              error: m.error,
            })),
          ),
        },
      ],
      structuredContent: { murals: result.murals },
    };
  },
});
