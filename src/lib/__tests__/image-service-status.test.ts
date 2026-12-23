import { describe, expect, it } from "vitest";
import { savedImageServiceStatus } from "../image-service-status";

describe("private saved-service visibility", () => {
  it("returns only service names and availability flags, never credentials", () => {
    const result = savedImageServiceStatus({ GOOGLE_API_KEY: "synthetic-private-value" });
    expect(result.find((service) => service.label === "Google Gemini")).toEqual({
      label: "Google Gemini",
      configured: true,
      mural: true,
    });
    expect(result.find((service) => service.label === "Built-in AI")?.configured).toBe(false);
    for (const service of result)
      expect(Object.keys(service).sort()).toEqual(["configured", "label", "mural"]);
    expect(JSON.stringify(result)).not.toContain("synthetic-private-value");
  });
  it("recognises alternate saved mural services without requiring built-in AI", () => {
    expect(
      savedImageServiceStatus({ FAL_KEY: "synthetic" }).some(
        (service) => service.configured && service.mural,
      ),
    ).toBe(true);
    expect(
      savedImageServiceStatus({ CLOUDINARY_URL: "synthetic" }).some(
        (service) => service.configured && service.mural,
      ),
    ).toBe(false);
  });
});
