# ITConnect Routes & Screens Inventory

> Generated: November 29, 2026  
> Engine: React Router v6 (`apps/web`) & GoRouter (`apps/mobile`)

---

## 1. Web Application Routes (`apps/web`)

| Route Path | Guard / Protection | Component Element | Status | Page Content & Primary Actions | Dead Buttons / Issues Found |
|---|---|---|---|---|---|
| `/` | Public | `<Navigate to="/login" replace />` | **OK** | Redirects to login page. | None |
| `/login` | Public (`AuthLayout`) | `LoginPage` | **OK** | Email & Password inputs, Remember Me, Submit, Links to `/register`, `/phone-login`, `/forgot-password`. | None |
| `/phone-login` | Public (`AuthLayout`) | `PhoneLoginPage` | **OK** | Country code, Phone number input, 6-digit OTP verification input, Resend OTP timer. | None |
| `/register` | Public (`AuthLayout`) | `RegisterPage` | **OK** | Full name, Email, Password, Terms checkbox, Submit button. | None |
| `/verify-email` | Public | `VerifyEmailPage` | **OK** | 6-digit OTP confirmation, automatic URL token acceptance. | None |
| `/forgot-password`| Public (`AuthLayout`) | `ForgotPasswordPage` | **OK** | Email input, Reset link dispatcher. | None |
| `/reset-password` | Public (`AuthLayout`) | `ResetPasswordPage` | **OK** | New password input, Confirmation input, Password update handler. | None |
| `/invite/:token` | Public | `AcceptInvitationPage` | **OK** | Invitation acceptance screen; checks token expiration and org details. | None |
| `/accept-invite` | Public | `AcceptInvitePage` | **OK** | Fallback route for invite query parameters. | None |
| `/403` | Public | `AccessDeniedPage` | **OK** | Access denied card with "Go Back" and "Return Home" actions. | None |
| `/onboarding` | `AuthGuard` | `ModeSelectPage` | **OK** | Account mode selector: "Personal Chat" vs "Company Workspace" cards. | None |
| `/personal` | `AuthGuard` | `PersonalShell` | **OK** | Left sidebar with personal chats list, search bar, "+ New Chat" button, "@username" prompt, "Switch to Company" link. Main empty state illustration. | None |
| `/personal/:chatId` | `AuthGuard` | `PersonalChatView` | **OK** | 1:1 / Group chat message stream, E2E encryption banner & dialog, voice note recorder, file attachment bar, emoji picker, block/unblock dropdown action, report dialog. | None |
| `/w/:workspaceId` | `AuthGuard` | `DashboardPage` | **OK** | Welcome banner, Quick Actions cards ("Browse Channels", "Direct Messages", "Start Meeting"), Recent Activity feed. | None |
| `/w/:id/channels/:cId`| `AuthGuard` | `ChannelView` | **OK** | Channel header, message list with date separators, message composer with emoji/attachments, reactions bar, thread drawer, member roster drawer. | None |
| `/w/:id/messages/:dmId`| `AuthGuard` | `DmView` | **OK** | Direct message stream, typing indicator, live presence status dot, attachment upload, thread drawer. | None |
| `/w/:id/groups/:gId` | `AuthGuard` | `GroupView` | **OK** | Workspace private group messages, live typing indicator, member roster sheet, huddle launcher. | None |
| `/w/:id/meetings` | `AuthGuard` | `MeetingsPage` | **OK** | Scheduled meetings list, "Schedule Meeting" modal, "Join Room" LiveKit trigger. | None |
| `/w/:id/settings/profile`| `AuthGuard` | `ProfileSettingsPage` | **OK** | Profile form (full name, @username, phone, about bio, status message), Blocked Contacts management list with Unblock buttons, DPDP JSON Data Export, Permanent Account Deletion. | None |
| `/w/:id/settings/organization`| `AuthGuard` | `OrganizationSettingsPage` | **OK** | Org name, slug, branding logo upload, plan overview, member list. | None |
| `/w/:id/settings/workspace`| `AuthGuard` | `WorkspaceSettingsPage` | **OK** | Workspace name, default toggle, member permissions. | None |
| `/w/:id/settings/departments`| `AuthGuard` | `DepartmentsPage` | **OK** | Department CRUD, lead assignment, department member count. | None |
| `/admin` | `AuthGuard` | `AdminDashboard` (Overview) | **OK** | KPI stat cards (Total Members, Workspaces, Messages, Storage), Plan card, Quick Action shortcuts. | None |
| `/admin/users` | `AuthGuard` | `AdminDashboard` (Members) | **OK** | Org members roster, role change dropdown (`owner`/`admin`/`member`), remove member. | None |
| `/admin/workspaces` | `AuthGuard` | `AdminDashboard` (Workspaces)| **OK** | Workspace roster, "+ Create Workspace" modal. | None |
| `/admin/billing` | `AuthGuard` | `AdminDashboard` (Billing) | **OK** | Current subscription tier details, plan limits cards. | None |
| `/admin/settings` | `AuthGuard` | `OrganizationSettingsPage` | **OK** | Organization settings inside admin layout. | None |
| `/admin/audit-logs` | `AuthGuard` | `AdminDashboard` (Audit) | **OK** | Org administrative audit logs table with timestamps and actor emails. | None |
| `/super-admin` | `SuperAdminGuard` | `SuperAdminDashboard` | **OK** | Platform KPI metrics (Total Orgs, Users, Messages, Workspaces, Daily Active Users), System Operational Health cards. | None |
| `/super-admin/organizations`| `SuperAdminGuard` | `SuperAdminDashboard` (Orgs)| **OK** | Directory of all tenant organizations, search, status badge, suspend/reactivate toggle. | None |
| `/super-admin/users` | `SuperAdminGuard` | `SuperAdminDashboard` (Users)| **OK** | Global directory of all users across the platform, search by name/username/phone. | None |
| `/super-admin/billing` | `SuperAdminGuard` | `SuperAdminDashboard` (Billing)| **OK** | Tier configurations (Free, Pro, Enterprise) and storage limits. | None |
| `/super-admin/settings`| `SuperAdminGuard`| `SuperAdminDashboard` (Settings)| **OK** | System Maintenance Mode trigger, Emergency Session Revocation action. | None |
| `*` | Catch-all | `NotFoundPage` | **OK** | 404 Page Not Found card with return home button. | None |

