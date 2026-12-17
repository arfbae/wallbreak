import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assistantMessageSchema } from "./assistant";

export const loadAssistantHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("assistant_messages")
      .select("ui_message")
      .eq("user_id", context.userId)
      .order("created_at")
      .order("id");
    if (error) throw new Error("Your saved chat could not be loaded. Please try again.");
    return (data ?? []).map((row) => assistantMessageSchema.parse(row.ui_message));
  });
