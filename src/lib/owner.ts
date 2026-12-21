/**
 * This studio is private to one person. Only this account may use
 * owner-only entry points such as the external-assistant mockup tool.
 */
export const OWNER_USER_ID = "5f53ea76-a395-43d4-b63f-8a044132ff61";

export function isOwner(userId: string | null | undefined): boolean {
  return typeof userId === "string" && userId === OWNER_USER_ID;
}

export function assertOwner(userId: string | null | undefined): void {
  if (!isOwner(userId)) throw new Error("This studio is private to its owner.");
}
