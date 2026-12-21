import { createServerFn } from "@tanstack/react-start";
import { requireOwner } from "./owner-middleware";

/** Only availability flags leave the server, never credentials or key fragments. */
export const getSavedImageServices = createServerFn({ method: "GET" })
  .middleware([requireOwner])
  .handler(async () => {
    return [
      { label: "Built-in AI", configured: Boolean(process.env["LOVABLE_API_KEY"]), mural: true },
      { label: "Google Gemini", configured: Boolean(process.env["GOOGLE_API_KEY"]), mural: true },
      { label: "fal.ai", configured: Boolean(process.env["FAL_KEY"]), mural: true },
      { label: "Hugging Face", configured: Boolean(process.env["HF_TOKEN"]), mural: true },
      { label: "OpenAI", configured: Boolean(process.env["OPENAI_API_KEY"]), mural: false },
      { label: "OpenRouter", configured: Boolean(process.env["OPENROUTER_API_KEY"]), mural: false },
      { label: "Recraft", configured: Boolean(process.env["RECRAFT_API_KEY"]), mural: false },
      { label: "Cloudinary", configured: Boolean(process.env["CLOUDINARY_URL"]), mural: false },
    ];
  });
