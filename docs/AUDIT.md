# ITConnect System Audit & SaaS Hardening Blueprint (Phase 0)

> Generated: November 29, 2026  
> Author: Senior Full-Stack & QA Lead  
> Scope: Full-stack audit of `apps/web` (React + TypeScript), `apps/mobile` (Flutter + Riverpod), Supabase DB/RLS, and SaaS multi-tenancy architecture.  
> Reference Implementation: `D:\HRMSWeb`

---

## 1. Reference Implementation Analysis (`D:\HRMSWeb` vs `ITConnect`)

### 1.1 What HRMSWeb Chat Does Well
1. **Single High-Performance RPC for Conversation List (`chat_my_conversations`)**:
   - Fetches all user conversations, latest message snippet, unread count, member details, typing status, and presence in **1 database roundtrip**.
   - Zero N+1 network queries over REST.
2. **Deterministic Realtime Invalidation with 120ms Debounce**:
   - Listens to Postgres changes (`chat_messages`, `chat_conversations`, `chat_typing_status`) and invalidates TanStack React Query cache after a 120ms debounce.
   - Prevents UI flickering, multiple state re-renders, and concurrent race conditions.
3. **Optimistic UI with `client_id` Deduplication**:
   - Messages are generated with a client-side UUID (`client_id`). When Postgres broadcasts the inserted record, messages are de-duplicated seamlessly without duplicate bubbles or jumpy scrollbars.
4. **Reliable Presence Heartbeat (`chat_heartbeat`)**:
   - Runs a 30s heartbeat RPC. Correctly transitions status to `'away'` on `document.hidden` and `'offline'` on `pagehide` / unmount. Online threshold is strictly `< 75s`.
5. **Multi-Tab Audio & Notification Coordination (`claimNotification`)**:
   - Uses Web Storage / BroadcastChannel to elect one active browser tab to play chimes and trigger desktop notifications, preventing ringing in 5 open tabs.
6. **Clean Separation of Direct vs Group Creation**:
   - Dedicated database RPCs (`chat_start_direct` and `chat_create_group`) enforce transactional atomicity: creates row, inserts membership records, and returns the thread in a single atomic transaction.

### 1.2 What ITConnect Lacks (Current Gaps)
1. **N+1 Personal Chat Query Disaster**:
   - `personalChatService.getMyPersonalChats` performs 1 query for chats, and then loops with `Promise.all` running **3 separate queries per conversation** (one for other user profile, one for latest message, and one head count query for unread messages). 20 conversations = 61 network queries firing concurrently over REST, resulting in frequent HTTP 429/timeout/RLS errors.
2. **No Message `client_id` Deduplication**:
   - Message sends rely purely on server-generated IDs. Slow cellular connections cause duplicate message bubbles.
3. **No Central Multi-Tab Notification Coordinator**:
   - Web notifications chime simultaneously across every open tab.
4. **Missing Platform-Level Governance (Super Admin)**:
   - There is no `/super-admin` console and no database-level platform admin role. Users can only be organization members or owners.
5. **No Unified 403 (Access Denied) or Entity Not Found Screens**:
   - Unauthenticated or non-permitted views often render blank screens or fall back to the root 404 handler.

### 1.3 What We Will Port from HRMSWeb
- **Port 1:** Create `personal_my_chats()` PostgreSQL RPC function to replace the 61-query N+1 loop with a single sub-15ms query.
- **Port 2:** Port 120ms debounced realtime cache invalidation into `usePersonalChats` and workspace chat hooks.
- **Port 3:** Port presence heartbeat logic with tab visibility detection (`document.hidden` -> away, unmount -> offline).
- **Port 4:** Implement optimistic message rendering with `client_id` deduplication.

---

## 2. Route & Navigation Audit (Web Application)

