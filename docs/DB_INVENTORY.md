# ITConnect Database & Backend Inventory

> Generated: November 29, 2026  
> Engine: Supabase PostgreSQL, Storage, Functions, and RLS  
> Scope: Complete inventory of tables, columns, indexes, RLS policies, RPCs, storage buckets, and Edge Functions.

---

## 1. Tables Inventory

| Table Name | Purpose | Key Columns | Has `org_id`? | RLS? | In Realtime? | Key Indexes | RLS Policies Summary |
|---|---|---|---|---|---|---|---|
| `profiles` | User identity & profile info | `id (PK, FK auth.users)`, `full_name`, `avatar_url`, `phone`, `username`, `account_mode`, `about`, `privacy_settings`, `last_seen_at` | No (Global) | **Yes** | No | `idx_profiles_phone_unique`, `idx_profiles_username_unique` | Select: Authenticated users (`profiles_select_authenticated`). Update: Self (`profiles_update_own`). |
| `organizations` | Tenant entity | `id (PK)`, `name`, `slug`, `logo_url`, `created_by` | Yes (`id`) | **Yes** | No | `slug UNIQUE` | Select: Members (`is_org_member(id)`) & Super Admin. Insert: Authenticated. Update/Delete: Org Owner/Admin. |
| `org_members` | Org membership & roles | `id (PK)`, `org_id (FK)`, `user_id (FK)`, `role ('owner','admin','member')` | Yes | **Yes** | No | `UNIQUE(org_id, user_id)` | Select: Org members & Super Admin. Insert/Update/Delete: Org owner/admin. |
| `departments` | Organizational units | `id (PK)`, `org_id (FK)`, `name`, `lead_id` | Yes | **Yes** | No | `idx_departments_org` | Select: Org members. Insert/Update/Delete: Org owner/admin. |
| `department_members`| Department user assignments | `department_id (FK)`, `user_id (FK)` | Derived | **Yes** | No | `PK(department_id, user_id)` | Select: Org members. Insert/Delete: Org owner/admin. |
| `workspaces` | Team workspaces within an org | `id (PK)`, `org_id (FK)`, `name`, `slug`, `is_default` | Yes | **Yes** | No | `idx_workspaces_org` | Select: Org members & Super Admin. Insert/Update/Delete: Org owner/admin. |
| `workspace_members` | Workspace membership | `id (PK)`, `workspace_id (FK)`, `user_id (FK)`, `role ('admin','member','guest')` | Derived | **Yes** | No | `UNIQUE(workspace_id, user_id)` | Select: Workspace members. Insert/Update/Delete: Workspace admin or Org admin. |
| `channels` | Channel communication | `id (PK)`, `workspace_id (FK)`, `name`, `is_private`, `is_archived`, `topic` | Derived | **Yes** | No | `idx_channels_workspace` | Select: Members if private, Workspace members if public. Insert/Update/Delete: Workspace admin or channel creator. |
| `channel_members` | Channel memberships | `channel_id (FK)`, `user_id (FK)`, `role ('admin','member')` | Derived | **Yes** | No | `PK(channel_id, user_id)` | Select: Channel members. Insert/Delete: Channel admin or creator. |
| `direct_conversations`| Workspace 1:1 & Group DMs | `id (PK)`, `workspace_id (FK)`, `is_group`, `name` | Derived | **Yes** | No | `idx_direct_conv_workspace` | Select: Conversation members. Insert: Workspace members. |
| `direct_conversation_members` | DM participants | `conversation_id (FK)`, `user_id (FK)` | Derived | **Yes** | No | `PK(conversation_id, user_id)` | Select: Participants. Insert: Conversation creator. |
| `workspace_groups` | Internal workspace groups | `id (PK)`, `workspace_id (FK)`, `name`, `description` | Derived | **Yes** | No | `idx_groups_workspace` | Select: Group members. Insert: Workspace members. |
| `workspace_group_members` | Group members | `group_id (FK)`, `user_id (FK)`, `role` | Derived | **Yes** | No | `PK(group_id, user_id)` | Select: Group members. Insert/Delete: Group admin. |
| `messages` | Chat messages repository | `id (PK)`, `channel_id`, `conversation_id`, `group_id`, `personal_chat_id`, `sender_id`, `content`, `type`, `is_deleted` | Derived / No | **Yes** | **Yes** | `idx_messages_channel`, `idx_messages_personal_chat` | Select: Channel/DM/Group/Personal chat members. Insert: Participant with matching sender_id. Update: Sender only. Delete: Sender OR Channel/Workspace admin OR Personal group admin. |
| `message_reactions` | Emoji reactions on messages | `id (PK)`, `message_id (FK)`, `user_id (FK)`, `emoji` | Derived | **Yes** | **Yes** | `UNIQUE(message_id, user_id, emoji)` | Select: Visible message viewers. Insert/Delete: Reaction owner (`user_id = auth.uid()`). |
| `message_attachments`| File attachments on messages | `id (PK)`, `message_id (FK)`, `file_name`, `file_url`, `file_size` | Derived | **Yes** | No | `idx_attachments_message` | Select: Visible message viewers. Insert/Delete: Message sender. |
| `personal_chats` | WhatsApp-style direct & group chats | `id (PK)`, `is_group`, `name`, `avatar_url`, `created_by`, `disappearing_seconds` | No (Personal) | **Yes** | **Yes** | `idx_personal_chats_created_by` | Select/Update: Chat members (`is_personal_chat_member(id)`). Insert: Creator. Delete: Creator. |
| `personal_chat_members`| Personal chat participant mapping | `id (PK)`, `chat_id (FK)`, `user_id (FK)`, `role`, `last_read_at`, `is_muted`, `is_pinned` | No (Personal) | **Yes** | **Yes** | `idx_pcm_user_read`, `UNIQUE(chat_id, user_id)` | Select: Chat members. Insert: Creator or chat admin. Update/Delete: Self (`user_id = auth.uid()`). |
| `contacts` | Address book & synced contacts | `id (PK)`, `owner_id (FK)`, `contact_user_id (FK)`, `nickname`, `phone_hash` | No (Personal) | **Yes** | No | `idx_contacts_owner`, `UNIQUE(owner_id, contact_user_id)` | All: Owner only (`owner_id = auth.uid()`). |
| `blocks` | User safety block list | `id (PK)`, `blocker_id (FK)`, `blocked_id (FK)` | No (Global) | **Yes** | **Yes** | `idx_blocks_blocker`, `UNIQUE(blocker_id, blocked_id)` | Select: Blocker or Blocked user. Insert/Delete: Blocker only (`blocker_id = auth.uid()`). |
| `reports` | User moderation abuse reports | `id (PK)`, `reporter_id (FK)`, `reported_user_id (FK)`, `reason`, `status` | No (Global) | **Yes** | No | `idx_reports_reporter` | Select/Insert: Reporter (`reporter_id = auth.uid()`). |
| `message_requests` | Unknown user chat requests | `id (PK)`, `sender_id (FK)`, `recipient_id (FK)`, `status ('pending','accepted','rejected')` | No (Personal) | **Yes** | **Yes** | `idx_msg_req_recipient` | Select: Sender or Recipient. Insert: Sender if not blocked. Update: Recipient. |
| `device_tokens` | Mobile push tokens (FCM/APNs) | `id (PK)`, `user_id (FK)`, `token`, `platform ('android','ios','web')` | No (Global) | **Yes** | No | `idx_device_tokens_user` | All: Token owner (`user_id = auth.uid()`). |
| `user_sessions` | Active client devices and IP audit | `id (PK)`, `user_id (FK)`, `ip_address`, `user_agent`, `last_active_at` | No (Global) | **Yes** | No | `idx_user_sessions_user` | All: Session owner (`user_id = auth.uid()`). |
| `message_receipts` | Sent / Delivered / Read ticks | `id (PK)`, `message_id (FK)`, `user_id (FK)`, `delivered_at`, `read_at` | Derived | **Yes** | **Yes** | `UNIQUE(message_id, user_id)` | Select: Authenticated. Insert/Update: Self (`user_id = auth.uid()`). |
| `mentions` | User @mentions in conversations | `id (PK)`, `message_id (FK)`, `mentioned_user_id (FK)`, `channel_id`, `personal_chat_id`, `is_read` | Derived | **Yes** | No | `idx_mentions_user` | Select/Update: Mentioned user (`mentioned_user_id = auth.uid()`). Insert: Authenticated. |
| `pinned_messages` | Pinned conversations items | `id (PK)`, `message_id (FK)`, `channel_id`, `conversation_id`, `personal_chat_id`, `pinned_by` | Derived | **Yes** | No | `idx_pinned_channel`, `idx_pinned_personal` | Select: Authenticated. Insert/Delete: Pinner (`pinned_by = auth.uid()`). |
| `starred_messages` | Bookmarked messages | `id (PK)`, `message_id (FK)`, `user_id (FK)` | Derived | **Yes** | No | `UNIQUE(message_id, user_id)` | Select/Insert/Delete: Bookmark owner (`user_id = auth.uid()`). |
| `meetings` | LiveKit video meetings | `id (PK)`, `workspace_id (FK)`, `title`, `room_name`, `host_id`, `status` | Derived | **Yes** | No | `idx_meetings_workspace` | Select: Workspace members. Insert: Workspace members. Update/Delete: Host or workspace admin. |
| `meeting_participants`| Roster of call attendees | `id (PK)`, `meeting_id (FK)`, `user_id (FK)`, `role ('host','participant')` | Derived | **Yes** | **Yes** | `UNIQUE(meeting_id, user_id)` | Select: Meeting attendees. Insert/Update: Attendee. |
| `invitations` | Org & workspace email invitations | `id (PK)`, `org_id (FK)`, `workspace_id`, `email`, `role`, `token`, `status`, `expires_at` | Yes | **Yes** | No | `idx_invitations_token UNIQUE` | Select: Org admin or token holder. Insert/Update/Delete: Org admin. |
| `audit_logs` | Corporate security audit trail | `id (PK)`, `org_id (FK)`, `user_id (FK)`, `action`, `entity_type`, `entity_id`, `metadata` | Yes | **Yes** | No | `idx_audit_logs_org` | Select: Super Admin OR Org Admin/Owner only. Insert: Org members (`audit_logs_insert_org_member`). |
| `notifications` | In-app notification center | `id (PK)`, `user_id (FK)`, `type`, `title`, `body`, `is_read` | No (Global) | **Yes** | **Yes** | `idx_notifications_user` | Select/Update/Delete: Recipient (`user_id = auth.uid()`). Insert: Self or colleague (`notifications_insert_self_or_colleague`). |
| `subscriptions` | Billing subscription records | `id (PK)`, `org_id (FK)`, `plan_id (FK)`, `status`, `current_period_end` | Yes | **Yes** | No | `idx_subscriptions_org` | Select: Org admin/owner & Super Admin. Insert/Update: Service role / Webhook. |
| `plans` | SaaS tier limits & definitions | `id (PK)`, `name`, `slug`, `price_monthly`, `max_members`, `max_storage_mb`, `features` | No (Global) | **Yes** | No | `slug UNIQUE` | Select: Public / Authenticated. |
| `platform_admins` | Super Admin platform authorizations | `id (PK)`, `user_id (FK profiles UNIQUE)`, `role ('super_admin','support')` | No (Global) | **Yes** | No | `idx_platform_admins_user` | Select: Self or Super Admin (`is_super_admin()`). Insert/Delete: Super Admin only. |
| `user_stories` | 24-hour ephemeral status updates | `id (PK)`, `user_id (FK profiles)`, `media_url`, `caption`, `created_at`, `expires_at` | No (Personal) | **Yes** | **Yes** | `idx_user_stories_user`, `idx_user_stories_expires` | Select: Active non-expired stories of unblocked contacts. Insert/Delete: Story owner. |

