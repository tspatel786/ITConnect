-- Migration 012: Fix private channel creator RLS, super admin reports RLS, and real-time notification triggers

-- ============================================================================
-- 1. FIX PRIVATE CHANNEL CREATOR INSERT POLICY ON channel_members
-- ============================================================================

DROP POLICY IF EXISTS channel_members_insert_join_or_add ON public.channel_members;
CREATE POLICY channel_members_insert_join_or_add ON public.channel_members
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.channels c
      WHERE c.id = channel_members.channel_id
        AND (
          (NOT c.is_private AND channel_members.user_id = auth.uid() AND public.is_workspace_member(c.workspace_id))
          OR (c.created_by = auth.uid() AND public.is_workspace_member(c.workspace_id))
          OR (
            c.is_private AND EXISTS (
              SELECT 1 FROM public.channel_members cm2
              WHERE cm2.channel_id = c.id
                AND cm2.user_id = auth.uid()
                AND cm2.role = 'admin'::public.channel_role
            )
          )
          OR (public.get_workspace_role(c.workspace_id) = 'admin'::public.workspace_role)
        )
    )
  );

-- ============================================================================
-- 2. ALLOW SUPER ADMINS TO VIEW AND RESOLVE SAFETY REPORTS
-- ============================================================================

DROP POLICY IF EXISTS reports_select_super_admin ON public.reports;
CREATE POLICY reports_select_super_admin ON public.reports
  FOR SELECT USING (public.is_super_admin());

DROP POLICY IF EXISTS reports_update_super_admin ON public.reports;
CREATE POLICY reports_update_super_admin ON public.reports
  FOR UPDATE USING (public.is_super_admin());

-- ============================================================================
-- 3. AUTOMATIC NOTIFICATION TRIGGERS (MENTIONS, DMs, PERSONAL CHATS, REPLIES)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.notify_on_mention()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sender_id UUID;
  v_sender_name TEXT;
  v_preview TEXT;
BEGIN
  SELECT m.sender_id, LEFT(COALESCE(m.content, ''), 120)
  INTO v_sender_id, v_preview
  FROM public.messages m
  WHERE m.id = NEW.message_id;

  IF v_sender_id IS NULL OR v_sender_id = NEW.mentioned_user_id THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(p.full_name, 'Someone') INTO v_sender_name
  FROM public.profiles p
  WHERE p.id = v_sender_id;

  INSERT INTO public.notifications (user_id, type, title, body, data)
  VALUES (
    NEW.mentioned_user_id,
    'mention'::public.notification_type,
    v_sender_name || ' mentioned you',
    v_preview,
    jsonb_build_object(
      'message_id', NEW.message_id,
      'channel_id', NEW.channel_id,
      'conversation_id', NEW.direct_conversation_id,
      'personal_chat_id', NEW.personal_chat_id
    )
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_mention ON public.mentions;
CREATE TRIGGER trg_notify_on_mention
  AFTER INSERT ON public.mentions
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_mention();

CREATE OR REPLACE FUNCTION public.notify_on_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sender_name TEXT;
  v_preview TEXT;
  v_parent_sender UUID;
BEGIN
  IF NEW.is_deleted THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(p.full_name, 'Someone') INTO v_sender_name
  FROM public.profiles p
  WHERE p.id = NEW.sender_id;

  v_preview := LEFT(COALESCE(NEW.content, ''), 120);

  -- 1. Workspace Direct Conversation (1:1 or Group DM)
  IF NEW.conversation_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, title, body, data)
    SELECT
      dcm.user_id,
      'message'::public.notification_type,
      'New message from ' || v_sender_name,
      v_preview,
      jsonb_build_object('message_id', NEW.id, 'conversation_id', NEW.conversation_id)
    FROM public.direct_conversation_members dcm
    WHERE dcm.conversation_id = NEW.conversation_id
      AND dcm.user_id <> NEW.sender_id;
  END IF;

  -- 2. Personal Chat (respects is_muted)
  IF NEW.personal_chat_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, title, body, data)
    SELECT
      pcm.user_id,
      'message'::public.notification_type,
      v_sender_name,
      v_preview,
      jsonb_build_object('message_id', NEW.id, 'personal_chat_id', NEW.personal_chat_id)
    FROM public.personal_chat_members pcm
    WHERE pcm.chat_id = NEW.personal_chat_id
      AND pcm.user_id <> NEW.sender_id
      AND COALESCE(pcm.is_muted, false) = false;
  END IF;

  -- 3. Thread reply in channel/group
  IF NEW.parent_id IS NOT NULL AND (NEW.channel_id IS NOT NULL OR NEW.group_id IS NOT NULL) THEN
    SELECT m.sender_id INTO v_parent_sender
    FROM public.messages m
    WHERE m.id = NEW.parent_id;

    IF v_parent_sender IS NOT NULL AND v_parent_sender <> NEW.sender_id THEN
      INSERT INTO public.notifications (user_id, type, title, body, data)
      VALUES (
        v_parent_sender,
        'message'::public.notification_type,
        v_sender_name || ' replied to your thread',
        v_preview,
        jsonb_build_object(
          'message_id', NEW.id,
          'parent_id', NEW.parent_id,
          'channel_id', NEW.channel_id,
          'group_id', NEW.group_id
        )
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_message ON public.messages;
CREATE TRIGGER trg_notify_on_message
  AFTER INSERT ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_message();
