# DateMate

DateMate is an Expo Router dating app built with JavaScript and Supabase. Authentication, profiles, discovery, likes, matches, conversations, notifications, reports, and private image storage use Supabase directly. Supabase manages the app's PostgreSQL database; no separate PostgreSQL server or API backend is required.

## Run the app

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` from the Supabase project's API settings.
3. Start Expo with `npx expo start`.

The anon/publishable key is intended for client apps. Never put a Supabase `service_role` key in `.env`, app config, or the mobile bundle. The app reports an actionable configuration error until both variables are set.

## Configure Supabase

1. Create a Supabase project and install the [Supabase CLI](https://supabase.com/docs/guides/cli).
2. From the repository root, run `supabase login`, `supabase link --project-ref <project-ref>`, then `supabase db push`. This applies all SQL migrations under `supabase/migrations/`, including the schema, database functions, row-level security, private storage buckets, storage policies, and Realtime publication.
3. In Supabase Auth settings, configure the site URL and redirect allowlist for `datemate://auth/callback` and `datemate://reset-password`. For Expo Go or a development server, also allow the redirect URL printed by the running app.
4. Configure email/password authentication and any OAuth providers you enable in Supabase. For DateMate's direct signup flow, turn off **Confirm email** at **Authentication > Providers > Email**. Email/password authentication stays enabled; new accounts then receive a session and continue to profile setup. Provider credentials and callback URLs belong in the Supabase dashboard, not the client.
5. To authorize the first administrator, create that member's account, then run this in the Supabase SQL Editor using the account's Auth user UUID:

   ```sql
   insert into public.user_roles (user_id, role)
   values ('<auth-user-uuid>', 'admin')
   on conflict (user_id, role) do nothing;
   ```

If email confirmation stays enabled, Supabase does not create a session until the user confirms their email, so SMTP delivery must be working before signup can continue to hobbies and profile setup.

Admin operations are also enforced by database functions and RLS; hiding the admin link in the app is not the security boundary. Do not assign roles to untrusted users.

Profile and chat images are private. The migration limits uploads to JPEG, PNG, or WebP images no larger than 5 MiB and restricts reads to the profile owner/eligible members or conversation participants. The profile birthday is only available to its owner; discovery and profile RPCs return calculated age instead.

Swipes are recorded in `public.swipes` with one current decision per user/profile pair. A database trigger mirrors them into the app's `profile_decisions` and `likes` tables and creates a normalized `matches` row plus its conversation only for mutual likes. Messages are bound to `match_id`; the private `chat-photos` bucket stores objects under `{match_id}/{sender_id}/` and validates active match membership for signed reads and uploads. Profile photo objects remain private: `profiles.photos` stores storage paths and the app requests signed URLs rather than exposing public bucket URLs.

## Validation

Run `npm run lint` and `npx tsc --noEmit` from the repository root. Live authentication, Realtime, storage, and RLS behavior require a configured Supabase project.
