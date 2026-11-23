-- Migration 002: Row Level Security (RLS) Policies
-- Enables RLS on all 27 tables and establishes comprehensive access policies.

-- ============================================================================
-- HELPER FUNCTIONS FOR RLS (SECURITY DEFINER to avoid recursion)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_org_member(check_org_id UUID, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.org_members
    WHERE org_id = check_org_id AND user_id = check_user_id
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.get_org_role(check_org_id UUID, check_user_id UUID DEFAULT auth.uid())
RETURNS public.org_role AS $$
  SELECT role FROM public.org_members
  WHERE org_id = check_org_id AND user_id = check_user_id
  LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_workspace_member(check_workspace_id UUID, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workspace_members
    WHERE workspace_id = check_workspace_id AND user_id = check_user_id
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.get_workspace_role(check_workspace_id UUID, check_user_id UUID DEFAULT auth.uid())
RETURNS public.workspace_role AS $$
  SELECT role FROM public.workspace_members
  WHERE workspace_id = check_workspace_id AND user_id = check_user_id
  LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_channel_member(check_channel_id UUID, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.channel_members
    WHERE channel_id = check_channel_id AND user_id = check_user_id
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_group_member(check_group_id UUID, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = check_group_id AND user_id = check_user_id
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_direct_conversation_member(check_conversation_id UUID, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.direct_conversation_members
    WHERE conversation_id = check_conversation_id AND user_id = check_user_id
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ============================================================================
-- ENABLE RLS ON ALL TABLES
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_branding ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.department_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.direct_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.direct_conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_presence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 1. PROFILES POLICIES
-- ============================================================================

CREATE POLICY profiles_select_all
  ON public.profiles FOR SELECT
  USING (true);

CREATE POLICY profiles_insert_own
  ON public.profiles FOR INSERT
  WITH CHECK (id = auth.uid());

CREATE POLICY profiles_update_own
  ON public.profiles FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- ============================================================================
-- 2. ORGANIZATIONS POLICIES
-- ============================================================================

CREATE POLICY organizations_select_member
  ON public.organizations FOR SELECT
  USING (public.is_org_member(id));

CREATE POLICY organizations_insert_auth
  ON public.organizations FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND created_by = auth.uid());

CREATE POLICY organizations_update_admin
  ON public.organizations FOR UPDATE
  USING (public.get_org_role(id) IN ('owner', 'admin'))
  WITH CHECK (public.get_org_role(id) IN ('owner', 'admin'));

CREATE POLICY organizations_delete_owner
  ON public.organizations FOR DELETE
  USING (public.get_org_role(id) = 'owner');

-- ============================================================================
-- 3. ORG_MEMBERS POLICIES
-- ============================================================================

CREATE POLICY org_members_select_colleagues
  ON public.org_members FOR SELECT
  USING (public.is_org_member(org_id));

CREATE POLICY org_members_insert_admin
  ON public.org_members FOR INSERT
  WITH CHECK (public.get_org_role(org_id) IN ('owner', 'admin'));

CREATE POLICY org_members_update_admin
  ON public.org_members FOR UPDATE
  USING (public.get_org_role(org_id) IN ('owner', 'admin'))
  WITH CHECK (public.get_org_role(org_id) IN ('owner', 'admin'));

CREATE POLICY org_members_delete_admin
  ON public.org_members FOR DELETE
  USING (
    public.get_org_role(org_id) IN ('owner', 'admin') AND
    (role != 'owner' OR (
      SELECT count(*) FROM public.org_members om
      WHERE om.org_id = org_members.org_id AND om.role = 'owner'
    ) > 1)
  );

-- ============================================================================
-- 4. ORG_SETTINGS POLICIES
-- ============================================================================

CREATE POLICY org_settings_select_member
  ON public.org_settings FOR SELECT
  USING (public.is_org_member(org_id));

CREATE POLICY org_settings_insert_admin
  ON public.org_settings FOR INSERT
  WITH CHECK (public.get_org_role(org_id) IN ('owner', 'admin'));

CREATE POLICY org_settings_update_admin
  ON public.org_settings FOR UPDATE
  USING (public.get_org_role(org_id) IN ('owner', 'admin'))
  WITH CHECK (public.get_org_role(org_id) IN ('owner', 'admin'));

CREATE POLICY org_settings_delete_owner
  ON public.org_settings FOR DELETE
  USING (public.get_org_role(org_id) = 'owner');

-- ============================================================================
-- 5. ORG_BRANDING POLICIES
-- ============================================================================

CREATE POLICY org_branding_select_member
  ON public.org_branding FOR SELECT
  USING (public.is_org_member(org_id));

CREATE POLICY org_branding_insert_admin
  ON public.org_branding FOR INSERT
  WITH CHECK (public.get_org_role(org_id) IN ('owner', 'admin'));

CREATE POLICY org_branding_update_admin
  ON public.org_branding FOR UPDATE
  USING (public.get_org_role(org_id) IN ('owner', 'admin'))
  WITH CHECK (public.get_org_role(org_id) IN ('owner', 'admin'));

CREATE POLICY org_branding_delete_owner
  ON public.org_branding FOR DELETE
  USING (public.get_org_role(org_id) = 'owner');

-- ============================================================================
-- 6. WORKSPACES POLICIES
-- ============================================================================

CREATE POLICY workspaces_select_member
  ON public.workspaces FOR SELECT
  USING (
    public.is_workspace_member(id) OR
    public.get_org_role(org_id) IN ('owner', 'admin')
  );

CREATE POLICY workspaces_insert_org_admin
  ON public.workspaces FOR INSERT
  WITH CHECK (public.get_org_role(org_id) IN ('owner', 'admin'));

CREATE POLICY workspaces_update_ws_admin
  ON public.workspaces FOR UPDATE
  USING (
    public.get_workspace_role(id) = 'admin' OR
    public.get_org_role(org_id) IN ('owner', 'admin')
  )
  WITH CHECK (
    public.get_workspace_role(id) = 'admin' OR
    public.get_org_role(org_id) IN ('owner', 'admin')
  );

CREATE POLICY workspaces_delete_org_admin
  ON public.workspaces FOR DELETE
  USING (public.get_org_role(org_id) IN ('owner', 'admin'));

-- ============================================================================
-- 7. WORKSPACE_MEMBERS POLICIES
-- ============================================================================

CREATE POLICY workspace_members_select_colleagues
  ON public.workspace_members FOR SELECT
  USING (public.is_workspace_member(workspace_id));

CREATE POLICY workspace_members_insert_admin
  ON public.workspace_members FOR INSERT
  WITH CHECK (
    public.get_workspace_role(workspace_id) = 'admin' OR
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = workspace_members.workspace_id AND public.get_org_role(w.org_id) IN ('owner', 'admin')
    )
  );

CREATE POLICY workspace_members_update_admin
  ON public.workspace_members FOR UPDATE
  USING (public.get_workspace_role(workspace_id) = 'admin')
  WITH CHECK (public.get_workspace_role(workspace_id) = 'admin');

CREATE POLICY workspace_members_delete_admin_or_self
  ON public.workspace_members FOR DELETE
  USING (
    user_id = auth.uid() OR
    (
      public.get_workspace_role(workspace_id) = 'admin' AND
      (role != 'admin' OR (
        SELECT count(*) FROM public.workspace_members wm
        WHERE wm.workspace_id = workspace_members.workspace_id AND wm.role = 'admin'
      ) > 1)
    )
  );

-- ============================================================================
-- 8. DEPARTMENTS POLICIES
-- ============================================================================

CREATE POLICY departments_select_ws_member
  ON public.departments FOR SELECT
  USING (public.is_workspace_member(workspace_id));

CREATE POLICY departments_insert_ws_admin
  ON public.departments FOR INSERT
  WITH CHECK (public.get_workspace_role(workspace_id) = 'admin');

CREATE POLICY departments_update_ws_admin
  ON public.departments FOR UPDATE
  USING (public.get_workspace_role(workspace_id) = 'admin')
  WITH CHECK (public.get_workspace_role(workspace_id) = 'admin');

CREATE POLICY departments_delete_ws_admin
  ON public.departments FOR DELETE
  USING (public.get_workspace_role(workspace_id) = 'admin');

-- ============================================================================
-- 9. DEPARTMENT_MEMBERS POLICIES
-- ============================================================================

CREATE POLICY department_members_select_colleagues
  ON public.department_members FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.departments d
      WHERE d.id = department_members.department_id AND public.is_workspace_member(d.workspace_id)
    )
  );

CREATE POLICY department_members_insert_admin_or_head
  ON public.department_members FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.departments d
      WHERE d.id = department_members.department_id AND (
        public.get_workspace_role(d.workspace_id) = 'admin' OR
        EXISTS (
          SELECT 1 FROM public.department_members dm
          WHERE dm.department_id = d.id AND dm.user_id = auth.uid() AND dm.role = 'head'
        )
      )
    )
  );

