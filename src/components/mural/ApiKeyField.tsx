import { useEffect, useState } from "react";
import { Key, Eye, EyeOff, Check, Server, ClipboardPaste } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { extractKeys, maskKey, type KeyMatch } from "@/lib/key-extract";
import { Checkbox } from "@/components/ui/checkbox";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getSavedImageServices } from "@/lib/image-services.functions";

const STORAGE_KEY = "mural.apiKeys";
const FALLBACK_KEY = "mural.serverFallback";

export interface ApiKeyState {
  keys: string[];
  serverFallback: boolean;
  hfSpaces?: boolean;
}

interface Props {
  value: ApiKeyState;
  onChange: (state: ApiKeyState) => void;
}

export function ApiKeyField({ value, onChange }: Props) {
  const getServices = useServerFn(getSavedImageServices);
  const services = useQuery({ queryKey: ["saved-image-services"], queryFn: () => getServices() });
  const [reveal, setReveal] = useState(false);
  const [draft, setDraft] = useState(value.keys.join("\n"));
  const [expanded, setExpanded] = useState(false);

  useEffect(() => setDraft(value.keys.join("\n")), [value.keys]);

  const save = () => {
    const keys = draft
      .split(/[\n,]/)
      .map((k) => k.trim())
      .filter(Boolean);
    const next = { ...value, keys };
    try {
      if (keys.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
      else localStorage.removeItem(STORAGE_KEY);
      onChange(next);
      toast.success("Browser keys saved. Your server-saved keys are unchanged.");
    } catch {
      toast.error("This browser could not save your keys. Your previous saved keys are unchanged.");
    }
  };

  const toggleFallback = () => {
    const next = { ...value, serverFallback: !value.serverFallback };
    onChange(next);
    localStorage.setItem(FALLBACK_KEY, next.serverFallback ? "1" : "0");
  };

  const dirty = draft.trim() !== value.keys.join("\n").trim();
  const count = value.keys.length;

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
      <div className="text-xs text-muted-foreground" aria-live="polite">
        <p className="font-medium text-foreground">Saved on your account</p>
        {services.isPending ? (
          <p>Checking saved services…</p>
        ) : services.isError ? (
          <button type="button" onClick={() => void services.refetch()}>
            Could not check saved services. Try again
          </button>
        ) : (
          <>
            <p>
              {services.data
                ?.filter((s) => s.configured && s.mural)
                .map((s) => s.label)
                .join(" · ") || "No mural service keys found"}
            </p>
            <p>
              These keys stay private on the server. A configured key only confirms that a
              credential exists; it does not confirm balance, quota, model access or image-edit
              compatibility. WallBreak does not run paid balance probes.
            </p>
            <p className="text-amber-300">
              Spend protection: each render is pinned to one provider. If that provider rejects the
              request or has no credits, rendering stops. No second provider is charged
              automatically.
            </p>
            <p>
              Other saved services:{" "}
              {services.data
                ?.filter((s) => s.configured && !s.mural)
                .map((s) => s.label)
                .join(" · ") || "none"}
              . Not connected to mural rendering.
            </p>
          </>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Key className={cn("h-4 w-4 shrink-0", count > 0 ? "text-emerald-400" : "text-white/40")} />
        <div className="flex flex-col leading-tight">
          <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-white/40">
            AI API Keys
          </span>
          <span className="text-[10px] text-white/40">
            {count > 0
              ? `${count} user key${count > 1 ? "s" : ""} · first provider only`
              : "No keys in this browser · account keys shown above"}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="ml-auto rounded-md border border-white/10 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.15em] text-white/60 hover:bg-white/5 hover:text-white"
        >
          {expanded ? "Hide" : count > 0 ? "Edit" : "Add"}
        </button>
        <button
          type="button"
          onClick={toggleFallback}
          className={cn(
            "flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.15em] transition-colors",
            value.serverFallback
              ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
              : "border-white/10 text-white/40 hover:text-white",
          )}
          title="Fall back to server LOVABLE_API_KEY on 401/403"
        >
          <Server className="h-3 w-3" />
          Fallback {value.serverFallback ? "on" : "off"}
        </button>
      </div>

      {expanded && (
        <div className="flex flex-col gap-2">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label="Keys saved in this browser"
            placeholder={"sk-…\nsk-…\n(one key per line — tried in order, then server key)"}
            rows={3}
            className={cn(
              "w-full rounded-md border border-white/10 bg-black/30 px-2 py-1.5 font-mono text-xs text-white outline-none placeholder:text-white/25 focus:border-[var(--studio-accent)]/60",
              !reveal && "[-webkit-text-security:disc] [text-security:disc]",
            )}
            spellCheck={false}
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setReveal((v) => !v)}
              className="flex items-center gap-1 rounded-md border border-white/10 px-2 py-1 text-[10px] text-white/60 hover:bg-white/5 hover:text-white"
            >
              {reveal ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              {reveal ? "Hide" : "Show"}
            </button>
            {dirty && (
              <button
                type="button"
                onClick={save}
                className="flex items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-400/10 px-2 py-1 text-[10px] text-emerald-300 hover:bg-emerald-400/20"
              >
                <Check className="h-3 w-3" />
                Save
              </button>
            )}
            <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.15em] text-white/30">
              401/403 → stop · no automatic provider switch
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Browser keys are separate from your account keys. They do not follow you to a different
            browser or website address. Nothing is saved or removed until you press Save.
          </p>
          <p className="text-xs text-muted-foreground">
            Every backup must accept your artwork and wall together. Services that cannot use all
            your pictures are skipped. Free allowances are limited, not unlimited. Safety refusals
            and uncertain completion stop automatic retries to avoid repeated charges.
          </p>
          <PasteImport
            existing={value.keys}
            onSave={(add) => {
              const keys = [...value.keys, ...add.filter((k) => !value.keys.includes(k))];
              onChange({ ...value, keys });
              localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
            }}
          />
          <label className="flex items-start gap-2 text-xs text-muted-foreground">
            <Checkbox
              checked={value.hfSpaces === true}
              onCheckedChange={(checked) => {
                const enabled = checked === true;
                onChange({ ...value, hfSpaces: enabled });
                localStorage.setItem("mural.hfSpaces", enabled ? "1" : "0");
              }}
            />
            <span>
              Try free Hugging Face image editors first (experimental): Qwen Image Edit 2511, Qwen
              Image Edit 2509 and a fast 2511 version, one after another. Your pictures and
              instructions are sent to these public services; deletion is not guaranteed. Shared
              daily limits apply. Maximum 3 pictures including the wall; larger requests skip them.
              Uses your saved Hugging Face key if selected as the first provider; otherwise
              anonymous access may be refused. This is experimental and not a guaranteed free route.
            </span>
          </label>
        </div>
      )}
    </div>
  );
}

function PasteImport({
  existing,
  onSave,
}: {
  existing: string[];
  onSave: (keys: string[]) => void;
}) {
  const [text, setText] = useState("");
  const [matches, setMatches] = useState<KeyMatch[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const find = () => {
    const found = extractKeys(text);
    setMatches(found);
    setPicked(
      new Set(found.filter((m) => m.usable && !existing.includes(m.key)).map((m) => m.key)),
    );
    if (!found.length) toast.error("No keys found in that text.");
  };

  const save = () => {
    const keys = [...picked];
    onSave(keys);
    toast.success(`Saved ${keys.length} key${keys.length === 1 ? "" : "s"} on this device`);
    setText("");
    setMatches(null);
  };

  return (
    <div className="flex flex-col gap-2 border-t border-white/10 pt-2">
      <span className="text-[10px] text-white/50">
        Or paste any copied text (notes, emails, a list) — the app finds the keys for you.
      </span>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        placeholder="Paste copied content here…"
        spellCheck={false}
        className="w-full rounded-md border border-white/10 bg-black/30 px-2 py-1.5 font-mono text-xs text-white outline-none placeholder:text-white/25 [-webkit-text-security:disc]"
      />
      <button
        type="button"
        onClick={find}
        disabled={!text.trim()}
        className="flex items-center gap-1 self-start rounded-md border border-white/10 px-2 py-1 text-[10px] text-white/70 hover:bg-white/5 disabled:opacity-40"
      >
        <ClipboardPaste className="h-3 w-3" /> Find keys
      </button>
      {matches && matches.length > 0 && (
        <div className="flex flex-col gap-1">
          {matches.map((m) => {
            const already = existing.includes(m.key);
            return (
              <label
                key={m.key}
                className={cn(
                  "flex items-start gap-2 rounded-md border border-white/10 px-2 py-1 text-[11px]",
                  !m.usable && "opacity-60",
                )}
              >
                <input
                  type="checkbox"
                  disabled={!m.usable || already}
                  checked={picked.has(m.key)}
                  onChange={(e) =>
                    setPicked((prev) => {
                      const n = new Set(prev);
                      if (e.target.checked) n.add(m.key);
                      else n.delete(m.key);
                      return n;
                    })
                  }
                  className="mt-0.5"
                />
                <span className="flex flex-col">
                  <span className="text-white/85">
                    {m.label} <span className="font-mono text-white/40">{maskKey(m.key)}</span>
                  </span>
                  <span className="text-[10px] text-white/40">
                    {already ? "Already saved" : (m.note ?? "Can make mockups")}
                  </span>
                </span>
              </label>
            );
          })}
          <button
            type="button"
            onClick={save}
            disabled={picked.size === 0}
            className="flex items-center gap-1 self-start rounded-md border border-emerald-400/40 bg-emerald-400/10 px-2 py-1 text-[10px] text-emerald-300 hover:bg-emerald-400/20 disabled:opacity-40"
          >
            <Check className="h-3 w-3" /> Save {picked.size} selected
          </button>
        </div>
      )}
    </div>
  );
}

export function loadStoredApiKeyState(): ApiKeyState {
  if (typeof window === "undefined") return { keys: [], serverFallback: true };
  let keys: string[] = [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) keys = parsed.filter((k) => typeof k === "string" && k.trim());
    } else {
      // migrate legacy single-key storage
      const legacy = localStorage.getItem("mural.apiKey");
      if (legacy) keys = [legacy];
    }
  } catch {
    /* ignore */
  }
  const fb = localStorage.getItem(FALLBACK_KEY);
  return {
    keys,
    serverFallback: fb === null ? true : fb === "1",
    hfSpaces: localStorage.getItem("mural.hfSpaces") === "1",
  };
}
