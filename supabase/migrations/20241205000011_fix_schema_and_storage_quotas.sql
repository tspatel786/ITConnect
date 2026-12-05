-- Migration 011: Fix Migration 008 FK/Column Mismatch, Storage Quota Enforcement & Platform Controls
-- Safe, idempotent migration (does not modify existing migrations 001-010)

-- ============================================================================
-- 1. FIX mentions & pinned_messages TABLES (direct_conversation_id vs non-existent conversations)
-- ============================================================================

-- Ensure mentions exists and has direct_conversation_id referencing direct_conversations(id)
CREATE TABLE IF NOT EXISTS public.mentions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  mentioned_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  channel_id UUID REFERENCES public.channels(id) ON DELETE CASCADE,
  direct_conversation_id UUID REFERENCES public.direct_conversations(id) ON DELETE CASCADE,
  personal_chat_id UUID REFERENCES public.personal_chats(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  -- Add direct_conversation_id if missing (e.g. if table existed with conversation_id)
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'mentions' AND column_name = 'direct_conversation_id'
  ) THEN
    ALTER TABLE public.mentions
      ADD COLUMN direct_conversation_id UUID REFERENCES public.direct_conversations(id) ON DELETE CASCADE;
  END IF;
END $$;

ALTER TABLE public.mentions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'mentions' AND policyname = 'mentions_select_own') THEN
    CREATE POLICY "mentions_select_own" ON public.mentions FOR SELECT USING (mentioned_user_id = auth.uid());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'mentions' AND policyname = 'mentions_insert_auth') THEN
    CREATE POLICY "mentions_insert_auth" ON public.mentions FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'mentions' AND policyname = 'mentions_update_own') THEN
    CREATE POLICY "mentions_update_own" ON public.mentions FOR UPDATE USING (mentioned_user_id = auth.uid());
  END IF;
END $$;

-- Ensure pinned_messages exists and has direct_conversation_id referencing direct_conversations(id)
CREATE TABLE IF NOT EXISTS public.pinned_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  channel_id UUID REFERENCES public.channels(id) ON DELETE CASCADE,
  direct_conversation_id UUID REFERENCES public.direct_conversations(id) ON DELETE CASCADE,
  personal_chat_id UUID REFERENCES public.personal_chats(id) ON DELETE CASCADE,
  pinned_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT pinned_one_context CHECK (
    (channel_id IS NOT NULL)::INT +
    (direct_conversation_id IS NOT NULL)::INT +
    (personal_chat_id IS NOT NULL)::INT = 1
  )
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pinned_messages' AND column_name = 'direct_conversation_id'
  ) THEN
    ALTER TABLE public.pinned_messages DROP CONSTRAINT IF EXISTS pinned_one_context;
    ALTER TABLE public.pinned_messages
      ADD COLUMN direct_conversation_id UUID REFERENCES public.direct_conversations(id) ON DELETE CASCADE;
    ALTER TABLE public.pinned_messages ADD CONSTRAINT pinned_one_context CHECK (
      (channel_id IS NOT NULL)::INT +
      (COALESCE(direct_conversation_id, conversation_id) IS NOT NULL)::INT +
      (personal_chat_id IS NOT NULL)::INT = 1
    );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_pinned_direct_conv ON public.pinned_messages(direct_conversation_id);

ALTER TABLE public.pinned_messages ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'pinned_messages' AND policyname = 'pinned_select_auth') THEN
    CREATE POLICY "pinned_select_auth" ON public.pinned_messages FOR SELECT USING (auth.uid() IS NOT NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'pinned_messages' AND policyname = 'pinned_insert_auth') THEN
    CREATE POLICY "pinned_insert_auth" ON public.pinned_messages FOR INSERT WITH CHECK (pinned_by = auth.uid());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'pinned_messages' AND policyname = 'pinned_delete_pinner') THEN
    CREATE POLICY "pinned_delete_pinner" ON public.pinned_messages FOR DELETE USING (pinned_by = auth.uid());
  END IF;
END $$;