---

## 2. Database Functions & RPCs

| Function Name | Purpose | Security Definer? | Allowed Caller | Evidence |
|---|---|---|---|---|
| `is_super_admin(check_user_id)` | Checks if user exists in `platform_admins` with role `super_admin` | **Yes** | `public`, `authenticated` | Migration 009: 25-30 |
| `is_org_owner(check_org_id, check_user_id)` | Verifies if user is owner of organization | **Yes** | `authenticated` | Migration 009: 32-37 |
| `is_org_admin(check_org_id, check_user_id)` | Verifies if user is admin or owner of organization | **Yes** | `authenticated` | Migration 009: 39-44 |
| `personal_my_chats(p_user_id)` | Single high-performance query returning all personal chats with profiles, unread counts, and last messages | **Yes** | `authenticated` | Migration 009: 68-145 |
| `personal_start_direct(p_other_user_id)` | Atomic RPC to create/open direct chat without duplicate threads | **Yes** | `authenticated` | Migration 009: 151-185 |
| `personal_create_group(name, member_ids)` | Atomic RPC to create personal group chat with members | **Yes** | `authenticated` | Migration 009: 187-224 |
| `get_platform_stats()` | Aggregates total orgs, users, workspaces, messages, and daily active users | **Yes** | Super Admin only | Migration 009: 255-279 |
| `is_personal_chat_member(chat_id, user_id)` | Verifies personal chat membership for RLS | **Yes** | `authenticated` | Migration 006: 158-164 |
| `is_blocked_between(user_a, user_b)` | Checks if bidirectional block exists between two users | **Yes** | `authenticated` | Migration 006: 166-173 |
| `cleanup_expired_disappearing_messages()` | Updates expired messages in disappearing personal chats to deleted status | **Yes** | Service Role / Cron | Migration 010: 10-28 |
| `is_workspace_guest(workspace_id, user_id)` | Verifies if user has guest role in workspace | **Yes** | `authenticated` | Migration 010: 64-70 |

