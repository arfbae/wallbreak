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
- **CI:** the first cleanup pass exposed additional root-level reference copies (`Generation Router.ts`, `Hf Space.ts`, `Mural Functions.ts`, and `Waterfall Failover Test.ts`) that were also being linted as production source. These, plus `useImageLoader(1).ts` and `vite.config(1).ts`, have been removed from the working branch. The first rerun then exposed one remaining formatting issue in the new request test; that has also been corrected. Final CI result is pending.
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
- PR #3 (`chore/supabase-provider-setup`) is merged; its historical branch ref remains stale and contains no open work.
- PR #5 is closed as superseded by PR #6.
- PR #8 is merged.
- Root-level scratch/reference copies with spaces or suffixes were removed from the active fix branch after confirming production counterparts live under `src/`; production source files were not replaced.
- Historical branches for merged PRs #1–#4 and #6–#8 contain no additional post-merge commits; their apparent ahead/behind status is due to squash-merge history. PR #5 was explicitly superseded by #6. PR #9 is now merged; its branch is a historical snapshot and is not an active workstream.

## Definition of the next milestone being complete

The milestone is complete only when analysis is explicitly optional and defaults off, tests prove analysis cannot block or spend credits ahead of image generation, current CI passes, the deployed app is confirmed to use the latest `main` code, and a real artwork-plus-wall-photo request produces a visually acceptable AI-composited mural while preserving the source wall photograph. A local geometric warp or pasted graphic alone does not count as successful AI compositing.


## Implementation update — optional analysis and CI cleanup

- Removed the two stray root-level duplicate files that caused lint failures: useImageLoader(1).ts and vite.config(1).ts. The production vite.config.ts and app image loader were not changed.
- Added an explicit Enable optional AI analysis and verification control in the studio. It defaults OFF and is sent with every render request.
- Server request validation now defaults analysis to OFF. Artwork isolation and wall-geometry analysis only run when the flag is explicitly enabled. Medium classification and placement verification are also gated by the same opt-in.
- Rendering continues through the normal image-generation router with the original artwork and wall-photo references when analysis is disabled.
- No paid image-generation tests or paid provider balance checks were run. CI is the verification gate; successful CI does not establish live provider quota, deployed app status, or successful AI image-edit output.


## Branch reconciliation — 23 December 2026

- Repository inventory found nine non-main branches. PR history confirms #1–#4 and #6–#8 were merged; PR #5 was closed as superseded by #6; PR #9 was merged into `main` on 23 December 2026.
- The old merged branches are historical snapshots, not separate lines of work to merge again. Their compare results show apparent divergence because the PRs were squash-merged; the reviewed PR records confirm their work is already represented on main.
- PR #5's real-wall-photo requirement was incorporated into PR #6, so its closed branch is not a missing feature.
- CI cleanup removed six root-level duplicate/reference TypeScript files from the active branch: Generation Router.ts, Hf Space.ts, Mural Functions.ts, Waterfall Failover Test.ts, useImageLoader(1).ts, and vite.config(1).ts. The maintained implementations remain under src/ and vite.config.ts.
- No historical branch refs have been deleted. The GitHub connection available in this session does not expose branch deletion; all old refs are now stale snapshots of work already merged or superseded.
- No paid image-generation tests or provider balance checks were run.


## CI and routing reconciliation update — 23 December 2026

- Removed the six stray root-level duplicate/reference TypeScript files that were being linted alongside the maintained implementations under `src/`.
- Corrected formatting in the optional-analysis request test and handler; lint now passes.
- Restored safe same-provider credential failover for definite HTTP 401 responses. The router marks the rejected credential's model slots unavailable and may try another credential for the same selected provider; it does not jump to another paid provider.
- Kept 402/403/credit-entitlement failures as hard stops. Transient/uncertain completions and safety refusals also remain hard stops to avoid duplicate charges or policy bypass.
- Restored the explicitly enabled free Hugging Face Space as a fallback after a definite rejection from the selected paid provider. No paid-provider-to-paid-provider waterfall was reintroduced.
- CI run #134 passed on commit `24648cdeeafb2c2ab893c151fee30c9936f83ff0`: lint passed, all 156 regression tests passed (including the three previously failing provider-routing tests), and the production build completed successfully.
- The green CI result verifies static checks, regression tests and production compilation only. It does not verify deployment, provider balance/quota, or a real generated mural.
- No paid image-generation calls or provider balance probes were run.
- Historical branches for merged PRs are logically reconciled with `main`; PR #5 is superseded by PR #6. The connected GitHub actions available in this session do not expose remote branch deletion, so the old branch refs remain on GitHub and are safe to delete later through GitHub's branch UI if desired. No active work branch was deleted.


## Integration complete — 23 December 2026