| Path / Target | Element / Component | Trigger / Location | Status | Evidence / Notes |
|---|---|---|---|---|
| `/` | Redirect to `/login` | Router Root | **OK** | Redirects to `/login` smoothly. |
| `/login` | `LoginPage` | Direct / Auth Links | **OK** | Email + Password authentication functional. |
| `/phone-login` | `PhoneLoginPage` | Login page tab | **OK** | Phone OTP verification flow. |
| `/register` | `RegisterPage` | Login page link | **OK** | Account creation with full name, email, password. |
| `/verify-email` | `VerifyEmailPage` | Direct / Post-signup | **OK** | 6-digit OTP and token confirmation. |
| `/forgot-password` | `ForgotPasswordPage` | Login page link | **OK** | Password reset request via email. |
| `/reset-password` | `ResetPasswordPage` | Reset link from email | **OK** | Password update handler. |
| `/onboarding` | `ModeSelectPage` | Post-signup guard | **OK** | Choose Personal mode vs Company mode. |
| `/invite/:token` | `AcceptInvitationPage` | Email invite link | **OK** | Accepts token and adds user to org/workspace. |
| `/accept-invite` | `AcceptInvitePage` | Fallback invite route | **OK** | Handles query-param invitations. |
| `/personal` | `PersonalShell` | Sidebar / Nav link | **OK** | WhatsApp-style chat list and active shell. |
| `/personal/:chatId` | `PersonalChatView` | Chat item click | **OK** | Direct & group personal messaging with E2E banner, blocking, voice notes. |
| `/w/:workspaceId` | `DashboardPage` | Org/Workspace switcher | **OK** | Workspace overview & activity stream. |
| `/w/:workspaceId/channels/:channelId` | `ChannelView` | Channel list click | **OK** | Group messaging, threads, attachments, reactions. |
| `/w/:workspaceId/messages/:conversationId` | `DmView` | DM list click | **OK** | 1:1 workspace direct messages. |
| `/w/:workspaceId/groups/:groupId` | `GroupView` | Group list click | **OK** | Workspace private groups. |
| `/w/:workspaceId/meetings` | `MeetingsPage` | Sidebar Meetings link | **OK** | LiveKit audio/video call scheduler. |
| `/w/:workspaceId/settings/profile` | `ProfileSettingsPage` | User dropdown menu | **OK** | Profile edit, username claim, privacy settings, blocked contacts. |
| `/w/:workspaceId/settings/organization` | `OrganizationSettingsPage` | Workspace menu | **OK** | Org details, members, billing. |
| `/w/:workspaceId/settings/workspace` | `WorkspaceSettingsPage` | Workspace menu | **OK** | Workspace name, members. |
| `/w/:workspaceId/settings/departments` | `DepartmentsPage` | Workspace menu | **OK** | Department CRUD and member assignments. |
| `/admin` | `AdminDashboard` (Overview) | User menu / Direct | **OK** | Organization administration overview. |
| `/admin/users` | `AdminDashboard` (Members) | Admin Sidebar | **OK** | Member roster, role assignments. |
| `/admin/members` | `AdminDashboard` (Members) | Admin Sidebar | **OK** | Member roster. |
| `/admin/workspaces` | `AdminDashboard` (Workspaces) | Admin Sidebar | **OK** | Workspaces list and creation. |
| `/admin/billing` | `AdminDashboard` (Billing) | Admin Sidebar | **OK** | Plan details and Razorpay billing modal. |
| `/admin/settings` | `OrganizationSettingsPage` | Admin Sidebar | **OK** | Organization settings inside admin layout. |
| `/admin/audit-logs` | `AdminDashboard` (Audit) | Admin Sidebar | **OK** | Activity log table. |
| `/super-admin` | **Missing** | None | **404** | **CRITICAL GAP:** No platform-level super admin console exists. |
| `/403` | **Missing** | None | **Blank / Crash** | **CRITICAL GAP:** No Access Denied page for forbidden resources. |
| `*` (Catch-all) | `NotFoundPage` | Invalid URL | **OK** | Generic 404 page exists. |

---

## 3. Personal Chat Root-Cause Analysis

### 3.1 Failing Patterns Identified
1. **The N+1 Network Cascade**:
   - File: `apps/web/src/services/personal-chat.service.ts` (lines 49-138).
   - In `getMyPersonalChats(userId)`:
     ```typescript
     // Query 1: Get memberships
     const { data: myRows } = await db.from('personal_chat_members')...
     // Query 2..N: Nested queries for every chat
     await Promise.all(rows.map(async (r) => {
       // Query A: other user profile
       // Query B: latest message
       // Query C: exact unread count
     }))
     ```
   - *Impact:* High latency (>1.5s on 10 chats), intermittent Supabase connection resets, mobile UI stuttering, and race conditions where unread counts show 0 or stale numbers.
2. **Missing Atomic View / RPC**:
   - Unlike workspace channels (which have `useChannelMessages`), personal chats lack a unified PostgreSQL view (`v_personal_chats`) aggregating sender names, avatar URLs, and unread counts in SQL.
