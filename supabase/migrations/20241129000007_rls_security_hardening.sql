-- Migration 007: RLS & Storage Security Hardening (Gap C24)
-- Tightens overly permissive policies from migrations 002 & 004 and adds personal_chat_id support to messages.

-- ============================================================================
-- 1. PROFILES: REQUIRE AUTHENTICATED USER (NO ANON ENUMERATION)
-- ============================================================================

DROP POLICY IF EXISTS profiles_select_all ON public.profiles;
CREATE POLICY profiles_select_authenticated ON public.profiles
  FOR SELECT USING (auth.uid() IS NOT NULL);

-- ============================================================================
-- 2. MESSAGES: INCLUDE PERSONAL CHATS & BLOCK CHECK
-- ============================================================================

DROP POLICY IF EXISTS messages_select_accessible ON public.messages;
CREATE POLICY messages_select_accessible ON public.messages
  FOR SELECT USING (
    (channel_id IS NOT NULL AND public.is_channel_member(channel_id)) OR
    (group_id IS NOT NULL AND public.is_group_member(group_id)) OR
    (conversation_id IS NOT NULL AND public.is_direct_conversation_member(conversation_id)) OR
    (personal_chat_id IS NOT NULL AND public.is_personal_chat_member(personal_chat_id))
  );

DROP POLICY IF EXISTS messages_insert_member ON public.messages;
CREATE POLICY messages_insert_member ON public.messages
  FOR INSERT WITH CHECK (
    sender_id = auth.uid() AND (
      (channel_id IS NOT NULL AND public.is_channel_member(channel_id)) OR
      (group_id IS NOT NULL AND public.is_group_member(group_id)) OR
      (conversation_id IS NOT NULL AND public.is_direct_conversation_member(conversation_id)) OR
      (personal_chat_id IS NOT NULL AND public.is_personal_chat_member(personal_chat_id))
    )
  );

-- ============================================================================
-- 3. AUDIT LOGS & NOTIFICATIONS HARDENING
-- ============================================================================

DROP POLICY IF EXISTS audit_logs_insert_auth ON public.audit_logs;
CREATE POLICY audit_logs_insert_org_member ON public.audit_logs
  FOR INSERT WITH CHECK (
    user_id = auth.uid() AND public.is_org_member(org_id)
  );

DROP POLICY IF EXISTS notifications_insert_auth ON public.notifications;
CREATE POLICY notifications_insert_self_or_colleague ON public.notifications
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL AND (
      user_id = auth.uid() OR
      EXISTS (
        SELECT 1 FROM public.org_members om1
        JOIN public.org_members om2 ON om1.org_id = om2.org_id
        WHERE om1.user_id = auth.uid() AND om2.user_id = notifications.user_id
      ) OR
      EXISTS (
        SELECT 1 FROM public.personal_chat_members pcm1
        JOIN public.personal_chat_members pcm2 ON pcm1.chat_id = pcm2.chat_id
        WHERE pcm1.user_id = auth.uid() AND pcm2.user_id = notifications.user_id
      )
    )
  );

-- ============================================================================
-- 4. STORAGE BUCKET POLICIES HARDENING
-- ============================================================================

DROP POLICY IF EXISTS "Users can update their message attachments" ON storage.objects;
CREATE POLICY "Users can update their message attachments"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'message-attachments' AND owner = auth.uid());

DROP POLICY IF EXISTS "Users can delete their message attachments" ON storage.objects;
CREATE POLICY "Users can delete their message attachments"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'message-attachments' AND owner = auth.uid());

DROP POLICY IF EXISTS "Meeting hosts can update recordings" ON storage.objects;
CREATE POLICY "Meeting hosts can update recordings"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'meeting-recordings' AND owner = auth.uid());

DROP POLICY IF EXISTS "Meeting hosts can delete recordings" ON storage.objects;
CREATE POLICY "Meeting hosts can delete recordings"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'meeting-recordings' AND owner = auth.uid());
