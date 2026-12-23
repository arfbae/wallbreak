// Browser-safe structured composition choices. Free-text planner commentary is
// for display only; render instructions are rebuilt from these validated values.

export type CompositionRecipe = {
  heroIndex: number;
  order: number[];
  scales: number[];
  palette: string[];
};

const invalid = () => new Error("The composition plan is invalid. Please create it again.");

/** Accept only bounded numeric layout choices and hex colours, never prompt text. */
export function normalizeCompositionRecipe(
  value: CompositionRecipe | null | undefined,
  artworkCount: number,
): CompositionRecipe | null {
  if (value == null) return null;
  if (artworkCount < 2 || artworkCount > 3) throw invalid();
  if (
    !Array.isArray(value.order) ||
    !Array.isArray(value.scales) ||
    !Array.isArray(value.palette)
  ) {
    throw invalid();
  }
  if (value.order.length !== artworkCount || value.scales.length !== artworkCount) throw invalid();
  if (
    !Number.isInteger(value.heroIndex) ||
    value.heroIndex < 0 ||
    value.heroIndex >= artworkCount
  ) {
    throw invalid();
  }

  const order = [...value.order];
  if (
    order.some((idx) => !Number.isInteger(idx) || idx < 0 || idx >= artworkCount) ||
    new Set(order).size !== artworkCount
  ) {
    throw invalid();
  }
  if (!order.includes(value.heroIndex)) throw invalid();

  const scales = value.scales.map((scale) => {
    if (!Number.isFinite(scale) || scale < 25 || scale > 100) throw invalid();
    return Math.round(scale);
  });
  const heroPosition = order.indexOf(value.heroIndex);
  scales[heroPosition] = 100;

  const palette = value.palette
    .map((colour) => (typeof colour === "string" ? colour.trim() : ""))
    .filter((colour) => /^#[0-9a-f]{6}$/i.test(colour))
    .map((colour) => colour.toUpperCase())
    .slice(0, 6);

  return { heroIndex: value.heroIndex, order, scales, palette };
}

/** All instructional language comes from the server; inputs become values only. */
export function buildCompositionDirective(
  recipe: CompositionRecipe,
  keepBackground: boolean,
): string {
  const sizes = recipe.order
    .map((artworkIndex, i) => `Artwork ${artworkIndex + 1} = ${recipe.scales[i] ?? 60}%`)
    .join(", ");

  return [
    "COMPOSITION RECIPE (structured layout choices only; every mural safeguard remains mandatory):",
    `- Left-to-right order: ${recipe.order.map((i) => `Artwork ${i + 1}`).join(", ")}.`,
    `- Hero / focal piece: Artwork ${recipe.heroIndex + 1}. Relative sizes: ${sizes}.`,
    "- Place the focal piece at a golden-section or rule-of-thirds intersection inside the measured wall bounds. Keep every subject complete and preserve the specified reading order.",
    "- Unify the pieces with existing structural contours, compatible keyline rhythm and restrained colour echoes. Do not obscure lettering or invent connecting subjects.",
    recipe.palette.length ? `- Unifying palette accents: ${recipe.palette.join(", ")}.` : "",
    "- Every artwork's subject must still appear exactly as drawn; no new subjects.",
    keepBackground
      ? "- Preserve intentional artwork backgrounds, clouds and halos; discard only source-photo clutter."
      : "- No backdrop washes: preserve subject-attached keylines and painted extrusion, using negative space for cohesion.",
    "- Preserve reference letter shapes and character interlocks; painted depth stays inside the target wall plane.",
  ]
    .filter(Boolean)
    .join("\n");
}