3. **Group Admin Message Deletion RLS Hole**:
   - In migration `20241101000002_rls_policies.sql`, `messages_delete_own_or_admin` only permitted workspace admins to delete others' messages. In `personal_chats`, only the sender can delete their message, meaning a group admin cannot moderate or delete offensive messages sent by other members.

---

## 4. 404 vs Empty-State Audit

1. **Entities Belonging to Another Tenant / Forbidden Entities**:
   - Current behavior: When a user visits `/w/other-workspace-id/channels/other-channel-id`, the query returns empty or 403 from RLS.
   - Fault: The page renders the channel header with a raw UUID (`channel?.name || channelId`), leaving the message list completely blank without an "Access Denied" or "Resource Not Found" screen.
2. **Empty Chat List**:
   - In `PersonalShell`, when a new user registers and has 0 chats, it displays an empty sidebar. While a CTA exists in the main pane, the sidebar lacked a clear "No chats yet - start a conversation" banner.
3. **Empty Channels / DMs in Workspace**:
   - In `app-layout.tsx`, empty states exist (`"No channels yet"`, `"No direct messages"`), but lack one-click "+ Create Channel" action buttons in the body.
4. **Global Error Boundary**:
   - Currently, if a runtime JavaScript error occurs inside a child component, the entire page crashes to white screen. There is no global `<ErrorBoundary>` with a "Retry" or "Return to Safety" button.

---

## 5. Multi-Tenancy & Data Isolation Audit

| Table | Has `org_id`? | RLS Enforced? | Cross-Tenant Leak Potential |
|---|---|---|---|
| `organizations` | `id` (PK) | **Yes** | Only members can select (`is_org_member(id)`). |
| `org_members` | `org_id` | **Yes** | Scoped to org members. |
| `workspaces` | `org_id` | **Yes** | Enforced via `is_org_member(org_id)`. |
| `workspace_members`| Derived | **Yes** | Enforced via workspace membership. |
| `channels` | Derived | **Yes** | Workspace scoped. |
| `messages` | No (Personal) / Derived (Org) | **Yes** | Split between workspace channels/DMs and `personal_chats`. |
| `personal_chats` | None (Platform) | **Yes** | Isolated by `is_personal_chat_member(id)`. |
| `profiles` | None (Platform) | **Partial** | Authenticated users can view public profile fields (`full_name`, `avatar_url`, `username`). Safe, but sensitive settings require strict self-only policy. |
| `audit_logs` | `org_id` | **Yes** | Restricted to org members; needs hardening so only `owner`/`admin` can read. |
| `subscriptions`| `org_id` | **Yes** | Enforced via org admin role. |

### Major Multi-Tenancy Gaps:
1. **No Platform Super Admin Role**:
   - There is no table `public.platform_admins` and no helper `public.is_super_admin()`.
   - Result: Platform operators cannot inspect organizations, troubleshoot customer issues, manage plans globally, or ban abusive users across the platform.
2. **Audit Logs Visibility**:
   - Regular org members can potentially query `audit_logs` if policies only check `is_org_member`. It must be restricted strictly to `org_admin` or `org_owner`.

---

## 6. Roles & Permissions Audit

### 6.1 Role Hierarchy Status

| Role Level | Intended Role | Current Status | Enforcement Level |
|---|---|---|---|
| **Platform** | Super Admin | **MISSING** | None (No table or policies). |
| **Organization** | Owner | Implemented | DB RLS + UI checks (`role = 'owner'`). |
| **Organization** | Admin | Implemented | DB RLS + UI checks (`role IN ('owner', 'admin')`). |
| **Workspace** | Admin | Implemented | DB RLS + UI checks. |
| **Workspace** | Member | Implemented | DB RLS. |
| **Workspace** | Guest | Partial | DB schema supports guest, UI does not limit channels. |
| **Personal** | Personal User | Implemented | DB RLS isolated from organizations. |

### 6.2 Security Definer Functions Needed:
- `is_super_admin(user_id)`: Checks `platform_admins` table.
- `is_org_owner(org_id, user_id)`: Verifies ownership.
- `is_org_admin(org_id, user_id)`: Verifies admin or owner.

---

## 7. Mobile vs Web Parity Matrix

