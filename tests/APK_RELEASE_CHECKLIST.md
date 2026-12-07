# APK release testing checklist

Run automated checks from the app directory before building:

- [ ] `node --test tests/*.test.mjs` passes.
- [ ] `npm run lint` passes.
- [ ] `npx tsc --noEmit` passes.
- [ ] `npx expo-doctor` reports no release-blocking configuration or dependency issues.
- [ ] Apply `supabase/migrations/20261206230000_exclude_matched_users_from_incoming_likes.sql` to the production Supabase project before verifying Likes counts.
- [ ] Build and install a release-candidate APK on a clean Android device; confirm first launch, relaunch, and sign-in work without a crash.

## Account and profile

- [ ] Create an account, verify the email/sign-in flow, and complete onboarding with valid adult birthday, photos, and required fields.
- [ ] At each onboarding step, tap **Skip** and verify it advances exactly one step; verify step 4 skip completes only when required fields are valid.
- [ ] On onboarding and Edit Profile, choose exactly 3 “A few things you love” and 3 hobbies; verify a fourth of either category is rejected, removals work, and saving preserves both selections.
- [ ] Edit profile photos, interests, hobbies, bio, and prompt from the single **Edit Profile** entry point; save, reopen, and confirm persisted values and photo order.
- [ ] Deny photo permissions, cancel the picker, use an unsupported/large image, and simulate a network failure; verify clear errors and that the app remains usable.

## Discovery, likes, and matches

- [ ] Verify the home actions: return undoes the last decision when allowed, **X** passes, and the heart likes; verify disabled/loading states prevent duplicate decisions.
- [ ] Like a profile and verify the incoming-like state; like back once, confirm the profile stays in Received while its Like back action disappears, then reload/reopen and confirm it remains hidden.
- [ ] Like back on an already-liked profile and confirm no duplicate-action error or crash.
- [ ] Open a match with no messages and verify **Say hi** opens the conversation once; return to Likes and verify the action stays hidden.
- [ ] Send a message, reopen Likes, and confirm **Say hi** is absent for conversations with messages; verify the match remains accessible from Messages.
- [ ] Verify empty, loading, offline, retry, and Supabase error states for Discover and Likes.

## Chat, presence, and safety

- [ ] Send and receive plain text, date ideas, and date responses; verify ordering, timestamps, read status, typing indicator, and recovery after temporary network loss.
- [ ] Confirm the chat composer has no image attachment action; verify old image messages, if present, still render or fail gracefully.
- [ ] With two accounts, verify the presence dot is green while the other account is in chat and red after it leaves; verify reconnect and app-background/foreground transitions.
- [ ] Verify report profile, report message, block, and unmatch actions, including confirmation/error handling and updated conversation access.
- [ ] Test long messages, keyboard open/close, rapid taps, invalid/stale conversation links, and a conversation ended while chat is open; verify no crash and useful recovery UI.

## Release readiness

- [ ] Test signup, login, logout, password reset, session restore, deep links, and navigation on a physical Android device.
- [ ] Test slow/no internet, expired sessions, empty data, denied permissions, and backend failures across core screens; verify errors are visible and retry does not require force-stopping the app.
- [ ] Check small and large screens, Android back navigation, safe areas, photo loading, accessibility labels, and that sensitive values are not exposed in logs.
- [ ] Verify app version/build number, production Supabase configuration and migrations, Android package ID, signing credentials, and release build output before distribution.
