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

export interface CreateInvitationResult extends Invitation {
  emailSent?: boolean;
  warning?: string;
  invitationLink?: string;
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
  }: CreateInvitationParams): Promise<CreateInvitationResult> {
    const trimmedEmail = email.trim().toLowerCase();
    const validWsId = workspaceId && workspaceId !== 'default' && workspaceId !== 'none' ? workspaceId : null;

    // 1. Try send-invitation Edge Function first to attempt actual email dispatch
    try {
      const res = await supabase.functions.invoke('send-invitation', {
        body: {
          org_id: orgId,
          orgId: orgId,
          workspace_id: validWsId,
          workspaceId: validWsId,
          email: trimmedEmail,
          role,
        },
      });

      if (!res.error && res.data?.invitation) {
        return {
          ...res.data.invitation,
          emailSent: Boolean(res.data.emailSent),
          warning: res.data.warning,
          invitationLink: res.data.invitationLink,
        };
      }
    } catch (edgeErr) {
      console.warn('send-invitation Edge Function error, falling back to direct DB upsert:', edgeErr);
    }

    // 2. Direct DB fallback
    const token = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const { data, error } = await supabase
      .from('invitations')
      .upsert(
        {
          org_id: orgId,
          workspace_id: validWsId,
          email: trimmedEmail,
          role,
          token,
          invited_by: invitedBy,
          status: 'pending',
          expires_at: expiresAt,
        },
        { onConflict: 'org_id,email,status' }
      )
      .select()
      .single();

    if (error) throw error;
    return {
      ...data,
      emailSent: false,
      warning: 'Invitation created. Email not dispatched automatically (RESEND_API_KEY missing or edge function offline). Share the link manually.',
    };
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
    // 1. Try accept-invitation Edge Function first (handles RLS & default workspace cleanly)
    try {
      const res = await supabase.functions.invoke('accept-invitation', {
        body: { token },
      });
      if (!res.error && res.data?.success) {
        return {
          orgId: res.data.org_id as string,
          workspaceId: (res.data.workspace_id as string | null) ?? null,
        };
      }
      if (res.data?.error) {
        throw new Error(res.data.error as string);
      }
    } catch (edgeErr) {
      if (edgeErr instanceof Error && /expired|invalid/i.test(edgeErr.message)) {
        throw edgeErr;
      }
    }

    // 2. Direct DB fallback
    const invitation = await this.getInvitationByToken(token);
    if (!invitation) {
      throw new Error('Invalid or expired invitation token');
    }

    if (new Date(invitation.expires_at) < new Date()) {
      throw new Error('This invitation link has expired');
    }

    // Add to org_members if not already a member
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

    // Resolve target workspace (explicit or org's default workspace)
    let targetWorkspaceId = invitation.workspace_id;
    if (!targetWorkspaceId) {
      const { data: defaultWs } = await supabase
        .from('workspaces')
        .select('id')
        .eq('org_id', invitation.org_id)
        .eq('is_default', true)
        .maybeSingle();
      if (defaultWs) {
        targetWorkspaceId = defaultWs.id;
      }
    }

    if (targetWorkspaceId) {
      const { data: existingWsMember } = await supabase
        .from('workspace_members')
        .select('id')
        .eq('workspace_id', targetWorkspaceId)
        .eq('user_id', userId)
        .maybeSingle();

      if (!existingWsMember) {
        const { error: wsMemberError } = await supabase.from('workspace_members').insert({
          workspace_id: targetWorkspaceId,
          user_id: userId,
          role: 'member',
        });
        if (wsMemberError) throw wsMemberError;
      }
    }

    // Update invitation status to accepted
    const { error: updateError } = await supabase
      .from('invitations')
      .update({ status: 'accepted' })
      .eq('id', invitation.id);

    if (updateError) {
      console.error('Error marking invitation as accepted:', updateError);
    }

    return {
      orgId: invitation.org_id,
      workspaceId: targetWorkspaceId,
    };
  },
};
