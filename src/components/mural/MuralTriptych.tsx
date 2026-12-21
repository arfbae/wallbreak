import { motion } from "framer-motion";
import { AlertCircle, Layers, Loader2, Type, Check } from "lucide-react";
import type { LetteringSignal } from "@/lib/graffiti-style";
import { cn } from "@/lib/utils";
import { DebugOverlay } from "./DebugOverlay";

export type Mural = {
  id: string;
  name: string;
  imageUrl: string | null;
  error?: string;
  /** Router failure kind (bad_request, auth, credits, …) for failed panels. */
  failure?: string;
  /** Provenance badge: set when the panel came from the local warp fallback. */
  source?: string;
  lettering?: LetteringSignal[];
  backdropAdded?: boolean;
  /** Which uploaded wall this mockup was painted on (multi-wall mode). */
  wallIndex?: number;
  /** The wall photo this mockup was painted on (set in the browser). */
  wallUrl?: string | null;
};

function letteringLabel(
  s: LetteringSignal,
  multi: boolean,
): { text: string; tone: string; title: string } {
  const prefix = multi ? `A${s.artwork} · ` : "";
  const pct = Math.round(s.confidence * 100);
  if (s.status === "read")
    return {
      text: `${prefix}Letters read “${s.text}” · ${pct}%`,
      tone: "bg-primary/15 text-primary",
      title: "Lettering was clearly legible and copied exactly.",
    };
  if (s.status === "preserved-shapes")
    return {
      text: `${prefix}Shapes kept · word unclear (${pct}%)`,
      tone: "bg-secondary text-secondary-foreground",
      title:
        "Lettering wasn't clear enough to read, so letter shapes were preserved instead of guessing a word.",
    };
  return {
    text: `${prefix}Style unclear · shapes kept`,
    tone: "bg-muted text-muted-foreground",
    title: "Couldn't tell the graffiti style; letter shapes preserved, no word guessed.",
  };
}

interface Props {
  murals: Mural[] | null;
  isGenerating: boolean;
  selected: string | null;
  onSelect: (id: string) => void;
  retryNonce: number;
  showDebug?: boolean;
  count?: 1 | 2 | 3;
}

const PLACEHOLDER_SCENES = [
  { id: "container", name: "Mockup 1" },
  { id: "corner", name: "Mockup 2" },
  { id: "concrete", name: "Mockup 3" },
];

const SCENE_LABELS: Record<string, string> = {
  container: "Frontal · industrial container",
  corner: "Angled · dual-plane corner",
  concrete: "Obstructed · concrete facade",
};

function sceneLabel(id: string): string {
  const base = id.split("-")[0] ?? id;
  return SCENE_LABELS[base] ?? "Wall plane";
}

export function MuralTriptych({
  murals,
  isGenerating,
  selected,
  onSelect,
  retryNonce,
  showDebug,
  count = 3,
}: Props) {
  const slots = murals ?? PLACEHOLDER_SCENES.slice(0, count).map((s) => ({ ...s, imageUrl: null }));
  const gridCols =
    slots.length === 1
      ? "md:grid-cols-1"
      : slots.length === 2
        ? "md:grid-cols-2"
        : "md:grid-cols-3";

  return (
    <div className={cn("grid grid-cols-1 gap-4", gridCols)}>
      {slots.map((m, i) => {
        const mural = m as Mural;
        const isSelected = selected === m.id;
        return (
          <motion.article
            key={`${m.id}-${retryNonce}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className={cn(
              "min-w-0 overflow-hidden rounded-xl border bg-card text-card-foreground",
              isSelected ? "border-primary ring-1 ring-primary" : "border-border",
            )}
          >
            <button
              type="button"
              aria-label={`Select ${m.name}`}
              aria-pressed={isSelected}
              disabled={!m.imageUrl || isGenerating}
              onClick={() => m.imageUrl && onSelect(m.id)}
              className="relative flex aspect-[4/3] w-full items-center justify-center bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              {m.imageUrl ? (
                <img src={m.imageUrl} alt={m.name} className="h-full w-full object-contain" />
              ) : (
                <div className="flex flex-col items-center gap-3 p-5 text-center text-sm text-muted-foreground">
                  {isGenerating ? (
                    <>
                      <Loader2 className="h-6 w-6 animate-spin" />
                      <span>Creating mockup {i + 1}…</span>
                    </>
                  ) : mural.error ? (
                    <>
                      <AlertCircle className="h-6 w-6 text-destructive" />
                      <span>{mural.error}</span>
                    </>
                  ) : (
                    <>
                      <Layers className="h-7 w-7" />
                      <span>Your finished mockup will appear here</span>
                    </>
                  )}
                </div>
              )}
              {showDebug && <DebugOverlay sceneId={m.id} />}
            </button>
            <div className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="min-w-0 truncate font-medium">{m.name}</h3>
                {mural.source ? (
                  <span
                    title="AI services could not complete this render, so this is a deterministic on-device perspective warp — a rough placement estimate, not an AI mockup."
                    className="inline-flex shrink-0 items-center rounded-full bg-amber-500/15 px-2 py-1 text-xs text-amber-600"
                  >
                    {mural.source}
                  </span>
                ) : null}
                {isSelected && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/15 px-2 py-1 text-xs text-primary">
                    <Check className="h-3 w-3" />
                    Selected
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {m.imageUrl
                  ? isSelected
                    ? "Use the review tools below for this mockup."
                    : "Select to view, save or export this mockup."
                  : "Upload your images above to get started."}
              </p>
              {mural.source && mural.error ? (
                <p className="text-xs text-destructive/80">Fallback reason: {mural.error}</p>
              ) : null}
              {mural.backdropAdded && (
                <span
                  title="A matching painted backdrop was added."
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground"
                >
                  <Layers className="h-3 w-3" />
                  Backdrop added
                </span>
              )}
              {mural.lettering?.length ? (
                <div className="flex flex-wrap gap-1">
                  {mural.lettering.map((signal) => {
                    const label = letteringLabel(signal, mural.lettering!.length > 1);
                    return (
                      <span
                        key={signal.artwork}
                        title={label.title}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs",
                          label.tone,
                        )}
                      >
                        <Type className="h-3 w-3" />
                        {label.text}
                      </span>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </motion.article>
        );
      })}
    </div>
  );
}
