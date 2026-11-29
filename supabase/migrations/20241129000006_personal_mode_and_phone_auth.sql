-- Migration 006: Personal Mode, Phone Auth, Contacts, Safety & Push Tokens
-- Extends profiles and messages for personal 1:1/group chats without requiring an organization.

-- ============================================================================
-- 1. EXTEND PROFILES
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS username TEXT,
  ADD COLUMN IF NOT EXISTS is_personal BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS account_mode TEXT NOT NULL DEFAULT 'unset'
    CHECK (account_mode IN ('unset', 'personal', 'company', 'both')),
  ADD COLUMN IF NOT EXISTS about TEXT,
  ADD COLUMN IF NOT EXISTS privacy_settings JSONB NOT NULL DEFAULT
    '{"last_seen": "everyone", "profile_photo": "everyone", "about": "everyone", "read_receipts": true}'::jsonb,
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_phone_unique
  ON public.profiles(phone)
  WHERE phone IS NOT NULL AND phone <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_unique
  ON public.profiles(LOWER(username))
  WHERE username IS NOT NULL AND username <> '';

-- ============================================================================
-- 2. PERSONAL CHATS (NO ORG / WORKSPACE REQUIRED)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.personal_chats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  is_group BOOLEAN NOT NULL DEFAULT false,
  name TEXT,
  avatar_url TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  disappearing_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.personal_chat_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id UUID NOT NULL REFERENCES public.personal_chats(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  last_read_at TIMESTAMPTZ,
  is_muted BOOLEAN NOT NULL DEFAULT false,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(chat_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_personal_chat_members_chat ON public.personal_chat_members(chat_id);
CREATE INDEX IF NOT EXISTS idx_personal_chat_members_user ON public.personal_chat_members(user_id);

-- Extend messages table to also target personal_chats
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS personal_chat_id UUID REFERENCES public.personal_chats(id) ON DELETE CASCADE;

ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS message_target_check;
ALTER TABLE public.messages ADD CONSTRAINT message_target_check CHECK (
  (channel_id IS NOT NULL AND group_id IS NULL AND conversation_id IS NULL AND personal_chat_id IS NULL) OR
  (channel_id IS NULL AND group_id IS NOT NULL AND conversation_id IS NULL AND personal_chat_id IS NULL) OR
  (channel_id IS NULL AND group_id IS NULL AND conversation_id IS NOT NULL AND personal_chat_id IS NULL) OR
  (channel_id IS NULL AND group_id IS NULL AND conversation_id IS NULL AND personal_chat_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_messages_personal_chat
  ON public.messages(personal_chat_id, created_at DESC)
  WHERE personal_chat_id IS NOT NULL;

-- ============================================================================
-- 3. CONTACTS, BLOCKS, REPORTS, MESSAGE REQUESTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  contact_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  nickname TEXT,
  phone_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(owner_id, contact_user_id)
);
CREATE INDEX IF NOT EXISTS idx_contacts_owner ON public.contacts(owner_id);
CREATE INDEX IF NOT EXISTS idx_contacts_phone_hash ON public.contacts(phone_hash) WHERE phone_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX IF NOT EXISTS idx_blocks_blocker ON public.blocks(blocker_id);
CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON public.blocks(blocked_id);

CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reported_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'resolved', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reports_reporter ON public.reports(reporter_id);

CREATE TABLE IF NOT EXISTS public.message_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  chat_id UUID NOT NULL REFERENCES public.personal_chats(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'blocked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(sender_id, recipient_id)
);
CREATE INDEX IF NOT EXISTS idx_message_requests_recipient ON public.message_requests(recipient_id, status);

-- ============================================================================
-- 4. DEVICE TOKENS & USER SESSIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.device_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('web', 'android', 'ios')),
  device_name TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, token)
);
CREATE INDEX IF NOT EXISTS idx_device_tokens_user ON public.device_tokens(user_id) WHERE is_active = true;

