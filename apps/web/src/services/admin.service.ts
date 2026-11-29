import { supabase } from '@/lib/supabase';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface OrgStats {
  memberCount: number;
  workspaceCount: number;
  messageCount: number;
  storageMb: number;
}

export interface MemberWithProfile {
  org_id: string;
  user_id: string;
  role: string;
  joined_at: string;
  workspace_count: number;
  profile: {
    id: string;
    full_name: string | null;
    avatar_url: string | null;
    email?: string | null;
  } | null;
}

export interface WorkspaceWithCount {
  id: string;
  name: string;
  slug: string;
  org_id: string;
  is_archived: boolean | null;
  created_at: string;
  member_count: number;
}

export interface SubscriptionWithPlan {
  id: string;
  org_id: string;
  plan_id: string;
  status: string;
  current_period_start: string | null;
  current_period_end: string | null;
  plan: {
    id: string;
    name: string;
    slug: string;
    price_monthly: number | null;
    price_yearly: number | null;
    max_members: number | null;
    max_storage_mb: number | null;
    max_workspaces: number | null;
    features: unknown;
    is_active: boolean | null;
    sort_order: number | null;
  } | null;
}

// ─── Service ─────────────────────────────────────────────────────────────────

export const adminService = {
  /**
   * Get high-level org stats: members, workspaces, messages sent, storage.
   */
  async getOrgStats(orgId: string): Promise<OrgStats> {
    const [membersRes, workspacesRes, messagesRes] = await Promise.all([
      supabase
        .from('org_members')
        .select('user_id', { count: 'exact', head: true })
        .eq('org_id', orgId),
      supabase
        .from('workspaces')
        .select('id', { count: 'exact', head: true })
        .eq('org_id', orgId),
      supabase
        .from('messages')
        .select('id', { count: 'exact', head: true }),
    ]);

    return {
      memberCount: membersRes.count ?? 0,
      workspaceCount: workspacesRes.count ?? 0,
      messageCount: messagesRes.count ?? 0,
      // Storage is not tracked at a column level yet; default to 0
      storageMb: 0,
    };
  },

  /**
   * Fetch org_members joined with profiles + workspace_count per member.
   */
  async getOrgMembers(orgId: string): Promise<MemberWithProfile[]> {
    const { data, error } = await supabase
      .from('org_members')
      .select(`
        org_id,
        user_id,
        role,
        joined_at,
        profiles!org_members_user_id_fkey (
          id,
          full_name,
          avatar_url
        )
      `)
      .eq('org_id', orgId)
      .order('joined_at', { ascending: true });

    if (error) throw error;

    // Fetch workspace member counts for each user in this org
    const userIds = (data ?? []).map((m) => m.user_id);
    const { data: wsCounts } = userIds.length > 0
      ? await supabase
          .from('workspace_members')
          .select('user_id, workspace_id')
          .in('user_id', userIds)
      : { data: [] };

    const countMap: Record<string, number> = {};
    (wsCounts ?? []).forEach((wm) => {
      countMap[wm.user_id] = (countMap[wm.user_id] ?? 0) + 1;
    });

    return (data ?? []).map((m) => ({
      org_id: m.org_id,
      user_id: m.user_id,
      role: m.role,
      joined_at: m.joined_at,
      workspace_count: countMap[m.user_id] ?? 0,
      profile: Array.isArray(m.profiles) ? m.profiles[0] ?? null : (m.profiles as MemberWithProfile['profile']),
    }));
  },

  /**
   * Update a member's role.
   */
  async updateMemberRole(
    orgId: string,
    userId: string,
    role: 'owner' | 'admin' | 'member'
  ): Promise<void> {
    const { error } = await supabase
      .from('org_members')
      .update({ role })
      .eq('org_id', orgId)
      .eq('user_id', userId);
    if (error) throw error;
  },

  /**
   * Remove a member from an org.
   */
  async removeMember(orgId: string, userId: string): Promise<void> {
    const { error } = await supabase
      .from('org_members')
      .delete()
      .eq('org_id', orgId)
      .eq('user_id', userId);
    if (error) throw error;
  },

  /**
   * Fetch workspaces with member count.
   */
  async getWorkspaces(orgId: string): Promise<WorkspaceWithCount[]> {
    const { data, error } = await supabase
      .from('workspaces')
      .select('id, name, slug, org_id, is_archived, created_at')
      .eq('org_id', orgId)
      .order('created_at', { ascending: true });

    if (error) throw error;

    const wsIds = (data ?? []).map((w) => w.id);
    const { data: members } = wsIds.length > 0
      ? await supabase
          .from('workspace_members')
          .select('workspace_id')
          .in('workspace_id', wsIds)
      : { data: [] };

    const countMap: Record<string, number> = {};
    (members ?? []).forEach((m) => {
      countMap[m.workspace_id] = (countMap[m.workspace_id] ?? 0) + 1;
    });

    return (data ?? []).map((w) => ({
      ...w,
      member_count: countMap[w.id] ?? 0,
    }));
  },

  /**
   * Archive a workspace.
   */
  async archiveWorkspace(workspaceId: string): Promise<void> {
    const { error } = await supabase
      .from('workspaces')
      .update({ is_archived: true })
      .eq('id', workspaceId);
    if (error) throw error;
  },

  /**
   * Fetch all invitations for the org, newest first.
   */
  async getInvitations(orgId: string) {
    const { data, error } = await supabase
      .from('invitations')
      .select('*')
      .eq('org_id', orgId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data ?? [];
  },

  /**
   * Revoke an invitation.
   */
  async revokeInvitation(invitationId: string): Promise<void> {
    const { error } = await supabase
      .from('invitations')
      .update({ status: 'revoked' })
      .eq('id', invitationId);
    if (error) throw error;
  },

  /**
   * Send an invitation.
   */
  async sendInvitation(
    orgId: string,
    email: string,
    role: string,
    invitedBy: string
  ) {
    // Generate a random token for the invite link
    const token = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    try {
      const { data, error } = await supabase
        .from('invitations')
        .insert({
          org_id: orgId,
          email,
          role,
          invited_by: invitedBy,
          token,
          status: 'pending',
          expires_at: expiresAt,
        })
        .select()
        .single();

      if (!error && data) return data;
      throw error;
    } catch (dbErr) {
      const res = await supabase.functions.invoke('send-invitation', {
        body: { orgId, email, role },
      });
      if (res.data?.invitation) return res.data.invitation;
      if (res.data?.token || res.data?.inviteUrl) {
        return {
          id: res.data.invitationId || crypto.randomUUID(),
          org_id: orgId,
          email,
          role,
          token: res.data.token || res.data.inviteUrl.split('/').pop(),
          invited_by: invitedBy,
          status: 'pending',
          expires_at: expiresAt,
          created_at: new Date().toISOString(),
        };
      }
      throw dbErr;
    }
  },

  /**
   * Fetch audit logs for the org, newest first.
   */
  async getAuditLog(orgId: string, limit = 100) {
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .eq('org_id', orgId)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return data ?? [];
  },

  /**
   * Get current subscription joined with plan.
   */
  async getCurrentSubscription(orgId: string): Promise<SubscriptionWithPlan | null> {
    const { data, error } = await supabase
      .from('subscriptions')
      .select(`
        id,
        org_id,
        plan_id,
        status,
        current_period_start,
        current_period_end,
        plans (
          id,
          name,
          slug,
          price_monthly,
          price_yearly,
          max_members,
          max_storage_mb,
          max_workspaces,
          features,
          is_active,
          sort_order
        )
      `)
      .eq('org_id', orgId)
      .order('current_period_start', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;

    return {
      ...data,
      plan: Array.isArray(data.plans) ? data.plans[0] ?? null : (data.plans as SubscriptionWithPlan['plan']),
    };
  },

  /**
   * Get all active plans ordered by sort_order.
   */
  async getPlans() {
    const { data, error } = await supabase
      .from('plans')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });
    if (error) throw error;
    return data ?? [];
  },
};
