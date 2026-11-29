import { supabase } from '@/lib/supabase';
import type {
  Organization,
  OrganizationUpdate,
  OrgSettings,
  OrgSettingsUpdate,
  OrgBranding,
  OrgBrandingUpdate,
  Profile,
} from '@/types';

export interface CreateOrganizationParams {
  name: string;
  slug: string;
  description?: string | null;
  logoUrl?: string | null;
  userId: string;
}

export interface OrgMemberWithProfile {
  id: string;
  org_id: string;
  user_id: string;
  role: 'owner' | 'admin' | 'member';
  joined_at: string;
  invited_by: string | null;
  profile: Profile;
}

export const organizationService = {
  async createOrganization({
    name,
    slug,
    description = null,
    logoUrl = null,
    userId,
  }: CreateOrganizationParams): Promise<Organization> {
    // 1. Insert organization
    const { data: org, error: orgError } = await supabase
      .from('organizations')
      .insert({
        name,
        slug,
        description,
        logo_url: logoUrl,
        created_by: userId,
      })
      .select()
      .single();

    if (orgError) throw orgError;

    // 2. Insert org_member as owner
    const { error: memberError } = await supabase.from('org_members').insert({
      org_id: org.id,
      user_id: userId,
      role: 'owner',
    });

    if (memberError) {
      console.error('Error adding organization owner:', memberError);
    }

    // 3. Insert org_settings defaults
    const { error: settingsError } = await supabase.from('org_settings').insert({
      org_id: org.id,
      max_workspaces: 5,
      max_members_per_workspace: 100,
      storage_limit_mb: 5120,
      features_enabled: {
        messaging: true,
        channels: true,
        video_calls: true,
        file_sharing: true,
      },
    });

    if (settingsError) {
      console.error('Error adding organization settings:', settingsError);
    }

    // 4. Insert org_branding defaults
    const { error: brandingError } = await supabase.from('org_branding').insert({
      org_id: org.id,
      primary_color: '#2563eb',
      secondary_color: '#f1f5f9',
      logo_url: logoUrl,
      favicon_url: null,
      custom_domain: null,
    });

    if (brandingError) {
      console.error('Error adding organization branding:', brandingError);
    }

    return org;
  },

  async getUserOrganizations(userId: string): Promise<Organization[]> {
    const { data, error } = await supabase
      .from('org_members')
      .select('organizations (*)')
      .eq('user_id', userId);

    if (error) throw error;

    const orgs: Organization[] = [];
    if (data) {
      for (const item of data) {
        if (item.organizations) {
          orgs.push(item.organizations as unknown as Organization);
        }
      }
    }
    return orgs;
  },

  async getOrganizationById(id: string): Promise<Organization | null> {
    const { data, error } = await supabase
      .from('organizations')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  async updateOrganization(id: string, updates: OrganizationUpdate): Promise<Organization> {
    const { data, error } = await supabase
      .from('organizations')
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

  async deleteOrganization(id: string): Promise<void> {
    const { error } = await supabase.from('organizations').delete().eq('id', id);
    if (error) throw error;
  },

  // Settings
  async getOrgSettings(orgId: string): Promise<OrgSettings | null> {
    const { data, error } = await supabase
      .from('org_settings')
      .select('*')
      .eq('org_id', orgId)
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  async updateOrgSettings(orgId: string, updates: OrgSettingsUpdate): Promise<OrgSettings> {
    const { data, error } = await supabase
      .from('org_settings')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('org_id', orgId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  // Branding
  async getOrgBranding(orgId: string): Promise<OrgBranding | null> {
    const { data, error } = await supabase
      .from('org_branding')
      .select('*')
      .eq('org_id', orgId)
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  async updateOrgBranding(orgId: string, updates: OrgBrandingUpdate): Promise<OrgBranding> {
    const { data, error } = await supabase
      .from('org_branding')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('org_id', orgId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  // Member Management
  async getOrgMembers(orgId: string): Promise<OrgMemberWithProfile[]> {
    const { data, error } = await supabase
      .from('org_members')
      .select(`
        id,
        org_id,
        user_id,
        role,
        joined_at,
        invited_by,
        profile:profiles (*)
      `)
      .eq('org_id', orgId)
      .order('joined_at', { ascending: true });

    if (error) throw error;

    return (data || []).map((item) => ({
      id: item.id,
      org_id: item.org_id,
      user_id: item.user_id,
      role: item.role as 'owner' | 'admin' | 'member',
      joined_at: item.joined_at,
      invited_by: item.invited_by,
      profile: item.profile as unknown as Profile,
    }));
  },

  async updateOrgMemberRole(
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

  async removeOrgMember(orgId: string, userId: string): Promise<void> {
    const { error } = await supabase
      .from('org_members')
      .delete()
      .eq('org_id', orgId)
      .eq('user_id', userId);

    if (error) throw error;
  },
};
