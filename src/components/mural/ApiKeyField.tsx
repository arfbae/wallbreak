import { useState } from "react";
import { Key, Check, Server, ClipboardPaste } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { extractKeys, type KeyMatch } from "@/lib/key-extract";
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
  selectedProvider: "lovable" | "google" | "openai" | "fal" | "huggingface" | "hfspace";
}

interface Props {
  value: ApiKeyState;
  onChange: (state: ApiKeyState) => void;
}

export function ApiKeyField({ value, onChange }: Props) {
  const getServices = useServerFn(getSavedImageServices);
  const services = useQuery({ queryKey: ["saved-image-services"], queryFn: () => getServices() });
  const [draft, setDraft] = useState("");
  const [expanded, setExpanded] = useState(false);

  const save = () => {
    const keys = draft
      .split(/[\n,]/)
      .map((k) => k.trim())
      .filter(Boolean);
    const next = { ...value, keys: [...new Set([...value.keys, ...keys])] };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next.keys));
      onChange(next);
      setDraft("");
      toast.success("Browser keys saved. Your server-saved keys are unchanged.");
    } catch {
      toast.error("This browser could not save your keys. Your previous saved keys are unchanged.");
    }
  };

  const toggleFallback = () => {
    const next = { ...value, serverFallback: !value.serverFallback };
    try {
      localStorage.setItem(FALLBACK_KEY, next.serverFallback ? "1" : "0");
      onChange(next);
    } catch {
      toast.error("This browser could not save your service preference.");
    }
  };

  const dirty = Boolean(draft.trim());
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
            <ul className="space-y-1" aria-label="Account service status">
              {services.data?.map((service) => (
                <li key={service.label} className="flex flex-wrap justify-between gap-2">
                  <span>{service.label}</span>
                  <span>
                    {service.configured ? "Saved securely" : "Not configured"}
                    {!service.mural ? " · not a mural editor" : ""}
                  </span>
                </li>
              ))}
            </ul>
            <p>
              Saved keys are never displayed or copied into this browser. Saved status does not
              confirm credits, quota or current service availability.
            </p>
            <p>
              Each render is pinned to one compatible provider. It may try alternate models or
              credentials within that same provider, but it will not switch to another paid service
              if credits are exhausted. To deliberately use your own provider key instead of the
              built-in account service, turn Account services off and keep only that provider's key
              saved here. Experimental free Spaces are a separate opt-in and are not guaranteed.
            </p>
            <p>
              A credit or authentication failure stops that render. Choose a different provider
              deliberately before trying again; the app will not silently bill another service.
              Uncertain completion and safety refusals also stop retries to avoid duplicate
              generations.
            </p>
          </>
        )}
      </div>
      <div className="flex flex-col gap-2 border-t border-white/10 pt-2">
        <label
          className="font-mono text-[10px] uppercase tracking-[0.15em] text-white/50"
          htmlFor="mural-provider"
        >
          Provider for next render
        </label>
        <select
          id="mural-provider"
          value={value.selectedProvider}
          onChange={(event) => {
            const selectedProvider = event.target.value as ApiKeyState["selectedProvider"];
            localStorage.setItem("mural.selectedProvider", selectedProvider);
            onChange({ ...value, selectedProvider });
          }}
          className="w-full rounded-md border border-white/10 bg-black/40 px-2 py-2 text-xs text-white"
        >
          <option value="lovable">Built-in AI</option>
          <option value="google">Google Gemini</option>
          <option value="openai">OpenAI</option>
          <option value="fal">fal.ai</option>
          <option value="huggingface">Hugging Face Inference</option>
          <option value="hfspace">Hugging Face public Spaces (experimental)</option>
        </select>
      </div>
      <div className="flex items-center gap-2">
        <Key className={cn("h-4 w-4 shrink-0", count > 0 ? "text-emerald-400" : "text-white/40")} />
        <div className="flex flex-col leading-tight">
          <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-white/40">
            AI API Keys
          </span>
          <span className="text-[10px] text-white/40">
            {count > 0
              ? `${count} browser key${count > 1 ? "s" : ""} · saved privately`
              : "No keys in this browser · account keys shown above"}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="ml-auto rounded-md border border-white/10 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.15em] text-white/60 hover:bg-white/5 hover:text-white"
        >
          {expanded ? "Hide" : "Add keys"}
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
          title="Allow rendering with your account-saved services"
        >
          <Server className="h-3 w-3" />
          Account services {value.serverFallback ? "on" : "off"}
        </button>
      </div>

      {expanded && (
        <div className="flex flex-col gap-2">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label="Add API keys privately"
            placeholder="Paste new keys, one per line. Existing saved keys stay hidden."
            rows={3}
            className={cn(
              "w-full rounded-md border border-white/10 bg-black/30 px-2 py-1.5 font-mono text-xs text-white outline-none placeholder:text-white/25 focus:border-[var(--studio-accent)]/60",
              "[-webkit-text-security:disc] [text-security:disc]",
            )}
            spellCheck={false}
          />
          <div className="flex items-center gap-2">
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
              Reliable editors first · safe fallback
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
              localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
              onChange({ ...value, keys });
            }}
          />
          <label className="flex items-start gap-2 text-xs text-muted-foreground">
            <Checkbox
              checked={value.hfSpaces === true}
              onCheckedChange={(checked) => {
                const enabled = checked === true;
                try {
                  localStorage.setItem("mural.hfSpaces", enabled ? "1" : "0");
                  onChange({ ...value, hfSpaces: enabled });
                } catch {
                  toast.error("This browser could not save your service preference.");
                }
              }}
            />
            <span>
              Enable free Hugging Face image editors as a last resort (experimental): Qwen Image
              Edit 2511, Qwen Image Edit 2509 and a fast 2511 version, one after another. Your
              pictures and instructions are sent to these public services; deletion is not
              guaranteed. Shared daily limits apply. Maximum 3 pictures including the wall; larger
              requests skip them. Uses your saved Hugging Face key when available; otherwise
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
    try {
      onSave(keys);
    } catch {
      toast.error("This browser could not save your keys. Your saved keys are unchanged.");
      return;
    }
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
                    {m.label} <span className="text-white/40">Key hidden</span>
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
  if (typeof window === "undefined")
    return { keys: [], serverFallback: true, selectedProvider: "lovable" };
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
  try {
    const fb = localStorage.getItem(FALLBACK_KEY);
    return {
      keys,
      serverFallback: fb === null ? true : fb === "1",
      selectedProvider: ["lovable", "google", "openai", "fal", "huggingface", "hfspace"].includes(
        localStorage.getItem("mural.selectedProvider") ?? "",
      )
        ? (localStorage.getItem("mural.selectedProvider") as ApiKeyState["selectedProvider"])
        : "lovable",
      hfSpaces: localStorage.getItem("mural.hfSpaces") === "1",
    };
  } catch {
    return { keys, serverFallback: true, hfSpaces: false, selectedProvider: "lovable" };
  }
}
