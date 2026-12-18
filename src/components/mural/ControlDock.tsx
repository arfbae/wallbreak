import { useEffect, useState } from "react";
import {
  RefreshCw,
  Play,
  Crosshair,
  FileText,
  PenLine,
  Film,
  Expand,
  Download,
  BookmarkPlus,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { saveLibraryItem } from "@/lib/library";

interface Props {
  hasMurals: boolean;
  selected: string | null;
  onSelect: (id: string) => void;
  onRetry: () => void;
  onReveal: () => void;
  onProposal: () => void;
  onOutline: () => void;
  onVideo: () => void;
  canOutline: boolean;
  isGenerating: boolean;
  muralIds: string[];
  showDebug: boolean;
  onToggleDebug: () => void;
  imageUrl: string | null;
  name: string | null;
}

export function ControlDock({
  hasMurals,
  selected,
  onSelect,
  onRetry,
  onReveal,
  onProposal,
  onOutline,
  onVideo,
  canOutline,
  isGenerating,
  muralIds,
  showDebug,
  onToggleDebug,
  imageUrl,
  name,
}: Props) {
  const [preview, setPreview] = useState(false);
  const [file, setFile] = useState<{ source: string; blob: Blob; url: string; ext: string } | null>(
    null,
  );
  const [fileError, setFileError] = useState<string | null>(null);
  const [reloadFile, setReloadFile] = useState(0);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    setFile(null);
    setFileError(null);
    setNotice(null);
    if (!imageUrl) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    void (async () => {
      try {
        const response = await fetch(imageUrl, { signal: controller.signal });
        if (!response.ok) throw new Error("Image unavailable");
        const blob = await response.blob();
        if (!blob.size || !blob.type.startsWith("image/")) throw new Error("Invalid image");
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        const ext =
          blob.type === "image/jpeg" ? "jpg" : blob.type === "image/webp" ? "webp" : "png";
        setFile({ source: imageUrl, blob, url: objectUrl, ext });
      } catch {
        if (!controller.signal.aborted)
          setFileError("Could not prepare this image for saving or download. Try again.");
      }
    })();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [imageUrl, reloadFile]);
  const ready = file?.source === imageUrl ? file : null;
  const disabled = !canOutline || isGenerating;
  const save = async () => {
    if (!ready || saving) return;
    setSaving(true);
    setNotice(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(ready.blob);
      });
      const item = await saveLibraryItem("mockup", dataUrl, name ?? "Mockup");
      setNotice(
        item.remote
          ? "Mockup saved to your account."
          : "Mockup saved on this device. Sign in and open Library to sync across devices.",
      );
    } catch {
      setNotice("Could not save the mockup. Please try again; your result is unchanged.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <section
      aria-label="Review selected mockup"
      className="space-y-4 rounded-xl border border-border bg-card p-5 text-card-foreground"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg">
            {selected ? `Review ${name ?? "your mockup"}` : "Review and export"}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {selected
              ? "All tools below use your selected mockup."
              : "Select a finished mockup to view it, save it or create a client proposal."}
          </p>
        </div>
        {hasMurals && (
          <div className="flex gap-2">
            {muralIds.map((id, i) => (
              <Button
                key={id}
                variant={selected === id ? "default" : "outline"}
                aria-pressed={selected === id}
                aria-label={`Select mockup ${i + 1}`}
                disabled={isGenerating}
                onClick={() => onSelect(id)}
              >
                {i + 1}
              </Button>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={disabled} onClick={() => setPreview(true)}>
          <Expand />
          View full image
        </Button>
        {ready && !disabled ? (
          <Button variant="outline" asChild>
            <a
              href={ready.url}
              download={`${(name ?? "mockup").replace(/[^\w-]+/g, "-")}.${ready.ext}`}
            >
              <Download />
              Download image
            </a>
          </Button>
        ) : (
          <Button variant="outline" disabled>
            <Download />
            Download image
          </Button>
        )}
        <Button
          variant="outline"
          disabled={disabled || !ready || saving}
          onClick={() => void save()}
        >
          {saving ? <Loader2 className="animate-spin" /> : <BookmarkPlus />}
          {saving ? "Saving…" : "Save mockup"}
        </Button>
        <Button disabled={disabled} onClick={onProposal}>
          <FileText />
          Proposal PDF
        </Button>
        <Button variant="outline" disabled={disabled} onClick={onOutline}>
          <PenLine />
          Outline
        </Button>
        <Button variant="outline" disabled={disabled} onClick={onVideo}>
          <Film />
          Walk-through video
        </Button>
      </div>
      {fileError && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
          <p>{fileError}</p>
          <Button variant="outline" onClick={() => setReloadFile((v) => v + 1)}>
            Try again
          </Button>
        </div>
      )}
      {notice && (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      )}
      <details className="border-t border-border pt-3">
        <summary className="cursor-pointer text-sm text-muted-foreground">
          More tools · retry, presentation and alignment
        </summary>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" disabled={!hasMurals || isGenerating} onClick={onRetry}>
            <RefreshCw />
            Smart Retry
          </Button>
          <Button variant="outline" disabled={disabled} onClick={onReveal}>
            <Play />
            Cinematic Reveal
          </Button>
          <Button
            variant="outline"
            disabled={!hasMurals}
            aria-pressed={showDebug}
            onClick={onToggleDebug}
          >
            <Crosshair />
            {showDebug ? "Hide alignment guide" : "Show alignment guide"}
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Smart Retry creates new mockups and may use image-service credits. The alignment guide is
          a visual aid, not a measured wall boundary.
        </p>
      </details>
      <Dialog open={preview && !!imageUrl} onOpenChange={setPreview}>
        <DialogContent className="max-h-[94dvh] w-[calc(100%-2rem)] max-w-6xl overflow-y-auto rounded-xl border-border">
          <DialogHeader>
            <DialogTitle>{name ?? "Full mockup"}</DialogTitle>
            <DialogDescription>
              Your entire mockup, without cropping or extra zoom.
            </DialogDescription>
          </DialogHeader>
          {imageUrl && (
            <img
              src={imageUrl}
              alt={`Full view of ${name ?? "mockup"}`}
              className="max-h-[72dvh] w-full object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
