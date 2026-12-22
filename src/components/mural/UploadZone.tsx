import { useCallback, useRef, useState } from "react";
import { Upload, ImageIcon, X, Loader2, BookmarkPlus, Check } from "lucide-react";
import { LibraryPicker } from "./LibraryPicker";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { prepareImageFile, ImageIntakeError } from "@/lib/image-file";
import { saveLibraryItem, type LibraryKind } from "@/lib/library";
import { expectedMockupCount, type MuralMode } from "@/lib/mural-request";

interface Props {
  artworkUrls: (string | null)[]; // length 3
  wallUrls: (string | null)[]; // length 3; slot 0 is the wall for separate/combined
  onArtwork: (index: number, dataUrl: string | null) => void;
  onWall: (index: number, dataUrl: string | null) => void;
  onGenerate: () => void;
  isGenerating: boolean;
  mode: MuralMode;
  onModeChange: (mode: MuralMode) => void;
  count: 1 | 2 | 3;
  onCountChange: (count: 1 | 2 | 3) => void;
  keepBackground: boolean;
  onKeepBackgroundChange: (keep: boolean) => void;
}

interface DropBoxProps {
  imageUrl: string | null;
  onFile: (dataUrl: string) => void;
  onClear?: () => void;
  stepLabel: string;
  title: string;
  placeholderTitle: string;
  hint: string;
  compact?: boolean;
  libraryKind?: LibraryKind;
}

