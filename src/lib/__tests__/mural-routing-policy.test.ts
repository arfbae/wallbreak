import { beforeEach, describe, expect, it } from "vitest";
import {
  buildResourcePlan,
  getHealth,
  renderImageWithFailover,
  resetHealth,
  retryAfterDelay,
  type MuralRequest,
} from "../generation-router";
import { supportsMuralReferences } from "../mural-provider-capabilities";

const request: MuralRequest = {
  prompt:
    "Paint all original artworks on the supplied wall, keeping the complete mural instructions.",
  artworkDataUrls: ["data:image/png;base64,QQ=="],
  wallDataUrl: "data:image/png;base64,Qg==",
};
const plan = () =>
  buildResourcePlan(
    [
      { key: "synthetic-one", label: "one" },
      { key: "synthetic-two", label: "two" },
    ],
    ["test-model"],
  );
const success = () =>
  Response.json({
    choices: [{ message: { images: [{ image_url: { url: "data:image/png;base64,QQ==" } }] } }],
  });

describe("mural architecture safeguards", () => {
  beforeEach(resetHealth);

  it("skips editors that cannot preserve every artwork plus the wall", () => {
    expect(supportsMuralReferences("hfspace", 3, true)).toBe(false);
    expect(supportsMuralReferences("huggingface", 3, true)).toBe(false);
    expect(supportsMuralReferences("google", 3, true)).toBe(true);
    expect(supportsMuralReferences("hfspace", 2, true)).toBe(true);
  });

  it("honors Retry-After while immediately trying the next compatible resource", async () => {
    const resources = plan();
    const bodies: string[] = [];
    const out = await renderImageWithFailover(request, resources, {
      now: () => 1000,
      fetchImpl: (async (_url, init) => {
        bodies.push(String(init?.body));
        return bodies.length === 1
          ? new Response("busy", { status: 429, headers: { "Retry-After": "180" } })
          : success();
      }) as typeof fetch,
    });
    expect(out.ok).toBe(true);
    expect(getHealth(resources[0]!.id, 1000).cooldownUntil).toBe(181000);
    expect(bodies).toHaveLength(2);
    for (const body of bodies) {
      expect(body).toContain(request.prompt);
      expect(body).toContain("QQ==");
      expect(body).toContain("Qg==");
    }
  });

  it("parses HTTP-date cooldowns and ignores invalid headers", () => {
    expect(retryAfterDelay("Thu, 01 Jan 1970 00:03:00 GMT", 1000)).toBe(179000);
    expect(retryAfterDelay("invalid", 1000)).toBe(0);
    expect(retryAfterDelay("-1", 1000)).toBe(0);
  });

  it.each([
    () => new Response("content policy refusal", { status: 400 }),
    () => Response.json({ candidates: [{ finishReason: "SAFETY" }] }),
    () => Response.json({ choices: [{ message: { refusal: "declined" } }] }),
  ])("stops on content refusals without probing other services", async (response) => {
    let calls = 0;
    const out = await renderImageWithFailover(request, plan(), {
      fetchImpl: (async () => {
        calls++;
        return response();
      }) as typeof fetch,
    });
    expect(calls).toBe(1);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.failure).toBe("policy");
  });

  it("does not replay an uncertain inference completion", async () => {
    let calls = 0;
    const out = await renderImageWithFailover(request, plan(), {
      fetchImpl: (async () => {
        calls++;
        throw new TypeError("connection lost");
      }) as typeof fetch,
    });
    expect(calls).toBe(1);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.message).toContain("avoid duplicate charges");
  });

  it("does not re-render when retrieving a completed image fails", async () => {
    let renders = 0;
    const out = await renderImageWithFailover(request, plan(), {
      fetchImpl: (async (_url, init) => {
        if (init?.method === "POST") {
          renders++;
          return Response.json({
            choices: [
              {
                message: { images: [{ image_url: { url: "https://example.com/completed.png" } }] },
              },
            ],
          });
        }
        return new Response("gone", { status: 410 });
      }) as typeof fetch,
    });
    expect(renders).toBe(1);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.message).toContain("avoid duplicate charges");
  });

  it("caps new attempts even when more resources are available", async () => {
    let calls = 0;
    const out = await renderImageWithFailover(request, plan(), {
      maxAttempts: 1,
      fetchImpl: (async () => {
        calls++;
        return new Response("unavailable", { status: 404 });
      }) as typeof fetch,
    });
    expect(calls).toBe(1);
    expect(out.attempts).toHaveLength(1);
  });

  it("stops starting new attempts after the elapsed budget, without aborting an active generation", async () => {
    let clock = 0;
    let calls = 0;
    const out = await renderImageWithFailover(request, plan(), {
      now: () => clock,
      maxElapsedMs: 100,
      fetchImpl: (async () => {
        calls++;
        clock = 101;
        return new Response("unavailable", { status: 404 });
      }) as typeof fetch,
    });
    expect(calls).toBe(1);
    expect(out.attempts).toHaveLength(1);
  });
});

