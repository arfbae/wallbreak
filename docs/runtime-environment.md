# Runtime environment setup

This repository is already configured for the existing Supabase project
`dinqvrpqqnuzpbxdkmte` in `supabase/config.toml`. Do not create or substitute
a second project to make the app boot.

## Supabase variables

Copy `.env.example` to the environment configuration used by the deployment
platform, then set values from the existing Supabase project's API settings:

- `SUPABASE_URL`: the project URL.
- `VITE_SUPABASE_URL`: same URL, exposed to the browser build.
- `SUPABASE_PUBLISHABLE_KEY`: publishable key used by server-side auth claim
  verification.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: same publishable key for the browser client.
- `SUPABASE_SERVICE_ROLE_KEY`: server-only service-role secret used by
  `src/integrations/supabase/client.server.ts` for privileged quota accounting.
  Never use a `VITE_` prefix for this value and never commit it.

The app's server quota path reads/writes `public.generation_usage`; it fails
closed when its privileged Supabase client cannot connect. Keep that behaviour:
do not bypass quota checks when the database is unavailable.

## Image provider variables

Optional server-side provider credentials already recognized by the app:

- `LOVABLE_API_KEY`
- `GOOGLE_API_KEY`
- `FAL_KEY`
- `HF_TOKEN`

A variable being present does not prove that its key is valid, that the selected
model supports multi-image editing, or that the account has image-generation
allowance. Verify each provider through its own account dashboard before
enabling it. Never commit credentials or paste them into GitHub source files.

## Connection verification

After the existing Supabase project grants access to the deployment/service
account and the variables above are configured:

1. Confirm the project reference remains `dinqvrpqqnuzpbxdkmte`.
2. Confirm `public.generation_usage` exists and matches
   `src/integrations/supabase/types.ts`.
3. Run a read-only query against `generation_usage` and verify server-side
   quota reads/inserts using an authenticated test account.
4. Check Supabase security advisors/RLS for the existing tables before changing
   schema or policies.
5. Run the repository tests and build after any backend change.

## Current limitation

Repository configuration alone cannot grant Supabase project membership or
create deployment secrets. The connected Supabase account must be authorized
on the existing project, and runtime secrets must be configured in the hosting
environment. Do not create a replacement database or store service-role keys in
the repository to work around missing access.
