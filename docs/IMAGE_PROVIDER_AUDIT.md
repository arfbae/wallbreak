# Image Provider Audit — WallBreaker

Audit date: 22 December 2026  
Repository: `arfbae/wallbreak`

## Executive finding

The code has adapters that submit the complete artwork + wall-photo request to five provider routes. That is evidence of request construction, not proof that the configured model, account, endpoint and response parser work together in production. No provider balance/credit endpoint is currently queried. A configured credential must never be displayed as "available".

The app is **not yet operationally verified**. The supplied production error proves the currently configured Gemini, Lovable built-in AI and fal.ai routes were unavailable for that render because of quota/credit exhaustion; the Hugging Face Space request was refused.

## Provider compatibility matrix

| Route | Code-level reference handling | Current endpoint/payload | Audit conclusion |
|---|---|---|---|
| Google Gemini | Yes: artwork images plus wall photo become `inlineData` parts in one `generateContent` request | `generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, response modality IMAGE/TEXT | Multi-image request is correctly represented in code. Exact model availability, account quota and successful edit result remain unverified. User screenshot confirms quota exhaustion for Gemini 3.1 Flash Image. |
| fal.ai | Yes: all references become `image_urls[]` | `fal.run/{model}`, models Nano Banana Pro/Edit and Nano Banana/Edit | Adapter sends all refs, but each model's live schema and account balance are not verified by this repo. User screenshot confirms account top-up required. |
| Hugging Face Inference Providers | Yes: all refs become `image_urls[]` | `router.huggingface.co/fal-ai/{model}`, Qwen Image Edit 2509 | Code routes through a fal provider slug; it is not a separate native Hugging Face model adapter. Paid/prepaid credits are required for the configured route; live compatibility and balance unverified. |
| Hugging Face public Spaces | Yes: uploads up to three refs, then sends all uploaded paths to the Gradio `infer` call | Three allowlisted public Qwen Spaces | Technically supports artwork + wall within the 3-image limit. Community/free quota and availability are not dependable; user screenshot says request refused. Never treat as a guaranteed fallback. |
| Lovable AI Gateway ("Built-in AI") | Yes: artwork and wall are sent as multimodal `image_url` content | `ai.gateway.lovable.dev/v1/chat/completions`, image model cascade, modalities image/text | Code constructs a multimodal request, but exact model IDs, response shape and current gateway support need a live test. User screenshot confirms current built-in credits exhausted. |

## Other configured services

OpenAI, OpenRouter, Recraft and Cloudinary are explicitly marked non-mural in `image-services.functions.ts` / key detection. They are not valid mural-generation routes in the current implementation. Cloudinary is asset delivery/transformation, not the image-editing generator.

## Material defects and risks found

1. The previous router could move a rejected paid request to another provider or credential without a fresh user action. This is now guarded on the audit branch: one render is pinned to the first compatible provider; auth/credit failure stops immediately.
2. The provider capability table was declarative and optimistic. It did not verify model-specific API schemas or account access.
3. Saved-service status only reports whether environment variables exist. It does not query balances or quota. A non-billed balance probe is not implemented and may not be offered by these providers.
4. Artwork isolation, wall geometry analysis, medium classification and placement verification are optional supporting tasks. They use the Lovable key when present; they are not prerequisites for calling the generation router. Their failure is caught or skipped. However, they can still consume gateway credits when enabled by the current render flow, so a later change should make these optional analysis calls explicit and separately budgeted.
5. A network timeout or server error can leave completion uncertain. The router already stops rather than replaying an uncertain paid request. This behavior must remain.
6. A successful HTTP response is not proof of an acceptable mural. A real end-to-end test must verify that the generated image contains both source references and is not a local geometric warp.

## Required go-live gates

- [ ] Select one provider deliberately; no automatic cross-provider billing.
- [ ] Show credential configured separately from balance/quota unknown.
- [ ] Make optional analysis/classification/verification opt-in or independently budgeted, and ensure failure never blocks generation.
- [ ] Run a single, explicitly authorized test using a non-sensitive artwork and wall image on a provider with confirmed available credits.
- [ ] Verify the returned image is a genuine AI image edit using both references; record provider, model, HTTP result and output.
- [ ] Only after that test, label the route operational.

## Current status

**Not operationally verified.** The latest supplied production screenshot documents exhausted or refused routes. This audit branch adds a spend guard and honest preflight wording; it does not claim to restore credits, prove a live model or produce a successful mural.


## 27 December 2026 — spend guard correction

The production error demonstrated that the previous router still continued across providers after credit exhaustion. The router is now being corrected to pin each render to the first eligible provider: model/credential alternatives within that provider may be tried, but it must not silently move to another provider. This is a spend-safety fix, not a provider-credit fix or live-render verification.


## 27 December 2026 — UI and regression policy alignment

The Image Services panel now explains that each render is pinned to one provider and that a credit/auth failure requires a deliberate provider change. It also explains the current manual selection workaround: disable account services and leave only the intended personal provider key enabled. The previous tests that expected automatic cross-provider paid fallback have been replaced with assertions that the router does not switch providers. Public Spaces remain separately opt-in and experimental.
