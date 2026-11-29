-- Migration 009: SaaS Multi-Tenant Hardening, Super Admin, and High-Performance Personal Chats
-- Implements Phase 1 specifications from master hardening prompt:
-- 1. High-performance personal_my_chats() RPC (replaces 61-query N+1 cascade)
-- 2. Atomic RPCs: personal_start_direct(), personal_create_group()
-- 3. platform_admins table and is_super_admin() security definer function
-- 4. Super admin platform policies and get_platform_stats() RPC
-- 5. RLS audit log hardening and personal group admin message deletion

-- ============================================================================
-- 1. PLATFORM ADMINS & SUPER ADMIN ROLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.platform_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE UNIQUE,
  role TEXT NOT NULL DEFAULT 'super_admin' CHECK (role IN ('super_admin', 'support', 'billing_admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_platform_admins_user ON public.platform_admins(user_id);

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_super_admin(check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.platform_admins
    WHERE user_id = check_user_id AND role = 'super_admin'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_org_owner(check_org_id UUID, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.org_members
    WHERE org_id = check_org_id AND user_id = check_user_id AND role = 'owner'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_org_admin(check_org_id UUID, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.org_members
    WHERE org_id = check_org_id AND user_id = check_user_id AND role IN ('owner', 'admin')
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Platform Admins RLS
CREATE POLICY platform_admins_select_self_or_super ON public.platform_admins
  FOR SELECT USING (user_id = auth.uid() OR public.is_super_admin());

CREATE POLICY platform_admins_insert_super ON public.platform_admins
  FOR INSERT WITH CHECK (public.is_super_admin());

CREATE POLICY platform_admins_delete_super ON public.platform_admins
  FOR DELETE USING (public.is_super_admin() AND user_id <> auth.uid());

-- Allow super admin to view organizations, members, workspaces, and audit logs
CREATE POLICY orgs_select_super_admin ON public.organizations
  FOR SELECT USING (public.is_super_admin());

CREATE POLICY org_members_select_super_admin ON public.org_members
  FOR SELECT USING (public.is_super_admin());

CREATE POLICY workspaces_select_super_admin ON public.workspaces
  FOR SELECT USING (public.is_super_admin());

-- Hardening audit logs: only org admin/owner or super admin can read audit logs!
DROP POLICY IF EXISTS audit_logs_select_member ON public.audit_logs;
DROP POLICY IF EXISTS audit_logs_select_admin ON public.audit_logs;
CREATE POLICY audit_logs_select_admin ON public.audit_logs
  FOR SELECT USING (public.is_super_admin() OR public.is_org_admin(org_id));

-- ============================================================================
-- 2. HIGH-PERFORMANCE PERSONAL CHATS RPC (personal_my_chats)
-- Replaces client-side N+1 queries with single DB roundtrip (<15ms)
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_personal_chat_members_user_read
  ON public.personal_chat_members(user_id, last_read_at);

CREATE OR REPLACE FUNCTION public.personal_my_chats(p_user_id UUID DEFAULT auth.uid())
RETURNS TABLE (
  id UUID,
  is_group BOOLEAN,
  name TEXT,
  avatar_url TEXT,
  updated_at TIMESTAMPTZ,
  is_muted BOOLEAN,
  is_pinned BOOLEAN,
  is_archived BOOLEAN,
  last_read_at TIMESTAMPTZ,
  unread_count BIGINT,
  other_user JSONB,
  last_message JSONB
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH my_memberships AS (
    SELECT
      pcm.chat_id,
      pcm.last_read_at,
      pcm.is_muted,
      pcm.is_pinned,
      pcm.is_archived
    FROM public.personal_chat_members pcm
    WHERE pcm.user_id = p_user_id
  ),
  direct_other_users AS (
    SELECT DISTINCT ON (pcm.chat_id)
      pcm.chat_id,
      jsonb_build_object(
        'id', p.id,
        'full_name', p.full_name,
        'avatar_url', p.avatar_url,
        'phone', p.phone,
        'username', p.username,
        'about', p.about,
        'last_seen_at', p.last_seen_at
      ) AS other_user_json
    FROM public.personal_chat_members pcm
    JOIN public.profiles p ON p.id = pcm.user_id
    WHERE pcm.user_id <> p_user_id
    ORDER BY pcm.chat_id, pcm.joined_at ASC
  ),
  latest_messages AS (
    SELECT DISTINCT ON (m.personal_chat_id)
      m.personal_chat_id,
      jsonb_build_object(
        'id', m.id,
        'content', m.content,
        'created_at', m.created_at,
        'sender_id', m.sender_id,
        'type', m.type
      ) AS last_message_json,
      m.created_at AS msg_created_at
    FROM public.messages m
    WHERE m.personal_chat_id IS NOT NULL AND m.is_deleted = false
    ORDER BY m.personal_chat_id, m.created_at DESC
  ),
  unreads AS (
    SELECT
      m.personal_chat_id,
      COUNT(m.id)::BIGINT AS count
    FROM public.messages m
    JOIN my_memberships mem ON mem.chat_id = m.personal_chat_id
    WHERE m.personal_chat_id IS NOT NULL
      AND m.is_deleted = false
      AND m.sender_id <> p_user_id
      AND (mem.last_read_at IS NULL OR m.created_at > mem.last_read_at)
    GROUP BY m.personal_chat_id
  )
  SELECT
    pc.id,
    pc.is_group,
    pc.name,
    pc.avatar_url,
    pc.updated_at,
    mem.is_muted,
    mem.is_pinned,
    mem.is_archived,
    mem.last_read_at,
    COALESCE(u.count, 0) AS unread_count,
    CASE WHEN pc.is_group THEN NULL ELSE dou.other_user_json END AS other_user,
    lm.last_message_json AS last_message
  FROM my_memberships mem
  JOIN public.personal_chats pc ON pc.id = mem.chat_id
  LEFT JOIN direct_other_users dou ON dou.chat_id = pc.id
  LEFT JOIN latest_messages lm ON lm.personal_chat_id = pc.id
  LEFT JOIN unreads u ON u.personal_chat_id = pc.id
  ORDER BY
    mem.is_pinned DESC,
    COALESCE(lm.msg_created_at, pc.updated_at) DESC;
$$;

-- ============================================================================
-- 3. ATOMIC CHAT CREATION RPCS
-- ============================================================================

-- Atomic Direct Chat Starter
CREATE OR REPLACE FUNCTION public.personal_start_direct(p_other_user_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me UUID := auth.uid();
  v_existing UUID;
  v_new_id UUID;
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_other_user_id = v_me THEN
    RAISE EXCEPTION 'Cannot start a chat with yourself';
  END IF;
  IF public.is_blocked_between(v_me, p_other_user_id) THEN
    RAISE EXCEPTION 'Cannot message this user';
  END IF;

  SELECT pc.id INTO v_existing
  FROM public.personal_chats pc
  JOIN public.personal_chat_members m1 ON m1.chat_id = pc.id AND m1.user_id = v_me
  JOIN public.personal_chat_members m2 ON m2.chat_id = pc.id AND m2.user_id = p_other_user_id
  WHERE pc.is_group = false
  LIMIT 1;

  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  INSERT INTO public.personal_chats (is_group, created_by)
  VALUES (false, v_me)
  RETURNING id INTO v_new_id;

  INSERT INTO public.personal_chat_members (chat_id, user_id, role)
  VALUES (v_new_id, v_me, 'admin'), (v_new_id, p_other_user_id, 'member');

  RETURN v_new_id;
END;
$$;

-- Atomic Group Chat Creator
CREATE OR REPLACE FUNCTION public.personal_create_group(
  p_name TEXT,
  p_member_ids UUID[],
  p_avatar_url TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me UUID := auth.uid();
  v_new_id UUID;
  v_member UUID;
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF TRIM(COALESCE(p_name, '')) = '' THEN
    RAISE EXCEPTION 'Group name is required';
  END IF;

  INSERT INTO public.personal_chats (is_group, name, avatar_url, created_by)
  VALUES (true, TRIM(p_name), p_avatar_url, v_me)
  RETURNING id INTO v_new_id;

  -- Add creator as admin
  INSERT INTO public.personal_chat_members (chat_id, user_id, role)
  VALUES (v_new_id, v_me, 'admin');

  -- Add other members
  FOREACH v_member IN ARRAY p_member_ids
  LOOP
    IF v_member <> v_me AND NOT public.is_blocked_between(v_me, v_member) THEN
      INSERT INTO public.personal_chat_members (chat_id, user_id, role)
      VALUES (v_new_id, v_member, 'member')
      ON CONFLICT (chat_id, user_id) DO NOTHING;
    END IF;
  END LOOP;

  RETURN v_new_id;
END;
$$;

-- ============================================================================
-- 4. RLS FIX: GROUP ADMINS CAN DELETE MEMBER MESSAGES IN PERSONAL GROUPS
-- ============================================================================

DROP POLICY IF EXISTS messages_delete_own_or_admin ON public.messages;
CREATE POLICY messages_delete_own_or_admin ON public.messages
  FOR DELETE USING (
    sender_id = auth.uid() OR
    (
      channel_id IS NOT NULL AND (
        EXISTS (
          SELECT 1 FROM public.channel_members cm
          WHERE cm.channel_id = messages.channel_id AND cm.user_id = auth.uid() AND cm.role = 'admin'
        ) OR
        EXISTS (
          SELECT 1 FROM public.channels c
          WHERE c.id = messages.channel_id AND public.get_workspace_role(c.workspace_id) = 'admin'
        )
      )
    ) OR
    (
      personal_chat_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.personal_chat_members pcm
        WHERE pcm.chat_id = messages.personal_chat_id AND pcm.user_id = auth.uid() AND pcm.role = 'admin'
      )
    )
  );

-- ============================================================================
-- 5. REALTIME PUBLICATION OF BLOCKS
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'blocks'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.blocks;
  END IF;
END $$;

-- ============================================================================
-- 6. SUPER ADMIN PLATFORM STATS RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_platform_stats()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_res JSONB;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Access denied: super admin required';
  END IF;

  SELECT jsonb_build_object(
    'total_organizations', (SELECT COUNT(*) FROM public.organizations),
    'total_users', (SELECT COUNT(*) FROM public.profiles),
    'total_workspaces', (SELECT COUNT(*) FROM public.workspaces),
    'total_messages', (SELECT COUNT(*) FROM public.messages),
    'active_today', (
      SELECT COUNT(*) FROM public.profiles
      WHERE last_seen_at >= NOW() - INTERVAL '24 hours'
    ),
    'total_channels', (SELECT COUNT(*) FROM public.channels),
    'total_personal_chats', (SELECT COUNT(*) FROM public.personal_chats)
  ) INTO v_res;

  RETURN v_res;
END;
$$;