CREATE POLICY department_members_update_admin_or_head
  ON public.department_members FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.departments d
      WHERE d.id = department_members.department_id AND (
        public.get_workspace_role(d.workspace_id) = 'admin' OR
        EXISTS (
          SELECT 1 FROM public.department_members dm
          WHERE dm.department_id = d.id AND dm.user_id = auth.uid() AND dm.role = 'head'
        )
      )
    )
  );

CREATE POLICY department_members_delete_admin_or_head
  ON public.department_members FOR DELETE
  USING (
    user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.departments d
      WHERE d.id = department_members.department_id AND (
        public.get_workspace_role(d.workspace_id) = 'admin' OR
        EXISTS (
          SELECT 1 FROM public.department_members dm
          WHERE dm.department_id = d.id AND dm.user_id = auth.uid() AND dm.role = 'head'
        )
      )
    )
  );

-- ============================================================================
-- 10. CHANNELS POLICIES
-- ============================================================================

CREATE POLICY channels_select_access
  ON public.channels FOR SELECT
  USING (
    public.is_workspace_member(workspace_id) AND
    (NOT is_private OR public.is_channel_member(id))
  );

CREATE POLICY channels_insert_ws_member
  ON public.channels FOR INSERT
  WITH CHECK (
    public.is_workspace_member(workspace_id) AND
    created_by = auth.uid()
  );

