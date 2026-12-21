import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { assertOwner } from "@/lib/owner";

export const Route = createFileRoute("/_owner")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    assertOwner(data.user.id);
  },
  component: Outlet,
  errorComponent: () => (
    <main className="grid min-h-screen place-items-center bg-background p-6 text-foreground">
      <section className="max-w-sm space-y-4 text-center">
        <h1 className="text-xl font-semibold">Private studio</h1>
        <p>This studio is accessible only to its owner.</p>
        <button
          className="rounded-md bg-primary px-4 py-2 text-primary-foreground"
          onClick={async () => {
            await supabase.auth.signOut();
            window.location.assign("/auth");
          }}
        >
          Sign in with another account
        </button>
      </section>
    </main>
  ),
});
