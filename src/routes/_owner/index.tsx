import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast, Toaster } from "sonner";

import { generateMurals } from "@/lib/mural.functions";
import { checkImageProviderReadiness } from "@/lib/image-services.functions";
import { detectKeyProvider } from "@/lib/generation-router";
import { CompositionPlanner } from "@/components/mural/CompositionPlanner";
import type { CompositionPlan } from "@/lib/ai-features.functions";
import { UploadZone } from "@/components/mural/UploadZone";
import { MuralTriptych, type Mural } from "@/components/mural/MuralTriptych";
import { ControlDock } from "@/components/mural/ControlDock";
import { CinematicReveal } from "@/components/mural/CinematicReveal";
import { ProposalDialog } from "@/components/mural/ProposalDialog";
import { OutlineDialog } from "@/components/mural/OutlineDialog";
import { WalkthroughDialog } from "@/components/mural/WalkthroughDialog";
import { StudioAssistant } from "@/components/mural/StudioAssistant";

import {
  ApiKeyField,
  loadStoredApiKeyState,
  type ApiKeyState,
} from "@/components/mural/ApiKeyField";
import { LibraryPanel } from "@/components/mural/LibraryPanel";
import { AuthPill } from "@/components/mural/AuthPill";
import { saveLibraryItem, migrateLocalToCloudIfNeeded } from "@/lib/library";
import { useAuth } from "@/hooks/use-auth";
import { expectedMockupCount, type MuralMode } from "@/lib/mural-request";