- PR #9 (CI cleanup, optional analysis, and safe routing corrections) was squash-merged into `main` at `db6e8f0eba205fe0d147d8f8f9bd43c622dc30f3`.
- The implementation commit passed GitHub Actions run #134: lint passed, all 156 tests passed, and the production build completed. The merge follow-up changed only this progress document.
- All nine historical work branches have been reconciled against the PR history. PRs #1–#4 and #6–#9 are merged; PR #5 was superseded by PR #6. There are no open PRs associated with these work branches.
- The old branch names remain visible as stale remote refs because branch deletion is not available through the connected GitHub operations used here. They contain no separate unmerged PR work that should be merged into `main` again.
- The code workflow is CI-verified, not end-to-end mural-verified: no paid provider calls or balance checks were made, and no live generated mural, provider quota, or deployment was verified.


## Provider pinning correction — 27 December 2026

- The supplied production error showed one render attempting Built-in AI, Google Gemini, fal.ai, Hugging Face Inference and public Hugging Face Spaces in sequence after credit failures. That is not acceptable spend behaviour.
- Root cause confirmed in `src/lib/generation-router.ts`: the router sorted all configured provider resources into one plan and continued to the next provider after a definite HTTP 402/credit rejection.
- Corrected the router to select the first eligible provider for a render and keep all attempts within that provider only. Model alternatives and credentials belonging to that same provider remain available; a credit/auth rejection cannot trigger a second provider or an unexpected second bill.
- Added a regression test asserting that a Built-in AI credit rejection makes no Gemini or fal.ai request.
- This prevents cross-provider surprise charges. It does not restore exhausted credits, verify any provider balance, or guarantee a successful render. A provider-selection control and clear pre-render readiness are still needed so the user can deliberately choose a funded service rather than being stuck with an exhausted default.


- Follow-up CI exposed seven tests that still expected the old cross-provider cascade. Updated those assertions to enforce provider pinning, including the opt-in public Space case. The initial lint-only formatting failure was corrected; latest CI is being rerun against the updated test suite.
- Updated the Image Services panel copy: it no longer promises automatic cross-provider fallback and explains how to deliberately use a personal provider key by disabling account services.


## Provider pinning fix merged — 27 December 2026

- PR #10 was squash-merged into `main` at `d808e8b08ca599045449045080b187238854e481`.
- The router now pins each render to the first eligible provider. It can try alternatives within that provider, but it will not silently continue to a different paid provider after a definite credit/auth rejection.
- Updated regression tests now reject cross-provider fallback, including fallback from a configured API provider to public Hugging Face Spaces. Existing same-provider credential/model alternatives and the separate opt-in Space-to-Space fallback remain covered.
- Updated the Image Services UI copy to explain provider pinning and the current manual way to use a personal provider key: disable account services and keep only the intended provider key saved.
- GitHub Actions run #159 passed: lint, mural prompt/medium regression tests, and production build.
- This is CI-verified only. It does not replenish provider credits, prove current balances, verify that the deployed app has refreshed to this commit, or establish a successful live AI mural render.


## Provider selector and pre-render readiness — implementation in progress (27 December 2026)

- Adding an explicit provider choice saved in this browser, rather than an implicit cross-provider cascade.
- The render request carries the selected provider and the server filters credentials to that provider only.
- A pre-render readiness check must report configuration and mural-reference compatibility separately from live account credits/quota. No API key presence check can honestly prove that an account is funded.


## Provider selector and pre-render readiness — 27 December 2026

- Added a persistent provider selector for Built-in AI, Google Gemini, fal.ai, Hugging Face Inference, and explicitly enabled experimental Hugging Face public Spaces.
- Added a server-side preflight before every render. It checks that the selected provider has a configured personal/account source, that the current artwork-plus-wall reference count is supported, and (for shared account credentials) that the app's own rolling render quota permits use.
- The preflight deliberately does **not** claim to know external provider credit balances, billing status, daily quota, or live model availability. These cannot be reliably confirmed by a universal, non-billable check. The user sees this limitation in the result.
- The render request now carries the selected provider; the server filters credentials to that provider before routing. A missing/invalid selected provider is rejected rather than silently using another service.
- Hugging Face public Spaces remain separately opt-in and can use an optional saved HF token; they are not treated as a guaranteed free service.
- Added request-normalization tests for the provider selection. CI and full regression verification are pending.


## Provider selector and pre-render readiness merged — 27 December 2026

- PR #11 was squash-merged into `main` at `cdb089268ae93ea69d322d98825bd833c1cb53e5`.
- The studio now has a saved provider selector for Built-in AI, Google Gemini, fal.ai, Hugging Face Inference, and separately enabled experimental Hugging Face public Spaces.
- Every render runs a server-side preflight before generation. It checks selected-provider configuration, supported artwork-plus-wall reference count for each individual render, and the app's own shared-key quota when shared credentials are required.
- The selected provider is included in the validated render request and the server only passes credentials for that provider to the router. No automatic cross-provider switching is permitted.
- Preflight results are displayed in the studio. They explicitly distinguish configuration/app eligibility from third-party provider balance, external quota, model access and actual image-edit compatibility. Those external facts cannot be universally and reliably verified without provider-specific calls, some of which may be billable.
- GitHub Actions run #192 passed: lint, mural prompt/medium regression tests, and production build.
- This is CI-verified, not live-provider or deployed-app verified. No paid provider calls or balance probes were performed. The live deployment still needs to be confirmed against this main commit.
