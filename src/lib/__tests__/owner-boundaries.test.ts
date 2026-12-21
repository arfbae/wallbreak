import { describe, expect, it, vi } from "vitest";
import { OWNER_USER_ID } from "../owner";

const state = vi.hoisted(() => ({
  userId: "another-user",
  check: undefined as
    | undefined
    | ((args: { context: { userId: string }; next: () => unknown }) => Promise<unknown>),
  from: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({
  createMiddleware: () => ({
    middleware: () => ({
      server: (check: typeof state.check) => {
        state.check = check;
        return {};
      },
    }),
  }),
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: state.userId } }, error: null }) },
    from: state.from,
  }),
}));
import "../owner-middleware";
import { handleAssistantChat } from "../assistant.server";

describe("owner-only server boundaries", () => {
  it("refuses another account before any server function handler runs", async () => {
    const next = vi.fn();
    await expect(state.check!({ context: { userId: "another-user" }, next })).rejects.toThrow(
      "private to its owner",
    );
    expect(next).not.toHaveBeenCalled();
  });
  it("allows the owner to run server tools", async () => {
    const next = vi.fn(() => "owner tool result");
    expect(await state.check!({ context: { userId: OWNER_USER_ID }, next })).toBe(
      "owner tool result",
    );
    expect(next).toHaveBeenCalledOnce();
  });
  it("refuses another verified account on the streaming route before saving or spending", async () => {
    vi.stubEnv("SUPABASE_URL", "https://example.test");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "test-key");
    try {
      const result = await handleAssistantChat(
        new Request("http://localhost/api/assistant", {
          method: "POST",
          headers: { authorization: "Bearer test-token" },
          body: "{}",
        }),
      );
      expect(result.status).toBe(403);
      expect(state.from).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
