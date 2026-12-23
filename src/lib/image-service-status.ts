/** Configuration metadata only; credentials never leave the calling server. */
export function savedImageServiceStatus(env: Record<string, string | undefined>) {
  return [
    { label: "Built-in AI", name: "LOVABLE_API_KEY", mural: true },
    { label: "Google Gemini", name: "GOOGLE_API_KEY", mural: true },
    { label: "fal.ai", name: "FAL_KEY", mural: true },
    { label: "Hugging Face", name: "HF_TOKEN", mural: true },
    { label: "OpenAI", name: "OPENAI_API_KEY", mural: false },
    { label: "OpenRouter", name: "OPENROUTER_API_KEY", mural: false },
    { label: "Recraft", name: "RECRAFT_API_KEY", mural: false },
    { label: "Cloudinary", name: "CLOUDINARY_URL", mural: false },
  ].map(({ label, name, mural }) => ({ label, configured: Boolean(env[name]), mural }));
}