---

## 3. Storage Buckets Inventory

| Bucket Name | Public Access | Allowed File Types | File Size Limit | RLS / Access Policies |
|---|---|---|---|---|
| `avatars` | **Public** (`true`) | Images (`image/*`) | 5 MB | Select: Anyone. Insert/Update/Delete: Object owner only (`owner = auth.uid()`). |
| `message-attachments` | **Public** (`true`) | Any (`*/*`) | 50 MB | Select: Anyone. Insert: Authenticated users. Update/Delete: Uploader only (`owner = auth.uid()`). |
| `meeting-recordings` | **Private** (`false`) | Video/Audio (`video/*`, `audio/*`) | 500 MB | Select: Host or Meeting Participant. Insert: Host. Update/Delete: Meeting host only (`owner = auth.uid()`). |

---

## 4. Supabase Edge Functions Inventory

| Function Name | Purpose | Auth Required? | Secrets / Environment Keys Used | Input Validation |
|---|---|---|---|---|
| `send-invitation` | Creates invitation token and dispatches email via Resend | **Yes** (Bearer JWT checked against `org_members`) | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL` | Validates `email`, `org_id`, and verifies caller has `owner`/`admin` role in org. |
| `accept-invitation` | Validates invite token, registers user in org/workspace, marks accepted | **Yes** (Bearer JWT required) | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Validates token existence, expiration timestamp (`expires_at`), and status (`pending`). |
| `create-meeting-room` | Creates LiveKit WebRTC room token and inserts meeting participant | **Yes** (Bearer JWT required) | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_URL` | Validates `meeting_id`, user workspace membership, and generates LiveKit JWT token. |
| `send-otp-sms` | Dispatches SMS OTP for phone verification | **No** (Public endpoint for pre-auth verification) | `SMS_PROVIDER` (`msg91` / `twilio`), `MSG91_AUTH_KEY`, `MSG91_DLT_TEMPLATE_ID`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER` | Validates E.164 phone format; implements in-memory rate limiting (max 5 requests per 10 minutes per phone). |
| `send-push` | Dispatches FCM push notifications to target user's devices | **Yes** (Bearer JWT required) | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `FCM_SERVER_KEY` | Validates `user_id`, `title`, `body`; sanitizes string lengths (title 120 chars, body 500 chars). |
