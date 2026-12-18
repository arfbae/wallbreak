import { useMemo, useState } from "react";
import { FolderOpen, Loader2, Search, Cloud, HardDrive } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { listLibrary, type LibraryItem, type LibraryKind } from "@/lib/library";

type KindFilter = LibraryKind | "all";
type SortKey = "newest" | "oldest" | "name";

const KIND_LABEL: Record<KindFilter, string> = {
  all: "All",
  artwork: "Artworks",
  wall: "Walls",
  mockup: "Mockups",
};

function bytesFromDataUrl(d: string): number {
  const i = d.indexOf(",");
  return Math.round(((d.length - i - 1) * 3) / 4);
}
function fmtBytes(n: number): string {
  return n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e3)} KB`;
}

export function LibraryPicker({
  kind,
  onPick,
  disabled = false,
}: {
  kind: LibraryKind;
  onPick: (dataUrl: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<KindFilter>(kind);
  const [sort, setSort] = useState<SortKey>("newest");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dims, setDims] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const loadItems = async () => {
    setLoading(true);
    setError(null);
    setItems([]);
    setActiveId(null);
    try {
      const all = await listLibrary();
      setItems(all.filter((i) => i.dataUrl));
    } catch {
      setError("Your saved images could not be loaded. Please try again.");
    } finally {
      setLoading(false);
    }
  };
  const changeOpen = (value: boolean) => {
    setOpen(value);
    if (value) {
      setKindFilter(kind);
      setQuery("");
      void loadItems();
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter(
      (i) =>
        (kindFilter === "all" || i.kind === kindFilter) && (!q || i.name.toLowerCase().includes(q)),
    );
    list.sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : sort === "oldest"
          ? a.createdAt - b.createdAt
          : b.createdAt - a.createdAt,
    );
    return list;
  }, [items, query, kindFilter, sort]);

  const active = filtered.find((i) => i.id === activeId) ?? filtered[0] ?? null;

  const pick = (it: LibraryItem) => {
    onPick(it.dataUrl);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border bg-secondary px-3 py-2 text-xs font-medium text-secondary-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          aria-label={`Pick ${kind} from library`}
          title={`Pick ${kind} from library`}
        >
          <FolderOpen className="h-3.5 w-3.5" />
          Saved images
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-xl border-border text-foreground">
        <DialogHeader>
          <DialogTitle>Choose a saved image</DialogTitle>
          <DialogDescription>
            Select a thumbnail to preview it, then choose Use this {kind}.
          </DialogDescription>
        </DialogHeader>
        <div className="mb-2 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              aria-label="Search saved images"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name…"
              className="w-full rounded-md border border-border bg-muted py-1.5 pl-7 pr-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="rounded-md border border-border bg-muted px-2 py-1.5 text-xs text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            aria-label="Sort"
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
        <div className="mb-3 flex flex-wrap gap-1">
          {(["all", "artwork", "wall", "mockup"] as KindFilter[]).map((k) => {
            const n = k === "all" ? items.length : items.filter((i) => i.kind === k).length;
            return (
              <button
                key={k}
                onClick={() => setKindFilter(k)}
                className={cn(
                  "rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors",
                  kindFilter === k
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:bg-muted",
                )}
              >
                {KIND_LABEL[k]} · {n}
              </button>
            );
          })}
        </div>

        {error ? (
          <div role="alert" className="space-y-3 py-6 text-sm text-muted-foreground">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => void loadItems()}
              className="min-h-10 rounded-lg border border-border px-3 text-foreground"
            >
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-1 py-8 text-center text-xs text-muted-foreground">
            {items.length === 0
              ? "No saved images yet. Close this window, upload an image, then choose Save to library."
              : "No images match. Try another name or choose All."}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_200px]">
            <div className="grid max-h-72 grid-cols-3 content-start gap-1.5 overflow-y-auto pr-1 sm:grid-cols-4">
              {filtered.map((it) => (
                <button
                  key={it.id}
                  onMouseEnter={() => setActiveId(it.id)}
                  onFocus={() => setActiveId(it.id)}
                  onClick={() => setActiveId(it.id)}
                  title={it.name}
                  aria-pressed={active?.id === it.id}
                  className={cn(
                    "aspect-square overflow-hidden rounded-lg ring-1 transition-all",
                    active?.id === it.id ? "ring-2 ring-primary" : "ring-border hover:ring-border",
                  )}
                >
                  <img
                    src={it.dataUrl}
                    alt={it.name}
                    loading="lazy"
                    className="h-full w-full bg-muted object-contain"
                  />
                </button>
              ))}
            </div>
            {active && (
              <div className="flex flex-col gap-2">
                <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-muted ring-1 ring-border">
                  <img
                    src={active.dataUrl}
                    alt={active.name}
                    className="max-h-full max-w-full object-contain"
                    onLoad={(e) => {
                      const im = e.currentTarget;
                      setDims((d) => ({
                        ...d,
                        [active.id]: `${im.naturalWidth} × ${im.naturalHeight}`,
                      }));
                    }}
                  />
                </div>
                <div className="truncate text-xs text-foreground" title={active.name}>
                  {active.name}
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 font-mono text-[10px] text-muted-foreground">
                  <dt>Type</dt>
                  <dd className="capitalize text-muted-foreground">{active.kind}</dd>
                  <dt>Size</dt>
                  <dd className="text-muted-foreground">{dims[active.id] ?? "…"} px</dd>
                  <dt>File</dt>
                  <dd className="text-muted-foreground">
                    {fmtBytes(bytesFromDataUrl(active.dataUrl))}
                  </dd>
                  <dt>Saved</dt>
                  <dd className="text-muted-foreground">
                    {new Date(active.createdAt).toLocaleDateString()}
                  </dd>
                  <dt>Where</dt>
                  <dd className="flex items-center gap-1 text-muted-foreground">
                    {active.remote ? (
                      <Cloud className="h-3 w-3" />
                    ) : (
                      <HardDrive className="h-3 w-3" />
                    )}
                    {active.remote ? "Cloud" : "This device"}
                  </dd>
                </dl>
                <button
                  onClick={() => pick(active)}
                  className="mt-1 rounded-md bg-primary py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90"
                >
                  Use this {kind}
                </button>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