describe("reliable service selection", () => {
  beforeEach(resetHealth);
  const mixedPlan = () =>
    buildResourcePlan(
      [
        { key: "synthetic-hf", label: "hf", provider: "huggingface" },
        { key: "synthetic-google", label: "google", provider: "google" },
        { key: "synthetic-fal", label: "fal", provider: "fal" },
        { key: "synthetic-built-in", label: "built-in", provider: "lovable" },
        { key: "", label: "space", provider: "hfspace" },
      ],
      ["model-one", "model-two"],
    );

  it("prefers supported API services regardless of pasted key order and keeps all Spaces last", () => {
    expect(mixedPlan().map((r) => r.provider)).toEqual([
      "lovable",
      "google",
      "fal",
      "huggingface",
      "lovable",
      "google",
      "fal",
      "huggingface",
      "hfspace",
      "hfspace",
    ]);
  });

  it.each([401, 402, 403, 429, 400, 404])(
    "uses another compatible service after definite HTTP %s rejection",
    async (status) => {
      const calls: string[] = [];
      const out = await renderImageWithFailover(request, mixedPlan(), {
        fetchImpl: (async (url, init) => {
          calls.push(String(url));
          expect(String(init?.body)).toContain(request.prompt);
          expect(String(init?.body)).toContain("QQ==");
          expect(String(init?.body)).toContain("Qg==");
          return calls.length === 1
            ? new Response("rejected", { status })
            : Response.json({
                candidates: [
                  { content: { parts: [{ inlineData: { mimeType: "image/png", data: "QQ==" } }] } },
                ],
              });
        }) as typeof fetch,
      });
      expect(out.ok).toBe(true);
      expect(out.attempts.map((a) => a.provider)).toEqual(["lovable", "google"]);
    },
  );

  it("prefers a recently successful resource on the next render", async () => {
    const resources = mixedPlan();
    const { markSuccess } = await import("../generation-router");
    markSuccess(resources[2]!.id);
    const out = await renderImageWithFailover(request, resources, {
      fetchImpl: (async () =>
        Response.json({ images: [{ url: "data:image/png;base64,QQ==" }] })) as typeof fetch,
    });
    expect(out.ok).toBe(true);
    expect(out.attempts[0]?.provider).toBe("fal");
  });

  it.each([
    () => Response.json({}),
    () => new Response("content policy refusal", { status: 403 }),
    () => new Response("uncertain completion", { status: 503 }),
  ])("never cascades after an ambiguous completion or safety refusal", async (response) => {
    const out = await renderImageWithFailover(request, mixedPlan(), {
      fetchImpl: (async () => response()) as typeof fetch,
    });
    expect(out.ok).toBe(false);
    expect(out.attempts).toHaveLength(1);
  });
});
