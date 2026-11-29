-- Migration 008: Message Receipts, Mentions, Pinned Messages, Starred Messages
-- Phase 2 of ITConnect expansion
-- DO NOT EDIT existing migrations (001-007)

-- ============================================================
-- 1. MESSAGE RECEIPTS (C11 - message ticks: sent/delivered/read)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.message_receipts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id      UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  delivered_at    TIMESTAMPTZ,
  read_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (message_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_msg_receipts_msg ON public.message_receipts(message_id);
CREATE INDEX IF NOT EXISTS idx_msg_receipts_user ON public.message_receipts(user_id);

-- RLS
ALTER TABLE public.message_receipts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "receipts_select_own" ON public.message_receipts
  FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "receipts_insert_own" ON public.message_receipts
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "receipts_update_own" ON public.message_receipts
  FOR UPDATE USING (user_id = auth.uid());

-- ============================================================
-- 2. MENTIONS (C12 - @mentions in messages)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.mentions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id      UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  mentioned_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  channel_id      UUID REFERENCES public.channels(id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES public.conversations(id) ON DELETE CASCADE,
  personal_chat_id UUID REFERENCES public.personal_chats(id) ON DELETE CASCADE,
  is_read         BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mentions_user ON public.mentions(mentioned_user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_mentions_message ON public.mentions(message_id);

ALTER TABLE public.mentions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "mentions_select_own" ON public.mentions
  FOR SELECT USING (mentioned_user_id = auth.uid());
CREATE POLICY "mentions_insert_auth" ON public.mentions
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "mentions_update_own" ON public.mentions
  FOR UPDATE USING (mentioned_user_id = auth.uid());

-- ============================================================
-- 3. PINNED MESSAGES (C13)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.pinned_messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id      UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  channel_id      UUID REFERENCES public.channels(id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES public.conversations(id) ON DELETE CASCADE,
  personal_chat_id UUID REFERENCES public.personal_chats(id) ON DELETE CASCADE,
  pinned_by       UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Exactly one context must be set
  CONSTRAINT pinned_one_context CHECK (
    (channel_id IS NOT NULL)::INT +
    (conversation_id IS NOT NULL)::INT +
    (personal_chat_id IS NOT NULL)::INT = 1
  )
);
CREATE INDEX IF NOT EXISTS idx_pinned_channel ON public.pinned_messages(channel_id);
CREATE INDEX IF NOT EXISTS idx_pinned_conv ON public.pinned_messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_pinned_personal ON public.pinned_messages(personal_chat_id);

ALTER TABLE public.pinned_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pinned_select_auth" ON public.pinned_messages
  FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "pinned_insert_auth" ON public.pinned_messages
  FOR INSERT WITH CHECK (pinned_by = auth.uid());
CREATE POLICY "pinned_delete_pinner" ON public.pinned_messages
  FOR DELETE USING (pinned_by = auth.uid());

-- ============================================================
-- 4. STARRED MESSAGES (C13)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.starred_messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id      UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (message_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_starred_user ON public.starred_messages(user_id);

ALTER TABLE public.starred_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "starred_select_own" ON public.starred_messages
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "starred_insert_own" ON public.starred_messages
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "starred_delete_own" ON public.starred_messages
  FOR DELETE USING (user_id = auth.uid());

-- ============================================================
-- 5. FORWARDED MESSAGES (C13)
-- ============================================================
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS forwarded_from UUID REFERENCES public.messages(id) ON DELETE SET NULL;

-- ============================================================
-- 6. DISAPPEARING MESSAGES (B4)
-- ============================================================
ALTER TABLE public.personal_chats
  ADD COLUMN IF NOT EXISTS disappearing_seconds INT DEFAULT NULL;
  -- NULL = off, 86400 = 24h, 604800 = 7 days

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ DEFAULT NULL;

-- Auto-expire function (called by pg_cron or manual cleanup)
CREATE OR REPLACE FUNCTION public.expire_disappearing_messages()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  UPDATE public.messages SET is_deleted = TRUE
  WHERE expires_at IS NOT NULL AND expires_at < NOW() AND is_deleted = FALSE;
END;
$$;

-- ============================================================
-- 7. LINK PREVIEWS (C14)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.link_previews (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id  UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  url         TEXT NOT NULL,
  title       TEXT,
  description TEXT,
  image_url   TEXT,
  domain      TEXT,
  fetched_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_link_previews_msg ON public.link_previews(message_id);

ALTER TABLE public.link_previews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "link_previews_select_auth" ON public.link_previews
  FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "link_previews_insert_auth" ON public.link_previews
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- ============================================================
-- 8. MESSAGE PAGINATION INDEX (C17)
-- ============================================================
-- Ensure efficient cursor-based pagination
CREATE INDEX IF NOT EXISTS idx_messages_channel_created
  ON public.messages(channel_id, created_at DESC)
  WHERE channel_id IS NOT NULL AND is_deleted = FALSE;

CREATE INDEX IF NOT EXISTS idx_messages_conv_created
  ON public.messages(conversation_id, created_at DESC)
  WHERE conversation_id IS NOT NULL AND is_deleted = FALSE;

CREATE INDEX IF NOT EXISTS idx_messages_personal_created
  ON public.messages(personal_chat_id, created_at DESC)
  WHERE personal_chat_id IS NOT NULL AND is_deleted = FALSE;

-- ============================================================
-- 9. REALTIME PUBLICATIONS
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'message_receipts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.message_receipts;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'mentions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.mentions;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'pinned_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.pinned_messages;
  END IF;
END $$;

-- ============================================================
-- 10. HELPER: Mark messages read (batch)
-- ============================================================
CREATE OR REPLACE FUNCTION public.mark_messages_read(
  p_user_id UUID,
  p_message_ids UUID[]
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO public.message_receipts (message_id, user_id, read_at)
  SELECT unnest(p_message_ids), p_user_id, NOW()
  ON CONFLICT (message_id, user_id) DO UPDATE
    SET read_at = COALESCE(message_receipts.read_at, EXCLUDED.read_at);
END;
$$;

-- ============================================================
-- 11. HELPER: Get unread mention count
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_unread_mention_count(p_user_id UUID)
RETURNS INT LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT COUNT(*)::INT FROM public.mentions
  WHERE mentioned_user_id = p_user_id AND is_read = FALSE;
$$;