CREATE TABLE IF NOT EXISTS public.user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  device_name TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('web', 'android', 'ios')),
  ip_address TEXT,
  user_agent TEXT,
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON public.user_sessions(user_id);

-- ============================================================================
-- 5. HELPER FUNCTIONS & RLS FOR NEW TABLES
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_personal_chat_member(check_chat_id UUID, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.personal_chat_members
    WHERE chat_id = check_chat_id AND user_id = check_user_id
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_blocked_between(user_a UUID, user_b UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.blocks
    WHERE (blocker_id = user_a AND blocked_id = user_b)
       OR (blocker_id = user_b AND blocked_id = user_a)
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

ALTER TABLE public.personal_chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personal_chat_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;

-- personal_chats
CREATE POLICY personal_chats_select_member ON public.personal_chats
  FOR SELECT USING (public.is_personal_chat_member(id));

CREATE POLICY personal_chats_insert_auth ON public.personal_chats
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND created_by = auth.uid());

CREATE POLICY personal_chats_update_member ON public.personal_chats
  FOR UPDATE USING (public.is_personal_chat_member(id));

CREATE POLICY personal_chats_delete_creator ON public.personal_chats
  FOR DELETE USING (created_by = auth.uid());

-- personal_chat_members
CREATE POLICY pcm_select_member ON public.personal_chat_members
  FOR SELECT USING (public.is_personal_chat_member(chat_id));

CREATE POLICY pcm_insert_creator_or_admin ON public.personal_chat_members
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL AND (
      user_id = auth.uid() OR
      EXISTS (
        SELECT 1 FROM public.personal_chats pc
        WHERE pc.id = chat_id AND pc.created_by = auth.uid()
      ) OR
      EXISTS (
        SELECT 1 FROM public.personal_chat_members m
        WHERE m.chat_id = personal_chat_members.chat_id AND m.user_id = auth.uid() AND m.role = 'admin'
      )
    )
  );

CREATE POLICY pcm_update_self ON public.personal_chat_members
  FOR UPDATE USING (user_id = auth.uid());

CREATE POLICY pcm_delete_self_or_admin ON public.personal_chat_members
  FOR DELETE USING (user_id = auth.uid());

-- contacts
CREATE POLICY contacts_own ON public.contacts
  FOR ALL USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

-- blocks
CREATE POLICY blocks_select_involved ON public.blocks
  FOR SELECT USING (blocker_id = auth.uid() OR blocked_id = auth.uid());

CREATE POLICY blocks_insert_own ON public.blocks
  FOR INSERT WITH CHECK (blocker_id = auth.uid());

CREATE POLICY blocks_delete_own ON public.blocks
  FOR DELETE USING (blocker_id = auth.uid());

-- reports
CREATE POLICY reports_insert_own ON public.reports
  FOR INSERT WITH CHECK (reporter_id = auth.uid());

CREATE POLICY reports_select_own ON public.reports
  FOR SELECT USING (reporter_id = auth.uid());

-- message_requests
CREATE POLICY message_requests_select_involved ON public.message_requests
  FOR SELECT USING (sender_id = auth.uid() OR recipient_id = auth.uid());

CREATE POLICY message_requests_insert_sender ON public.message_requests
  FOR INSERT WITH CHECK (
    sender_id = auth.uid() AND NOT public.is_blocked_between(sender_id, recipient_id)
  );

CREATE POLICY message_requests_update_recipient ON public.message_requests
  FOR UPDATE USING (recipient_id = auth.uid());

-- device_tokens & user_sessions
CREATE POLICY device_tokens_own ON public.device_tokens
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY user_sessions_own ON public.user_sessions
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ============================================================================
-- 6. RPC: FIND OR CREATE 1:1 PERSONAL CHAT (RESPECTING BLOCKS)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.start_personal_chat(p_other_user_id UUID)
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

-- Enable realtime on new tables
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['personal_chats', 'personal_chat_members', 'message_requests']
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;