CREATE POLICY channels_update_admin
  ON public.channels FOR UPDATE
  USING (
    public.get_workspace_role(workspace_id) = 'admin' OR
    EXISTS (
      SELECT 1 FROM public.channel_members cm
      WHERE cm.channel_id = channels.id AND cm.user_id = auth.uid() AND cm.role = 'admin'
    )
  )
  WITH CHECK (
    public.get_workspace_role(workspace_id) = 'admin' OR
    EXISTS (
      SELECT 1 FROM public.channel_members cm
      WHERE cm.channel_id = channels.id AND cm.user_id = auth.uid() AND cm.role = 'admin'
    )
  );

CREATE POLICY channels_delete_ws_admin
  ON public.channels FOR DELETE
  USING (public.get_workspace_role(workspace_id) = 'admin');

-- ============================================================================
-- 11. CHANNEL_MEMBERS POLICIES
-- ============================================================================

CREATE POLICY channel_members_select_colleagues
  ON public.channel_members FOR SELECT
  USING (public.is_channel_member(channel_id));

CREATE POLICY channel_members_insert_join_or_add
  ON public.channel_members FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.channels c
      WHERE c.id = channel_members.channel_id AND (
        (NOT c.is_private AND channel_members.user_id = auth.uid() AND public.is_workspace_member(c.workspace_id)) OR
        (c.is_private AND EXISTS (
          SELECT 1 FROM public.channel_members cm2
          WHERE cm2.channel_id = c.id AND cm2.user_id = auth.uid() AND cm2.role = 'admin'
        )) OR
        public.get_workspace_role(c.workspace_id) = 'admin'
      )
    )
  );

CREATE POLICY channel_members_update_admin
  ON public.channel_members FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.channel_members cm
      WHERE cm.channel_id = channel_members.channel_id AND cm.user_id = auth.uid() AND cm.role = 'admin'
    )
  );

