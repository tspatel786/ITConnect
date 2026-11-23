import { supabase } from '@/lib/supabase';
import type { Workspace, WorkspaceUpdate } from '@/types';

export interface CreateWorkspaceParams {
  orgId: string;
  name: string;
  slug: string;
  description?: string | null;
  userId: string;
  isDefault?: boolean;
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
};
