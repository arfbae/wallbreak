import { beforeEach, describe, expect, it } from "vitest";
import {
  buildResourcePlan,
  classifyStatus,
  detectKeyProvider,
  extractImage,
  isUsable,
  markFailure,
  renderImageWithFailover,
  resetHealth,
  sanitizeProviderBody,
  withHfSpaceFallback,
  type MuralRequest,
} from "../generation-router";

const req: MuralRequest = {
  prompt: "Paint the artwork as a fully opaque mural on the wall plane, photorealistic.",
  artworkDataUrls: ["data:image/png;base64,AAA"],
  wallDataUrl: "data:image/png;base64,BBB",
};
const creds = [
  { key: "k1", label: "key 1" },
  { key: "k2", label: "key 2" },
];
const ok = () =>
  new Response(
    JSON.stringify({ choices: [{ message: { images: [{ image_url: { url: "data:img" } }] } }] }),
    { status: 200 },
  );
const noSleep = async () => {};

describe("generation router", () => {
  beforeEach(() => resetHealth());

  it("extracts a Gemini image from a later candidate when the first is text-only", () => {
    const image = extractImage("google", {
      candidates: [
        { content: { parts: [{ text: "A textual response." }] } },
        {
          content: {
            parts: [
              { text: "The rendered mural." },
              { inlineData: { mimeType: "image/webp", data: "c2FtcGxl" } },
            ],
          },
        },
      ],
    });
    expect(image).toBe("data:image/webp;base64,c2FtcGxl");
  });

  it("fails over to the next credential on 401 and resends the full request", async () => {
    const bodies: string[] = [];
    const fetchImpl = (async (_u: string, init: RequestInit) => {
      bodies.push(String(init.body));
      return bodies.length === 1 ? new Response("bad", { status: 401 }) : ok();
    }) as typeof fetch;
    const out = await renderImageWithFailover(req, buildResourcePlan(creds), {
      fetchImpl,
      sleep: noSleep,
    });
    expect(out.ok).toBe(true);
    if (out.ok) expect(out.resource.credential.label).toBe("key 2");
    for (const b of bodies) {
      expect(b).toContain(req.prompt);
      expect(b).toContain("BBB");
      expect(b).toContain("AAA");
    }
  });

  it("pins a render to one provider after a definite credit rejection", async () => {
    const calls: string[] = [];
    const resources = buildResourcePlan(
      [
        { key: "built-in", label: "Built-in", provider: "lovable" },
        { key: "google", label: "Google", provider: "google" },
        { key: "fal", label: "fal", provider: "fal" },
      ],
      ["model"],
    );
    const out = await renderImageWithFailover(req, resources, {
      fetchImpl: (async (url: string) => {
        calls.push(url);
        return new Response("Not enough credits", { status: 402 });
      }) as typeof fetch,
      sleep: noSleep,
    });
    expect(out.ok).toBe(false);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("ai.gateway.lovable.dev");
    expect(out.message).toContain("Built-in AI");
    expect(out.message).not.toContain("Google Gemini");
    expect(out.message).not.toContain("fal.ai");
  });

  it("uses every distinct credential up to the default attempt ceiling", async () => {
    const credentials = Array.from({ length: 18 }, (_, i) => ({
      key: `key-${i}`,
      label: `key ${i + 1}`,
    }));
    let calls = 0;
    const out = await renderImageWithFailover(req, buildResourcePlan(credentials), {
      fetchImpl: (async () => {
        calls++;
        return new Response("unauthorized", { status: 401 });
      }) as typeof fetch,
      sleep: noSleep,
    });
    expect(calls).toBe(18);
    expect(out.attempts).toHaveLength(18);
  });

  it("adds opted-in free Spaces after API resources, including with no API keys", () => {
    const keys = [
      { key: "google-key", label: "Google", provider: "google" as const },
      { key: "hf-key", label: "Hugging Face", provider: "huggingface" as const },
    ];
    const plan = buildResourcePlan(withHfSpaceFallback(keys, true), ["model"]);
    expect(plan.map((resource) => resource.provider)).toEqual(["google", "huggingface", "hfspace"]);

    const anonymousPlan = buildResourcePlan(withHfSpaceFallback([], true), ["model"]);
    expect(anonymousPlan).toHaveLength(1);
    expect(anonymousPlan[0]).toMatchObject({
      provider: "hfspace",
      credential: { key: "", label: "HF free Spaces (anonymous)" },
    });
    expect(withHfSpaceFallback(keys, false)).toBe(keys);
  });

  it("applies the default per-attempt timeout to provider requests", async () => {
    let signal: AbortSignal | null | undefined;
    const fetchImpl = (async (_u: string, init: RequestInit) => {
      signal = init.signal;
      return ok();
    }) as typeof fetch;
    const out = await renderImageWithFailover(req, buildResourcePlan([creds[0]!]), {
      fetchImpl,
      sleep: noSleep,
    });
    expect(out.ok).toBe(true);
    expect(signal).toBeInstanceOf(AbortSignal);
  });

  it("cools down a rate-limited resource and moves on", async () => {
    let n = 0;
    const fetchImpl = (async () =>
      ++n === 1 ? new Response("", { status: 429 }) : ok()) as typeof fetch;
    const plan = buildResourcePlan(creds);
    const out = await renderImageWithFailover(req, plan, { fetchImpl, sleep: noSleep });
    expect(out.ok).toBe(true);
    expect(isUsable(plan[0]!.id)).toBe(false);
  });

  it("returns a safe message when everything fails", async () => {
    const fetchImpl = (async () =>
      new Response("upstream internal diagnostic", { status: 503 })) as typeof fetch;
    const out = await renderImageWithFailover(req, buildResourcePlan(creds, ["m"]), {
      fetchImpl,
      sleep: noSleep,
    });
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.message).toMatch(/Built-in AI.*HTTP 503/);
      expect(out.message).not.toContain("upstream internal diagnostic");
    }
  });

  it("refuses an incomplete mural request", async () => {
    await expect(
      renderImageWithFailover({ ...req, artworkDataUrls: [] }, buildResourcePlan(creds)),
    ).rejects.toThrow();
  });

  it("says credits are used up even when a later model was merely unavailable", async () => {
    const statuses = [402, 402, 402, 404];
    let i = 0;
    const fetchImpl = (async () =>
      new Response("x", { status: statuses[i++] ?? 404 })) as unknown as typeof fetch;
    const out = await renderImageWithFailover(req, buildResourcePlan([creds[0]!]), {
      fetchImpl,
      sleep: noSleep,
    });
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.failure).toBe("credits");
  });

  it("keeps saying credits are used up while every option is cooling down", async () => {
    const fetchImpl = (async () => new Response("x", { status: 402 })) as unknown as typeof fetch;
    await renderImageWithFailover(req, buildResourcePlan([creds[0]!]), {
      fetchImpl,
      sleep: noSleep,
    });
    const again = await renderImageWithFailover(req, buildResourcePlan([creds[0]!]), {
      fetchImpl,
      sleep: noSleep,
    });
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.failure).toBe("credits");
  });

  it("surfaces the real 400 diagnostics instead of a generic bad_request", async () => {
    const body = JSON.stringify({
      error: { message: 'Model "google/gemini-3.1-flash-image" not found on the gateway' },
    });
    const fetchImpl = (async () => new Response(body, { status: 400 })) as unknown as typeof fetch;
    const out = await renderImageWithFailover(req, buildResourcePlan([creds[0]!]), {
      fetchImpl,
      sleep: noSleep,
    });
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.failure).toBe("model_unavailable");
      expect(out.status).toBe(400);
      expect(out.model).toContain("gemini");
      expect(out.detail).toContain("not found");
      expect(out.message).toContain("not found");
    }
  });

  it("reports a payload-level 422 with its sanitized provider body", async () => {
    const body = JSON.stringify({
      error: { message: "Invalid multimodal payload: image_url part malformed" },
    });
    const fetchImpl = (async () => new Response(body, { status: 422 })) as unknown as typeof fetch;
    const out = await renderImageWithFailover(req, buildResourcePlan([creds[0]!]), {
      fetchImpl,
      sleep: noSleep,
    });
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.failure).toBe("bad_request");
      expect(out.status).toBe(422);
      expect(out.detail).toContain("malformed");
      expect(out.message).toContain("422");
    }
  });

  it("redacts key-shaped tokens from provider error bodies", async () => {
    const dirty =
      "auth failed for key AIzaSyD-abc123defghijklmnopq, token hf_AbcDefGhiJklMno and Bearer sk-lovsupersecretvalue12345";
    const clean = sanitizeProviderBody(dirty);
    expect(clean).not.toMatch(/AIzaSyD/);
    expect(clean).not.toMatch(/hf_AbcDefGhiJklMno/);
    expect(clean).not.toMatch(/sk-lovsupersecret/);
    expect(clean).toContain("[redacted]");
    expect(clean.length).toBeLessThanOrEqual(401);
    const blob = "A".repeat(80);
    expect(sanitizeProviderBody(`payload echo ${blob}`)).not.toContain(blob);
  });

  it("classifies a retired model id as model_unavailable and cools it down", () => {
    expect(classifyStatus(400, '{"error":"model google/x does not exist"}')).toBe(
      "model_unavailable",
    );
    expect(classifyStatus(400, '{"error":"no endpoints found for model"}')).toBe(
      "model_unavailable",
    );
    expect(classifyStatus(400, '{"error":"invalid model id"}')).toBe("model_unavailable");
  });

  it("skips chat-provider key shapes instead of misrouting them to the gateway", () => {
    expect(detectKeyProvider("sk-or-v1-abc123def456")).toBe("unsupported");
    expect(detectKeyProvider("sk-ant-api03-xyz")).toBe("unsupported");
    expect(detectKeyProvider("sk-proj-abc123def456")).toBe("openai");
    expect(detectKeyProvider("sk-svcacct-abc123def456")).toBe("openai");
    expect(detectKeyProvider("sk-lov-abc123def456")).toBe("lovable");
    expect(detectKeyProvider("AIzaSyD-abc123defghijklmnopq")).toBe("google");
  });

  it("sends the complete mural request through the selected OpenAI Responses provider", async () => {
    let calledUrl = "";
    let calledInit: RequestInit | undefined;
    const resources = buildResourcePlan([
      { key: "openai-test-key", label: "OpenAI test key", provider: "openai" },
    ]);
    const out = await renderImageWithFailover(req, resources, {
      fetchImpl: (async (url: string, init: RequestInit) => {
        calledUrl = url;
        calledInit = init;
        return new Response(
          JSON.stringify({ output: [{ type: "image_generation_call", result: "cG5n" }] }),
          { status: 200 },
        );
      }) as typeof fetch,
      sleep: noSleep,
    });
    expect(out.ok).toBe(true);
    expect(calledUrl).toBe("https://api.openai.com/v1/responses");
    expect(calledInit?.headers).toMatchObject({ Authorization: "Bearer openai-test-key" });
    const payload = JSON.parse(String(calledInit?.body));
    expect(payload.model).toBe("gpt-6.3-astra");
    expect(payload.tools).toEqual([
      { type: "image_generation", model: "gpt-image-2.5-sunburst", action: "edit" },
    ]);
    expect(payload.tool_choice).toEqual({ type: "image_generation" });
    expect(payload.input[0].content).toEqual([
      { type: "input_text", text: req.prompt },
      { type: "input_image", image_url: req.artworkDataUrls[0], detail: "auto" },
      { type: "input_image", image_url: req.wallDataUrl, detail: "auto" },
    ]);
    if (out.ok) expect(out.imageUrl).toBe("data:image/png;base64,cG5n");
  });

  it("does not switch to another provider after an OpenAI key is rejected", async () => {
    const calls: string[] = [];
    const resources = buildResourcePlan([
      { key: "openai-test-key", label: "OpenAI test key", provider: "openai" },
      { key: "google-test-key", label: "Google test key", provider: "google" },
    ]);
    const googleResource = resources.find((resource) => resource.provider === "google");
    expect(googleResource).toBeDefined();
    markFailure(googleResource!.id, "credits");
    const out = await renderImageWithFailover(req, resources, {
      fetchImpl: (async (url: string) => {
        calls.push(url);
        return new Response("invalid api key", { status: 401 });
      }) as typeof fetch,
      sleep: noSleep,
    });
    expect(out.ok).toBe(false);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toBe("https://api.openai.com/v1/responses");
  });

  it("includes safe provider diagnostics for transient failures", async () => {
    const fetchImpl = (async () =>
      new Response("boom", { status: 502 })) as unknown as typeof fetch;
    const out = await renderImageWithFailover(req, buildResourcePlan([creds[0]!]), {
      fetchImpl,
      sleep: noSleep,
    });
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.message).not.toMatch(/boom/);
      expect(out.provider).toBe("lovable");
      expect(out.model).toBeTruthy();
      expect(out.status).toBe(502);
      expect(out.message).toMatch(/Built-in AI.*HTTP 502/);
    }
  });
});
