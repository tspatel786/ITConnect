import { supabase } from '@/lib/supabase';
import type { Workspace, WorkspaceUpdate, Profile } from '@/types';

export interface CreateWorkspaceParams {
  orgId: string;
  name: string;
  slug: string;
  description?: string | null;
  userId: string;
  isDefault?: boolean;
}

export interface WorkspaceMemberWithProfile {
  id: string;
  workspace_id: string;
  user_id: string;
  role: 'admin' | 'moderator' | 'member' | 'guest';
  joined_at: string;
  last_active_at: string | null;
  profile: Profile;
}

export const workspaceService = {
  async createWorkspace({
    orgId,
    name,
    slug,
    description = null,
    userId,
    isDefault = false,
  }: CreateWorkspaceParams): Promise<Workspace> {
    // 1. Ensure clean and unique slug within org
    let cleanSlug = slug
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');

    if (!cleanSlug) {
      cleanSlug = `ws-${Date.now().toString(36)}`;
    }

    const { data: existingSlug } = await supabase
      .from('workspaces')
      .select('id')
      .eq('org_id', orgId)
      .eq('slug', cleanSlug)
      .maybeSingle();

    if (existingSlug) {
      cleanSlug = `${cleanSlug}-${Math.random().toString(36).substring(2, 6)}`;
    }

    // 2. Insert workspace
    const { data: workspace, error: wsError } = await supabase
      .from('workspaces')
      .insert({
        org_id: orgId,
        name,
        slug: cleanSlug,
        description,
        created_by: userId,
        is_default: isDefault,
      })
      .select()
      .single();

    if (wsError) throw wsError;

    // 3. Ensure workspace_member as admin (trigger create_workspace_defaults may have inserted it already)
    try {
      const { data: existingMember } = await supabase
        .from('workspace_members')
        .select('id')
        .eq('workspace_id', workspace.id)
        .eq('user_id', userId)
        .maybeSingle();

      if (!existingMember) {
        await supabase.from('workspace_members').insert({
          workspace_id: workspace.id,
          user_id: userId,
          role: 'admin',
        });
      }
    } catch (err) {
      console.warn('workspace_member note:', err);
    }

    // 4. Ensure #general channel (trigger create_workspace_defaults may have created it already)
    try {
      const { data: existingChannel } = await supabase
        .from('channels')
        .select('id')
        .eq('workspace_id', workspace.id)
        .eq('slug', 'general')
        .maybeSingle();

      if (!existingChannel) {
        const { data: generalChannel } = await supabase
          .from('channels')
          .insert({
            workspace_id: workspace.id,
            name: 'general',
            slug: 'general',
            description: 'General discussion for everyone',
            is_private: false,
            created_by: userId,
          })
          .select()
          .single();

        if (generalChannel) {
          await supabase.from('channel_members').insert({
            channel_id: generalChannel.id,
            user_id: userId,
            role: 'admin',
          });
        }
      }
    } catch (err) {
      console.warn('default channel note:', err);
    }

    return workspace;
  },

  async getOrgWorkspaces(orgId: string): Promise<Workspace[]> {
    const { data, error } = await supabase
      .from('workspaces')
      .select('*')
      .eq('org_id', orgId)
      .eq('is_archived', false)
      .order('created_at', { ascending: true });

    if (error) throw error;
    return data || [];
  },

  async getWorkspaceById(id: string): Promise<Workspace | null> {
    const { data, error } = await supabase
      .from('workspaces')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  async updateWorkspace(id: string, updates: WorkspaceUpdate): Promise<Workspace> {
    const { data, error } = await supabase
      .from('workspaces')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async deleteWorkspace(id: string): Promise<void> {
    const { error } = await supabase.from('workspaces').delete().eq('id', id);
    if (error) throw error;
  },

  // Member Management
  async getWorkspaceMembers(workspaceId: string): Promise<WorkspaceMemberWithProfile[]> {
    const { data, error } = await supabase
      .from('workspace_members')
      .select(`
        id,
        workspace_id,
        user_id,
        role,
        joined_at,
        last_active_at,
        profile:profiles (*)
      `)
      .eq('workspace_id', workspaceId)
      .order('joined_at', { ascending: true });

    if (error) throw error;

    return (data || []).map((item) => ({
      id: item.id,
      workspace_id: item.workspace_id,
      user_id: item.user_id,
      role: item.role as 'admin' | 'moderator' | 'member' | 'guest',
      joined_at: item.joined_at,
      last_active_at: item.last_active_at,
      profile: item.profile as unknown as Profile,
    }));
  },

  async addWorkspaceMember(
    workspaceId: string,
    userId: string,
    role: 'admin' | 'moderator' | 'member' | 'guest' = 'member'
  ): Promise<void> {
    const { error } = await supabase.from('workspace_members').insert({
      workspace_id: workspaceId,
      user_id: userId,
      role,
    });

    if (error) throw error;
  },

  async updateWorkspaceMemberRole(
    workspaceId: string,
    userId: string,
    role: 'admin' | 'moderator' | 'member' | 'guest'
  ): Promise<void> {
    const { error } = await supabase
      .from('workspace_members')
      .update({ role })
      .eq('workspace_id', workspaceId)
      .eq('user_id', userId);

    if (error) throw error;
  },

  async removeWorkspaceMember(workspaceId: string, userId: string): Promise<void> {
    const { error } = await supabase
      .from('workspace_members')
      .delete()
      .eq('workspace_id', workspaceId)
      .eq('user_id', userId);

    if (error) throw error;
  },
};