CREATE POLICY channel_members_delete_leave_or_kick
  ON public.channel_members FOR DELETE
  USING (
    user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.channel_members cm
      WHERE cm.channel_id = channel_members.channel_id AND cm.user_id = auth.uid() AND cm.role = 'admin'
    )
  );

-- ============================================================================
-- 12. GROUPS POLICIES
-- ============================================================================

CREATE POLICY groups_select_member
  ON public.groups FOR SELECT
  USING (public.is_group_member(id));

CREATE POLICY groups_insert_ws_member
  ON public.groups FOR INSERT
  WITH CHECK (
    public.is_workspace_member(workspace_id) AND
    created_by = auth.uid()
  );

CREATE POLICY groups_update_admin
  ON public.groups FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = groups.id AND gm.user_id = auth.uid() AND gm.role = 'admin'
    )
  );

CREATE POLICY groups_delete_admin
  ON public.groups FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = groups.id AND gm.user_id = auth.uid() AND gm.role = 'admin'
    )
  );

-- ============================================================================
-- 13. GROUP_MEMBERS POLICIES
-- ============================================================================

CREATE POLICY group_members_select_colleagues
  ON public.group_members FOR SELECT
  USING (public.is_group_member(group_id));

CREATE POLICY group_members_insert_admin
  ON public.group_members FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = group_members.group_id AND gm.user_id = auth.uid() AND gm.role = 'admin'
    ) OR
    EXISTS (
      SELECT 1 FROM public.groups g
      WHERE g.id = group_members.group_id AND g.created_by = auth.uid()
    )
  );

CREATE POLICY group_members_update_admin
  ON public.group_members FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = group_members.group_id AND gm.user_id = auth.uid() AND gm.role = 'admin'
    )
  );

CREATE POLICY group_members_delete_leave_or_kick
  ON public.group_members FOR DELETE
  USING (
    user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = group_members.group_id AND gm.user_id = auth.uid() AND gm.role = 'admin'
    )
  );

-- ============================================================================
-- 14. DIRECT_CONVERSATIONS POLICIES
-- ============================================================================

CREATE POLICY direct_conversations_select_member
  ON public.direct_conversations FOR SELECT
  USING (public.is_direct_conversation_member(id));

CREATE POLICY direct_conversations_insert_ws_member
  ON public.direct_conversations FOR INSERT
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY direct_conversations_update_member
  ON public.direct_conversations FOR UPDATE
  USING (public.is_direct_conversation_member(id));

CREATE POLICY direct_conversations_delete_member
  ON public.direct_conversations FOR DELETE
  USING (public.is_direct_conversation_member(id));

-- ============================================================================
-- 15. DIRECT_CONVERSATION_MEMBERS POLICIES
-- ============================================================================

CREATE POLICY dc_members_select_colleagues
  ON public.direct_conversation_members FOR SELECT
  USING (public.is_direct_conversation_member(conversation_id));

CREATE POLICY dc_members_insert_member_or_creator
  ON public.direct_conversation_members FOR INSERT
  WITH CHECK (
    user_id = auth.uid() OR
    public.is_direct_conversation_member(conversation_id) OR
    EXISTS (
      SELECT 1 FROM public.direct_conversations dc
      WHERE dc.id = direct_conversation_members.conversation_id AND public.is_workspace_member(dc.workspace_id)
    )
  );

CREATE POLICY dc_members_update_self
  ON public.direct_conversation_members FOR UPDATE
  USING (user_id = auth.uid());

CREATE POLICY dc_members_delete_leave
  ON public.direct_conversation_members FOR DELETE
  USING (user_id = auth.uid());

-- ============================================================================
-- 16. MESSAGES POLICIES
-- ============================================================================

CREATE POLICY messages_select_accessible
  ON public.messages FOR SELECT
  USING (
    (
      channel_id IS NOT NULL AND (
        public.is_channel_member(channel_id) OR
        EXISTS (
          SELECT 1 FROM public.channels c
          WHERE c.id = messages.channel_id AND NOT c.is_private AND public.is_workspace_member(c.workspace_id)
        )
      )
    ) OR
    (group_id IS NOT NULL AND public.is_group_member(group_id)) OR
    (conversation_id IS NOT NULL AND public.is_direct_conversation_member(conversation_id))
  );

