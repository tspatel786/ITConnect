import React, { useState, useEffect, useRef } from 'react';
import { Outlet, Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import {
  Menu,
  Search,
  Hash,
  Plus,
  ChevronDown,
  User as UserIcon,
  Settings,
  LogOut,
  Sun,
  Moon,
  Users,
  Lock,
  Building2,
  LayoutGrid,
  Network,
  UserPlus,
  Check,
  Sliders,
  Loader2,
  Shield,
  Video,
  LayoutDashboard,
  MessageCircle,
} from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useWorkspace } from '@/hooks/use-workspace';
import { useUIStore } from '@/stores/ui-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { authService } from '@/services/auth.service';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { supabase } from '@/lib/supabase';
import {
  useWorkspaceChannels,
  useWorkspaceDMs,
  useWorkspaceGroups,
} from '@/hooks/use-workspace-data';
import { usePresenceHeartbeat, isOnline } from '@/hooks/use-presence';
import { NewDmModal } from '@/pages/messages/new-dm-modal';
import { CreateGroupModal } from '@/pages/groups/create-group-modal';
import { GlobalSearchDialog } from '@/components/layout/global-search-dialog';
import { NotificationsPopover } from '@/components/layout/notifications-popover';
import { CreateOrganizationModal } from '@/components/modals/create-organization-modal';
import { CreateWorkspaceModal } from '@/components/modals/create-workspace-modal';
import { InviteMemberModal } from '@/components/modals/invite-member-modal';
import { SetUsernameModal } from '@/components/modals/set-username-modal';
import { IncomingCallListener } from '@/components/chat/incoming-call-listener';

// ─── Create Channel Modal ─────────────────────────────────────────────────────

interface CreateChannelModalProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  userId: string;
  onCreated: () => void;
}

function CreateChannelModal({
  open,
  onClose,
  workspaceId,
  userId,
  onCreated,
}: CreateChannelModalProps) {
  const [name, setName] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    setError(null);

    const slug = name
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '');

    try {
      // Insert channel
      const { data: ch, error: chErr } = await supabase
        .from('channels')
        .insert({
          workspace_id: workspaceId,
          name: name.trim(),
          slug,
          is_private: isPrivate,
          created_by: userId,
        })
        .select()
        .single();

      if (chErr) throw chErr;

      // Add creator as admin
      const { error: memErr } = await supabase.from('channel_members').insert({
        channel_id: ch.id,
        user_id: userId,
        role: 'admin',
      });

      if (memErr) throw memErr;

      setName('');
      setIsPrivate(false);
      onCreated();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : (err as { message?: string })?.message || 'Failed to create channel';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-6 shadow-xl">
        <h3 className="text-lg font-semibold mb-1">Create a channel</h3>
        <p className="text-xs text-muted-foreground mb-4">
          Channels are where your team communicates. They are best organized around a topic.
        </p>

        {error && (
          <div className="mb-4 rounded-md bg-destructive/10 border border-destructive/20 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="ch-name" className="text-xs font-medium">Name</label>
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground text-sm">#</span>
              <Input
                id="ch-name"
                placeholder="e.g. plan-launch"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
                required
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="is-private"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
              className="rounded border-input text-primary focus:ring-primary h-4 w-4"
            />
            <label htmlFor="is-private" className="text-xs text-muted-foreground cursor-pointer">
              Make channel private (only invited members can view)
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading || !name.trim()}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
              Create
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Skeleton Helper ─────────────────────────────────────────────────────────

function SidebarSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-1.5 px-2 py-1">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-2 py-1">
          <Skeleton className="h-4 w-4 rounded shrink-0" />
          <Skeleton className="h-3 flex-1 rounded" />
        </div>
      ))}
    </div>
  );
}

// ─── AppLayout Component ──────────────────────────────────────────────────────

