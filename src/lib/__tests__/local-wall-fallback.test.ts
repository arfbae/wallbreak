import { describe, expect, it, vi } from "vitest";

import { applyLocalWallFallback, type WarpMural } from "../local-wall-warp";

const LOCAL_ESTIMATE = "data:image/jpeg;base64,local-warp-estimate";

type Panel = WarpMural & { name: string; error?: string };

function panel(overrides: Partial<Panel> = {}): Panel {
  return {
    id: overrides.id ?? "m-1",
    name: overrides.name ?? "Artwork 1",
    imageUrl: overrides.imageUrl ?? null,
    wallUrl: overrides.wallUrl !== undefined ? overrides.wallUrl : "data:image/jpeg;base64,wall",
    failure: overrides.failure,
    source: overrides.source,
    index: overrides.index,
    error: overrides.error,
  };
}

describe("applyLocalWallFallback — full outage -> Local Wall Warp UI path", () => {
  it("hard request/credential rejections (auth, credits, bad_request): each failed panel gets a locally warped image with the Local Wall Warp provenance", async () => {
    const warp = vi.fn().mockResolvedValue(LOCAL_ESTIMATE);
    const murals = [
      panel({ id: "m-auth", name: "Artwork 1", failure: "auth", index: 0 }),
      panel({ id: "m-credits", name: "Artwork 2", failure: "credits", index: 1 }),
      panel({ id: "m-bad", name: "Artwork 3", failure: "bad_request", index: 2 }),
    ];
    const artworks = ["data:art-0", "data:art-1", "data:art-2"];
    const out = await applyLocalWallFallback(
      murals,
      {
        mode: "separate",
        artworks,
        artworkSlots: [0, 1, 2],
        filledArtworks: artworks,
      },
      warp,
    );

    expect(warp).toHaveBeenCalledTimes(3);
    // Each panel is warped with ITS OWN wall photo and ITS OWN artwork slot.
    expect(warp).toHaveBeenNthCalledWith(1, murals[0]!.wallUrl, "data:art-0");
    expect(warp).toHaveBeenNthCalledWith(2, murals[1]!.wallUrl, "data:art-1");
    expect(warp).toHaveBeenNthCalledWith(3, murals[2]!.wallUrl, "data:art-2");
    for (const m of out) {
      expect(m.imageUrl).toBe(LOCAL_ESTIMATE);
      expect(m.source).toBe("Local Wall Warp");
    }
    // Failure info is preserved for debugging, not overwritten by the fallback.
    expect(out.map((m) => m.failure)).toEqual(["auth", "credits", "bad_request"]);
  });

  it("transient/availability failures (model_unavailable, rate_limit, timeout, server, network, no_image) keep their error and are never composited", async () => {
    const warp = vi.fn().mockResolvedValue(LOCAL_ESTIMATE);
    const failures = [
      "model_unavailable",
      "rate_limit",
      "timeout",
      "server",
      "network",
      "no_image",
    ] as const;
    const murals = failures.map((failure, i) => panel({ id: `m-${failure}`, failure, index: i }));
    const out = await applyLocalWallFallback(
      murals,
      {
        mode: "separate",
        artworks: failures.map((_, i) => `data:art-${i}`),
        artworkSlots: failures.map((_, i) => i),
        filledArtworks: failures.map((_, i) => `data:art-${i}`),
      },
      warp,
    );
    // The retry path must stay intact: no paste, no badge, failure preserved.
    expect(warp).not.toHaveBeenCalled();
    for (let i = 0; i < failures.length; i++) {
      expect(out[i]!.imageUrl).toBeNull();
      expect(out[i]!.source).toBeUndefined();
      expect(out[i]!.failure).toBe(failures[i]);
    }
  });

  it("never replaces a policy refusal with a local composite", async () => {
    const warp = vi.fn().mockResolvedValue(LOCAL_ESTIMATE);
    const murals = [panel({ id: "m-policy", failure: "policy", index: 0 })];
    const out = await applyLocalWallFallback(
      murals,
      {
        mode: "separate",
        artworks: ["data:art-0"],
        artworkSlots: [0],
        filledArtworks: ["data:art-0"],
      },
      warp,
    );
    expect(warp).not.toHaveBeenCalled();
    expect(out[0]!.imageUrl).toBeNull();
    expect(out[0]!.source).toBeUndefined();
  });

  it("successful panels, panels without a wall photo, and failure-less panels pass through untouched", async () => {
    const warp = vi.fn().mockResolvedValue(LOCAL_ESTIMATE);
    const murals = [
      panel({ id: "m-ok", failure: undefined, imageUrl: "data:rendered" }),
      panel({ id: "m-nowall", failure: "auth", wallUrl: null }),
      panel({ id: "m-pending", failure: undefined, imageUrl: null }),
    ];
    const out = await applyLocalWallFallback(
      murals,
      {
        mode: "separate",
        artworks: ["data:art-0"],
        artworkSlots: [0],
        filledArtworks: ["data:art-0"],
      },
      warp,
    );
    expect(warp).not.toHaveBeenCalled();
    expect(out[0]!.imageUrl).toBe("data:rendered");
    expect(out[1]!.imageUrl).toBeNull();
    expect(out.every((m) => !m.source)).toBe(true);
  });

  it("combined / multiwall mode warps the first filled artwork for every failed panel", async () => {
    const warp = vi.fn().mockResolvedValue(LOCAL_ESTIMATE);
    const murals = [
      panel({ id: "wall-1", name: "Wall 1", failure: "bad_request", index: 0 }),
      panel({ id: "wall-2", name: "Wall 2", failure: "bad_request", index: 1 }),
    ];
    const out = await applyLocalWallFallback(
      murals,
      {
        mode: "multiwall",
        artworks: ["data:combined-art"],
        artworkSlots: [0],
        filledArtworks: ["data:combined-art"],
      },
      warp,
    );
    expect(warp).toHaveBeenCalledTimes(2);
    expect(warp).toHaveBeenNthCalledWith(1, murals[0]!.wallUrl, "data:combined-art");
    expect(warp).toHaveBeenNthCalledWith(2, murals[1]!.wallUrl, "data:combined-art");
    expect(out.every((m) => m.imageUrl === LOCAL_ESTIMATE && m.source === "Local Wall Warp")).toBe(
      true,
    );
  });

  it("separate mode maps each panel back to its original upload slot (skipped empty boxes)", async () => {
    const warp = vi.fn().mockResolvedValue(LOCAL_ESTIMATE);
    // Slots: 0 empty, 1 filled, 2 empty, 3 filled. Server returns index 0 and 1
    // for the two panels, which must map back to slot 1 and slot 3.
    const artworks = [null, "data:art-slot1", null, "data:art-slot3"];
    const murals = [
      panel({ id: "a", failure: "auth", index: 0 }),
      panel({ id: "b", failure: "bad_request", index: 1 }),
    ];
    const out = await applyLocalWallFallback(
      murals,
      {
        mode: "separate",
        artworks,
        artworkSlots: [1, 3],
        filledArtworks: ["data:art-slot1", "data:art-slot3"],
      },
      warp,
    );
    expect(warp).toHaveBeenNthCalledWith(1, murals[0]!.wallUrl, "data:art-slot1");
    expect(warp).toHaveBeenNthCalledWith(2, murals[1]!.wallUrl, "data:art-slot3");
    expect(out).toHaveLength(2);
    expect(out.every((m) => m.source === "Local Wall Warp")).toBe(true);
  });

  it("when the on-device warp itself cannot run (no canvas / image load failure), the panel keeps its failure and no badge is added", async () => {
    const warp = vi.fn().mockResolvedValue(null);
    const murals = [panel({ id: "m-1", failure: "auth", index: 0 })];
    const out = await applyLocalWallFallback(
      murals,
      {
        mode: "separate",
        artworks: ["data:art-0"],
        artworkSlots: [0],
        filledArtworks: ["data:art-0"],
      },
      warp,
    );
    expect(out[0]!.imageUrl).toBeNull();
    expect(out[0]!.source).toBeUndefined();
    expect(out[0]!.failure).toBe("auth");
  });
});
