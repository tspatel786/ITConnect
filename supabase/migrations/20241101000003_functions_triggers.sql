-- Migration 003: Functions and Triggers
-- Creates utility functions, triggers for automated defaults, timestamp handling, search, and unread counts.

-- ============================================================================
-- 1. handle_new_user()
-- ============================================================================
-- Trigger AFTER INSERT on auth.users to initialize profile and user_presence
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url'
  );

  INSERT INTO public.user_presence (user_id, status)
  VALUES (NEW.id, 'offline')
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 2. handle_updated_at()
-- ============================================================================
-- Generic trigger to automatically update updated_at timestamp column
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at trigger to tables
CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_organizations_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_org_settings_updated_at
  BEFORE UPDATE ON public.org_settings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_org_branding_updated_at
  BEFORE UPDATE ON public.org_branding
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_workspaces_updated_at
  BEFORE UPDATE ON public.workspaces
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_channels_updated_at
  BEFORE UPDATE ON public.channels
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_groups_updated_at
  BEFORE UPDATE ON public.groups
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_direct_conversations_updated_at
  BEFORE UPDATE ON public.direct_conversations
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_messages_updated_at
  BEFORE UPDATE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_plans_updated_at
  BEFORE UPDATE ON public.plans
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_subscriptions_updated_at
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ============================================================================
-- 3. create_org_defaults()
-- ============================================================================
-- Trigger AFTER INSERT on organizations to auto-create settings, branding, and owner membership
CREATE OR REPLACE FUNCTION public.create_org_defaults()
RETURNS TRIGGER AS $$
BEGIN
  -- Insert creator as owner
  INSERT INTO public.org_members (org_id, user_id, role)
  VALUES (NEW.id, NEW.created_by, 'owner');

  -- Create default organization settings
  INSERT INTO public.org_settings (org_id)
  VALUES (NEW.id);

  -- Create default organization branding
  INSERT INTO public.org_branding (org_id)
  VALUES (NEW.id);

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_organization_created
  AFTER INSERT ON public.organizations
  FOR EACH ROW
  EXECUTE FUNCTION public.create_org_defaults();

-- ============================================================================
-- 4. create_workspace_defaults()
-- ============================================================================
-- Trigger AFTER INSERT on workspaces to auto-create #general channel and workspace admin membership
CREATE OR REPLACE FUNCTION public.create_workspace_defaults()
RETURNS TRIGGER AS $$
DECLARE
  v_channel_id UUID;
BEGIN
  -- Add creator as workspace admin
  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (NEW.id, NEW.created_by, 'admin');

  -- Auto-create default #general channel
  INSERT INTO public.channels (
    workspace_id,
    name,
    slug,
    description,
    topic,
    is_private,
    created_by
  )
  VALUES (
    NEW.id,
    'general',
    'general',
    'General workspace discussion',
    'Welcome to #general',
    false,
    NEW.created_by
  )
  RETURNING id INTO v_channel_id;

  -- Add creator as channel admin
  INSERT INTO public.channel_members (channel_id, user_id, role)
  VALUES (v_channel_id, NEW.created_by, 'admin');

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_workspace_created
  AFTER INSERT ON public.workspaces
  FOR EACH ROW
  EXECUTE FUNCTION public.create_workspace_defaults();

-- ============================================================================
-- 5. search_messages()
-- ============================================================================
-- Full-text search function for messages across a workspace
CREATE OR REPLACE FUNCTION public.search_messages(search_query TEXT, workspace_id UUID)
RETURNS SETOF public.messages AS $$
BEGIN
  RETURN QUERY
  SELECT m.* FROM public.messages m
  LEFT JOIN public.channels c ON m.channel_id = c.id
  LEFT JOIN public.groups g ON m.group_id = g.id
  LEFT JOIN public.direct_conversations dc ON m.conversation_id = dc.id
  WHERE
    to_tsvector('english', m.content) @@ plainto_tsquery('english', search_query)
    AND (
      (c.workspace_id = workspace_id) OR
      (g.workspace_id = workspace_id) OR
      (dc.workspace_id = workspace_id)
    )
    AND m.is_deleted = false
  ORDER BY m.created_at DESC
  LIMIT 50;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- 6. get_unread_count()
-- ============================================================================
-- Returns count of unread messages in a channel for a user based on last_read_at
CREATE OR REPLACE FUNCTION public.get_unread_count(p_user_id UUID, p_channel_id UUID)
RETURNS INTEGER AS $$
DECLARE
  v_last_read_at TIMESTAMPTZ;
  v_unread_count INTEGER;
BEGIN
  SELECT last_read_at INTO v_last_read_at
  FROM public.channel_members
  WHERE channel_id = p_channel_id AND user_id = p_user_id;

  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  SELECT COUNT(*)::INTEGER INTO v_unread_count
  FROM public.messages
  WHERE channel_id = p_channel_id
    AND sender_id != p_user_id
    AND is_deleted = false
    AND (v_last_read_at IS NULL OR created_at > v_last_read_at);

  RETURN COALESCE(v_unread_count, 0);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;
