/**
 * OpenAI Responses API adapter for mural image edits.
 * Provider selection and retry policy remain owned by generation-router.ts.
 */
export interface OpenAIImageRequestInput {
  apiKey: string;
  imageModel: string;
  prompt: string;
  imageDataUrls: string[];
}
export const OPENAI_RESPONSES_MODEL = "gpt-6.3-astra";
export function buildOpenAIImageRequest(input: OpenAIImageRequestInput): {
  url: string;
  init: RequestInit;
} {
  const content = [
    { type: "input_text", text: input.prompt },
    ...input.imageDataUrls.map((image_url) => ({
      type: "input_image",
      image_url,
      detail: "auto",
    })),
  ];
  return {
    url: "https://api.openai.com/v1/responses",
    init: {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + input.apiKey,
      },
      body: JSON.stringify({
        model: OPENAI_RESPONSES_MODEL,
        input: [{ role: "user", content }],
        tools: [{ type: "image_generation", model: input.imageModel, action: "edit" }],
        tool_choice: { type: "image_generation" },
      }),
    },
  };
}
export function extractOpenAIImage(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const output = (data as { output?: unknown }).output;
  if (!Array.isArray(output)) return null;
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const record = item as { type?: unknown; result?: unknown };
    if (
      record.type === "image_generation_call" &&
      typeof record.result === "string" &&
      record.result
    ) {
      return "data:image/png;base64," + record.result;
    }
  }
  return null;
}
export function isOpenAIResponseRefusal(data: unknown): boolean {
  if (!data || typeof data !== "object") return false;
  const output = (data as { output?: unknown }).output;
  if (!Array.isArray(output)) return false;
  return output.some((item) => {
    if (!item || typeof item !== "object") return false;
    const record = item as { type?: unknown; content?: unknown };
    if (record.type !== "message" || !Array.isArray(record.content)) return false;
    return record.content.some(
      (part) =>
        !!part &&
        typeof part === "object" &&
        (part as { type?: unknown }).type === "refusal",
    );
  });
}
