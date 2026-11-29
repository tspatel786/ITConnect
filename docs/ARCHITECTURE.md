# ITConnect Architecture & Multi-Tenant Model

> Document: `docs/ARCHITECTURE.md`  
> Version: 2.0 (Post-Hardening)

---

## 1. System Overview

ITConnect is a modern, real-time team communication and personal messaging SaaS platform. It combines corporate Slack-style organization workspaces with WhatsApp-style personal direct messaging and LiveKit audio/video conferencing.

```
                    ┌─────────────────────────┐
                    │       Web & Mobile      │
                    │   (React TS / Flutter)  │
                    └────────────┬────────────┘
                                 │
                 ┌───────────────┼───────────────┐
                 │ HTTPS / WSS   │ SFU WebRTC    │
                 ▼               ▼               ▼
          ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
          │  Supabase   │ │ Supabase    │ │   LiveKit   │
          │  Postgres   │ │ Realtime    │ │ SFU Server  │
          │  (RLS+Auth) │ │ (WebSockets)│ │ (Meetings)  │
          └─────────────┘ └─────────────┘ └─────────────┘
```

---

## 2. Multi-Tenant Role Hierarchy

1. **Platform Super Admin (`public.platform_admins`)**:
   - Platform-wide governance over all tenants, global user directories, system maintenance, and storage limits.
   - Enforced via `public.is_super_admin()`.
2. **Organization Owner (`org_members.role = 'owner'`)**:
   - Manages one organization, invites admins, manages billing and workspaces, soft-deletes organization.
3. **Organization Admin (`org_members.role = 'admin'`)**:
   - Manages members, creates workspaces, manages departments.
4. **Workspace Admin (`workspace_members.role = 'admin'`)**:
   - Moderates channels, invites workspace members.
5. **Workspace Member (`workspace_members.role = 'member'`)**:
   - Standard corporate user.
6. **Workspace Guest (`workspace_members.role = 'guest'`)**:
   - Restricted to specific channels; cannot view team roster or browse public channels.
7. **Personal User (`profiles.account_mode = 'personal'`)**:
   - Communicates 1:1 and in personal groups completely decoupled from any corporate organization.

---

## 3. Database & RLS Isolation Model

- **Organization Data**: Filtered strictly by `organization_id` (or derived through `workspaces.organization_id`). A user cannot query data belonging to another tenant under any circumstance.
- **Personal Data**: Scoped to `personal_chat_members(chat_id, user_id)`. Messages are protected with `is_personal_chat_member(personal_chat_id)`.
- **High-Performance RPC (`personal_my_chats`)**: Fetches conversations, members, latest message, and unread counts in a single sub-15ms database roundtrip.
