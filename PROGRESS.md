# Project Progress

_Last updated: 22 December 2026_

## Current status

The code and CI stabilisation milestone is complete on `main`. The next milestone is live, end-to-end validation of the AI mural mockup flow using a real artwork upload and a separate photograph of the target wall.

## Completed and merged

- **PR #4 — Gemini image-response extraction:** merged. The image extraction path now checks all Gemini candidates and supports both `inlineData` and `inline_data` response shapes. A regression test covers an image appearing after an earlier text-only candidate.
- **PR #5 — Require a real wall photo:** its changes were incorporated into PR #6; PR #5 was closed as superseded. Separate, combined, and multi-wall render requests require a wall photo, with UI and server-side preflight validation.
- **PR #6 — Safer artwork and wall analysis:** merged into `main`. Geometry validation rejects out-of-range/non-finite coordinates, low-confidence wall measurements, concave wall quads, and malformed/out-of-frame occluders. Artwork cropping is applied only when crop coordinates are valid and confidence is sufficient.
- **Regression coverage:** tests were added for wall geometry, artwork crop confidence/validation, and wall-photo requirements.
- **CI:** the final PR #6 workflow run (#91) passed dependency installation, lint, and the mural prompt/medium regression tests.
- **Main branch:** PR #6 was squash-merged. The recorded merge commit is `02d0ca749dde3bf4030ac61839811929d71efb9e`.

## Not yet verified

- The latest `main` revision has **not been confirmed as redeployed** to the Lovable app. Do not assume the live site contains this commit until the deployment is checked.
- No successful end-to-end provider-generated mural mockup has been visually accepted yet.
- The previously reported provider failures indicate credential, quota, or provider-access problems (including exhausted credits / unavailable allowance). The code changes do not themselves supply valid provider credentials or billing allowance.
- The assistant has not made paid image-generation calls.
- There is no confirmed Claude Vision backend in the current implementation.

## Next validation milestone

After redeploying the latest `main` commit, run a controlled test with:
1. An existing graffiti/artwork image.
2. A separate photograph of the actual target wall.
3. Separate, combined, and multi-wall modes.
4. A negative test confirming a render is blocked when the wall photo is missing.

For a successful result, confirm that the uploaded artwork's identity, lettering, and proportions are retained, and that placement follows the wall perspective and boundaries with believable surface texture, lighting, and occlusion. A local geometric warp alone does not count as successful AI compositing. Confirm that provider failures are reported clearly and are never presented as successful renders.

## Repository housekeeping

- `main` is the source of truth for the merged work.
- PR #3 (`chore/supabase-provider-setup`) remains open; retain its branch while that PR is open.
- PR #5 is closed as superseded by PR #6.
- Obsolete temporary branches have not been deleted; verify their PR dependencies before any cleanup.

## Definition of the next milestone being complete

The milestone is complete only when the deployed app is confirmed to use the latest `main` code, a real artwork-plus-wall-photo request produces a usable AI-composited result, the three render modes and missing-wall-photo guard behave correctly, and the result passes the visual acceptance checks above.