function DropBox({
  imageUrl,
  onFile,
  onClear,
  stepLabel,
  title,
  placeholderTitle,
  hint,
  compact,
  libraryKind,
}: DropBoxProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedImage, setSavedImage] = useState<string | null>(null);
  const [saveLocation, setSaveLocation] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleFile = useCallback(
    async (file: File) => {
      setBusy(true);
      setError(null);
      try {
        const prepared = await prepareImageFile(file);
        onFile(prepared.dataUrl);
        if (prepared.resized)
          toast.info(`Image resized to ${prepared.width}×${prepared.height} for faster rendering.`);
      } catch (err) {
        setError(
          err instanceof ImageIntakeError
            ? err.message
            : "That image could not be loaded. Try a different file.",
        );
      } finally {
        setBusy(false);
      }
    },
    [onFile],
  );

  const saved = !!imageUrl && savedImage === imageUrl;
  const actionClass =
    "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border bg-secondary px-3 py-2 text-xs font-medium text-secondary-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        if (busy || saving) return;
        const file = e.dataTransfer.files?.[0];
        if (file) void handleFile(file);
      }}
      className={cn(
        "relative min-w-0 flex-1 rounded-xl border bg-card p-4 text-card-foreground transition-colors",
        drag ? "border-primary bg-primary/5" : "border-border",
      )}
      aria-busy={busy || saving}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-label={`Upload ${title}`}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void handleFile(file);
        }}
      />
      <div className="flex items-center gap-3">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
          {busy ? (
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          ) : imageUrl ? (
            <img src={imageUrl} alt={title} className="h-full w-full object-contain" />
          ) : (
            <ImageIcon className="h-6 w-6 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs text-muted-foreground">{stepLabel}</div>
          <div className="mt-1 font-display text-sm font-medium">
            {imageUrl ? title : placeholderTitle}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {busy
              ? "Preparing your image…"
              : imageUrl
                ? "Ready to use. Replace it or choose a saved image below."
                : hint}
          </p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || saving}
          onClick={() => inputRef.current?.click()}
          className={actionClass}
          aria-label={`${imageUrl ? "Replace" : "Upload"} ${title}`}
        >
          <Upload className="h-3.5 w-3.5" />
          {imageUrl ? "Replace image" : "Upload image"}
        </button>
        {libraryKind && (
          <LibraryPicker kind={libraryKind} onPick={onFile} disabled={busy || saving} />
        )}
        {libraryKind && imageUrl && (
          <button
            type="button"
            disabled={busy || saving || saved}
            className={actionClass}
            aria-label={`Save ${libraryKind} to library`}
            onClick={async () => {
              if (saving) return;
              setSaving(true);
              setError(null);
              try {
                const item = await saveLibraryItem(libraryKind, imageUrl);
                setSavedImage(imageUrl);
                setSaveLocation(
                  item.remote
                    ? "Saved to your account"
                    : "Saved on this device. Sign in and open Library to sync across devices.",
                );
              } catch {
                setError(
                  "Could not save this image. Your upload is still here; please try Save again.",
                );
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : saved ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <BookmarkPlus className="h-3.5 w-3.5" />
            )}
            {saving ? "Saving…" : saved ? "Saved" : "Save to library"}
          </button>
        )}
        {imageUrl && onClear && (
          <button
            type="button"
            disabled={busy || saving}
            onClick={onClear}
            className={actionClass}
            aria-label={`Remove ${title}`}
          >
            <X className="h-3.5 w-3.5" />
            Remove
          </button>
        )}
      </div>
      {!imageUrl && (
        <p className="mt-2 text-xs text-muted-foreground">
          Or drop a PNG, JPG or WebP here · up to 30 MB
        </p>
      )}
      {saved && (
        <p role="status" className="mt-2 text-xs text-muted-foreground">
          {saveLocation}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function UploadZone({
  artworkUrls,
  wallUrls,
  onArtwork,
  onWall,
  onGenerate,
  isGenerating,
  mode,
  onModeChange,
  count,
  onCountChange,
  keepBackground,
  onKeepBackgroundChange,
}: Props) {
  const multiwall = mode === "multiwall";
  const filledCount = artworkUrls.filter(Boolean).length;
  const wallCount = wallUrls.filter(Boolean).length;
  const usedArtworks = multiwall ? Math.min(1, filledCount) : filledCount;
  const outputs = expectedMockupCount(mode, filledCount, wallCount, count);
  const missingWall = wallCount === 0;
  const blocked = filledCount === 0 || missingWall || isGenerating;
  const visibleArtworks = multiwall ? artworkUrls.slice(0, 1) : artworkUrls;
  const visibleWalls = multiwall ? wallUrls : wallUrls.slice(0, 1);

  return (
    <section aria-label="Create a mural mockup" className="space-y-4">
      <div>
        <h2 className="font-display text-xl text-foreground">Start with your images</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Upload artwork, add a wall photo, then generate your mockup. Use saved images anytime.
        </p>
      </div>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch">
        <div className="flex flex-1 flex-col gap-4">
          <div className={cn("grid grid-cols-1 gap-3", !multiwall && "md:grid-cols-3")}>
            {visibleArtworks.map((url, i) => (
              <DropBox
                key={i}
                compact
                imageUrl={url}
                onFile={(d) => onArtwork(i, d)}
                onClear={() => onArtwork(i, null)}
                stepLabel={multiwall ? "01 · Artwork" : `0${i + 1} · Artwork ${i + 1}`}
                title={`Artwork ${i + 1}`}
                placeholderTitle={i === 0 ? "Add your artwork" : "Add another artwork"}
                hint={
                  multiwall
                    ? "painted on every wall below"
                    : i === 0
                      ? "required · PNG / JPG"
                      : "optional"
                }
                libraryKind="artwork"
              />
            ))}
          </div>
          {multiwall && artworkUrls.slice(1).some(Boolean) && (
            <div className="-mt-2 text-[11px] text-muted-foreground">
              Only Artwork 1 is used here. Your other artworks are kept for the other modes.
            </div>
          )}
          <div className={cn("grid grid-cols-1 gap-3", multiwall && "md:grid-cols-3")}>
            {visibleWalls.map((url, i) => (
              <DropBox
                key={i}
                compact
                imageUrl={url}
                onFile={(d) => onWall(i, d)}
                onClear={() => onWall(i, null)}
                stepLabel={multiwall ? `0${i + 2} · Wall ${i + 1}` : "04 · Wall photo (required)"}
                title={multiwall ? `Wall ${i + 1}` : "Wall loaded"}
                placeholderTitle={
                  multiwall ? (i === 0 ? "Add a wall photo" : "+ Add wall") : "Add your wall photo"
                }
                hint={
                  multiwall
                    ? i === 0
                      ? "required · 1 mockup per wall"
                      : "optional"
                    : "required · real wall photo used as the background plate"
                }
                libraryKind="wall"
              />
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 lg:w-[320px]">
          <div className="rounded-xl border border-border bg-muted/30 p-3">
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              05 · Composition Mode
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(
                [
                  { id: "separate", label: "Separate", sub: "1 mural per artwork" },
                  { id: "combined", label: "Combined", sub: "all artworks, 1 mural" },
                  { id: "multiwall", label: "Multi-wall", sub: "1 artwork, 1–3 walls" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  aria-pressed={mode === m.id}
                  onClick={() => onModeChange(m.id)}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-left transition-all",
                    mode === m.id
                      ? "border-primary/50 bg-primary/10 text-foreground"
                      : "border-border bg-muted/30 text-muted-foreground hover:border-border hover:text-foreground",
                  )}
                >
                  <div className="font-display text-sm leading-tight">{m.label}</div>
                  <div className="mt-0.5 text-[10px] leading-tight text-muted-foreground">
                    {m.sub}
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                Mockups
              </div>
              <div className="flex gap-1.5">
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    onClick={() => onCountChange(n as 1 | 2 | 3)}
                    disabled={mode !== "combined"}
                    className={cn(
                      "h-8 w-8 rounded-lg border font-mono text-xs transition-all",
                      mode !== "combined"
                        ? "cursor-not-allowed border-border bg-muted/30 text-muted-foreground"
                        : count === n
                          ? "border-primary/50 bg-primary/20 text-foreground"
                          : "border-border bg-muted/30 text-muted-foreground hover:border-border hover:text-foreground",
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            {mode !== "combined" && (
              <div className="mt-2 text-[10px] leading-tight text-muted-foreground">
                {multiwall
                  ? "Multi-wall renders one mockup per wall photo, all with Artwork 1."
                  : "Separate mode renders one mockup per uploaded artwork."}
              </div>
            )}

            <button
              role="switch"
              aria-checked={keepBackground}
              aria-label="Keep artwork background"
              onClick={() => onKeepBackgroundChange(!keepBackground)}
              className={cn(
                "mt-3 flex w-full items-start gap-3 rounded-xl border px-3 py-2 text-left transition-all",
                keepBackground
                  ? "border-primary/50 bg-primary/10"
                  : "border-border bg-muted/30 hover:border-border",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-all",
                  keepBackground ? "bg-primary" : "bg-muted",
                )}
              >
                <span
                  className={cn(
                    "h-3 w-3 rounded-full bg-primary-foreground transition-transform",
                    keepBackground ? "translate-x-3" : "translate-x-0",
                  )}
                />
              </span>
              <span>
                <span className="block font-display text-sm leading-tight text-foreground">
                  Keep artwork background
                </span>
                <span className="mt-0.5 block text-[10px] leading-tight text-muted-foreground">
                  {keepBackground
                    ? "The whole composition is painted — washes and colour fields included."
                    : "Only the main subject is painted; surroundings are removed."}
                </span>
              </span>
            </button>
          </div>

          <button
            onClick={onGenerate}
            disabled={blocked}
            className={cn(
              "relative flex flex-1 items-center justify-center overflow-hidden rounded-xl border px-8 font-display text-xl tracking-tight transition-colors",
              blocked
                ? "cursor-not-allowed border-border bg-muted/30 text-muted-foreground"
                : "cursor-pointer border-border bg-muted/30 text-foreground hover:border-border hover:bg-muted/30",
            )}
          >
            <div className="flex flex-col items-center gap-2">
              <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                Render
              </div>
              <div>
                {isGenerating
                  ? `Rendering ${outputs} mockup${outputs > 1 ? "s" : ""}…`
                  : filledCount === 0
                    ? "Add artwork"
                    : missingWall
                      ? "Add a wall photo"
                      : outputs === 1
                        ? "Generate Mockup"
                        : `Generate ${outputs} Mockups`}
              </div>
              <div className="font-mono text-[10px] tracking-wider text-muted-foreground">
                {usedArtworks} ARTWORK{usedArtworks === 1 ? "" : "S"} ·{" "}
                {multiwall
                  ? `${wallCount} WALL${wallCount === 1 ? "" : "S"}`
                  : mode === "combined"
                    ? "COMBINED"
                    : "SEPARATE"}{" "}
                · ~{Math.max(1, outputs) * 10}S
              </div>
            </div>
            {isGenerating && (
              <div className="absolute bottom-0 left-0 h-[2px] w-full overflow-hidden bg-muted">
                <div className="h-full w-1/3 animate-[slide_1.4s_ease-in-out_infinite] bg-primary" />
              </div>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
