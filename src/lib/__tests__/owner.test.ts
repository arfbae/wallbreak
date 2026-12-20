import { describe, expect, it } from "vitest";
import { OWNER_USER_ID, isOwner } from "@/lib/owner";

describe("owner-only access", () => {
  it("allows only the owner account", () => {
    expect(isOwner(OWNER_USER_ID)).toBe(true);
  });
  it("refuses any other signed-in account and anonymous callers", () => {
    expect(isOwner("11111111-2222-3333-4444-555555555555")).toBe(false);
    expect(isOwner(OWNER_USER_ID.toUpperCase())).toBe(false);
    expect(isOwner("")).toBe(false);
    expect(isOwner(null)).toBe(false);
    expect(isOwner(undefined)).toBe(false);
  });
});
