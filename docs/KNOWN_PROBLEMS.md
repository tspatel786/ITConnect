# ITConnect: KNOWN PROBLEMS & GAPS AUDIT

> **Audit Type:** Exhaustive Bug & Gap Inventory  
> **Date:** November 29, 2026  
> **Scope:** Web (`apps/web`), Mobile (`apps/mobile`), Database & Functions (`supabase/`)  
> **Severity Definitions:**
> - **P0 (Blocker):** Critical failure blocking core authentication, data integrity, security, or primary chat flow.
> - **P1 (Broken / Missing Core Feature):** High-impact functional defect, missing capability on a supported platform, or broken flow.
> - **P2 (Gap / Parity Difference):** Secondary feature gap between Web and Mobile, missing convenience UI, or manual administrative requirement.
> - **P3 (Polish / Enhancement):** Cosmetic inconsistency, minor UX polish, or non-blocking future enhancement.

---

## Exhaustive Bug and Gap Register

| ID | Severity | File / Line Evidence | What Happens | Suspected Cause / Root Cause |
|---|---|---|---|---|
| **BUG-01** | **P1** | `apps/mobile/lib/features/chat/screens/channel_screen.dart#L120-L160`<br>`apps/web/src/components/chat/thread-drawer.tsx` | Mobile app displays parent reply banner on messages, but does not provide a dedicated slide-over Thread Drawer to view and send multi-level replies. | Thread reply model exists in DB (`messages.parent_id`), but the mobile UI view was built with a flat message list instead of a dedicated thread reply screen. |
| **BUG-02** | **P1** | `apps/mobile/lib/features/chat/screens/personal_chat_screen.dart#L210-L245`<br>`apps/web/src/components/chat/voice-note-recorder.tsx#L1-L140` | Mobile users can receive and listen to voice notes recorded on web, but the microphone button does not yet capture native device audio hardware input to upload voice notes. | `audioplayers` package is integrated for playback, but native microphone hardware recording package (`record` or `flutter_sound`) was not linked into the mobile composer. |
| **BUG-03** | **P1** | `supabase/functions/send-push/index.ts#L18-L35` | Realtime in-app notifications and sound chime fire reliably, but OS-level push notifications to mobile devices when the app is terminated do not dispatch. | Edge Function `send-push` requires a valid production `FCM_SERVER_KEY` / Google Service Account JSON configured in Supabase Edge Functions secrets. |
| **BUG-04** | **P2** | `apps/mobile/lib/features/chat/screens/home_chat_screen.dart#L40-L90`<br>`apps/web/src/components/chat/stories-strip.tsx#L1-L130` | Status / 24-hour stories strip is fully interactive and visible on Web (`user_stories` table), but is missing from the top of the mobile home chat screen. | Story data model and state provider exist in Flutter, but the horizontal circular story list widget has not been embedded into the main mobile app bar. |
| **BUG-05** | **P2** | `apps/mobile/lib/features/profile/screens/profile_screen.dart#L80-L130`<br>`apps/web/src/pages/settings/profile-settings-page.tsx#L130-L158` | Web profile settings allows users to download their complete DPDP JSON personal data export (`itconnect_data_export_<id>.json`), but mobile profile lacks the export trigger button. | Client-side JSON aggregation script was implemented in web React settings; Flutter native file download/share trigger was deferred. |
| **BUG-06** | **P2** | `supabase/migrations/010_super_admin_and_hardening.sql#L80-L115` | Disappearing messages (`expires_at`) are excluded from queries, but physical row deletion requires an external cron trigger to call `cleanup_expired_disappearing_messages()`. | PostgreSQL does not have an active built-in background scheduler enabled by default without `pg_cron` extension or an external scheduled cron HTTP trigger. |
| **BUG-07** | **P2** | `supabase/functions/send-invitation/index.ts#L30-L55` | Organization invitation links are generated and saved to `organization_invitations`, but email delivery fails if `RESEND_API_KEY` is absent. | Requires an active Resend API key and verified sending domain in Supabase project environment variables. |
| **BUG-08** | **P2** | `apps/mobile/lib/features/workspace/screens/workspace_selector_screen.dart#L60-L95` | Users can create new workspaces on mobile, but creating a brand new tenant Organization redirects to the web management portal. | Organization setup flow involves branding uploads and plan validation, which was restricted to Web desktop administration. |
| **BUG-09** | **P2** | `apps/mobile/lib/features/chat/widgets/pinned_messages_modal.dart`<br>`apps/web/src/components/chat/pinned-messages-modal.tsx#L1-L85` | Pinned message indicators display on message bubbles in mobile channels, but there is no dedicated modal to list all pinned messages in the channel. | Pinned messages query is implemented on backend, but the dedicated channel pins viewer dialog is only built in React. |
| **BUG-10** | **P2** | `apps/web/src/pages/settings/departments-page.tsx#L1-L140` | Department creation, editing, and member assignment are functional on Web, but departments are omitted from the mobile workspace navigation. | Mobile focuses primarily on Channels, DMs, and Personal Chats; department directory administration was kept web-only. |
| **BUG-11** | **P2** | `supabase/migrations/001_initial_schema.sql#L310-L330` | Storage usage is tracked per attachment row in `file_size`, but automated enforcement of the 5GB plan limit on uploads is not guarded by a DB trigger. | Quota enforcement is currently evaluated in the frontend admin UI rather than an atomic PostgreSQL `BEFORE INSERT` trigger on `storage.objects`. |
| **BUG-12** | **P3** | `apps/web/src/pages/admin/admin-billing-tab.tsx#L1-L90` | Admin Billing tab displays plan limits and current tier, but upgrading tiers does not open a live payment gateway. | Deliberately aligned with user prompt constraint (*"next do not add razorpay"*); payment gateway integration is currently stubbed. |
| **BUG-13** | **P3** | `supabase/migrations/001_initial_schema.sql#L320-L330` | Meeting recording files bucket `meeting-recordings` exists, but automatic call recording is not connected to a live transcoding engine. | Requires a provisioned LiveKit Egress service instance to stream WebRTC composites into S3/Supabase storage. |
| **BUG-14** | **P3** | `apps/web/src/pages/settings/profile-settings-page.tsx#L90-L125` | User session table only tracks last login and device push tokens; remote emergency session termination by device is not exposed in the user UI. | Supabase Auth handles JWT refresh rotation, but custom session management table (`auth.sessions` revocation) is not surfaced to end-users. |
| **BUG-15** | **P3** | `apps/mobile/lib/features/chat/widgets/message_composer.dart#L70-L115` | Typing `@` in the mobile message composer inputs the symbol, but does not present a floating member autocomplete popup like the Web composer. | Inline mention popover overlay is implemented on Web via React state; mobile requires a `CompositedTransformTarget` layer overlay. |
| **BUG-16** | **P3** | `apps/mobile/lib/features/chat/screens/personal_chat_screen.dart#L180-L210` | Long-pressing a personal chat on mobile offers Delete, but does not show Pin / Mute toggles directly in the context menu. | `personal_chat_members.is_pinned` and `is_muted` are supported by the backend RPC, but the mobile tile context menu is missing the action buttons. |
| **BUG-17** | **P3** | `apps/web/src/components/search/search-modal.tsx#L80-L140` | Global search on Web queries channels, messages, and profiles; mobile has two separate search screens (chat search vs contact search). | Mobile lacks a unified multi-entity global command palette equivalent to Web's `Ctrl+K`. |
| **BUG-18** | **P3** | `supabase/functions/send-otp-sms/index.ts#L45-L80` | Phone OTP defaults to console logging in development mode if neither `MSG91_AUTH_KEY` nor `TWILIO_ACCOUNT_SID` is supplied. | Intentional development fallback; requires live SMS vendor credentials in production for actual carrier delivery. |

