# Project Progress

_Last updated: 23 December 2026_

## Current status

The provider spend-protection and repository audit milestone is complete on `main`. The AI mural workflow is **not yet production-validated**. The next engineering milestone is to make optional analysis independently controllable, verify provider request/response compatibility, and then run a controlled artwork-plus-wall-photo render only when a funded provider is explicitly authorised.

## Completed and merged

- **PR #4 — Gemini image-response extraction:** merged. The image extraction path checks all Gemini candidates and supports both `inlineData` and `inline_data` response shapes. A regression test covers an image appearing after an earlier text-only candidate.
- **PR #5 — Require a real wall photo:** its changes were incorporated into PR #6; PR #5 was closed as superseded. Separate, combined, and multi-wall render requests require a wall photo, with UI and server-side preflight validation.
- **PR #6 — Safer artwork and wall analysis:** merged into `main`. Geometry validation rejects out-of-range/non-finite coordinates, low-confidence wall measurements, concave wall quads, and malformed/out-of-frame occluders. Artwork cropping is applied only when crop coordinates are valid and confidence is sufficient.
- **PR #8 — Provider preflight and spend protection:** merged into `main`. Each render is pinned to its first selected provider; authentication/credit failures stop the render rather than silently switching to another provider. API-key UI copy correctly distinguishes a configured credential from available balance, quota, model access, or image-edit compatibility.
- **Provider audit documentation:** `docs/IMAGE_PROVIDER_AUDIT.md` records the configured provider adapters, reference-image handling, and the limits of what has been verified.
- **Regression coverage:** tests cover wall geometry, artwork crop confidence/validation, wall-photo requirements, and provider routing behaviour.
- **CI:** PR #8 merged, but the subsequent main workflow run (#111) failed during lint. The failure is caused by non-production root-level duplicate TypeScript files `useImageLoader(1).ts` and `vite.config(1).ts` (Prettier violations and an explicit `any`); regression tests and production build were skipped. This must be corrected before claiming current CI is green.
- **Main branch:** PR #6 was squash-merged as `02d0ca749dde3bf4030ac61839811929d71efb9e`. PR #8 is merged; its provider spend guard and preflight changes are present in the current source.

## Provider compatibility — current evidence

- **Google Gemini:** the adapter sends the artwork image(s) and wall photo as separate image parts in one `generateContent` request. This confirms request construction in code, not successful live model access or a visually acceptable result.
- **fal.ai:** the adapter sends the artwork image(s) and wall photo in `image_urls[]`. Live model schema, account balance, and successful image editing remain unverified.
- **Hugging Face Inference Providers:** the configured route uses a fal.ai provider slug through the HF router and sends the references as `image_urls[]`. This is not evidence of a native, free Hugging Face image-edit route.
- **Hugging Face public Spaces:** the experimental Gradio path can pass multiple references within its configured image limit, but public Space availability and quota are not dependable.
- **Lovable AI Gateway:** the adapter sends multimodal image inputs with the prompt. Actual model compatibility, remaining built-in credits, and successful image editing remain unverified.
- A saved API key proves only that a credential is configured. It does not prove balance, quota, model entitlement, or support for two-reference image editing.
- No paid provider balance probes or paid image-generation tests have been performed as part of this audit.

## Important issue found — analysis is still coupled to the built-in AI service

The current `src/lib/mural.functions.ts` handler automatically runs artwork isolation analysis and wall geometry measurement whenever a Lovable provider key is present. After a render, it can also run medium classification and placement verification using that same key. These are separate AI requests and can consume built-in AI credits before/after image generation.

Analysis failures are caught and generally degrade to conservative prompt instructions, but the calls are not independently user-controlled. Therefore, the previous provider separation is incomplete: selecting another image-generation provider does not, by itself, guarantee that optional analysis will not use the Lovable key.

**Required correction:** add an explicit analysis opt-in that defaults OFF, wire it through request validation and the UI, and ensure image generation remains available when analysis is disabled or unavailable. Keep the conservative wall-boundary prompt rules when no geometry analysis is supplied. Do not silently enable paid analysis or verification.

## Not yet verified

- The latest `main` revision has not been confirmed as redeployed to the Lovable app.
- No successful end-to-end provider-generated mural mockup has been visually accepted yet.
- No provider has been confirmed live, funded, and compatible with the actual two-reference mural-edit request.
- No paid image-generation call has been authorised or performed.
- There is no confirmed Claude Vision backend in the current implementation.
- Current CI is not green: main workflow run #111 failed at lint because of the two non-production duplicate TypeScript files above. Fix the source of that lint failure, rerun CI, and verify tests plus production build.

## Next engineering steps

1. Add a user-controlled, default-off analysis option. It must gate artwork isolation, wall measurement, medium classification, and placement verification independently of the selected image-generation provider.
2. Add tests proving that analysis-disabled requests make no analysis/verifier calls and still reach the image-generation router with both artwork and wall references.
3. Review provider-specific request schemas and response extraction against current provider documentation; keep uncertain providers marked unverified.
4. Preserve the spend guard: one render uses one explicitly selected provider; no automatic cross-provider paid fallback and no retry after an uncertain paid completion.
5. Check CI on the updated `main` head and confirm whether Lovable has deployed that exact revision.
6. Only after a provider is confirmed funded and the user explicitly authorises the spend, perform a controlled render with a real artwork image and a separate wall photograph. Visually inspect the result against the original wall photo.

## Repository housekeeping

- `main` is the source of truth for merged work.
- PR #3 (`chore/supabase-provider-setup`) remains open; retain its branch while that PR is open.
- PR #5 is closed as superseded by PR #6.
- PR #8 is merged.
- Gemini-supplied root-level files with spaces in their names are reference copies, not production source. Compare them against `src/lib/` before adopting any changes; do not blindly replace production files with them.
- Do not delete temporary branches until their PR dependencies have been checked.

## Definition of the next milestone being complete

The milestone is complete only when analysis is explicitly optional and defaults off, tests prove analysis cannot block or spend credits ahead of image generation, current CI passes, the deployed app is confirmed to use the latest `main` code, and a real artwork-plus-wall-photo request produces a visually acceptable AI-composited mural while preserving the source wall photograph. A local geometric warp or pasted graphic alone does not count as successful AI compositing.


## Implementation update — optional analysis and CI cleanup

- Removed the two stray root-level duplicate files that caused lint failures: useImageLoader(1).ts and vite.config(1).ts. The production vite.config.ts and app image loader were not changed.
- Added an explicit Enable optional AI analysis and verification control in the studio. It defaults OFF and is sent with every render request.
- Server request validation now defaults analysis to OFF. Artwork isolation and wall-geometry analysis only run when the flag is explicitly enabled. Medium classification and placement verification are also gated by the same opt-in.
- Rendering continues through the normal image-generation router with the original artwork and wall-photo references when analysis is disabled.
- No paid image-generation tests or paid provider balance checks were run. CI is the verification gate; successful CI does not establish live provider quota, deployed app status, or successful AI image-edit output.
