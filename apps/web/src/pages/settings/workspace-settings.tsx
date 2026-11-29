import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  Users,
  Trash2,
  Save,
  Loader2,
  AlertTriangle,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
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
  workspaceService,
  type WorkspaceMemberWithProfile,
} from '@/services/workspace.service';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { useAuth } from '@/hooks/use-auth';
import { InviteMemberModal } from '@/components/modals/invite-member-modal';
import type { Workspace } from '@/types';

export function WorkspaceSettingsPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { currentOrg, fetchWorkspaces } = useWorkspaceStore();

  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [members, setMembers] = useState<WorkspaceMemberWithProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);

  // Form states
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const loadData = async () => {
    if (!workspaceId) return;
    setLoading(true);
    try {
      const [wsData, membersData] = await Promise.all([
        workspaceService.getWorkspaceById(workspaceId),
        workspaceService.getWorkspaceMembers(workspaceId),
      ]);

      if (wsData) {
        setWorkspace(wsData);
        setName(wsData.name);
        setDescription(wsData.description || '');
      }
      setMembers(membersData);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load workspace');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [workspaceId]);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;
    setSaving(true);
    try {
      await workspaceService.updateWorkspace(workspaceId, {
        name: name.trim(),
        description: description.trim() || null,
      });
      toast.success('Workspace details updated!');
      if (currentOrg) {
        await fetchWorkspaces(currentOrg.id);
      }
      loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update workspace');
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (
    userId: string,
    newRole: 'admin' | 'moderator' | 'member' | 'guest'
  ) => {
    if (!workspaceId) return;
    try {
      await workspaceService.updateWorkspaceMemberRole(workspaceId, userId, newRole);
      toast.success('Workspace role updated!');
      setMembers((prev) =>
        prev.map((m) => (m.user_id === userId ? { ...m, role: newRole } : m))
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Role change failed');
    }
  };

  const handleRemoveMember = async (userId: string, memberName: string) => {
    if (!workspaceId) return;
    if (!confirm(`Are you sure you want to remove ${memberName} from this workspace?`))
      return;
    try {
      await workspaceService.removeWorkspaceMember(workspaceId, userId);
      toast.success('Member removed from workspace');
      setMembers((prev) => prev.filter((m) => m.user_id !== userId));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove member');
    }
  };

  const handleArchiveWorkspace = async () => {
    if (!workspaceId) return;
    if (
      !confirm(
        'Are you sure you want to archive this workspace? Channels and messages will be preserved but hidden.'
      )
    )
      return;

    try {
      await workspaceService.updateWorkspace(workspaceId, {
        is_archived: true,
      });
      toast.success('Workspace archived');
      if (currentOrg) {
        await fetchWorkspaces(currentOrg.id);
      }
      navigate('/');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to archive workspace');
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
          <h1 className="text-2xl font-bold tracking-tight">Workspace Settings</h1>
          <p className="text-muted-foreground text-sm">
            Manage "{workspace?.name || 'Workspace'}" configuration, roles, and membership.
          </p>
        </div>
        <Button onClick={() => setInviteModalOpen(true)} className="gap-2">
          <UserPlus className="h-4 w-4" />
          Invite Members
        </Button>
      </div>

      <Separator />

      <Tabs defaultValue="general" className="w-full">
        <TabsList className="mb-6 grid grid-cols-3 w-full sm:w-auto">
          <TabsTrigger value="general" className="gap-2">
            <LayoutGrid className="h-4 w-4" />
            General
          </TabsTrigger>
          <TabsTrigger value="members" className="gap-2">
            <Users className="h-4 w-4" />
            Members ({members.length})
          </TabsTrigger>
          <TabsTrigger value="danger" className="gap-2 text-destructive">
            <AlertTriangle className="h-4 w-4" />
            Danger Zone
          </TabsTrigger>
        </TabsList>

        {/* ── TAB: GENERAL ── */}
        <TabsContent value="general">
          <Card>
            <CardHeader>
              <CardTitle>Workspace Overview</CardTitle>
              <CardDescription>
                Basic details for this specific workspace environment.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveGeneral} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="ws-name">Workspace Name</Label>
                  <Input
                    id="ws-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ws-slug">Slug Identifier</Label>
                  <Input id="ws-slug" value={workspace?.slug || ''} disabled className="bg-muted" />
                  <p className="text-xs text-muted-foreground">
                    Unique workspace slug inside {currentOrg?.name || 'organization'}.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ws-desc">Description</Label>
                  <Textarea
                    id="ws-desc"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={3}
                    placeholder="Workspace purpose and team scope"
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <Button type="submit" disabled={saving} className="gap-2">
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Save Changes
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── TAB: MEMBERS ── */}
        <TabsContent value="members">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Workspace Members</CardTitle>
                <CardDescription>
                  Members with access to channels and communication in this workspace.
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
                          handleRoleChange(
                            member.user_id,
                            val as 'admin' | 'moderator' | 'member' | 'guest'
                          )
                        }
                        disabled={member.user_id === user?.id}
                      >
                        <SelectTrigger className="w-32 h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="admin">Admin</SelectItem>
                          <SelectItem value="moderator">Moderator</SelectItem>
                          <SelectItem value="member">Member</SelectItem>
                          <SelectItem value="guest">Guest</SelectItem>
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
                          title="Remove from workspace"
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
        </TabsContent>

        {/* ── TAB: DANGER ZONE ── */}
        <TabsContent value="danger">
          <Card className="border-destructive/30">
            <CardHeader>
              <CardTitle className="text-destructive flex items-center gap-2">
                <AlertTriangle className="h-5 w-5" />
                Archive Workspace
              </CardTitle>
              <CardDescription>
                Archiving will disable new messages and hide this workspace from the main sidebar.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                All history, files, channels, and threads will be retained safely. Only organization
                administrators can unarchive this workspace later.
              </p>
              <Button variant="destructive" onClick={handleArchiveWorkspace}>
                Archive this Workspace
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Invite Modal */}
      {currentOrg && (
        <InviteMemberModal
          open={inviteModalOpen}
          onClose={() => setInviteModalOpen(false)}
          orgId={currentOrg.id}
          orgName={currentOrg.name}
          workspaces={workspace ? [workspace] : []}
          currentWorkspaceId={workspaceId}
          onInvited={loadData}
        />
      )}
    </div>
  );
}
