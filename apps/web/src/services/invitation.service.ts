import { supabase } from '@/lib/supabase';
import type { Invitation, Profile, Organization, Workspace } from '@/types';

export interface CreateInvitationParams {
  orgId: string;
  workspaceId?: string | null;
  email: string;
  role: string;
  invitedBy: string;
}

export interface InvitationWithDetails extends Invitation {
  inviter?: Profile | null;
  organization?: Organization | null;
  workspace?: Workspace | null;
}

export const invitationService = {
  async getInvitations(orgId: string): Promise<InvitationWithDetails[]> {
    const { data, error } = await supabase
      .from('invitations')
      .select(`
        *,
        inviter:profiles!invitations_invited_by_fkey (*),
        organization:organizations (*),
        workspace:workspaces (*)
      `)
      .eq('org_id', orgId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    return (data || []).map((item) => ({
      ...item,
      inviter: item.inviter as unknown as Profile,
      organization: item.organization as unknown as Organization,
      workspace: item.workspace as unknown as Workspace,
    }));
  },

  async createInvitation({
    orgId,
    workspaceId = null,
    email,
    role,
    invitedBy,
  }: CreateInvitationParams): Promise<Invitation> {
    const token = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    try {
      const { data, error } = await supabase
        .from('invitations')
        .insert({
          org_id: orgId,
          workspace_id: workspaceId,
          email: email.trim().toLowerCase(),
          role,
          token,
          invited_by: invitedBy,
          status: 'pending',
          expires_at: expiresAt,
        })
        .select()
        .single();

      if (!error && data) return data;
      throw error;
    } catch (dbErr) {
      // Fallback to send-invitation Edge Function (bypasses RLS via service role)
      const res = await supabase.functions.invoke('send-invitation', {
        body: {
          orgId,
          workspaceId,
          email: email.trim().toLowerCase(),
          role,
        },
      });
      if (res.data?.invitation) {
        return res.data.invitation;
      }
      if (res.data?.token || res.data?.inviteUrl) {
        const returnedToken = res.data.token || res.data.inviteUrl.split('/').pop();
        return {
          id: res.data.invitationId || crypto.randomUUID(),
          org_id: orgId,
          workspace_id: workspaceId,
          email,
          role,
          token: returnedToken,
          invited_by: invitedBy,
          status: 'pending',
          expires_at: expiresAt,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        } as unknown as Invitation;
      }
      throw dbErr;
    }
  },

  async revokeInvitation(id: string): Promise<void> {
    const { error } = await supabase
      .from('invitations')
      .update({ status: 'revoked' })
      .eq('id', id);

    if (error) throw error;
  },

  async getInvitationByToken(token: string): Promise<InvitationWithDetails | null> {
    const { data, error } = await supabase
      .from('invitations')
      .select(`
        *,
        inviter:profiles!invitations_invited_by_fkey (*),
        organization:organizations (*),
        workspace:workspaces (*)
      `)
      .eq('token', token)
      .eq('status', 'pending')
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;

    return {
      ...data,
      inviter: data.inviter as unknown as Profile,
      organization: data.organization as unknown as Organization,
      workspace: data.workspace as unknown as Workspace,
    };
  },

  async acceptInvitation(token: string, userId: string): Promise<{ orgId: string; workspaceId: string | null }> {
    // 1. Fetch invitation
    const invitation = await this.getInvitationByToken(token);
    if (!invitation) {
      throw new Error('Invalid or expired invitation token');
    }

    // 2. Add to org_members if not already a member
    const { data: existingOrgMember } = await supabase
      .from('org_members')
      .select('id')
      .eq('org_id', invitation.org_id)
      .eq('user_id', userId)
      .maybeSingle();

    if (!existingOrgMember) {
      const { error: orgMemberError } = await supabase.from('org_members').insert({
        org_id: invitation.org_id,
        user_id: userId,
        role: (invitation.role as 'owner' | 'admin' | 'member') || 'member',
        invited_by: invitation.invited_by,
      });
      if (orgMemberError) throw orgMemberError;
    }

    // 3. Add to workspace_members if workspace_id is provided
    if (invitation.workspace_id) {
      const { data: existingWsMember } = await supabase
        .from('workspace_members')
        .select('id')
        .eq('workspace_id', invitation.workspace_id)
        .eq('user_id', userId)
        .maybeSingle();

      if (!existingWsMember) {
        const { error: wsMemberError } = await supabase.from('workspace_members').insert({
          workspace_id: invitation.workspace_id,
          user_id: userId,
          role: 'member',
        });
        if (wsMemberError) throw wsMemberError;
      }
    }

    // 4. Update invitation status to accepted
    const { error: updateError } = await supabase
      .from('invitations')
      .update({ status: 'accepted' })
      .eq('id', invitation.id);

    if (updateError) {
      console.error('Error marking invitation as accepted:', updateError);
    }

    return {
      orgId: invitation.org_id,
      workspaceId: invitation.workspace_id,
    };
  },
};