export const Route = createFileRoute("/_owner/")({
  head: () => ({
    meta: [
      { title: "Mural Mockup Studio — AI Wall Mural Visualiser" },
      {
        name: "description",
        content:
          "Upload your artwork and a wall photo to render photorealistic mural mockups in seconds, then export a branded client proposal PDF.",
      },
      { property: "og:title", content: "Mural Mockup Studio — AI Wall Mural Visualiser" },
      {
        property: "og:description",
        content:
          "Photorealistic mural mockups from your own artwork and wall photos, with cinematic reveals and PDF proposals.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MuralStudio,
});

function MuralStudio() {
  const generate = useServerFn(generateMurals);
  const checkProvider = useServerFn(checkImageProviderReadiness);
  const [artworks, setArtworks] = useState<(string | null)[]>([null, null, null]);
  const [walls, setWalls] = useState<(string | null)[]>([null, null, null]);
  const wall = walls[0] ?? null;
  const [murals, setMurals] = useState<Mural[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [revealOpen, setRevealOpen] = useState(false);
  const [proposalOpen, setProposalOpen] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);

  const [retryNonce, setRetryNonce] = useState(0);
  const [showDebug, setShowDebug] = useState(false);
  const [mode, setMode] = useState<MuralMode>("separate");
  const [count, setCount] = useState<1 | 2 | 3>(1);
  const [keepBackground, setKeepBackground] = useState(false);
  const [enableAnalysis, setEnableAnalysis] = useState(false);
  const [providerReadiness, setProviderReadiness] = useState<string | null>(null);
  const [plan, setPlan] = useState<CompositionPlan | null>(null);
  const [usePlan, setUsePlan] = useState(true);

  const [apiKeyState, setApiKeyState] = useState<ApiKeyState>({
    keys: [],
    serverFallback: true,
    selectedProvider: "lovable",
  });
  const { user } = useAuth();
  const [libraryNonce, setLibraryNonce] = useState(0);

  useEffect(() => {
    setApiKeyState(loadStoredApiKeyState());
  }, []);

  useEffect(() => {
    if (!user) return;
    void migrateLocalToCloudIfNeeded(user.id).then((n) => {
      if (n > 0) {
        toast.success(`Synced ${n} item${n > 1 ? "s" : ""} to your cloud library`);
        setLibraryNonce((v) => v + 1);
      } else {
        setLibraryNonce((v) => v + 1);
      }
    });
  }, [user]);

  const setArtworkAt = (index: number, value: string | null) => {
    setPlan(null);
    setArtworks((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
    setMurals(null);
    setSelected(null);
    if (value) void saveLibraryItem("artwork", value).catch(() => {});
  };

  const loadArtworkFromLibrary = (dataUrl: string) => {
    setArtworks((prev) => {
      const next = [...prev];
      const emptyIdx = next.findIndex((v) => !v);
      next[emptyIdx === -1 ? 0 : emptyIdx] = dataUrl;
      return next;
    });
    setMurals(null);
    setSelected(null);
  };

  const setWallAt = (index: number, value: string | null) => {
    setWalls((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
    setMurals(null);
    setSelected(null);
    if (value) void saveLibraryItem("wall", value).catch(() => {});
  };

  // From the Library panel: in Multi-wall, fill the next empty wall box.
  const loadWallFromLibrary = (dataUrl: string) => {
    const emptyIdx = walls.findIndex((v) => !v);
    setWallAt(mode === "multiwall" && emptyIdx !== -1 ? emptyIdx : 0, dataUrl);
  };

  const changeMode = (next: MuralMode) => {
    setMode(next);
    setMurals(null);
    setSelected(null);
  };

  const filledArtworks = artworks.filter((a): a is string => Boolean(a));
  const filledWalls = walls.filter((w): w is string => Boolean(w));
  const expected = expectedMockupCount(mode, filledArtworks.length, filledWalls.length, count);

  const mutation = useMutation({
    mutationFn: async (variant: "base" | "retry") => {
      if (filledArtworks.length === 0) throw new Error("Add an artwork before rendering.");
      if (filledWalls.length === 0) {
        throw new Error(
          "Add a wall photo before rendering. Wall photos are required for every mural mockup.",
        );
      }
      const runMode = mode;
      const browserProviders = Array.from(
        new Set(
          apiKeyState.keys
            .map((key) => detectKeyProvider(key))
            .filter(
              (
                provider,
              ): provider is Exclude<ReturnType<typeof detectKeyProvider>, "unsupported"> =>
                provider !== "unsupported",
            ),
        ),
      );
      const readiness = await checkProvider({
        data: {
          selectedProvider: apiKeyState.selectedProvider,
          browserProviders,
          serverFallback: apiKeyState.serverFallback,
          hfSpaces: apiKeyState.hfSpaces === true,
          artworkCount:
            mode === "multiwall" ? Math.min(1, filledArtworks.length) : filledArtworks.length,
          wallCount: mode === "multiwall" ? filledWalls.length : filledWalls.length > 0 ? 1 : 0,
        },
      });
      setProviderReadiness(readiness.message);
      if (!readiness.readyToAttempt) {
        throw new Error(readiness.message);
      }
      toast.info(readiness.message, { duration: 4500 });
      const wallSlots = walls.flatMap((w, i) => (w ? [i] : []));
      const artworkSlots = artworks.flatMap((a, i) => (a ? [i] : []));
      const res = await generate({
        data: {
          artworkDataUrls: mode === "multiwall" ? filledArtworks.slice(0, 1) : filledArtworks,
          wallDataUrl: mode === "multiwall" ? null : wall,
          wallDataUrls: mode === "multiwall" ? filledWalls : null,
          variant,
          apiKeys: apiKeyState.keys,
          serverFallback: apiKeyState.serverFallback,
          selectedProvider: apiKeyState.selectedProvider,
          hfSpaces: apiKeyState.hfSpaces === true,
          mode,
          count,
          keepBackground,
          enableAnalysis,
          compositionRecipe:
            mode === "combined" && usePlan && plan
              ? {
                  heroIndex: plan.heroIndex,
                  order: plan.order,
                  scales: plan.scales,
                  palette: plan.palette,
                }
              : null,
        },
      });
      // Name each mockup after the box it came from (empty boxes are skipped
      // on the way to the server) and remember which wall photo it used.
      const murals: Mural[] = (res?.murals ?? []).map((m) => {
        const idx = (m as { index?: number }).index ?? 0;
        const wallIdx = m.wallIndex ?? 0;
        if (runMode === "multiwall") {
          const slot = wallSlots[wallIdx] ?? wallIdx;
          return { ...m, name: `Wall ${slot + 1}`, wallUrl: walls[slot] ?? null };
        }
        if (runMode === "separate") {
          const slot = artworkSlots[idx] ?? idx;
          return { ...m, name: `Artwork ${slot + 1}`, wallUrl: wall };
        }
        return { ...m, wallUrl: wall };
      });
      // Only return provider-generated images. Never substitute a local warp
      // for an AI render; failed panels remain explicit failures.
      return { murals };
    },

    onSuccess: (data, variant) => {
      if (!data?.murals?.length) {
        setMurals(null);
        toast.error("No mockups came back. Please try again.");
        return;
      }
      setMurals(data.murals);
      if (variant === "retry") setRetryNonce((n) => n + 1);
      const failed = data.murals.filter((m) => !m.imageUrl);
      if (failed.length === data.murals.length) {
        toast.error(failed[0]?.error ?? "All renders failed");
      } else if (failed.length > 0) {
        toast.warning(`${failed.length} of ${data.murals.length} mockups failed`);
      } else {
        toast.success(
          variant === "retry"
            ? "Recomposed"
            : `${data.murals.length} mockup${data.murals.length > 1 ? "s" : ""} rendered`,
        );
      }
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "";
      toast.error(
        /fetch|network|load failed/i.test(msg)
          ? "Couldn't reach the render service. Check your connection and try again."
          : msg || "Render failed. Please try again.",
      );
    },
  });

  const selectedMural = useMemo(
    () => murals?.find((m) => m.id === selected) ?? null,
    [murals, selected],
  );

  const muralIds = useMemo(
    () => (murals ?? []).filter((m) => m.imageUrl).map((m) => m.id),
    [murals],
  );

  return (
    <main className="min-h-screen bg-background text-foreground">
      <Toaster theme="dark" position="top-center" />

      <div className="relative mx-auto flex max-w-[1320px] flex-col gap-7 px-5 py-7 md:px-8">
        {/* Header */}
        <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.28em] text-muted-foreground">
              Mural visualisation
            </div>
            <h1 className="mt-2 font-display text-3xl font-medium tracking-tight md:text-4xl">
              Mural Mockup Studio
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StudioAssistant />
            <AuthPill />
          </div>
        </header>

        <details open className="rounded-xl border border-border bg-card p-4">
          <summary className="cursor-pointer text-sm text-muted-foreground">
            Image services and saved API keys
          </summary>
          <div className="mt-3">
            <p className="mb-3 text-sm text-muted-foreground">
              Built-in AI is available without a personal key when workspace AI credits are
              available. Manage backup services here.
            </p>
            <ApiKeyField value={apiKeyState} onChange={setApiKeyState} />
          </div>
        </details>

        {providerReadiness && (
          <p
            className="rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground"
            role="status"
            aria-live="polite"
          >
            Provider preflight: {providerReadiness}
          </p>
        )}

        <section className="flex items-start gap-3 rounded-xl border border-border bg-card p-4">
          <input
            id="enable-mural-analysis"
            type="checkbox"
            checked={enableAnalysis}
            onChange={(event) => setEnableAnalysis(event.target.checked)}
            className="mt-1 h-4 w-4 accent-primary"
          />
          <div className="space-y-1">
            <label htmlFor="enable-mural-analysis" className="text-sm font-medium">
              Enable optional AI analysis and verification
            </label>
            <p className="text-xs text-muted-foreground">
              Off by default. When enabled, artwork isolation, wall measurement and post-render
              checks may use built-in AI credits. Rendering works without this.
            </p>
          </div>
        </section>

        {/* Upload + Generate */}
        <section>
          <UploadZone
            artworkUrls={artworks}
            wallUrls={walls}
            onArtwork={setArtworkAt}
            onWall={setWallAt}
            onGenerate={() => mutation.mutate("base")}
            isGenerating={mutation.isPending}
            mode={mode}
            onModeChange={changeMode}
            count={count}
            onCountChange={setCount}
            keepBackground={keepBackground}
            onKeepBackgroundChange={setKeepBackground}
          />
          {mode === "combined" && filledArtworks.length >= 2 && (
            <CompositionPlanner
              artworks={filledArtworks}
              wall={wall}
              keepBackground={keepBackground}
              plan={plan}
              onPlan={setPlan}
              usePlan={usePlan}
              onUsePlanChange={setUsePlan}
            />
          )}
        </section>

        {/* Library */}
        <section>
          <LibraryPanel
            key={`lib-${user?.id ?? "anon"}-${libraryNonce}`}
            currentArtworks={artworks}
            currentWall={wall}
            onLoadArtwork={loadArtworkFromLibrary}
            onLoadWall={loadWallFromLibrary}
          />
        </section>

        {/* Triptych */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Your mockups
            </div>
            {mutation.isPending && mutation.variables === "retry" && (
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Recomposing…
              </div>
            )}
          </div>
          <MuralTriptych
            murals={murals}
            isGenerating={mutation.isPending}
            selected={selected}
            onSelect={setSelected}
            retryNonce={retryNonce}
            showDebug={showDebug}
            count={(expected || 1) as 1 | 2 | 3}
          />
        </section>

        {/* Controls */}
        <section>
          <ControlDock
            imageUrl={selectedMural?.imageUrl ?? null}
            name={selectedMural?.name ?? null}
            hasMurals={!!murals?.some((m) => m.imageUrl)}
            selected={selected}
            onSelect={setSelected}
            onRetry={() => mutation.mutate("retry")}
            onReveal={() => setRevealOpen(true)}
            onProposal={() => setProposalOpen(true)}
            onOutline={() => setOutlineOpen(true)}
            onVideo={() => setVideoOpen(true)}
            canOutline={Boolean(selectedMural?.imageUrl)}
            isGenerating={mutation.isPending}
            muralIds={muralIds}
            showDebug={showDebug}
            onToggleDebug={() => setShowDebug((v) => !v)}
          />
        </section>

        <footer className="border-t border-border pt-5 text-xs text-muted-foreground">
          Upload artwork and a wall photo, render mockups, then export a client proposal.
        </footer>
      </div>

      <CinematicReveal
        open={revealOpen}
        imageUrl={selectedMural?.imageUrl ?? null}
        name={selectedMural?.name ?? null}
        onClose={() => setRevealOpen(false)}
      />

      <OutlineDialog
        key={selectedMural?.imageUrl ?? "empty-outline"}
        open={outlineOpen}
        onOpenChange={setOutlineOpen}
        imageUrl={selectedMural?.imageUrl ?? null}
        name={selectedMural?.name ?? null}
      />

      <ProposalDialog
        open={proposalOpen}
        onOpenChange={setProposalOpen}
        muralImageUrl={selectedMural?.imageUrl ?? null}
        sceneName={selectedMural?.name ?? null}
        wallImageUrl={selectedMural?.wallUrl ?? wall}
        artworkImageUrls={filledArtworks}
      />
      <WalkthroughDialog
        key={selectedMural?.imageUrl ?? "empty-video"}
        open={videoOpen}
        onOpenChange={setVideoOpen}
        imageUrl={selectedMural?.imageUrl ?? null}
      />
    </main>
  );
}
