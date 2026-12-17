CREATE TABLE public.assistant_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 message_id text NOT NULL,
 ui_message jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id, message_id)
);
GRANT SELECT, INSERT ON public.assistant_messages TO authenticated;
GRANT ALL ON public.assistant_messages TO service_role;
ALTER TABLE public.assistant_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own assistant messages" ON public.assistant_messages FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Save own assistant messages" ON public.assistant_messages FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE INDEX assistant_messages_owner_order ON public.assistant_messages(user_id, created_at, id);