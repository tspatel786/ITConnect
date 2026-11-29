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
    // 1. Insert workspace
    const { data: workspace, error: wsError } = await supabase
      .from('workspaces')
      .insert({
        org_id: orgId,
        name,
        slug,
        description,
        created_by: userId,
        is_default: isDefault,
      })
      .select()
      .single();

    if (wsError) throw wsError;

    // 2. Insert workspace_member as admin
    const { error: memberError } = await supabase.from('workspace_members').insert({
      workspace_id: workspace.id,
      user_id: userId,
      role: 'admin',
    });

    if (memberError) {
      console.error('Error inserting workspace member:', memberError);
    }

    // 3. Create #general channel
    const { data: generalChannel, error: channelError } = await supabase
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

    if (channelError) {
      console.error('Error creating default general channel:', channelError);
    } else if (generalChannel) {
      // Add user as admin to general channel
      await supabase.from('channel_members').insert({
        channel_id: generalChannel.id,
        user_id: userId,
        role: 'admin',
      });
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
