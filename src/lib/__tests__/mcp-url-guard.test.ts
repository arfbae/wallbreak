import { describe, expect, it } from "vitest";
import { isSafeImageUrl } from "@/lib/mcp/url-guard";

describe("MCP image URL guard", () => {
  it("allows public https", () => expect(isSafeImageUrl("https://example.com/a.png")).toBe(true));
  it("blocks http", () => expect(isSafeImageUrl("http://example.com/a.png")).toBe(false));
  it("blocks localhost", () => expect(isSafeImageUrl("https://localhost/a.png")).toBe(false));
  it("blocks metadata IP", () => expect(isSafeImageUrl("https://169.254.169.254/x")).toBe(false));
  it("blocks private IP", () => expect(isSafeImageUrl("https://10.0.0.5/x")).toBe(false));
});