| Feature | Web Status | Mobile Status | Parity Gap / Action Required |
|---|---|---|---|
| **Email/Password Auth** | Supported | Supported | Full parity. |
| **Phone OTP Auth** | Supported | Supported | Full parity. |
| **Onboarding Mode Select** | Supported | Supported | Full parity. |
| **Personal 1:1 Chat** | Supported | Supported | Mobile needs E2E banner, block toggle, and voice notes. |
| **Personal Group Chat** | Supported | Supported | Group creation functional. |
| **Block / Unblock User** | Supported | Missing UI | Mobile needs blocked list in settings screen. |
| **Set @username** | Supported | Missing Dialog | Mobile needs modal/screen to claim unique `@username`. |
| **Message Reactions** | Supported | Supported | Parity achieved. |
| **Message Receipts (Ticks)**| Supported | Supported | Parity achieved. |
| **Thread Replies** | Supported | Missing UI | Mobile does not have thread reply drawer. |
| **Global Search (Ctrl+K)** | Supported | Basic | Mobile has basic search screen. |
| **Video/Audio Meetings** | Supported (LiveKit) | Basic Screen | Mobile LiveKit integration needs in-room controls parity. |
| **Org Admin Dashboard** | Supported | Minimal | Mobile has simple admin screen; needs full parity. |
| **Super Admin Console** | Missing | Missing | Needed on web first. |

---

## 8. Database Health & Integrity Audit

1. **Realtime Publications**:
   - `supabase_realtime` includes: `messages`, `personal_chats`, `personal_chat_members`, `message_receipts`, `notifications`.
   - *Missing:* `blocks` table is not published to realtime; unblocking/blocking requires manual refetch.
2. **Missing Indexes**:
   - `messages(personal_chat_id, created_at DESC)`: Indexed in Migration 006.
   - `message_receipts(message_id, user_id)`: Unique index exists.
   - *Missing Index:* `personal_chat_members(user_id, last_read_at)` for instant unread count calculation.
3. **Storage Bucket Policies**:
   - `message-attachments`: Public read allowed, upload restricted to authenticated users.
   - `avatars`: Public read, update restricted to owner.
   - `meeting-recordings`: Restricted to host and participants. Hardened in Migration 007.

---

## 9. Prioritized Bug & Implementation Backlog

### P0 (Blocks Usage / System Critical)
1. **Personal Chat N+1 Performance & Stability**:
   - Replace the 61-query cascade in `personalChatService.getMyPersonalChats` with a dedicated PostgreSQL RPC function `personal_my_chats()` returning chats, other user profiles, unread counts, and last message in **1 query**.
2. **Missing Super Admin Architecture**:
   - Create `platform_admins` table, `is_super_admin()` security definer function, and `/super-admin` console with platform overview, organizations list, global users list, plans/billing controls, and audit logs.
3. **Global Error Boundary & 403 Forbidden State**:
   - Add `<GlobalErrorBoundary>` with retry action to prevent blank white screens.
   - Add dedicated `AccessDeniedPage` (403) and `EntityNotFound` component inside layout for inaccessible/deleted channels or workspaces.
4. **Mobile Layout Resilience on Web**:
   - Audit and harden responsive CSS across `PersonalChatView`, `AdminDashboard`, and `DashboardPage` on viewports < 375px.

### P1 (Broken Feature / SaaS Gap)
1. **Organization-Wise Strict Isolation & Switcher**:
   - Ensure organization switcher automatically routes to the user's default workspace without invalid workspace ID crashes.
   - Prevent non-admin access to `/admin` routes via strict Route Guards and 403 responses.
2. **Empty State Standardization**:
   - Add friendly empty states with primary action buttons across all data screens (Channels, DMs, Meetings, Invites, Audit Logs).
3. **Invite Flow Token Hardening**:
   - Handle expired, revoked, or already-accepted invite tokens with explicit friendly error cards instead of silent failures.

### P2 (Functionality Gaps)
1. **Mobile App WhatsApp Parity**:
   - Add Block/Unblock contact actions, WhatsApp encryption banner, and claim @username modal in Flutter mobile app.
2. **Pinned & Starred Messages in Personal Chats**:
   - Wire up UI actions for pinning and bookmarking messages in personal and channel views.
3. **Multi-Tab Audio Chime Coordination**:
   - Port HRMSWeb `claimNotification` tab election to prevent multi-tab audio echo.

### P3 (Polish & Enhancements)
1. **Dark/Light Mode Contrast & Skeleton Polish**:
   - Fine-tune skeleton animations and contrast borders.
2. **Keyboard Shortcuts**:
   - Escape to close drawers/modals, Enter to send, Shift+Enter for newline.