-- ============================================================================
-- 2. ATOMIC STORAGE QUOTA ENFORCEMENT (BUG-11)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_org_storage_used_bytes(p_org_id UUID)
RETURNS BIGINT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(SUM(ma.file_size), 0)::BIGINT
  FROM public.message_attachments ma
  JOIN public.messages m ON m.id = ma.message_id
  LEFT JOIN public.channels c ON c.id = m.channel_id
  LEFT JOIN public.groups g ON g.id = m.group_id
  LEFT JOIN public.direct_conversations dc ON dc.id = m.conversation_id
  JOIN public.workspaces w ON w.id = COALESCE(c.workspace_id, g.workspace_id, dc.workspace_id)
  WHERE w.org_id = p_org_id;
$$;

CREATE OR REPLACE FUNCTION public.enforce_org_storage_quota()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id UUID;
  v_limit_mb BIGINT;
  v_used_bytes BIGINT;
BEGIN
  SELECT w.org_id INTO v_org_id
  FROM public.messages m
  LEFT JOIN public.channels c ON c.id = m.channel_id
  LEFT JOIN public.groups g ON g.id = m.group_id
  LEFT JOIN public.direct_conversations dc ON dc.id = m.conversation_id
  JOIN public.workspaces w ON w.id = COALESCE(c.workspace_id, g.workspace_id, dc.workspace_id)
  WHERE m.id = NEW.message_id
  LIMIT 1;

  IF v_org_id IS NULL THEN
    -- Personal chat attachment (not bound to an organization quota)
    RETURN NEW;
  END IF;

  SELECT COALESCE(os.storage_limit_mb, 5120) INTO v_limit_mb
  FROM public.org_settings os
  WHERE os.org_id = v_org_id;

  IF v_limit_mb IS NOT NULL AND v_limit_mb > 0 THEN
    v_used_bytes := public.get_org_storage_used_bytes(v_org_id);
    IF (v_used_bytes + COALESCE(NEW.file_size, 0)) > (v_limit_mb * 1024 * 1024) THEN
      RAISE EXCEPTION 'Organization storage quota exceeded (% MB limit). Please upgrade your plan or free up space.', v_limit_mb;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_org_storage_quota ON public.message_attachments;
CREATE TRIGGER trg_enforce_org_storage_quota
  BEFORE INSERT ON public.message_attachments
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_org_storage_quota();

-- ============================================================================
-- 3. PLATFORM SETTINGS & SUPER ADMIN GOVERNANCE
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.platform_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS platform_settings_select_auth ON public.platform_settings;
CREATE POLICY platform_settings_select_auth ON public.platform_settings
  FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS platform_settings_write_super ON public.platform_settings;
CREATE POLICY platform_settings_write_super ON public.platform_settings
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

INSERT INTO public.platform_settings (key, value)
VALUES ('maintenance_mode', '{"enabled": false, "message": "Scheduled maintenance in progress."}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Emergency session revocation helper for super admins
CREATE OR REPLACE FUNCTION public.revoke_all_user_sessions()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: Super admin clearance required';
  END IF;

  UPDATE public.user_sessions
  SET revoked_at = NOW()
  WHERE revoked_at IS NULL;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- ============================================================================
-- 4. USER STORIES STORAGE BUCKET & DISAPPEARING MESSAGES HELPER
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('stories', 'stories', true, 15728640, ARRAY['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/webm'])
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Stories media readable by authenticated users') THEN
    CREATE POLICY "Stories media readable by authenticated users"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'stories' AND auth.role() = 'authenticated');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Users can upload own stories') THEN
    CREATE POLICY "Users can upload own stories"
      ON storage.objects FOR INSERT
      WITH CHECK (bucket_id = 'stories' AND (storage.foldername(name))[1] = auth.uid()::text);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Users can delete own stories') THEN
    CREATE POLICY "Users can delete own stories"
      ON storage.objects FOR DELETE
      USING (bucket_id = 'stories' AND (storage.foldername(name))[1] = auth.uid()::text);
  END IF;
END $$;