export function AppLayout() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const navigate = useNavigate();
  const location = useLocation();

  const { user, profile } = useAuth();
  const { currentOrg, currentWorkspace, organizations, workspaces } = useWorkspace();
  const {
    sidebarCollapsed,
    mobileSidebarOpen,
    theme,
    toggleMobileSidebar,
    setMobileSidebarOpen,
    setTheme,
  } = useUIStore();
  const {
    switchOrg,
    switchWorkspace,
    fetchOrganizations,
    fetchWorkspaces,
    setSidebarUnreadTotal,
  } = useWorkspaceStore();

  const bootstrappedUserRef = useRef<string | null>(null);

  // Bootstrap organization & workspace on login
  useEffect(() => {
    if (!user?.id) return;
    if (bootstrappedUserRef.current === user.id && organizations.length === 0) return;

    if (organizations.length === 0) {
      bootstrappedUserRef.current = user.id;
      void fetchOrganizations(user.id).then((orgs) => {
        if (orgs.length > 0) {
          switchOrg(orgs[0]);
          void fetchWorkspaces(orgs[0].id).then((wsList) => {
            if (wsList.length > 0) {
              const matched = wsList.find((w) => w.id === workspaceId) ?? wsList[0];
              switchWorkspace(matched);
              if (!workspaceId || workspaceId === 'default') {
                navigate(`/w/${matched.id}`, { replace: true });
              }
            }
          });
        }
      });
    } else if (!currentOrg) {
      switchOrg(organizations[0]);
      void fetchWorkspaces(organizations[0].id).then((wsList) => {
        if (wsList.length > 0) {
          const matched = wsList.find((w) => w.id === workspaceId) ?? wsList[0];
          switchWorkspace(matched);
          if (!workspaceId || workspaceId === 'default') {
            navigate(`/w/${matched.id}`, { replace: true });
          }
        }
      });
    } else if (!currentWorkspace && workspaces.length > 0) {
      const matched = workspaces.find((w) => w.id === workspaceId) ?? workspaces[0];
      switchWorkspace(matched);
      if (!workspaceId || workspaceId === 'default') {
        navigate(`/w/${matched.id}`, { replace: true });
      }
    } else if (currentOrg && workspaces.length === 0) {
      void fetchWorkspaces(currentOrg.id).then((wsList) => {
        if (wsList.length > 0) {
          const matched = wsList.find((w) => w.id === workspaceId) ?? wsList[0];
          switchWorkspace(matched);
          if (!workspaceId || workspaceId === 'default') {
            navigate(`/w/${matched.id}`, { replace: true });
          }
        }
      });
    }
  }, [
    user?.id,
    organizations,
    workspaces,
    currentOrg,
    currentWorkspace,
    workspaceId,
    fetchOrganizations,
    fetchWorkspaces,
    switchOrg,
    switchWorkspace,
    navigate,
  ]);

  // Presence heartbeat
  usePresenceHeartbeat();

  // Real data hooks
  const channelsQuery = useWorkspaceChannels(workspaceId);
  const dmsQuery = useWorkspaceDMs(workspaceId, user?.id);
  const groupsQuery = useWorkspaceGroups(workspaceId, user?.id);

  const channels = channelsQuery.data ?? [];
  const directMessages = dmsQuery.data ?? [];
  const groups = groupsQuery.data ?? [];

  const totalUnread =
    (channelsQuery.data?.reduce((s, ch) => s + (ch.unread_count ?? 0), 0) ?? 0) +
    (dmsQuery.data?.reduce((s, dm) => s + (dm.unread_count ?? 0), 0) ?? 0);

  // Sync total unread into store
  useEffect(() => {
    setSidebarUnreadTotal(totalUnread);
  }, [totalUnread, setSidebarUnreadTotal]);

  // Auto-close mobile drawer on route change
  useEffect(() => {
    setMobileSidebarOpen(false);
  }, [location.pathname, setMobileSidebarOpen]);

  // Effective workspace ID (handles /w/default or uninitialized params)
  const effectiveWsId =
    (workspaceId && workspaceId !== 'default' ? workspaceId : currentWorkspace?.id) ||
    workspaces[0]?.id ||
    '';

  // Modals state
  const [createChannelOpen, setCreateChannelOpen] = useState(false);
  const [newDmOpen, setNewDmOpen] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [createOrgOpen, setCreateOrgOpen] = useState(false);
  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [setUsernameOpen, setSetUsernameOpen] = useState(false);

  // Automatically prompt user to choose @username if missing
  useEffect(() => {
    if (profile && !profile.username) {
      const timer = setTimeout(() => setSetUsernameOpen(true), 1500);
      return () => clearTimeout(timer);
    }
  }, [profile]);

  const handleOpenInvite = () => {
    if (!currentOrg) {
      setCreateOrgOpen(true);
      return;
    }
    setInviteModalOpen(true);
  };

  const handleLogout = async () => {
    try {
      await authService.signOut();
      navigate('/login');
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const getInitials = (name?: string | null) => {
    if (!name) return 'U';
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  };

  const currentWorkspaceName = currentWorkspace?.name || 'Workspace';
  const currentOrgName = currentOrg?.name || 'Organization';

  const handleSelectOrg = async (orgId: string) => {
    const targetOrg = organizations.find((o) => o.id === orgId);
    if (!targetOrg) return;
    switchOrg(targetOrg);
    const orgWs = await fetchWorkspaces(targetOrg.id);
    if (orgWs && orgWs.length > 0) {
      switchWorkspace(orgWs[0]);
      navigate(`/w/${orgWs[0].id}`);
    } else {
      navigate('/');
    }
  };

  const handleSelectWorkspace = (wsId: string) => {
    const targetWs = workspaces.find((w) => w.id === wsId);
    if (!targetWs) return;
    switchWorkspace(targetWs);
    navigate(`/w/${targetWs.id}`);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-sidebar text-sidebar-foreground border-r border-sidebar-border">
      {/* Org / Workspace switcher */}
      <div className="p-3 border-b border-sidebar-border">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="w-full justify-between h-12 px-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <div className="flex items-center gap-2 overflow-hidden text-left">
                <div className="h-8 w-8 rounded-md bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs shrink-0">
                  {currentOrgName.substring(0, 2).toUpperCase()}
                </div>
                <div className="truncate">
                  <div className="font-semibold text-sm truncate">{currentOrgName}</div>
                  <div className="text-xs text-muted-foreground truncate">{currentWorkspaceName}</div>
                </div>
              </div>
              <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-72" align="start">
            {/* Organizations list */}
            <div className="px-2 py-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Organizations
            </div>
            {organizations.map((org) => {
              const isSelected = org.id === currentOrg?.id;
              return (
                <DropdownMenuItem
                  key={org.id}
                  onSelect={() => handleSelectOrg(org.id)}
                  className="flex items-center justify-between"
                >
                  <div className="flex items-center gap-2 truncate">
                    <Building2 className="h-4 w-4 shrink-0 opacity-70" />
                    <span className="truncate">{org.name}</span>
                  </div>
                  {isSelected && <Check className="h-3.5 w-3.5 text-primary" />}
                </DropdownMenuItem>
              );
            })}

            <DropdownMenuItem onSelect={() => setCreateOrgOpen(true)} className="text-primary font-medium">
              <Plus className="h-4 w-4 mr-2" />
              <span>Create Organization</span>
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            {/* Workspaces list */}
            <div className="px-2 py-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Workspaces in {currentOrgName}
            </div>
            {workspaces.map((ws) => {
              const isSelected = ws.id === currentWorkspace?.id;
              return (
                <DropdownMenuItem
                  key={ws.id}
                  onSelect={() => handleSelectWorkspace(ws.id)}
                  className="flex items-center justify-between"
                >
                  <div className="flex items-center gap-2 truncate">
                    <LayoutGrid className="h-4 w-4 shrink-0 opacity-70" />
                    <span className="truncate">{ws.name}</span>
                  </div>
                  {isSelected && <Check className="h-3.5 w-3.5 text-primary" />}
                </DropdownMenuItem>
              );
            })}

            <DropdownMenuItem onSelect={() => setCreateWorkspaceOpen(true)} className="text-primary font-medium">
              <Plus className="h-4 w-4 mr-2" />
              <span>Create Workspace</span>
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            {/* Management links */}
            <DropdownMenuItem onSelect={handleOpenInvite}>
              <UserPlus className="h-4 w-4 mr-2 text-primary" />
              <span>Invite Members</span>
            </DropdownMenuItem>

            <DropdownMenuItem
              onSelect={() => navigate(`/w/${workspaceId || 'default'}/settings/organization`)}
            >
              <Sliders className="h-4 w-4 mr-2" />
              <span>Organization Settings</span>
            </DropdownMenuItem>

            <DropdownMenuItem
              onSelect={() => navigate(`/w/${workspaceId || 'default'}/settings/workspace`)}
            >
              <Settings className="h-4 w-4 mr-2" />
              <span>Workspace Settings</span>
            </DropdownMenuItem>

            <DropdownMenuItem
              onSelect={() => navigate(`/w/${workspaceId || 'default'}/settings/departments`)}
            >
              <Network className="h-4 w-4 mr-2" />
              <span>Departments</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Nav items */}
      <ScrollArea className="flex-1 px-3 py-2">
        <div className="space-y-4">
          <div className="space-y-0.5">
            <Link
              to={`/w/${workspaceId || 'default'}`}
              className={cn(
                'flex items-center gap-2 px-2.5 py-1.5 rounded-md text-sm font-medium transition-colors',
                location.pathname === `/w/${workspaceId}`
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
                  : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
              )}
            >
              <LayoutDashboard className="h-4 w-4 shrink-0 opacity-70" />
              <span>Home</span>
            </Link>
            <Link
              to="/personal"
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-md text-sm font-medium text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground transition-colors"
            >
              <MessageCircle className="h-4 w-4 shrink-0 opacity-70 text-emerald-500" />
              <span>Personal Chats</span>
            </Link>
            <Link
              to={`/w/${workspaceId || 'default'}/meetings`}
              className={cn(
                'flex items-center gap-2 px-2.5 py-1.5 rounded-md text-sm font-medium transition-colors',
                location.pathname.includes('/meetings')
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
                  : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
              )}
            >
              <Video className="h-4 w-4 shrink-0 opacity-70" />
              <span>Meetings & Calls</span>
            </Link>
          </div>

          {/* ── Channels ── */}
          <div>
            <div className="flex items-center justify-between px-2 py-1 text-xs font-semibold text-muted-foreground tracking-wider uppercase">
              <span>Channels</span>
              <Button
                variant="ghost"
                size="icon"
                className="h-5 w-5 hover:bg-sidebar-accent"
                onClick={() => setCreateChannelOpen(true)}
                title="Create channel"
              >
                <Plus className="h-3 w-3" />
              </Button>
            </div>

            {channelsQuery.isLoading ? (
              <SidebarSkeleton rows={4} />
            ) : channels.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-muted-foreground">No channels yet</p>
            ) : (
              <div className="mt-1 space-y-0.5">
                {channels.map((ch) => {
                  const active = location.pathname.includes(`/channels/${ch.id}`);
                  return (
                    <Link
                      key={ch.id}
                      to={`/w/${workspaceId || 'default'}/channels/${ch.id}`}
                      className={cn(
                        'flex items-center justify-between px-2.5 py-1.5 rounded-md text-sm font-medium transition-colors',
                        active
                          ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
                          : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
                      )}
                    >
                      <div className="flex items-center gap-2 truncate">
                        {ch.is_private ? (
                          <Lock className="h-3.5 w-3.5 shrink-0 opacity-70" />
                        ) : (
                          <Hash className="h-4 w-4 shrink-0 opacity-70" />
                        )}
                        <span className="truncate">{ch.name}</span>
                      </div>
                      {ch.unread_count > 0 && (
                        <Badge variant="default" className="h-4 px-1 text-[10px] shrink-0">
                          {ch.unread_count > 99 ? '99+' : ch.unread_count}
                        </Badge>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {/* ── Direct Messages ── */}
          <div>
            <div className="flex items-center justify-between px-2 py-1 text-xs font-semibold text-muted-foreground tracking-wider uppercase">
              <span>Direct Messages</span>
              <Button
                variant="ghost"
                size="icon"
                className="h-5 w-5 hover:bg-sidebar-accent"
                onClick={() => setNewDmOpen(true)}
                title="New direct message"
              >
                <Plus className="h-3 w-3" />
              </Button>
            </div>

            {dmsQuery.isLoading ? (
              <SidebarSkeleton rows={3} />
            ) : directMessages.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-muted-foreground">No direct messages</p>
            ) : (
              <div className="mt-1 space-y-0.5">
                {directMessages.map((dm) => {
                  const active = location.pathname.includes(`/messages/${dm.id}`);
                  const online = dm.other_user
                    ? isOnline(dm.other_user.last_seen_at, dm.other_user.presence_status)
                    : false;
                  const presenceStatus = dm.other_user?.presence_status;
                  const statusColor = online
                    ? 'bg-emerald-500'
                    : presenceStatus === 'away'
                    ? 'bg-amber-500'
                    : presenceStatus === 'dnd'
                    ? 'bg-rose-500'
                    : 'bg-slate-400';

                  return (
                    <Link
                      key={dm.id}
                      to={`/w/${workspaceId || 'default'}/messages/${dm.id}`}
                      className={cn(
                        'flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-sm font-medium transition-colors',
                        active
                          ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
                          : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
                      )}
                    >
                      <div className="relative shrink-0">
                        <Avatar className="h-5 w-5">
                          <AvatarImage src={dm.other_user?.avatar_url ?? ''} />
                          <AvatarFallback className="text-[9px]">
                            {getInitials(dm.display_name)}
                          </AvatarFallback>
                        </Avatar>
                        <span
                          className={cn(
                            'absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-sidebar',
                            statusColor
                          )}
                        />
                      </div>
                      <span className="truncate flex-1">{dm.display_name}</span>
                      {dm.unread_count > 0 && (
                        <Badge variant="default" className="h-4 px-1 text-[10px] shrink-0">
                          {dm.unread_count > 99 ? '99+' : dm.unread_count}
                        </Badge>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {/* ── Groups ── */}
          <div>
            <div className="flex items-center justify-between px-2 py-1 text-xs font-semibold text-muted-foreground tracking-wider uppercase">
              <span>Groups</span>
              <Button
                variant="ghost"
                size="icon"
                className="h-5 w-5 hover:bg-sidebar-accent"
                onClick={() => setCreateGroupOpen(true)}
                title="Create group"
              >
                <Plus className="h-3 w-3" />
              </Button>
            </div>

            {groupsQuery.isLoading ? (
              <SidebarSkeleton rows={2} />
            ) : groups.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-muted-foreground">No groups yet</p>
            ) : (
              <div className="mt-1 space-y-0.5">
                {groups.map((grp) => {
                  const active = location.pathname.includes(`/groups/${grp.id}`);
                  return (
                    <Link
                      key={grp.id}
                      to={`/w/${workspaceId || 'default'}/groups/${grp.id}`}
                      className={cn(
                        'flex items-center gap-2 px-2.5 py-1.5 rounded-md text-sm font-medium transition-colors',
                        active
                          ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
                          : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
                      )}
                    >
                      <Users className="h-4 w-4 shrink-0 opacity-70" />
                      <span className="truncate">{grp.name}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

        </div>
      </ScrollArea>

      {/* Current user card */}
      <div className="p-3 border-t border-sidebar-border bg-sidebar/50">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="w-full justify-between h-12 px-2 hover:bg-sidebar-accent"
            >
              <div className="flex items-center gap-2 overflow-hidden text-left">
                <div className="relative">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={profile?.avatar_url || ''} />
                    <AvatarFallback className="text-xs">
                      {getInitials(profile?.full_name || user?.email)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 border-2 border-background" />
                </div>
                <div className="truncate">
                  <div className="font-medium text-sm truncate">
                    {profile?.full_name || user?.email?.split('@')[0] || 'User'}
                  </div>
                  <div className="text-[11px] text-muted-foreground truncate">
                    {profile?.status_message || 'Online'}
                  </div>
                </div>
              </div>
              <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56" align="start">
            <DropdownMenuItem onSelect={() => navigate(`/w/${workspaceId || 'default'}/settings/profile`)}>
              <UserIcon className="h-4 w-4 mr-2" />
              <span>Edit Profile</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate(`/w/${workspaceId || 'default'}/settings/organization`)}>
              <Building2 className="h-4 w-4 mr-2" />
              <span>Org Settings</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate(`/w/${workspaceId || 'default'}/settings/departments`)}>
              <Network className="h-4 w-4 mr-2" />
              <span>Departments</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
              {theme === 'dark' ? <Sun className="h-4 w-4 mr-2" /> : <Moon className="h-4 w-4 mr-2" />}
              <span>Toggle Theme</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={handleLogout} className="text-destructive focus:text-destructive">
              <LogOut className="h-4 w-4 mr-2" />
              <span>Log out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );

  return (
    <div className="flex h-[100dvh] max-h-[100dvh] overflow-hidden bg-background">
      {/* Create Channel & New DM Modals */}
      {user && (
        <>
          <CreateChannelModal
            open={createChannelOpen}
            onClose={() => setCreateChannelOpen(false)}
            workspaceId={effectiveWsId}
            userId={user.id}
            onCreated={() => {
              channelsQuery.refetch();
            }}
          />
          <NewDmModal open={newDmOpen} onOpenChange={setNewDmOpen} />
          <CreateGroupModal open={createGroupOpen} onOpenChange={setCreateGroupOpen} />
          <GlobalSearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
        </>
      )}

      {/* Org, Workspace, and Invite Modals */}
      <CreateOrganizationModal
        open={createOrgOpen}
        onClose={() => setCreateOrgOpen(false)}
      />

      {currentOrg && (
        <>
          <CreateWorkspaceModal
            open={createWorkspaceOpen}
            onClose={() => setCreateWorkspaceOpen(false)}
            orgId={currentOrg.id}
          />
          <InviteMemberModal
            open={inviteModalOpen}
            onClose={() => setInviteModalOpen(false)}
            orgId={currentOrg.id}
            orgName={currentOrg.name}
            workspaces={workspaces}
            currentWorkspaceId={workspaceId}
          />
        </>
      )}

      <SetUsernameModal
        open={setUsernameOpen}
        onClose={() => setSetUsernameOpen(false)}
      />

      {/* Desktop sidebar */}
      <aside
        className={cn(
          'hidden md:block transition-all duration-200 shrink-0',
          sidebarCollapsed ? 'w-18' : 'w-72'
        )}
      >
        {renderSidebarContent()}
      </aside>

      {/* Mobile drawer */}
      <Sheet open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
        <SheetContent side="left" className="p-0 w-72">
          <SheetHeader className="sr-only">
            <SheetTitle>Navigation Menu</SheetTitle>
          </SheetHeader>
          {renderSidebarContent()}
        </SheetContent>
      </Sheet>

      {/* Main app column */}
      <div className="flex flex-col flex-1 min-h-0 h-full max-h-full overflow-hidden">
        {/* Top header */}
        <header className="h-14 border-b border-border bg-card px-4 flex items-center justify-between gap-4 shrink-0 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={toggleMobileSidebar}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Link to={`/w/${workspaceId || 'default'}`} className="hover:underline">
                {currentWorkspaceName}
              </Link>
            </div>
          </div>

          {/* Search */}
          <div className="flex-1 max-w-md mx-4 hidden sm:block">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="relative w-full text-left"
            >
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <div className="pl-9 pr-3 h-9 flex items-center text-xs text-muted-foreground rounded-md border border-input/60 bg-muted/50 hover:bg-background transition-colors">
                Search messages, channels, files... (Ctrl+K)
              </div>
            </button>
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="hidden sm:flex gap-1.5 h-8 text-xs font-medium"
              onClick={handleOpenInvite}
            >
              <UserPlus className="h-3.5 w-3.5 text-primary" />
              <span>Invite</span>
            </Button>

            <NotificationsPopover />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="relative h-9 w-9 rounded-full p-0">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={profile?.avatar_url || ''} />
                    <AvatarFallback className="text-xs">
                      {getInitials(profile?.full_name || user?.email)}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56" align="end">
                <div className="px-2 py-1.5">
                  <p className="text-sm font-semibold">{profile?.full_name || 'User'}</p>
                  {profile?.username ? (
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 font-mono font-medium">@{profile.username}</p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSetUsernameOpen(true)}
                      className="text-xs text-amber-600 dark:text-amber-400 font-medium hover:underline flex items-center gap-1"
                    >
                      Set @username
                    </button>
                  )}
                  <p className="text-xs text-muted-foreground truncate mt-0.5">{user?.email}</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate(`/w/${workspaceId || 'default'}/settings/profile`)}>
                  <UserIcon className="h-4 w-4 mr-2" />
                  <span>Profile</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate(`/w/${workspaceId || 'default'}/settings/organization`)}>
                  <Building2 className="h-4 w-4 mr-2" />
                  <span>Organization Settings</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate(`/w/${workspaceId || 'default'}/settings/workspace`)}>
                  <Settings className="h-4 w-4 mr-2" />
                  <span>Workspace Settings</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate('/admin')}>
                  <Shield className="h-4 w-4 mr-2" />
                  <span>Admin Center</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                  {theme === 'dark' ? <Sun className="h-4 w-4 mr-2" /> : <Moon className="h-4 w-4 mr-2" />}
                  <span>Toggle Theme</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={handleLogout} className="text-destructive focus:text-destructive">
                  <LogOut className="h-4 w-4 mr-2" />
                  <span>Log out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Main content */}
        <main className="flex-1 min-h-0 flex flex-col overflow-hidden bg-background">
          <Outlet />
        </main>
      </div>

      {/* Global incoming call listener */}
      <IncomingCallListener />
    </div>
  );
}
