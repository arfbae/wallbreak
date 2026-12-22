import { describe, expect, it } from "vitest";
import { parseArtworkAnalysis, buildIsolationRule } from "../artwork-analysis";

describe("artwork isolation confidence", () => {
  it("does not apply a guessed crop when analysis confidence is low", () => {
    const result = parseArtworkAnalysis(
      JSON.stringify({
        kind: "photo-of-artwork",
        bbox: { x: 0.2, y: 0.2, w: 0.3, h: 0.3 },
        subject: "graffiti lettering",
        removeBackground: true,
        discard: ["table"],
        confidence: 0.2,
        hasOwnBackground: true,
      }),
    );
    expect(result?.bbox).toBeNull();
    expect(buildIsolationRule([result])).not.toContain("use only the region");
  });

  it("rejects out-of-range crop coordinates", () => {
    const result = parseArtworkAnalysis(
      JSON.stringify({
        kind: "clean-artwork",
        bbox: { x: -0.2, y: 0.1, w: 0.5, h: 0.5 },
        subject: "lettering",
        removeBackground: false,
        discard: [],
        confidence: 0.95,
        hasOwnBackground: true,
      }),
    );
    expect(result?.bbox).toBeNull();
  });

  it("retains a confident, valid crop", () => {
    const result = parseArtworkAnalysis(
      JSON.stringify({
        kind: "photo-of-artwork",
        bbox: { x: 0.1, y: 0.1, w: 0.7, h: 0.7 },
        subject: "lettering",
        removeBackground: true,
        discard: ["frame"],
        confidence: 0.9,
        hasOwnBackground: true,
      }),
    );
    expect(result?.bbox).toEqual({ x: 0.1, y: 0.1, w: 0.7, h: 0.7 });
  });
});