CREATE POLICY messages_insert_member
  ON public.messages FOR INSERT
  WITH CHECK (
    sender_id = auth.uid() AND (
      (
        channel_id IS NOT NULL AND (
          public.is_channel_member(channel_id) OR
          EXISTS (
            SELECT 1 FROM public.channels c
            WHERE c.id = messages.channel_id AND NOT c.is_private AND public.is_workspace_member(c.workspace_id)
          )
        )
      ) OR
      (group_id IS NOT NULL AND public.is_group_member(group_id)) OR
      (conversation_id IS NOT NULL AND public.is_direct_conversation_member(conversation_id))
    )
  );

CREATE POLICY messages_update_own
  ON public.messages FOR UPDATE
  USING (sender_id = auth.uid())
  WITH CHECK (sender_id = auth.uid());

CREATE POLICY messages_delete_own_or_admin
  ON public.messages FOR DELETE
  USING (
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
    )
  );

-- ============================================================================
-- 17. MESSAGE_REACTIONS POLICIES
-- ============================================================================

CREATE POLICY message_reactions_select_message_readers
  ON public.message_reactions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.messages m WHERE m.id = message_reactions.message_id
    )
  );

CREATE POLICY message_reactions_insert_own
  ON public.message_reactions FOR INSERT
  WITH CHECK (
    user_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.messages m WHERE m.id = message_reactions.message_id
    )
  );

CREATE POLICY message_reactions_delete_own
  ON public.message_reactions FOR DELETE
  USING (user_id = auth.uid());

-- ============================================================================
-- 18. MESSAGE_ATTACHMENTS POLICIES
-- ============================================================================

CREATE POLICY message_attachments_select_message_readers
  ON public.message_attachments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.messages m WHERE m.id = message_attachments.message_id
    )
  );

CREATE POLICY message_attachments_insert_sender
  ON public.message_attachments FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.id = message_attachments.message_id AND m.sender_id = auth.uid()
    )
  );

CREATE POLICY message_attachments_delete_sender
  ON public.message_attachments FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.id = message_attachments.message_id AND m.sender_id = auth.uid()
    )
  );

-- ============================================================================
-- 19. MEETINGS POLICIES
-- ============================================================================

CREATE POLICY meetings_select_ws_member
  ON public.meetings FOR SELECT
  USING (public.is_workspace_member(workspace_id));

CREATE POLICY meetings_insert_ws_member
  ON public.meetings FOR INSERT
  WITH CHECK (
    host_id = auth.uid() AND
    public.is_workspace_member(workspace_id)
  );

CREATE POLICY meetings_update_host_or_admin
  ON public.meetings FOR UPDATE
  USING (
    host_id = auth.uid() OR
    public.get_workspace_role(workspace_id) = 'admin'
  )
  WITH CHECK (
    host_id = auth.uid() OR
    public.get_workspace_role(workspace_id) = 'admin'
  );

CREATE POLICY meetings_delete_host_or_admin
  ON public.meetings FOR DELETE
  USING (
    host_id = auth.uid() OR
    public.get_workspace_role(workspace_id) = 'admin'
  );

-- ============================================================================
-- 20. MEETING_PARTICIPANTS POLICIES
-- ============================================================================

CREATE POLICY meeting_participants_select_ws_member
  ON public.meeting_participants FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.meetings m
      WHERE m.id = meeting_participants.meeting_id AND public.is_workspace_member(m.workspace_id)
    )
  );

CREATE POLICY meeting_participants_insert_host_or_self
  ON public.meeting_participants FOR INSERT
  WITH CHECK (
    user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.meetings m
      WHERE m.id = meeting_participants.meeting_id AND m.host_id = auth.uid()
    )
  );

CREATE POLICY meeting_participants_update_host_or_self
  ON public.meeting_participants FOR UPDATE
  USING (
    user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.meetings m
      WHERE m.id = meeting_participants.meeting_id AND m.host_id = auth.uid()
    )
  );

