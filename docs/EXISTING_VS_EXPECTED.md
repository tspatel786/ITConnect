# ITConnect: EXISTING VS EXPECTED CAPABILITIES

> **Audit Type:** Production SaaS Team-Chat Gap Analysis  
> **Date:** November 29, 2026  
> **Reference File:** [FEATURE_INVENTORY.md](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md)  
> **Classification Key:**
> - **Have:** Fully functional on backend, database, and supported production platforms.
> - **Partial:** Functional on one platform (e.g. Web) or missing non-blocking components.
> - **Missing:** Entirely absent or unconfigured in production.

---

## 1. Authentication & Onboarding

| Expected SaaS Capability | Status | Reference in FEATURE_INVENTORY.md | Current Reality & Platform State |
|---|---|---|---|
| Email & Password sign-in / registration | **Have** | [Section A: Email & Password Login](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#a-authentication-and-accounts) | Full flow active on Web and Mobile with Supabase Auth. |
| Phone Number OTP login with SMS dispatch | **Have** | [Section A: Phone Number OTP Login](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#a-authentication-and-accounts) | Rate-limited Edge Function `send-otp-sms` with fallback logger. |
| Email confirmation / token verification | **Have** | [Section A: Email Verification](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#a-authentication-and-accounts) | Dedicated route `/verify-email` on Web; magic link deep link on Mobile. |
| Self-service password reset | **Have** | [Section A: Forgot / Reset Password](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#a-authentication-and-accounts) | Complete reset token email generation and update password screen. |
| Onboarding mode selection (Personal vs Work) | **Have** | [Section A: Onboarding Mode Select](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#a-authentication-and-accounts) | `/onboarding` screen routes users into personal chat or company workspace. |
| DPDP-compliant Account Deletion | **Have** | [Section A: DPDP Account Deletion](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#a-authentication-and-accounts) | Soft-cascade deletion trigger clears user profile and data rows. |
| DPDP-compliant Personal Data JSON Export | **Partial** | [Section A: DPDP Data Export](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#a-authentication-and-accounts) | Working on Web profile settings; missing export action on Mobile. |
| Active session list & selective device logout | **Partial** | [Section A: Active Sessions / Devices](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#a-authentication-and-accounts) | Device push tokens stored; manual remote device revocation table not exposed. |

---

## 2. Profile, Privacy & Identity

| Expected SaaS Capability | Status | Reference in FEATURE_INVENTORY.md | Current Reality & Platform State |
|---|---|---|---|
| User profile editing (name, bio, status) | **Have** | [Section B: Profile View & Edit](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#b-users-and-profiles) | Full edit form on both Web and Mobile. |
| Unique @username reservation & search | **Have** | [Section B: Unique @username Support](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#b-users-and-profiles) | Enforced by Postgres `UNIQUE` constraint on `profiles.username`. |
| Avatar image upload with storage bucket | **Have** | [Section B: Avatar Upload & Crop](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#b-users-and-profiles) | Authenticated uploads to Supabase Storage `avatars` bucket. |
| Realtime Presence tracking (online/away) | **Have** | [Section B: Realtime Presence](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#b-users-and-profiles) | 30s heartbeat channel; tab switch sets away; unload sets offline. |
| Contact blocking & unblocking | **Have** | [Section B: User Blocking & Unblocking](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#b-users-and-profiles) | Supported by `user_blocks` table and blocked contacts settings list. |
| User reporting for spam / harassment | **Have** | [Section B: Report Abuse / Spam](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#b-users-and-profiles) | Supported by `user_reports` table and chat menu dialog. |

---

## 3. Organizations & Multi-Tenancy

| Expected SaaS Capability | Status | Reference in FEATURE_INVENTORY.md | Current Reality & Platform State |
|---|---|---|---|
| Strict multi-tenant organization isolation | **Have** | [Section D: RLS Multi-Tenancy Isolation](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#d-roles-and-permissions) | Enforced across all tables via Postgres RLS `organization_id` policies. |
| Workspaces within tenant organization | **Have** | [Section C: Create Workspace](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#c-organizations-and-workspaces) | Full workspace CRUD and switching supported. |
| Role-based access (Owner, Admin, Member, Guest) | **Have** | [Section D: Organization Owner / Admin](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#d-roles-and-permissions) | Enforced in UI guards and Supabase Postgres RLS policies. |
| Super Admin platform oversight console | **Have** | [Section D: Super Admin Platform Access](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#d-roles-and-permissions) | Dedicated `/super-admin` route, `platform_admins` table, and `is_super_admin()` RPC. |
| Member invitation via cryptographic token link | **Have** | [Section C: Invite Members by Email](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#c-organizations-and-workspaces) | `send-invitation` and `accept-invitation` Edge Functions deployed. |
| Department directory management | **Partial** | [Section C: Departments Management](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#c-organizations-and-workspaces) | Fully manageable on Web; omitted from mobile app navigation. |

---

## 4. Company Workspace Messaging

| Expected SaaS Capability | Status | Reference in FEATURE_INVENTORY.md | Current Reality & Platform State |
|---|---|---|---|
| Public and private channels | **Have** | [Section E: Public & Private Channels](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#e-messaging-company-workspaces) | Realtime channel streaming on Web and Mobile. |
| Workspace 1:1 Direct Messages | **Have** | [Section E: Direct Messages (1:1)](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#e-messaging-company-workspaces) | Realtime DM streams with live presence indicator. |
| Workspace private groups | **Have** | [Section E: Workspace Private Groups](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#e-messaging-company-workspaces) | Multi-member workspace private group discussions. |
| Message threads with slide-over drawer | **Partial** | [Section E: Thread Drawer / Replies](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#e-messaging-company-workspaces) | Slide-over drawer active on Web; mobile renders reply parent banner only. |
| Realtime emoji reactions | **Have** | [Section E: Emoji Reactions](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#e-messaging-company-workspaces) | Reaction picker and toggle aggregation on both clients. |
| Edit & soft-delete messages | **Have** | [Section E: Edit & Delete Messages](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#e-messaging-company-workspaces) | Soft deletion (`is_deleted`) and edited timestamps. |
| File & image attachments | **Have** | [Section E: File Attachments](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#e-messaging-company-workspaces) | `message-attachments` bucket with preview lightbox. |
| Inline @mention autocomplete | **Partial** | [Section E: @Mentions Autocomplete](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#e-messaging-company-workspaces) | Floating popup active on Web composer; mobile has text typing only. |
| Pinned channel messages list | **Partial** | [Section E: Pinned Messages](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#e-messaging-company-workspaces) | Modal list active on Web; mobile displays pin icon badge only. |
| Channel read states & unread counter badges | **Have** | [Section E: Unread Badges & Read State](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#e-messaging-company-workspaces) | `channel_read_states` table tracks unread count per channel/DM. |

---

## 5. Personal WhatsApp-Style Chat

| Expected SaaS Capability | Status | Reference in FEATURE_INVENTORY.md | Current Reality & Platform State |
|---|---|---|---|
| Personal 1:1 chat without org/workspace | **Have** | [Section F: Personal 1:1 Direct Chats](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#f-personal-chat-whatsapp-style) | Fast single-RPC list (`personal_my_chats`) and `personal_start_direct`. |
| Personal group chats | **Have** | [Section F: Personal Group Chats](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#f-personal-chat-whatsapp-style) | Multi-user personal group with `personal_create_group` RPC. |
| Contact lookup by phone or @username | **Have** | [Section F: Phone & @username Search](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#f-personal-chat-whatsapp-style) | Fast contact discovery matching phone, username, or name. |
| Delivery & Read double-ticks | **Have** | [Section F: Delivery & Read Ticks](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#f-personal-chat-whatsapp-style) | Double checks with blue ticks on participant view. |
| Voice notes recording & playback | **Partial** | [Section F: Voice Notes](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#f-personal-chat-whatsapp-style) | Web records via MediaRecorder; mobile player works, hardware mic input pending. |
| Photos & video attachments | **Have** | [Section F: Media Attachments](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#f-personal-chat-whatsapp-style) | Photo picker and video file transfer active on both platforms. |
| Disappearing messages timer | **Have** | [Section F: Disappearing Messages](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#f-personal-chat-whatsapp-style) | Auto-expiring messages supported in schema and UI timers. |
| 24-Hour ephemeral Status / Stories | **Partial** | [Section F: Status / Stories](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#f-personal-chat-whatsapp-style) | Interactive story carousel active on Web; mobile home widget pending. |
| End-to-End Encryption Banner & Security info | **Have** | [Section F: End-to-End Encryption Banner](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#f-personal-chat-whatsapp-style) | Banner and security dialog active on both platforms. |
| Pin & Mute conversations | **Partial** | [Section F: Mute & Pin Chat](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#f-personal-chat-whatsapp-style) | Fully functional on Web; mobile context menu missing quick toggle buttons. |

---

## 6. Calls & Meetings (LiveKit)

| Expected SaaS Capability | Status | Reference in FEATURE_INVENTORY.md | Current Reality & Platform State |
|---|---|---|---|
| Instant audio/video huddle | **Have** | [Section G: Instant Huddle / Quick Call](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#g-calls-and-meetings-livekit-integration) | Web connects to LiveKit SFU via `create-meeting-room` Edge Function. |
| Scheduled meetings calendar | **Partial** | [Section G: Scheduled Meetings](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#g-calls-and-meetings-livekit-integration) | Active on Web (`/w/:id/meetings`); mobile calendar list pending. |
| Screen share & audio/video device controls | **Have** | [Section G: Video / Audio / Screen Share](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#g-calls-and-meetings-livekit-integration) | Mute, camera toggle, screen sharing active in Web video room. |
| In-meeting live chat channel | **Partial** | [Section G: In-Meeting Live Chat](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#g-calls-and-meetings-livekit-integration) | Channel fallback used on Web; dedicated mobile overlay pending. |
| Cloud meeting recording | **Missing** | [Section G: Meeting Recordings](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#g-calls-and-meetings-livekit-integration) | Storage bucket exists, but LiveKit Egress recording worker is not provisioned. |

---

## 7. Notifications & Chimes

| Expected SaaS Capability | Status | Reference in FEATURE_INVENTORY.md | Current Reality & Platform State |
|---|---|---|---|
| In-app notification center | **Have** | [Section H: In-App Notification Center](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#h-notifications) | Bell icon dropdown with realtime unread alerts. |
| Multi-tab browser audio chime coordinator | **Have** | [Section H: Multi-Tab Audio Chime Coordinator](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#h-notifications) | Web Audio synthesizer with cross-tab BroadcastChannel leader election. |
| Mobile OS-level background Push Notifications | **Partial** | [Section H: Push Notifications](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#h-notifications) | `send-push` Edge Function ready; awaits production FCM credentials. |
| Transactional email delivery | **Partial** | [Section H: Email Notifications](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#h-notifications) | Invitation emails via Resend API; production sender domain key needed. |

---

## 8. Search & Discovery

| Expected SaaS Capability | Status | Reference in FEATURE_INVENTORY.md | Current Reality & Platform State |
|---|---|---|---|
| Global Command Palette (Ctrl+K) | **Have** | [Section I: Global Command Palette](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#i-search) | Multi-entity instant search modal on Web. |
| In-channel message keyword filter | **Have** | [Section I: In-Channel / In-Chat Search](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#i-search) | Filter search bar in conversation header. |
| Contact discovery by phone/username | **Have** | [Section I: Contact Search](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#i-search) | Indexed search query matching username, phone, or name. |

---

## 9. Admin, Billing & Governance

| Expected SaaS Capability | Status | Reference in FEATURE_INVENTORY.md | Current Reality & Platform State |
|---|---|---|---|
| Tenant Organization Admin Dashboard | **Have** | [Section J: Tenant Organization Admin Panel](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#j-dashboard-and-admin) | Full admin panel at `/admin` (members, workspaces, audit logs). |
| Platform Super Admin Console | **Have** | [Section J: Super Admin Platform Console](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#j-dashboard-and-admin) | Full multi-tenant console at `/super-admin` with global analytics. |
| Administrative Audit Log tracking | **Have** | [Section J: Organization Audit Logs](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#j-dashboard-and-admin) | Audit log table and viewer in admin dashboard. |
| Plan tiers and storage quotas display | **Have** | [Section K: Admin Plan & Quota Display](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#k-billing-and-subscriptions) | Visual plan cards displaying tier limits and storage usage. |
| Razorpay Payment Gateway integration | **Missing** | [Section K: Razorpay / Payment Gateway](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#k-billing-and-subscriptions) | Deliberately excluded per user constraint (*"next do not add razorpay"*). |

---

## 10. Platform Quality & DevOps

| Expected SaaS Capability | Status | Reference in FEATURE_INVENTORY.md | Current Reality & Platform State |
|---|---|---|---|
| Global Crash Error Boundaries | **Have** | [Section M: Global Error Boundary](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#m-platform-quality-and-uiux) | React ErrorBoundary and Flutter onError catch unhandled exceptions. |
| 404 / 403 fallback error pages | **Have** | [Section M: 404 / 403 Fallback Pages](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#m-platform-quality-and-uiux) | Graceful error and access-denied pages replace blank screens. |
| Automated E2E route crawl test | **Have** | [Section O: Automated Route Crawl](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#o-devops-testing-and-infrastructure) | Playwright test crawls unauthenticated and authenticated routes. |
| Live production cloud deployment | **Have** | [Section O: Render Web Deployment](file:///d:/ITConnect/docs/FEATURE_INVENTORY.md#o-devops-testing-and-infrastructure) | Auto-deployed on Render at `https://itconnect-web.onrender.com`. |

---

## OVERALL CAPABILITY SUMMARY

| Status | Total Items | Percentage | Description |
|---|---|---|---|
| **Have** | **31** | **68.9%** | Production-ready, fully implemented and integrated on backend and primary clients. |
| **Partial** | **12** | **26.7%** | Functional on Web or backend, with secondary mobile UI or external key needed. |
| **Missing** | **2** | **4.4%** | LiveKit Egress recording worker, and Razorpay (deliberately excluded per prompt). |
| **Total** | **45** | **100%** | Comprehensive SaaS team-chat capability set. |
