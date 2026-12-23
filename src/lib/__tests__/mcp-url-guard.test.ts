import { describe, expect, it } from "vitest";
import { isSafeImageUrl, isTrustedLibraryImageUrl } from "@/lib/mcp/url-guard";

describe("MCP image URL guard", () => {
  it("allows public https", () => expect(isSafeImageUrl("https://example.com/a.png")).toBe(true));
  it("blocks http", () => expect(isSafeImageUrl("http://example.com/a.png")).toBe(false));
  it("blocks localhost", () => expect(isSafeImageUrl("https://localhost/a.png")).toBe(false));
  it("blocks metadata IP", () => expect(isSafeImageUrl("https://169.254.169.254/x")).toBe(false));
  it("blocks private IP", () => expect(isSafeImageUrl("https://10.0.0.5/x")).toBe(false));
});

describe("trusted library image sources", () => {
  const storage = "https://library.example.com";
  const signed =
    "https://library.example.com/storage/v1/object/sign/library/owner/artwork.png?token=private";

  it("accepts a signed library image on the configured storage origin", () => {
    expect(isTrustedLibraryImageUrl(signed, [storage])).toBe(true);
  });

  it("rejects an arbitrary public website before any server fetch", () => {
    expect(isTrustedLibraryImageUrl("https://example.com/artwork.png", [storage])).toBe(false);
  });

  it("rejects a lookalike host using the trusted name as a suffix", () => {
    expect(
      isTrustedLibraryImageUrl(
        "https://library.example.com.attacker.test/storage/v1/object/sign/library/a.png?token=x",
        [storage],
      ),
    ).toBe(false);
  });

  it("rejects unsigned paths and non-library buckets on the trusted host", () => {
    expect(
      isTrustedLibraryImageUrl(
        "https://library.example.com/storage/v1/object/public/library/a.png",
        [storage],
      ),
    ).toBe(false);
    expect(
      isTrustedLibraryImageUrl(
        "https://library.example.com/storage/v1/object/sign/other/a.png?token=x",
        [storage],
      ),
    ).toBe(false);
  });

  it("rejects private addresses even when supplied as a trusted base", () => {
    expect(
      isTrustedLibraryImageUrl("https://127.0.0.1/storage/v1/object/sign/library/a.png?token=x", [
        "https://127.0.0.1",
      ]),
    ).toBe(false);
  });
});