CREATE POLICY meeting_participants_delete_host_or_self
  ON public.meeting_participants FOR DELETE
  USING (
    user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.meetings m
      WHERE m.id = meeting_participants.meeting_id AND m.host_id = auth.uid()
    )
  );

-- ============================================================================
-- 21. NOTIFICATIONS POLICIES
-- ============================================================================

CREATE POLICY notifications_select_own
  ON public.notifications FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY notifications_insert_auth
  ON public.notifications FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY notifications_update_own
  ON public.notifications FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY notifications_delete_own
  ON public.notifications FOR DELETE
  USING (user_id = auth.uid());

-- ============================================================================
-- 22. PUSH_SUBSCRIPTIONS POLICIES
-- ============================================================================

CREATE POLICY push_subscriptions_select_own
  ON public.push_subscriptions FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY push_subscriptions_insert_own
  ON public.push_subscriptions FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY push_subscriptions_update_own
  ON public.push_subscriptions FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY push_subscriptions_delete_own
  ON public.push_subscriptions FOR DELETE
  USING (user_id = auth.uid());

-- ============================================================================
-- 23. PLANS POLICIES
-- ============================================================================

CREATE POLICY plans_select_public
  ON public.plans FOR SELECT
  USING (is_active = true OR auth.uid() IS NOT NULL);

-- ============================================================================
-- 24. SUBSCRIPTIONS POLICIES
-- ============================================================================

CREATE POLICY subscriptions_select_org_member
  ON public.subscriptions FOR SELECT
  USING (public.is_org_member(org_id));

CREATE POLICY subscriptions_insert_org_owner
  ON public.subscriptions FOR INSERT
  WITH CHECK (public.get_org_role(org_id) = 'owner');

CREATE POLICY subscriptions_update_org_owner
  ON public.subscriptions FOR UPDATE
  USING (public.get_org_role(org_id) = 'owner')
  WITH CHECK (public.get_org_role(org_id) = 'owner');

CREATE POLICY subscriptions_delete_org_owner
  ON public.subscriptions FOR DELETE
  USING (public.get_org_role(org_id) = 'owner');

-- ============================================================================
-- 25. INVITATIONS POLICIES
-- ============================================================================

CREATE POLICY invitations_select_admin_or_invitee
  ON public.invitations FOR SELECT
  USING (
    public.get_org_role(org_id) IN ('owner', 'admin') OR
    email = auth.jwt()->>'email'
  );

CREATE POLICY invitations_insert_org_admin
  ON public.invitations FOR INSERT
  WITH CHECK (
    public.get_org_role(org_id) IN ('owner', 'admin') AND
    invited_by = auth.uid()
  );

CREATE POLICY invitations_update_admin_or_invitee
  ON public.invitations FOR UPDATE
  USING (
    public.get_org_role(org_id) IN ('owner', 'admin') OR
    email = auth.jwt()->>'email'
  )
  WITH CHECK (
    public.get_org_role(org_id) IN ('owner', 'admin') OR
    email = auth.jwt()->>'email'
  );

CREATE POLICY invitations_delete_org_admin
  ON public.invitations FOR DELETE
  USING (public.get_org_role(org_id) IN ('owner', 'admin'));

-- ============================================================================
-- 26. USER_PRESENCE POLICIES
-- ============================================================================

CREATE POLICY user_presence_select_auth
  ON public.user_presence FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY user_presence_insert_own
  ON public.user_presence FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY user_presence_update_own
  ON public.user_presence FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY user_presence_delete_own
  ON public.user_presence FOR DELETE
  USING (user_id = auth.uid());

-- ============================================================================
-- 27. AUDIT_LOGS POLICIES
-- ============================================================================

CREATE POLICY audit_logs_select_admin
  ON public.audit_logs FOR SELECT
  USING (public.get_org_role(org_id) IN ('owner', 'admin'));

CREATE POLICY audit_logs_insert_auth
  ON public.audit_logs FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);
