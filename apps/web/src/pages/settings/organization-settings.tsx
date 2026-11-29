import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import {
  Building2,
  Paintbrush,
  Sliders,
  Users,
  Mail,
  Loader2,
  Trash2,
  UserPlus,
  Save,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import {
  organizationService,
  type OrgMemberWithProfile,
} from '@/services/organization.service';
import {
  invitationService,
  type InvitationWithDetails,
} from '@/services/invitation.service';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { useAuth } from '@/hooks/use-auth';
import { InviteMemberModal } from '@/components/modals/invite-member-modal';
import type { Organization, OrgSettings, OrgBranding } from '@/types';

export function OrganizationSettingsPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const { user } = useAuth();
  const { currentOrg, workspaces } = useWorkspaceStore();

  const [org, setOrg] = useState<Organization | null>(null);
  const [, setSettings] = useState<OrgSettings | null>(null);
  const [, setBranding] = useState<OrgBranding | null>(null);
  const [members, setMembers] = useState<OrgMemberWithProfile[]>([]);
  const [invitations, setInvitations] = useState<InvitationWithDetails[]>([]);

  const [loading, setLoading] = useState(true);
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [savingBranding, setSavingBranding] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);

  // Form states
  const [orgName, setOrgName] = useState('');
  const [orgDesc, setOrgDesc] = useState('');
  const [orgLogo, setOrgLogo] = useState('');

  const [primaryColor, setPrimaryColor] = useState('#2563eb');
  const [secondaryColor, setSecondaryColor] = useState('#f1f5f9');
  const [customDomain, setCustomDomain] = useState('');

  const [guestAccess, setGuestAccess] = useState(false);
  const [maxWorkspaces, setMaxWorkspaces] = useState(5);
  const [maxMembers, setMaxMembers] = useState(100);

  const orgId = currentOrg?.id;

  useEffect(() => {
    if (user?.id && !currentOrg) {
      useWorkspaceStore.getState().fetchOrganizations(user.id).then((orgs) => {
        if (orgs && orgs.length > 0) {
          useWorkspaceStore.getState().setCurrentOrg(orgs[0]);
        }
      });
    }
  }, [user?.id, currentOrg]);

  const loadData = async () => {
    if (!orgId) return;
    setLoading(true);
    try {
      const [orgData, settingsData, brandingData, membersData, invitesData] =
        await Promise.all([
          organizationService.getOrganizationById(orgId),
          organizationService.getOrgSettings(orgId),
          organizationService.getOrgBranding(orgId),
          organizationService.getOrgMembers(orgId),
          invitationService.getInvitations(orgId),
        ]);

      if (orgData) {
        setOrg(orgData);
        setOrgName(orgData.name);
        setOrgDesc(orgData.description || '');
        setOrgLogo(orgData.logo_url || '');
      }
      if (settingsData) {
        setSettings(settingsData);
        setGuestAccess(settingsData.allow_guest_access || false);
        setMaxWorkspaces(settingsData.max_workspaces || 5);
        setMaxMembers(settingsData.max_members_per_workspace || 100);
      }
      if (brandingData) {
        setBranding(brandingData);
        setPrimaryColor(brandingData.primary_color || '#2563eb');
        setSecondaryColor(brandingData.secondary_color || '#f1f5f9');
        setCustomDomain(brandingData.custom_domain || '');
      }
      setMembers(membersData);
      setInvitations(invitesData);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load organization data';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [orgId]);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    setSavingGeneral(true);
    try {
      await organizationService.updateOrganization(orgId, {
        name: orgName.trim(),
        description: orgDesc.trim() || null,
        logo_url: orgLogo.trim() || null,
      });
      toast.success('Organization details updated!');
      loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSavingGeneral(false);
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    setSavingBranding(true);
    try {
      await organizationService.updateOrgBranding(orgId, {
        primary_color: primaryColor,
        secondary_color: secondaryColor,
        custom_domain: customDomain.trim() || null,
      });
      toast.success('Branding preferences saved!');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save branding');
    } finally {
      setSavingBranding(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    setSavingSettings(true);
    try {
      await organizationService.updateOrgSettings(orgId, {
        allow_guest_access: guestAccess,
        max_workspaces: maxWorkspaces,
        max_members_per_workspace: maxMembers,
      });
      toast.success('Organization settings updated!');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRoleChange = async (userId: string, newRole: 'owner' | 'admin' | 'member') => {
    if (!orgId) return;
    try {
      await organizationService.updateOrgMemberRole(orgId, userId, newRole);
      toast.success('Member role updated!');
      setMembers((prev) =>
        prev.map((m) => (m.user_id === userId ? { ...m, role: newRole } : m))
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update role');
    }
  };

  const handleRemoveMember = async (userId: string, name: string) => {
    if (!orgId) return;
    if (!confirm(`Are you sure you want to remove ${name} from the organization?`)) return;
    try {
      await organizationService.removeOrgMember(orgId, userId);
      toast.success('Member removed');
      setMembers((prev) => prev.filter((m) => m.user_id !== userId));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove member');
    }
  };

  const handleRevokeInvitation = async (id: string) => {
    try {
      await invitationService.revokeInvitation(id);
      toast.success('Invitation revoked');
      setInvitations((prev) => prev.filter((inv) => inv.id !== id));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to revoke invite');
    }
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Organization Settings</h1>
          <p className="text-muted-foreground text-sm">
            Manage your organization profile, visual branding, members, and limits.
          </p>
        </div>
        <Button onClick={() => setInviteModalOpen(true)} className="gap-2">
          <UserPlus className="h-4 w-4" />
          Invite Members
        </Button>
      </div>

      <Separator />

      <Tabs defaultValue="general" className="w-full">
        <TabsList className="mb-6 grid grid-cols-2 sm:grid-cols-4 w-full sm:w-auto">
          <TabsTrigger value="general" className="gap-2">
            <Building2 className="h-4 w-4" />
            General
          </TabsTrigger>
          <TabsTrigger value="branding" className="gap-2">
            <Paintbrush className="h-4 w-4" />
            Branding
          </TabsTrigger>
          <TabsTrigger value="members" className="gap-2">
            <Users className="h-4 w-4" />
            Members ({members.length})
          </TabsTrigger>
          <TabsTrigger value="settings" className="gap-2">
            <Sliders className="h-4 w-4" />
            Policies & Limits
          </TabsTrigger>
        </TabsList>

        {/* ── TAB: GENERAL ── */}
        <TabsContent value="general">
          <Card>
            <CardHeader>
              <CardTitle>Organization Details</CardTitle>
              <CardDescription>
                Public organization information visible to team members.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveGeneral} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="org-name">Organization Name</Label>
                  <Input
                    id="org-name"
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="org-slug">Slug Identifier</Label>
                  <Input id="org-slug" value={org?.slug || ''} disabled className="bg-muted" />
                  <p className="text-xs text-muted-foreground">
                    Identifier used in routing and invitation links.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="org-desc">Description</Label>
                  <Textarea
                    id="org-desc"
                    value={orgDesc}
                    onChange={(e) => setOrgDesc(e.target.value)}
                    rows={3}
                    placeholder="Brief description of your company or organization"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="org-logo">Logo URL</Label>
                  <Input
                    id="org-logo"
                    type="url"
                    value={orgLogo}
                    onChange={(e) => setOrgLogo(e.target.value)}
                    placeholder="https://example.com/logo.png"
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <Button type="submit" disabled={savingGeneral} className="gap-2">
                    {savingGeneral ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Save Changes
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── TAB: BRANDING ── */}
        <TabsContent value="branding">
          <Card>
            <CardHeader>
              <CardTitle>Visual Branding</CardTitle>
              <CardDescription>
                Customize theme colors and enterprise vanity domains for your organization.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveBranding} className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="primary-color">Primary Brand Color</Label>
                    <div className="flex items-center gap-3">
                      <input
                        type="color"
                        id="primary-color"
                        value={primaryColor}
                        onChange={(e) => setPrimaryColor(e.target.value)}
                        className="h-10 w-12 rounded cursor-pointer border border-input p-1 bg-background"
                      />
                      <Input
                        value={primaryColor}
                        onChange={(e) => setPrimaryColor(e.target.value)}
                        className="font-mono text-sm uppercase"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="secondary-color">Secondary Accent Color</Label>
                    <div className="flex items-center gap-3">
                      <input
                        type="color"
                        id="secondary-color"
                        value={secondaryColor}
                        onChange={(e) => setSecondaryColor(e.target.value)}
                        className="h-10 w-12 rounded cursor-pointer border border-input p-1 bg-background"
                      />
                      <Input
                        value={secondaryColor}
                        onChange={(e) => setSecondaryColor(e.target.value)}
                        className="font-mono text-sm uppercase"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="custom-domain">Custom Vanity Domain (Enterprise)</Label>
                  <Input
                    id="custom-domain"
                    placeholder="chat.mycompany.com"
                    value={customDomain}
                    onChange={(e) => setCustomDomain(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    Connect your own domain with CNAME record for seamless branding.
                  </p>
                </div>

                {/* Live Preview Card */}
                <div className="p-4 rounded-lg border border-border bg-card space-y-2">
                  <h4 className="text-xs font-semibold uppercase text-muted-foreground">
                    Branding Preview
                  </h4>
                  <div className="flex items-center gap-3 p-3 rounded-md bg-muted/40">
                    <div
                      className="h-8 w-8 rounded flex items-center justify-center font-bold text-white text-xs"
                      style={{ backgroundColor: primaryColor }}
                    >
                      {orgName.substring(0, 2).toUpperCase() || 'IT'}
                    </div>
                    <div>
                      <div className="font-semibold text-sm">{orgName || 'ITConnect'}</div>
                      <div className="text-xs text-muted-foreground">
                        {customDomain || 'itconnect.app/' + (org?.slug || '')}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      className="ml-auto text-xs"
                      style={{ backgroundColor: primaryColor }}
                    >
                      Preview Button
                    </Button>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <Button type="submit" disabled={savingBranding} className="gap-2">
                    {savingBranding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Save Branding
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── TAB: MEMBERS ── */}
        <TabsContent value="members" className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Organization Members</CardTitle>
                <CardDescription>
                  People with access to workspaces in this organization.
                </CardDescription>
              </div>
              <Button size="sm" onClick={() => setInviteModalOpen(true)} className="gap-2">
                <UserPlus className="h-4 w-4" />
                Invite
              </Button>
            </CardHeader>
            <CardContent>
              <div className="divide-y divide-border">
                {members.map((member) => (
                  <div
                    key={member.id}
                    className="py-3 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar className="h-9 w-9">
                        <AvatarImage src={member.profile?.avatar_url || ''} />
                        <AvatarFallback>
                          {member.profile?.full_name?.substring(0, 2).toUpperCase() || 'U'}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <div className="font-medium text-sm flex items-center gap-2">
                          {member.profile?.full_name || 'Member'}
                          {member.user_id === user?.id && (
                            <Badge variant="outline" className="text-[10px] py-0">
                              You
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Joined {new Date(member.joined_at).toLocaleDateString()}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Select
                        value={member.role}
                        onValueChange={(val) =>
                          handleRoleChange(member.user_id, val as 'owner' | 'admin' | 'member')
                        }
                        disabled={member.user_id === user?.id}
                      >
                        <SelectTrigger className="w-28 h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="owner">Owner</SelectItem>
                          <SelectItem value="admin">Admin</SelectItem>
                          <SelectItem value="member">Member</SelectItem>
                        </SelectContent>
                      </Select>

                      {member.user_id !== user?.id && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:bg-destructive/10"
                          onClick={() =>
                            handleRemoveMember(
                              member.user_id,
                              member.profile?.full_name || 'Member'
                            )
                          }
                          title="Remove member"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Pending Invitations */}
          <Card>
            <CardHeader>
              <CardTitle>Pending Invitations</CardTitle>
              <CardDescription>
                Invitations sent that haven't been accepted yet.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {invitations.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No pending invitations.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {invitations.map((inv) => (
                    <div
                      key={inv.id}
                      className="py-3 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
                          <Mail className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="font-medium text-sm">{inv.email}</div>
                          <div className="text-xs text-muted-foreground">
                            Role: {inv.role} • Invited{' '}
                            {new Date(inv.created_at).toLocaleDateString()}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Badge
                          variant={inv.status === 'pending' ? 'secondary' : 'outline'}
                          className="text-xs capitalize"
                        >
                          {inv.status}
                        </Badge>
                        {inv.status === 'pending' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive h-8 px-2 text-xs"
                            onClick={() => handleRevokeInvitation(inv.id)}
                          >
                            Revoke
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── TAB: POLICIES & LIMITS ── */}
        <TabsContent value="settings">
          <Card>
            <CardHeader>
              <CardTitle>Policies & Capacity Limits</CardTitle>
              <CardDescription>
                Configure organization boundaries and tenant isolation rules.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveSettings} className="space-y-6">
                <div className="flex items-center justify-between p-4 rounded-lg border border-border">
                  <div className="space-y-0.5">
                    <Label className="text-sm font-semibold">Allow Guest Access</Label>
                    <p className="text-xs text-muted-foreground">
                      Enable single-channel guest invitations with strictly restricted access.
                    </p>
                  </div>
                  <Switch checked={guestAccess} onCheckedChange={setGuestAccess} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="max-workspaces">Workspace Limit</Label>
                    <Input
                      id="max-workspaces"
                      type="number"
                      min={1}
                      max={50}
                      value={maxWorkspaces}
                      onChange={(e) => setMaxWorkspaces(parseInt(e.target.value) || 1)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Maximum number of isolated workspaces in this organization.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="max-members">Members per Workspace Limit</Label>
                    <Input
                      id="max-members"
                      type="number"
                      min={5}
                      max={1000}
                      value={maxMembers}
                      onChange={(e) => setMaxMembers(parseInt(e.target.value) || 10)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Member capacity per workspace.
                    </p>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <Button type="submit" disabled={savingSettings} className="gap-2">
                    {savingSettings ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Save Policies
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Invite Modal */}
      {orgId && (
        <InviteMemberModal
          open={inviteModalOpen}
          onClose={() => setInviteModalOpen(false)}
          orgId={orgId}
          orgName={orgName}
          workspaces={workspaces}
          currentWorkspaceId={workspaceId}
          onInvited={loadData}
        />
      )}
    </div>
  );
}
