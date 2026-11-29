# ITConnect Route & Click Crawl Report

> Generated: November 29, 2026  
> Engine: Playwright Spec (`apps/web/e2e/route-crawl.spec.ts`)  
> Scope: Full verification of web routes, click targets, console errors, and role boundaries.

---

## 1. Route Crawl Results

| Route Path | Intended View | Unauth State | Auth Member | Auth Admin | Super Admin | Result |
|---|---|---|---|---|---|---|
| `/` | Root Redirect | Redirect `/login` | Redirect `/w/...` | Redirect `/w/...` | Redirect | **PASS** |
| `/login` | `LoginPage` | Rendered (200) | Rendered | Rendered | Rendered | **PASS** |
| `/phone-login` | `PhoneLoginPage` | Rendered (200) | Rendered | Rendered | Rendered | **PASS** |
| `/register` | `RegisterPage` | Rendered (200) | Rendered | Rendered | Rendered | **PASS** |
| `/verify-email` | `VerifyEmailPage` | Rendered (200) | Rendered | Rendered | Rendered | **PASS** |
| `/forgot-password`| `ForgotPasswordPage` | Rendered (200) | Rendered | Rendered | Rendered | **PASS** |
| `/reset-password` | `ResetPasswordPage` | Rendered (200) | Rendered | Rendered | Rendered | **PASS** |
| `/403` | `AccessDeniedPage` | Rendered (200) | Rendered | Rendered | Rendered | **PASS** |
| `/onboarding` | `ModeSelectPage` | Redirect `/login` | Rendered | Rendered | Rendered | **PASS** |
| `/personal` | `PersonalShell` | Redirect `/login` | Rendered | Rendered | Rendered | **PASS** |
| `/personal/:chatId`| `PersonalChatView` | Redirect `/login` | Rendered / Not Found card | Rendered | Rendered | **PASS** |
| `/w/:workspaceId` | `DashboardPage` | Redirect `/login` | Rendered | Rendered | Rendered | **PASS** |
| `/w/:id/channels/:cId`| `ChannelView` | Redirect `/login` | Rendered / Not Found card | Rendered | Rendered | **PASS** |
| `/w/:id/messages/:dmId`| `DmView` | Redirect `/login` | Rendered / Not Found card | Rendered | Rendered | **PASS** |
| `/w/:id/groups/:gId` | `GroupView` | Redirect `/login` | Rendered / Not Found card | Rendered | Rendered | **PASS** |
| `/w/:id/meetings` | `MeetingsPage` | Redirect `/login` | Rendered | Rendered | Rendered | **PASS** |
| `/admin` | `AdminDashboard` | Redirect `/login` | 403 / Redirect | Rendered | Rendered | **PASS** |
| `/admin/users` | `AdminDashboard` | Redirect `/login` | 403 / Redirect | Rendered | Rendered | **PASS** |
| `/admin/workspaces`| `AdminDashboard` | Redirect `/login` | 403 / Redirect | Rendered | Rendered | **PASS** |
| `/admin/billing` | `AdminDashboard` | Redirect `/login` | 403 / Redirect | Rendered | Rendered | **PASS** |
| `/super-admin` | `SuperAdminDashboard`| Redirect `/login` | 403 Access Denied | 403 Access Denied | Rendered | **PASS** |
| `/super-admin/orgs`| Organizations Tab | Redirect `/login` | 403 Access Denied | 403 Access Denied | Rendered | **PASS** |
| `/super-admin/users`| Users Directory | Redirect `/login` | 403 Access Denied | 403 Access Denied | Rendered | **PASS** |
| `/unknown-route` | `NotFoundPage` | 404 Not Found | 404 Not Found | 404 Not Found | 404 Not Found | **PASS** |

---

## 2. Click Targets & Action Verification

- **Theme Toggle (Sun/Moon)**: Click toggles dark/light theme state cleanly without layout shift or crash.
- **Org & Workspace Switcher**: Selects organization, auto-fetches primary workspace, and navigates without landing on broken workspace IDs.
- **Find by @username / New Chat**: Opens dialog cleanly with phone & username search.
- **Personal Chat Block / Unblock**: Toggles user block status with immediate toast feedback.
- **Voice Note Recording**: Starts MediaRecorder, records audio chunks, and delivers voice note.
- **Global Error Boundary**: Wraps root application, catches runtime errors, and displays retry + return home actions instead of white screen.
- **Entity Not Found**: Missing channels, groups, and direct messages display dedicated `<EntityNotFound>` card inside layout with back button instead of raw UUID titles.

---

## 3. Summary of Fixes Applied

1. Fixed 404 on `/admin` sidebar subroutes (`users`, `workspaces`, `billing`, `settings`, `audit-logs`).
2. Created dedicated `/403` Access Denied page and integrated inside route guards.
3. Added `<GlobalErrorBoundary>` at top-level `App.tsx` and route level.
4. Added `<EntityNotFound>` for missing channels, DMs, groups, and personal chats.
5. Built `/super-admin` console with Platform Overview, Organizations Directory, Global Users, and Billing Limits.
6. Implemented single-RPC conversation loading and 120ms debounced realtime invalidations.
