import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildResourcePlan,
  renderImageWithFailover,
  resetHealth,
  type MuralRequest,
} from "../generation-router";
import { callHfSpace, HF_SPACES } from "../hf-space";

const PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=";

const REQUEST: MuralRequest = {
  prompt:
    "Place the uploaded graffiti artwork on the target brick wall with realistic lighting and perspective.",
  artworkDataUrls: [PNG_DATA_URL],
  wallDataUrl: PNG_DATA_URL,
};

function googleImageResponse() {
  return new Response(
    JSON.stringify({
      candidates: [
        {
          content: {
            parts: [{ inlineData: { mimeType: "image/png", data: "ZmFrZQ==" } }],
          },
        },
      ],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

describe("waterfall failover and diagnostics", () => {
  beforeEach(() => {
    resetHealth();
  });

  it("places API-key providers ahead of free HF Spaces even if hfspace is passed first", () => {
    const plan = buildResourcePlan([
      { provider: "hfspace", label: "HF free Spaces (anonymous)", key: "" },
      { provider: "google", label: "user key 1", key: "AIzaSyTestKey123456789012345" },
      { provider: "fal", label: "user key 2", key: "fal_test_key_1234567890" },
    ]);

    const firstHfIndex = plan.findIndex((r) => r.provider === "hfspace");
    const lastApiIndex = plan.reduce(
      (last, r, idx) => (r.provider !== "hfspace" ? idx : last),
      -1,
    );
    expect(firstHfIndex).toBeGreaterThan(lastApiIndex);
  });

  it("continues to the next provider after HTTP 502 instead of aborting the waterfall", async () => {
    const plan = buildResourcePlan(
      [
        { provider: "lovable", label: "server key", key: "lv_test" },
        { provider: "google", label: "google key", key: "AIzaSyTestKey123456789012345" },
      ],
      ["test-model"],
    );

    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("upstream bad gateway", { status: 502 }))
      .mockResolvedValueOnce(googleImageResponse());

    const outcome = await renderImageWithFailover(REQUEST, plan, { fetchImpl });

    expect(outcome.ok).toBe(true);
    expect(outcome.attempts).toHaveLength(2);
    expect(outcome.attempts[0]).toMatchObject({
      provider: "lovable",
      status: 502,
      detail: "upstream bad gateway",
      failure: "server",
    });
    if (outcome.ok) {
      expect(outcome.resource.provider).toBe("google");
    }
  });

  it("continues to the next provider after timeout and network errors", async () => {
    const plan = buildResourcePlan(
      [
        { provider: "lovable", label: "key 1", key: "lv_test" },
        { provider: "fal", label: "key 2", key: "fal_test_key_1234567890" },
        { provider: "google", label: "key 3", key: "AIzaSyTestKey123456789012345" },
      ],
      ["test-model"],
    );

    const timeoutErr = new Error("timed out");
    timeoutErr.name = "TimeoutError";
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(timeoutErr)
      .mockRejectedValueOnce(new Error("socket hang up"))
      .mockResolvedValueOnce(googleImageResponse());

    const outcome = await renderImageWithFailover(REQUEST, plan, { fetchImpl });

    expect(outcome.ok).toBe(true);
    expect(outcome.attempts.map((a) => a.failure)).toEqual(["timeout", "network", undefined]);
  });

  it("still aborts immediately on content-policy refusals", async () => {
    const plan = buildResourcePlan(
      [
        { provider: "lovable", label: "key 1", key: "lv_test" },
        { provider: "google", label: "key 2", key: "AIzaSyTestKey123456789012345" },
      ],
      ["test-model"],
    );

    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("blocked by safety policy", { status: 400 }));

    const outcome = await renderImageWithFailover(REQUEST, plan, { fetchImpl });

    expect(outcome.ok).toBe(false);
    expect(outcome.attempts).toHaveLength(1);
    if (!outcome.ok) {
      expect(outcome.failure).toBe("policy");
    }
  });

  it("includes diagnosticLine details for 5xx, auth, credits, and rate_limit final failures", async () => {
    const cases: Array<{ status: number; body: string; expected: string }> = [
      { status: 502, body: "upstream gateway crashed", expected: "HTTP 502: upstream gateway crashed" },
      { status: 401, body: "invalid bearer credential", expected: "HTTP 401: invalid bearer credential" },
      { status: 429, body: "free_tier limit: 0", expected: "HTTP 429: free_tier limit: 0" },
      { status: 429, body: "too many requests right now", expected: "HTTP 429: too many requests right now" },
    ];

    for (const c of cases) {
      resetHealth();
      const plan = buildResourcePlan(
        [{ provider: "google", label: "google key", key: "AIzaSyTestKey123456789012345" }],
        ["gemini-test"],
      );
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(new Response(c.body, { status: c.status }));

      const outcome = await renderImageWithFailover(REQUEST, plan, { fetchImpl });
      expect(outcome.ok).toBe(false);
      if (!outcome.ok) {
        expect(outcome.message).toContain("Google Gemini · gemini-test");
        expect(outcome.message).toContain(c.expected);
      }
    }
  });

  it("preserves sanitized Gradio SSE error details from HF Spaces", async () => {
    const space = HF_SPACES[1];
    const sseBody = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          new TextEncoder().encode(
            'event: error\ndata: {"message":"ZeroGPU quota exceeded\\nplease retry later"}\n\n',
          ),
        );
        controller.close();
      },
    });

    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(["/tmp/a.png", "/tmp/b.png"]))
      .mockResolvedValueOnce(Response.json({ event_id: "job_123" }))
      .mockResolvedValueOnce(
        new Response(sseBody, { status: 200, headers: { "Content-Type": "text/event-stream" } }),
      );

    const res = await callHfSpace([PNG_DATA_URL, PNG_DATA_URL], "test prompt", "", fetchImpl, space);
    const text = await res.text();

    expect(res.status).toBe(429);
    expect(text).toContain("Free Space allowance or capacity unavailable");
    expect(text).toContain("ZeroGPU quota exceeded");
  });
});