# Current request — saved API keys and reliable service order

- [x] Confirm account credentials still exist and distinguish browser-only storage.
- [x] Make saved-service status visible without showing keys or fragments.
- [x] Prefer reliable compatible editors and successful resources; keep experimental Spaces last and allow safe rejection fallback.
- [x] Verify regression tests (179 pass), signed-in visibility on desktop and 566×416, compilation and lint (no errors); live paid generation not exercised.

# Earlier rendering investigation

- [x] Confirm actual failure: the first HF Space returns a definite rejection and prematurely stops every backup.
- [x] Keep full references on definite-rejection failover; retain safety and uncertain-completion stops; correct per-Space settings.
- [x] Show server-saved service availability separately from browser keys; remove accidental blur-to-save deletion.
- [ ] Run regression and owner-browser checks; report any real rendering limitations without claiming a generated result.

# Owner-only app

- [x] Disable public account signups.
- [x] Gate studio, viewer, all server tools and stored data to the existing owner account.
- [x] Verify owner studio/viewer access, signed-out denial, sign-out and non-owner server denial (120 tests pass; browser checks pass).
- [ ] Publish the owner-only version; publishing privacy approval was declined.

# Mural Mockup Studio — production readiness roadmap

Working through the audit findings one at a time.

## Multi-provider architecture integration

- [x] Integrate capability filtering, Retry-After cooldowns, bounded attempt starts and safety/ambiguous-result stops into the existing central router; keep existing model selection and full references.
- [x] Test full-reference preservation, refusal handling, cooldowns, retry bounds and output-download failures (114 tests passed; build OK). Service guidance browser-checked at desktop and 566×416; real provider rendering not exercised.
- [ ] Additional services, accurate dollar budgets and distributed health require verified multi-image contracts, authorized connections and provider billing data; the attachment alone does not establish these.

## Simpler studio and finished mockups

- [ ] Group finished-mockup viewing, downloads, outlines, proposals and videos into one review area.
- [ ] Show the entire result without crop or selection zoom; verify review actions and small-screen layout.
- [ ] Simplify the main studio hierarchy while preserving all existing tools.

## Simpler image workflow

- [ ] Make computer uploads and saved-image reuse explicit; show save location and recoverable errors.
- [ ] Verify upload, save, preview, search, reuse and narrow-screen layout.

## Selected security fixes

- [x] Revoke shared-image access when cloud deletion completes; retain and retry offline or failed file deletions; block sharing deleted items (7 regression tests passed).
- [ ] Restrict MCP image fetches to approved sources — waiting for confirmation to limit external image links to the owner's library.

## App assistant

- [ ] Add an AI Gateway assistant that answers questions about the existing app.
- [ ] Use one conversation with private account-saved messages across devices.
- [ ] Verify streaming, history restoration, sign-in protection and narrow-screen layout.

## Client pitches and free fallback options

- [ ] Pitch email from selected mockup and investment, with editable draft and PDF sharing/download.
- [ ] Credit-free walk-through video of the exact selected mockup.
- [ ] Verify and connect compatible official Hugging Face Spaces with explicit upload consent, complete image preservation and bounded failure handling.

## Use the user's own AI keys

- [ ] Store the provided keys as server secrets; route renders to Google Gemini and fal.ai (wall + artwork capable) when built-in credits run out; explain in the key box which key types work and where they're stored. Also try Hugging Face as an image service; explain Cloudinary only stores pictures.

## One artwork on several walls

- [x] "Multi-wall" mode: one artwork on 1–3 wall photos, one mockup per wall, each wall measured separately; per-panel failure isolation; clear messages for missing wall/artwork, bad or oversized images and used-up credits (75 tests). Browser-checked up to the render service; a finished real render is pending because AI credits are used up.

## Graffiti reference integration

- [x] Integrate supplied graffiti taxonomy into existing source analysis, mural prompts and combined composition planning; verified style preservation, uncertain lettering and background choices with 12 regression tests (56 total passing). Real-render check with an actual graffiti photo still pending.

## Outline export

- [x] Add explicit Canvas Canny threshold control and transparent vector SVG export; verified SVG/PNG browser downloads, transparent backgrounds and 3× vector rendering with a full-scene fixture; all 44 tests pass.
- [x] Convert the selected mockup into a full-scene black-and-white outline with detail and line-weight controls, preview, download, and library save.
- [x] Verify contour processing and the selected-mockup export flow (41 tests passing; fixture-based browser checks for comparison, adjustments, download, library save, and mobile layout).

## Phase 1 — safe to leave published

- [x] Meter the server AI key: signed-in only + 30 renders / rolling 24h quota (`generation_usage` table, `gen-guard.server.ts`)
- [x] Quote / cost calculator (sq m × rate, prep, travel) feeding the PDF proposal
- [x] Per-route SEO metadata (`/`, `/auth`, `/view`)
- [x] Input hardening: cap uploaded image size before it hits the server function
- [x] Friendly error surfaces for gateway 402/403/429

## Phase 2 — polish

- [ ] Mobile responsiveness pass on the triptych, control dock and dialogs
- [x] Persist generated mockups to the library (bookmark button on each mockup; Library panel shows a Mockups row with full-size preview and download)
- [ ] Loading/skeleton states + generation progress per panel

## Phase 3 — hardening

- [ ] Smoke tests for generation, share links and PDF export
- [ ] Technical debt: split `mural.functions.ts` into thin server fn + prompt module
