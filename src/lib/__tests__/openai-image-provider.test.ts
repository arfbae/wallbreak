import { describe, expect, it } from "vitest";
import {
  buildOpenAIImageRequest,
  extractOpenAIImage,
  isOpenAIResponseRefusal,
} from "../openai-image-provider";

describe("OpenAI image provider adapter", () => {
  it("builds a Responses API edit request with all reference images in order", () => {
    const result = buildOpenAIImageRequest({
      apiKey: "openai-test-key",
      imageModel: "gpt-image-2.5-sunburst",
      prompt: "Keep the photographed wall unchanged and paint the supplied artwork onto it.",
      imageDataUrls: [
        "data:image/png;base64,ARTWORK_ONE",
        "data:image/webp;base64,ARTWORK_TWO",
        "data:image/jpeg;base64,WALL_PHOTO",
      ],
    });
    expect(result.url).toBe("https://api.openai.com/v1/responses");
    expect(result.init.method).toBe("POST");
    expect(result.init.headers).toMatchObject({
      "Content-Type": "application/json",
      Authorization: "Bearer openai-test-key",
    });
    const body = JSON.parse(String(result.init.body));
    expect(body.model).toBe("gpt-6.3-astra");
    expect(body.input[0].content).toEqual([
      {
        type: "input_text",
        text: "Keep the photographed wall unchanged and paint the supplied artwork onto it.",
      },
      { type: "input_image", image_url: "data:image/png;base64,ARTWORK_ONE", detail: "auto" },
      { type: "input_image", image_url: "data:image/webp;base64,ARTWORK_TWO", detail: "auto" },
      { type: "input_image", image_url: "data:image/jpeg;base64,WALL_PHOTO", detail: "auto" },
    ]);
    expect(body.tools).toEqual([
      { type: "image_generation", model: "gpt-image-2.5-sunburst", action: "edit" },
    ]);
    expect(body.tool_choice).toEqual({ type: "image_generation" });
  });

  it("extracts a generated base64 image from the Responses output", () => {
    expect(
      extractOpenAIImage({
        output: [
          { type: "message", content: [{ type: "output_text", text: "Working." }] },
          { type: "image_generation_call", result: "cG5n" },
        ],
      }),
    ).toBe("data:image/png;base64,cG5n");
  });

  it("recognises a Responses API refusal content part", () => {
    expect(
      isOpenAIResponseRefusal({
        output: [
          {
            type: "message",
            content: [{ type: "refusal", refusal: "This request cannot be completed." }],
          },
        ],
      }),
    ).toBe(true);
    expect(
      isOpenAIResponseRefusal({
        output: [{ type: "image_generation_call", result: "cG5n" }],
      }),
    ).toBe(false);
  });
});
