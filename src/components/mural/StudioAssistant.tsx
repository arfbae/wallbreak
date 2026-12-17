import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { MessageCircle, RotateCcw, Copy, Check } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { loadAssistantHistory } from "@/lib/assistant.functions";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputSubmit,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";

export function StudioAssistant() {
  const [open, setOpen] = useState(false);
  const { user, loading } = useAuth();
  const load = useServerFn(loadAssistantHistory);
  const history = useQuery({
    queryKey: ["assistant-history", user?.id],
    queryFn: () => load(),
    enabled: open && Boolean(user),
    staleTime: 0,
  });
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <MessageCircle />
        Assistant
      </Button>
      <SheetContent
        className="flex w-full flex-col gap-0 p-0 sm:max-w-lg"
        aria-describedby="assistant-description"
      >
        <header className="flex shrink-0 items-center gap-3 border-b px-5 py-5 pr-12">
          <img src="/favicon.svg" alt="" className="size-9 rounded-md" />
          <div>
            <SheetTitle>Studio Assistant</SheetTitle>
            <SheetDescription id="assistant-description">
              {user ? "Your private, account-saved conversation" : "Mural Mockup Studio"}
            </SheetDescription>
          </div>
        </header>
        {loading || (user && history.isPending) ? (
          <div className="p-6 text-muted-foreground">
            <Shimmer>Loading your chat…</Shimmer>
          </div>
        ) : !user ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
            <p className="text-muted-foreground">
              Sign in to ask a question and keep your chat on your account.
            </p>
            <Button asChild>
              <Link to="/auth">Sign in</Link>
            </Button>
          </div>
        ) : history.isError ? (
          <div className="p-6">
            <p role="alert" className="mb-4 text-destructive">
              Your saved chat could not be loaded.
            </p>
            <Button variant="outline" onClick={() => void history.refetch()}>
              <RotateCcw />
              Try again
            </Button>
          </div>
        ) : (
          <AssistantChat key={user.id} userId={user.id} initialMessages={history.data ?? []} />
        )}
      </SheetContent>
    </Sheet>
  );
}

function AssistantChat({
  userId,
  initialMessages,
}: {
  userId: string;
  initialMessages: UIMessage[];
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/assistant",
        headers: async () => {
          const { data } = await supabase.auth.getSession();
          const headers = new Headers();
          if (data.session) headers.set("Authorization", `Bearer ${data.session.access_token}`);
          return headers;
        },
      }),
    [],
  );
  const { messages, sendMessage, status, error, stop, regenerate, clearError } = useChat({
    id: `studio-assistant-${userId}`,
    messages: initialMessages,
    transport,
  });
  const busy = status === "submitted" || status === "streaming";
  useEffect(() => {
    const active = document.activeElement;
    if (
      !active ||
      active === document.body ||
      active === input.current ||
      (active.closest('[role="dialog"]') &&
        !(active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement))
    )
      input.current?.focus();
  }, [status]);
  const ask = (text: string) => {
    if (!text.trim() || busy) return;
    clearError();
    void sendMessage({ text: text.trim() });
    setDraft("");
    input.current?.focus();
  };
  return (
    <>
      <Conversation className="min-h-0 flex-1">
        <ConversationContent className="gap-6 p-5">
          {messages.length === 0 && (
            <div className="space-y-5 py-6">
              <h2 className="text-xl font-medium">What would you like to know?</h2>
              <div className="flex flex-col items-start gap-2">
                {[
                  "How do I put one artwork on several walls?",
                  "Why do my mockups say credits are used up?",
                  "How do I export an outline or proposal?",
                ].map((question) => (
                  <Button
                    key={question}
                    variant="outline"
                    className="h-auto max-w-full whitespace-normal text-left"
                    onClick={() => ask(question)}
                  >
                    {question}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {messages.map((message) => (
            <Message key={message.id} from={message.role}>
              <MessageContent
                className={
                  message.role === "user"
                    ? "group-[.is-user]:bg-primary group-[.is-user]:text-primary-foreground"
                    : "w-full"
                }
              >
                {message.parts.map((part, index) =>
                  part.type === "text" ? (
                    <MessageResponse key={index}>{part.text}</MessageResponse>
                  ) : null,
                )}
              </MessageContent>
              {message.role === "assistant" &&
                message.parts.some((p) => p.type === "text" && p.text) &&
                !busy && (
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Copy answer"
                    aria-label="Copy answer"
                    className="size-7 text-muted-foreground"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          message.parts
                            .filter((p) => p.type === "text")
                            .map((p) => p.text)
                            .join("\n"),
                        );
                        setCopied(message.id);
                      } catch {
                        setCopied(null);
                      }
                    }}
                  >
                    {copied === message.id ? <Check /> : <Copy />}
                  </Button>
                )}
            </Message>
          ))}
          {status === "submitted" && (
            <div role="status">
              <Shimmer>Thinking…</Shimmer>
            </div>
          )}
          {error && (
            <div role="alert" className="space-y-3 text-sm">
              <p className="text-destructive">
                {error.message || "The assistant could not answer. Your question is saved."}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  clearError();
                  void regenerate();
                }}
              >
                <RotateCcw />
                Try again
              </Button>
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>
      <div className="shrink-0 border-t p-4">
        <PromptInput onSubmit={({ text }) => ask(text)}>
          <PromptInputTextarea
            ref={input}
            autoFocus
            aria-label="Ask about the app"
            placeholder="Ask about your mural studio…"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={16000}
            className="min-h-16 max-h-32"
          />
          <PromptInputFooter className="justify-between">
            <span className="text-xs text-muted-foreground">Uses workspace AI credits</span>
            <PromptInputSubmit status={status} onStop={stop} disabled={!busy && !draft.trim()} />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </>
  );
}
