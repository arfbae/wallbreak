import type { ProviderId } from "./generation-router";

/** Conservative limits for the existing adapters, not a promise of free quotas. */
export const MURAL_PROVIDER_CAPABILITIES: Record<
  ProviderId,
  {
    maxReferences: number;
    editsImages: boolean;
    community: boolean;
  }
> = {
  lovable: { maxReferences: 4, editsImages: true, community: false },
  google: { maxReferences: 4, editsImages: true, community: false },
  openai: { maxReferences: 4, editsImages: true, community: false },
  fal: { maxReferences: 4, editsImages: true, community: false },
  huggingface: { maxReferences: 3, editsImages: true, community: false },
  hfspace: { maxReferences: 3, editsImages: true, community: true },
};

export function supportsMuralReferences(
  provider: ProviderId,
  artworkCount: number,
  hasWall: boolean,
): boolean {
  const capability = MURAL_PROVIDER_CAPABILITIES[provider];
  return Boolean(
    capability?.editsImages &&
    artworkCount >= 1 &&
    artworkCount + Number(hasWall) <= capability.maxReferences,
  );
}
