import { auth, defineMcp } from "@lovable.dev/mcp-js";
import generateMuralMockups from "./tools/generate-mural-mockups";

// Vite inlines the stable ref; the published SUPABASE_URL may be a proxy.
const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "project-ref-unset";

export default defineMcp({
  name: "mural-studio-mcp",
  title: "Mural Studio MCP",
  version: "0.1.0",
  instructions:
    "Tools for Mural Mockup Studio. Use `generate_mural_mockups` to render photorealistic mural mockups from signed saved-library artwork URLs, optionally composited onto a signed saved-library wall photo. Requires signing in.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [generateMuralMockups],
});