---

## Top 15 Priority Issues Summary

1. **BUG-01 (P1):** Mobile missing slide-over Thread Drawer for multi-level discussion replies.
2. **BUG-02 (P1):** Mobile voice note microphone hardware recording not hooked to device mic.
3. **BUG-03 (P1):** Mobile OS-level background Push Notifications await `FCM_SERVER_KEY` secret provisioning.
4. **BUG-04 (P2):** Mobile home screen missing horizontal Stories / Status strip.
5. **BUG-05 (P2):** Mobile profile missing DPDP JSON personal data export action.
6. **BUG-06 (P2):** Disappearing messages auto-purge relies on manual RPC or external cron scheduler.
7. **BUG-07 (P2):** Organization invitation emails require production `RESEND_API_KEY`.
8. **BUG-08 (P2):** Organization creation on mobile redirects to web instead of in-app form.
9. **BUG-09 (P2):** Mobile channel pins list modal missing (only icon badge shown).
10. **BUG-10 (P2):** Departments management interface is web-only.
11. **BUG-11 (P2):** Storage quota 5GB limit not enforced via atomic PostgreSQL storage trigger.
12. **BUG-12 (P3):** Payment gateway integration omitted per user instruction ("do not add razorpay").
13. **BUG-13 (P3):** Meeting recordings bucket active, but LiveKit Egress transcoder not provisioned.
14. **BUG-14 (P3):** Profile settings lacks active session device list with selective remote logout.
15. **BUG-15 (P3):** Mobile message composer lacks floating `@` member autocomplete popover.
