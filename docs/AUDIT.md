# ITConnect — Phase 0 Repository & Security Audit

> **Audit Date:** 2026-11-29  
> **Scope:** `apps/web` (React + TS), `apps/mobile` (Flutter / Dart), `supabase/` (Migrations, RLS, Storage, Edge Functions), Infra & CI.

---

## 1. What Exists Today

### Web (`apps/web`)
- **Auth & Invitations:** Login, Register, Forgot/Reset Password, Email Verification, `/invite/:token` (`AcceptInvitationPage`), `/accept-invite` (`AcceptInvitePage`).
- **Multi-Tenant Management:** Org & Workspace switcher + creation modals, Organization Settings (general, branding, settings, members, invites), Workspace Settings, Departments management, Admin Center (`/admin` with Overview, Members, Workspaces, Billing comparison, Audit Log).
- **Messaging:** Channels (`channel-view.tsx`), 1:1 & Group DMs (`dm-view.tsx`, `new-dm-modal.tsx`), Custom Groups (`group-view.tsx`, `create-group-modal.tsx`), Thread Drawer (`thread-drawer.tsx`), File Attachments (`attachment.service.ts`, `message-attachments` bucket), Emoji Picker, Typing Indicators (`use-typing-indicator.ts`), Presence Heartbeat (`use-presence.ts`).
- **Meetings:** `meetings-page.tsx` & `meeting-room-modal.tsx` invoking `create-meeting-room` Edge Function.
- **Navigation & UX:** Global Search (`Ctrl+K`), Notifications Popover, Dashboard with Quick Actions & Recent Activity.

### Mobile (`apps/mobile`)
- **Auth:** `login_screen.dart`, `register_screen.dart`, `forgot_password_screen.dart`, `auth_state_provider.dart`, `auth_text_field.dart`, `social_auth_button.dart`.
- **Core Screens:** `main_shell.dart` (5-tab bottom nav: Home, Channels, Messages, Calls, Settings), `home_screen.dart` (org/workspace picker), `channels_list_screen.dart`, `channel_screen.dart` (realtime stream, file upload, long-press reactions, members sheet), `conversations_list_screen.dart`, `message_screen.dart` (realtime stream, reactions), `calls_screen.dart` (meetings list, instant/join), `settings_screen.dart`, `profile_screen.dart`.
- **Repositories & Providers:** `message_repository.dart`, `channel_repository.dart`, `presence_repository.dart`, `notification_repository.dart`, Riverpod providers.

### Backend (`supabase/`)
- **Migrations:** `001_initial_schema.sql` (27 tables), `002_rls_policies.sql`, `003_functions_triggers.sql`, `004_storage.sql`, `005_seed_plans.sql`.
- **Edge Functions:** `accept-invitation`, `create-meeting-room`, `send-invitation`.
- **Deployment:** Live web at `https://itconnect-web.onrender.com` (Render Static Site, auto-deploy from `main`), Supabase project `luneqznvgoilkadpkjki`.

---

## 2. What Is Broken or Mismatched

1. **`send-invitation` Edge Function URL mismatch:** Line 117 generates `${appUrl}/accept-invitation?token=...`, while `apps/web/src/routes/index.tsx` serves `/invite/:token` and `/accept-invite` (so `/accept-invitation` hits 404).
2. **Phone Auth / Personal Mode absent:** `profiles` has a `phone` column but no `E.164` uniqueness, no `phone_verified_at`, no `username`, no `is_personal`, and all chats (`channels`, `groups`, `direct_conversations`) currently require a non-null `workspace_id`.
3. **Storage Bucket RLS is overly permissive (`004_storage.sql`):** `message-attachments`, `org-logos`, and `meeting-recordings` allow `SELECT`/`INSERT`/`UPDATE`/`DELETE` for any `auth.role() = 'authenticated'` user without tenant/conversation ownership checks.
4. **`profiles_select_all` (`002_rls_policies.sql`):** `USING (true)` exposes all profiles publicly, including unauthenticated callers.
5. **No Automated Tests or CI:** `apps/web` has no test runner/tests, `apps/mobile` has no `test/` suite, and `.github/workflows/` does not exist.
6. **Hardcoded Mobile Constants:** `apps/mobile/lib/core/constants/app_constants.dart` has default Supabase URL/key fallbacks; `.env.example` lacks SMS provider, Push (FCM/APNs/VAPID), and payment gateway vars.

---

## 3. Section C Gap Audit

