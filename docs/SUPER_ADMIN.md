# ITConnect Super Admin Guide

This document specifies the architecture, provisioning, security boundaries, and operational procedures for the Platform Super Admin in ITConnect.

---

## 1. Architecture & Role Model

Platform Super Admin sits at the pinnacle of the ITConnect role hierarchy:

```
Platform Super Admin (platform_admins)
       │
       ▼
Organization Owner (org_members.role = 'owner')
       │
       ▼
Organization Admin (org_members.role = 'admin')
       │
       ▼
Workspace Admin (workspace_members.role = 'admin')
       │
       ▼
Workspace Member / Personal User
```

### Database Tables & Security Definers
- **Table**: `public.platform_admins`
  - `user_id`: UUID (Foreign key to `public.profiles.id`)
  - `role`: `'super_admin'` | `'support'` | `'billing_admin'`
  - `created_at`: TIMESTAMPTZ
  - `created_by`: UUID
- **Security Definer Function**: `public.is_super_admin(user_id DEFAULT auth.uid())`
  - Used in PostgreSQL RLS policies to grant platform-wide read/write permissions.

---

## 2. Security Boundaries

1. **Private Messages Protection**:
   - Super admins can view platform metadata, user activity, total message counts, and storage usage.
   - Super admins **CANNOT** read private message contents or channel conversations by default.
2. **Audit Logging**:
   - Every action taken in `/super-admin` is permanently logged in the audit trail.
3. **No Public Signup**:
   - Super admin status can never be granted via public APIs, client requests, or regular registration. It can only be created directly in SQL by a database administrator or by an existing super admin.

---

## 3. Provisioning the Initial Super Admin

To grant a user Super Admin privileges, run this SQL statement in the Supabase SQL Editor:

```sql
-- Step 1: Find the user's ID by email
SELECT id, email, full_name FROM public.profiles WHERE email = 'your-email@example.com';

-- Step 2: Insert into platform_admins
INSERT INTO public.platform_admins (user_id, role)
VALUES ('<USER_UUID>', 'super_admin')
ON CONFLICT (user_id) DO NOTHING;
```

To verify:
```sql
SELECT public.is_super_admin('<USER_UUID>'); -- Returns true
```

---

## 4. Super Admin Console Features (`/super-admin`)

- **Platform Overview**: Real-time KPI counters (Total Organizations, Total Registered Users, Total Workspaces, Messages Sent, Daily Active Users).
- **Organizations Directory**: Search, filter by plan (Free/Pro/Enterprise), inspect member counts and workspace usage, suspend or reactivate organizations.
- **Global User Management**: Search all users across organizations, view account mode (Personal/Company), block or unblock abusive accounts.
- **Plan & Billing Administration**: Global tier management, plan limits (member quotas, file storage caps).
- **System Settings & Maintenance**: Platform announcement banner, system maintenance toggle, feature flags.
