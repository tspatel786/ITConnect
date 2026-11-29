-- Migration 010: Advanced SaaS Features (Phase 3)
-- 1. Disappearing messages automated cleanup
-- 2. 24h User Stories / Status Updates
-- 3. Channel Archive & Guest Role Restriction

-- ============================================================================
-- 1. DISAPPEARING MESSAGES AUTOMATED FUNCTION
-- ============================================================================

CREATE OR REPLACE FUNCTION public.cleanup_expired_disappearing_messages()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  WITH expired_msgs AS (
    SELECT m.id
    FROM public.messages m
    JOIN public.personal_chats pc ON pc.id = m.personal_chat_id
    WHERE pc.disappearing_seconds > 0
      AND m.created_at < (NOW() - (pc.disappearing_seconds || ' seconds')::INTERVAL)
      AND m.is_deleted = false
  )
  UPDATE public.messages
  SET is_deleted = true, content = 'This message has disappeared.'
  WHERE id IN (SELECT id FROM expired_msgs);

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- ============================================================================
-- 2. 24-HOUR USER STORIES / STATUS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.user_stories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  media_url TEXT,
  caption TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours')
);

CREATE INDEX IF NOT EXISTS idx_user_stories_user ON public.user_stories(user_id);
CREATE INDEX IF NOT EXISTS idx_user_stories_expires ON public.user_stories(expires_at DESC);

ALTER TABLE public.user_stories ENABLE ROW LEVEL SECURITY;

CREATE POLICY user_stories_select_active ON public.user_stories
  FOR SELECT USING (
    expires_at > NOW() AND
    auth.uid() IS NOT NULL AND
    NOT public.is_blocked_between(user_id, auth.uid())
  );

CREATE POLICY user_stories_insert_own ON public.user_stories
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY user_stories_delete_own ON public.user_stories
  FOR DELETE USING (user_id = auth.uid());

-- Realtime publication for user_stories
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'user_stories'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_stories;
  END IF;
END $$;

-- ============================================================================
-- 3. CHANNEL ARCHIVE & RESTRICTED GUESTS
-- ============================================================================

ALTER TABLE public.channels
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.is_workspace_guest(check_workspace_id UUID, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workspace_members
    WHERE workspace_id = check_workspace_id AND user_id = check_user_id AND role = 'guest'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;
