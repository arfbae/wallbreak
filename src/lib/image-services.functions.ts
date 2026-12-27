import { createServerFn } from "@tanstack/react-start";
import { requireOwner } from "./owner-middleware";
import { savedImageServiceStatus } from "./image-service-status";

/** Only availability flags leave the server, never credentials or key fragments. */
export const getSavedImageServices = createServerFn({ method: "GET" })
  .middleware([requireOwner])
  .handler(async () => {
    return savedImageServiceStatus(process.env);
  });


import { supportsMuralReferences } from "./mural-provider-capabilities";
import type { ProviderId } from "./generation-router";

/**
 * Preflight reports configuration and app-side eligibility only. Providers do
 * not expose a reliable, non-billable universal balance check, so this never
 * claims that credits or quota are available.
 */
export const checkImageProviderReadiness = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .inputValidator((input: {
    selectedProvider: ProviderId;
    browserProviders: ProviderId[];
    serverFallback: boolean;
    hfSpaces: boolean;
    artworkCount: number;
    wallCount: number;
  }) => input)
  .handler(async ({ data }) => {
    const provider = data.selectedProvider;
    const browserConfigured = data.browserProviders.includes(provider);
    const envName: Record<Exclude<ProviderId, "hfspace">, string> = {
      lovable: "LOVABLE_API_KEY",
      google: "GOOGLE_API_KEY",
      fal: "FAL_KEY",
      huggingface: "HF_TOKEN",
    };
    const accountConfigured =
      provider === "hfspace" ? data.hfSpaces : Boolean(process.env[envName[provider]]);
    const accountEnabled = data.serverFallback;
    const sourceAvailable =
      provider === "hfspace"
        ? data.hfSpaces
        : browserConfigured || (accountEnabled && accountConfigured);
    const refsCompatible = supportsMuralReferences(
      provider,
      data.artworkCount,
      data.wallCount > 0,
    );
    let sharedQuota: "not_applicable" | "available" | "exhausted" | "sign_in_required" =
      "not_applicable";

    if (
      provider !== "hfspace" &&
      !browserConfigured &&
      accountEnabled &&
      accountConfigured
    ) {
      const { resolveCaller, checkServerKeyQuota } = await import("./gen-guard.server");
      const { userId } = await resolveCaller();
      if (!userId) {
        sharedQuota = "sign_in_required";
      } else {
        const quota = await checkServerKeyQuota(userId);
        sharedQuota = quota.allowed ? "available" : "exhausted";
      }
    }

    const ready =
      sourceAvailable &&
      refsCompatible &&
      sharedQuota !== "exhausted" &&
      sharedQuota !== "sign_in_required";
    return {
      provider,
      configured: sourceAvailable,
      source: browserConfigured ? "personal_key" : accountConfigured ? "account_service" : "none",
      refsCompatible,
      sharedQuota,
      readyToAttempt: ready,
      status: !refsCompatible
        ? "incompatible"
        : !sourceAvailable
          ? "not_configured"
          : sharedQuota === "exhausted"
            ? "shared_quota_exhausted"
            : sharedQuota === "sign_in_required"
              ? "sign_in_required"
              : "ready_to_attempt",
      message: !refsCompatible
        ? "This provider cannot accept this artwork and wall combination."
        : !sourceAvailable
          ? "No key or enabled account service is configured for this provider."
          : sharedQuota === "exhausted"
            ? "The shared account's app quota is exhausted. Use your own provider key or try later."
            : sharedQuota === "sign_in_required"
              ? "Sign in to use the shared account service."
              : "Configured and compatible. Provider credits, external quota and live model availability are not verified.",
    };
  });