---

## 2. Mobile Application Screens (`apps/mobile`)

| Screen / Widget | Navigation Route | Provider / Repository | Status | Key Features & Implementation |
|---|---|---|---|---|
| `LoginScreen` | `/login` | `authServiceProvider` | **OK** | Email & Password authentication, link to `/register` and `/phone-login`. |
| `PhoneLoginScreen` | `/phone-login` | `supabaseService` | **OK** | Phone OTP entry and verification screen. |
| `RegisterScreen` | `/register` | `authServiceProvider` | **OK** | Account creation form with name, email, password. |
| `ForgotPasswordScreen`| `/forgot-password`| `authServiceProvider` | **OK** | Password reset request. |
| `ModeSelectScreen` | `/onboarding` | `profileServiceProvider` | **OK** | Choose Personal mode vs Company mode. |
| `PersonalChatsScreen` | `/personal` | `PersonalChatRepository` | **OK** | WhatsApp-style conversation list, search bar, Floating "+ New Chat" button. |
| `PersonalChatScreen` | `/personal/:chatId` | `PersonalChatRepository` | **OK** | 1:1 chat message stream, E2E encryption yellow banner, security modal sheet, block contact menu action, report contact dialog. |
| `HomeScreen` | `/home` | `WorkspaceProvider` | **OK** | Company workspace overview, unread badges. |
| `ChannelsListScreen` | `/channels` | `ChannelProvider` | **OK** | Roster of public and private workspace channels. |
| `ChannelScreen` | `/channels/:channelId` | `ChannelProvider` | **OK** | In-channel message list, real-time typing indicators. |
| `ConversationsListScreen`| `/messages` | `MessageProvider` | **OK** | Workspace direct message conversations list. |
| `MessageScreen` | `/messages/:conversationId`| `MessageProvider` | **OK** | 1:1 direct message screen with colleague presence dot. |
| `CallsScreen` | `/calls` | `MeetingService` | **OK** | Audio & video conference rooms list and join button. |
| `ProfileScreen` | `/profile` | `ProfileServiceProvider`, `PersonalChatRepository` | **OK** | Edit name, @username, phone, about bio, status message, presence dropdown, and **Blocked Contacts management list with Unblock action**. |
| `SettingsScreen` | `/settings` | `AuthProvider` | **OK** | App settings, dark mode toggle, log out action. |
| `NotificationsScreen`| `/notifications` | `NotificationRepository` | **OK** | In-app alerts list with mark-all-read. |
| `SearchScreen` | `/search` | Supabase queries | **OK** | Basic search across workspace messages and users. |
| `AdminScreen` | `/admin` | `OrganizationProvider` | **OK** | Mobile organization overview and member roster. |
| `AcceptInviteScreen` | `/invite/:token` | Supabase RPC | **OK** | Invitation acceptance handler from deep links. |

---

## 3. Platform Parity Matrix & Mismatches

| Feature Area | Web Implementation | Mobile Implementation | Parity Status | Notes / Discrepancies |
|---|---|---|---|---|
| **Personal 1:1 Chat** | `PersonalChatView` (React) | `PersonalChatScreen` (Flutter) | **Parity** | Both feature E2E banners, security modals, block/report actions. Web supports web audio chime; mobile uses native audio. |
| **Personal Group Chat**| Supported via modal & RPC | Supported via Repository | **Parity** | Both call `personal_create_group` RPC. |
| **Super Admin Console**| Full `/super-admin` console | Not present on mobile | **Web Only (Intentional)** | Platform governance is designed for desktop administration. |
| **Thread Replies** | Dedicated `ThreadDrawer` | Not present in Mobile UI | **Gap (Mobile)** | Mobile only renders flat message timeline; thread drawer UI not built. |
| **Data Rights (DPDP)** | JSON Export & Account Deletion in Profile | Not built in mobile UI | **Gap (Mobile)** | Export and deletion actions exist on web profile only. |
| **Global Search (Ctrl+K)**| `GlobalSearchDialog` with live tabs | Basic `SearchScreen` | **Partial** | Web search includes channels, messages, files; mobile has simplified query. |
| **Voice Note Recording**| Web MediaRecorder API | Input field text only | **Gap (Mobile)** | Audio recorder is built for web; mobile needs `record` Flutter plugin. |