| # | Gap Description | Status | Notes |
|---|---|---|---|
| **C1** | Thread replies & reply-count badge on mobile | **Missing** | Web has `ThreadDrawer` + `getReplyCounts`; mobile has neither. |
| **C2** | Global search on mobile | **Missing** | Web has `GlobalSearchDialog` (`Ctrl+K`); mobile has no search screen. |
| **C3** | Notifications screen/bell on mobile | **Missing** | `NotificationRepository` exists, but no UI screen or bell badge in `MainShell`/`HomeScreen`. |
| **C4** | Org/workspace switcher, create org/workspace, departments, settings on mobile | **Partial** | `HomeScreen` has org/workspace picker; creating org/workspace, departments, and workspace settings are missing. |
| **C5** | Group chats (create group, huddle, members list) on mobile | **Missing** | No group screens or routes in `app_router.dart`. |
| **C6** | Edit/soft-delete own messages, in-channel search, typing indicator, live presence on mobile | **Missing** | `MessageRepository` has `editMessage`/`deleteMessage`, but UI doesn't expose them; no typing/presence UI. |
| **C7** | Invitation acceptance (`/invite/:token`) & email verify/reset password on mobile | **Missing** | Only login, register, forgot-password exist. |
| **C8** | Create public/private channel from mobile | **Missing** | `ChannelsListScreen` has no create-channel modal/action. |
| **C9** | Mobile admin (members & invite link management) | **Missing** | No admin route/screen on mobile. |
| **C10** | Mobile calls scheduling, in-room controls, participant roster | **Missing** | `CallsScreen` only creates/joins `meetings` rows; no in-room media UI or scheduling. |
| **C11** | Message ticks (delivered/seen) & per-message read tracking | **Missing** | Only `last_read_at` per member exists; no `message_receipts` table or tick UI. |
| **C12** | `@mentions` & mention notifications | **Missing** | No mention parser, `mentions` table, or mention notification trigger. |
| **C13** | Pinned messages, saved/starred messages, forwarding | **Missing** | None implemented on web or mobile. |
| **C14** | Link previews; upload progress, cancel, retry, compression | **Missing** | `attachmentService` does basic upload with no progress/compression/retry. |
| **C15** | Typing indicator & presence cleanup on disconnect/background | **Partial** | Web `usePresenceHeartbeat` sets `offline` on `beforeunload`; mobile `PresenceRepository` is not wired to lifecycle. |
| **C16** | Realtime reconnect handling & duplicate/out-of-order protection | **Partial** | Relies on React Query invalidation; no dedup/sequence ordering on direct stream appends. |
| **C17** | Pagination / infinite scroll & virtualized list on web | **Missing** | Fixed `limit(50)` without "load older" cursor pagination. |
| **C18** | Offline queue with auto-retry & local cache (mobile) | **Missing** | No local persistence/outbox queue. |
| **C19** | In-meeting chat, raise hand, recording option, calendar invites | **Missing** | `MeetingRoomModal` has mic/cam/screen share + participants only. |
| **C20** | Server-side enforcement for meeting end-for-all & permissions | **Partial** | RLS restricts `meetings` update to host/admin, but `create-meeting-room` needs explicit end-meeting validation. |
| **C21** | Real billing/subscription flow (Razorpay/Stripe), plan limits, invoices | **Missing** | `AdminDashboard` billing tab is read-only comparison. |
| **C22** | Audit log covers all sensitive actions & filterable/exportable | **Partial** | `audit_logs` table & viewer exist, but many mutations don't log entries and no CSV export/filters. |
| **C23** | Channel archive, channel-level roles, org data retention | **Partial** | `is_archived` & `channel_role` exist in schema, no UI controls or retention policy. |
| **C24** | Full RLS audit on every table & storage bucket | **Partial** | Core tenant tables have RLS, but `profiles_select_all`, `notifications_insert_auth`, `audit_logs_insert_auth`, and storage buckets need tightening. |
| **C25** | Server-side validation in Edge Functions (file size/type, rate limits, XSS) | **Missing** | Edge Functions lack rate limiting & sanitization; storage relies on bucket config only. |
| **C26** | Consistent error states, loading skeletons, empty states, retry UI | **Partial** | Present in main chat views; inconsistent in settings/modals. |
| **C27** | Accessibility, dark mode, responsive web, i18n (en/hi/mr) | **Partial** | Dark mode & responsive layout exist; no i18n framework yet. |
| **C28** | Automated tests (unit, RLS integration, e2e) | **Missing** | No test suites present. |
| **C29** | CI (lint, typecheck, test, build) & env configs | **Missing** | No `.github/workflows` CI or multi-env configs. |
| **C30** | Observability (Sentry, analytics, health checks) | **Missing** | `VITE_SENTRY_DSN` in `.env.example`, but Sentry SDK is not installed/wired. |

---

## 4. Risk List

1. **Cross-Tenant Storage Exposure (High):** Any authenticated user can currently read/overwrite/delete objects in `message-attachments`, `org-logos`, and `meeting-recordings` if they guess/know a path (`004_storage.sql`).
2. **Public Profile Enumeration (High):** `profiles_select_all` (`USING (true)`) allows anyone (even anon) to read all user profiles.
3. **Notification & Audit Log Spoofing (Medium):** `notifications_insert_auth` and `audit_logs_insert_auth` allow authenticated inserts without checking target user/org membership.
4. **SMS / OTP Abuse & India DLT (Medium):** Phone Auth without rate limiting / captcha / DLT template IDs can cause SMS bill spikes or delivery failures in India.
5. **Invitation Link 404 (Low):** `send-invitation` Edge Function emits `/accept-invitation?token=...` which is not a registered route in `apps/web`.
6. **Personal vs. Org Data Leakage (High if misconfigured):** Adding personal mode requires strict separation (`personal_chats` / `is_personal`) so company admins cannot query personal messages and personal users cannot query org tables.
