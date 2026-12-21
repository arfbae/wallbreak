import { describe, expect, it } from "vitest";
import { affineFor, planWallQuad, quadAt } from "../local-wall-warp";

describe("local wall warp geometry", () => {
  it("plans a deterministic quad inside the wall photo", () => {
    const q = planWallQuad(1000, 750);
    const xs = q.points.map((p) => p[0]!);
    const ys = q.points.map((p) => p[1]!);
    expect(Math.min(...xs)).toBeGreaterThan(0);
    expect(Math.max(...xs)).toBeLessThan(1000);
    expect(Math.min(...ys)).toBeGreaterThan(0);
    expect(Math.max(...ys)).toBeLessThan(750);
    // Mild perspective: top edge narrower than the bottom edge.
    const topWidth = q.points[1]![0]! - q.points[0]![0]!;
    const bottomWidth = q.points[2]![0]! - q.points[3]![0]!;
    expect(topWidth).toBeLessThan(bottomWidth);
  });

  it("maps unit corners of the quad to its four points", () => {
    const q = planWallQuad(800, 600);
    expect(quadAt(q, 0, 0)).toEqual(q.points[0]);
    expect(quadAt(q, 1, 0)).toEqual(q.points[1]);
    expect(quadAt(q, 1, 1)).toEqual(q.points[2]);
    expect(quadAt(q, 0, 1)).toEqual(q.points[3]);
    // Midpoint sits between corners.
    const mid = quadAt(q, 0.5, 0.5);
    expect(mid[0]!).toBeGreaterThan(q.points[0]![0]!);
    expect(mid[0]!).toBeLessThan(q.points[1]![0]!);
  });

  it("builds an affine transform that maps triangle vertices exactly", () => {
    const m = affineFor(
      [
        [0, 0],
        [10, 0],
        [0, 10],
      ],
      [
        [5, 5],
        [15, 7],
        [6, 15],
      ],
    );
    const apply = ([x, y]: [number, number]): [number, number] => [
      m[0] * x + m[2] * y + m[4],
      m[1] * x + m[3] * y + m[5],
    ];
    expect(apply([0, 0])).toEqual([5, 5]);
    expect(apply([10, 0])).toEqual([15, 7]);
    expect(apply([0, 10])).toEqual([6, 15]);
  });

  it("falls back to identity-ish translation for degenerate triangles", () => {
    const m = affineFor(
      [
        [0, 0],
        [0, 0],
        [0, 0],
      ],
      [
        [3, 4],
        [0, 0],
        [0, 0],
      ],
    );
    expect(m).toEqual([1, 0, 0, 1, 3, 4]);
  });
});
