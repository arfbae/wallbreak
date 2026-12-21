import { isOwner } from "./owner";
import { createClient } from "@supabase/supabase-js";
import { createUIMessageStream, createUIMessageStreamResponse } from "ai";
import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import type { Database } from "@/integrations/supabase/types";
import {
  ASSISTANT_INSTRUCTIONS,
  assistantErrorMessage,
  assistantMessageSchema,
  assistantRequestSchema,
} from "./assistant";

export async function handleAssistantChat(request: Request): Promise<Response> {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!token) return new Response("Sign in to use the assistant.", { status: 401 });
  if (!url || !key)
    return new Response("The assistant is not available right now.", { status: 503 });
  const client = createClient<Database>(url, key, {
    global: { headers: { apikey: key, Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: claims, error: authError } = await client.auth.getClaims(token);
  const userId = claims?.claims?.sub;
  if (authError || typeof userId !== "string")
    return new Response("Sign in again to use the assistant.", { status: 401 });
  if (!isOwner(userId))
    return new Response("This studio is private to its owner.", { status: 403 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response("Send a valid question.", { status: 400 });
  }
  const parsed = assistantRequestSchema.safeParse(body);
  if (!parsed.success)
    return new Response("Your question could not be read. Please shorten it and try again.", {
      status: 400,
    });
  const latest = parsed.data.messages.at(-1);
  if (!latest) return new Response("Send a question.", { status: 400 });

  const { error: saveError } = await client.from("assistant_messages").upsert(
    {
      user_id: userId,
      message_id: latest.id,
      ui_message: latest,
    },
    { onConflict: "user_id,message_id", ignoreDuplicates: true },
  );
  if (saveError)
    return new Response("Your question could not be saved. Please try again.", { status: 500 });
  const { data: rows, error: readError } = await client
    .from("assistant_messages")
    .select("ui_message")
    .eq("user_id", userId)
    .order("created_at")
    .order("id");
  if (readError)
    return new Response("Your saved conversation could not be read. Please try again.", {
      status: 500,
    });
  const history = (rows ?? []).map((row) => assistantMessageSchema.parse(row.ui_message));

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const messageId = crypto.randomUUID();
      const textId = crypto.randomUUID();
      writer.write({ type: "start", messageId });
      writer.write({ type: "text-start", id: textId });
      let text = "";
      let completed = false;
      const result = await streamResponse(
        {
          model: "openai/gpt-6-astra",
          instructions: ASSISTANT_INSTRUCTIONS,
          input: history.map((message) => ({
            role: message.role,
            content: message.parts.map((part) => part.text).join("\n"),
          })),
          reasoning: { effort: "low" },
        },
        { signal: request.signal },
      );
      for await (const event of result) {
        if (event.type === "response.output_text.delta") {
          text += event.delta;
          writer.write({ type: "text-delta", id: textId, delta: event.delta });
        } else if (event.type === "response.refusal.delta") {
          text += event.delta;
          writer.write({ type: "text-delta", id: textId, delta: event.delta });
        } else if (event.type === "response.completed") {
          completed = true;
        }
      }
      if (!completed || !text.trim())
        throw new Error("The assistant did not finish its answer. Your question is saved.");
      const message = {
        id: messageId,
        role: "assistant" as const,
        parts: [{ type: "text" as const, text }],
      };
      const { error } = await client
        .from("assistant_messages")
        .insert({ user_id: userId, message_id: messageId, ui_message: message });
      if (error)
        throw new Error("The answer could not be saved. Copy it before closing the assistant.");
      writer.write({ type: "text-end", id: textId });
      writer.write({ type: "finish", finishReason: "stop" });
    },
    onError: (error) => {
      if (error instanceof GatewayError) {
        console.error("[assistant]", { code: error.code, ids: error.ids, outcome: error.outcome });
        return assistantErrorMessage(error.code);
      }
      return error instanceof Error &&
        /^The (assistant did not|answer could not)/.test(error.message)
        ? error.message
        : assistantErrorMessage("unknown");
    },
  });
  return createUIMessageStreamResponse({ stream, headers: { "Cache-Control": "no-store" } });
}
