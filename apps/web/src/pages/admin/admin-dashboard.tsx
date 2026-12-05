import React, { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { format } from 'date-fns';
import {
  Users,
  Building2,
  MessageSquare,
  HardDrive,
  UserPlus,
  Plus,
  Trash2,
  Search,
  Copy,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  Crown,
  Archive,
  RefreshCw,
  TrendingUp,
  Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { useWorkspace } from '@/hooks/use-workspace';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { adminService } from '@/services/admin.service';
import { supabase } from '@/lib/supabase';
import { CreateWorkspaceModal } from '@/components/modals/create-workspace-modal';
import { AccessDeniedPage } from '@/pages/access-denied';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getInitials(name?: string | null, email?: string | null): string {
  const src = name || email || '?';
  return src
    .split(/[\s@]/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .substring(0, 2);
}

function formatBytes(mb: number): string {
  if (mb === 0) return '0 MB';
  if (mb < 1024) return `${mb} MB`;
  return `${(mb / 1024).toFixed(1)} GB`;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return format(new Date(iso), 'MMM d, yyyy');
  } catch {
    return '—';
  }
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return format(new Date(iso), 'MMM d, yyyy HH:mm');
  } catch {
    return '—';
  }
}

// ─── Status Badge ─────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; className: string }> = {
    active: { label: 'Active', className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' },
    trialing: { label: 'Trialing', className: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' },
    past_due: { label: 'Past Due', className: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' },
    cancelled: { label: 'Cancelled', className: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
    pending: { label: 'Pending', className: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' },
    accepted: { label: 'Accepted', className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' },
    expired: { label: 'Expired', className: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400' },
    revoked: { label: 'Revoked', className: 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400' },
  };
  const cfg = map[status] ?? { label: status, className: 'bg-slate-100 text-slate-600' };
  return (
    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', cfg.className)}>
      {cfg.label}
    </span>
  );
}

// ─── Role Badge ──────────────────────────────────────────────────────────────

function RoleIcon({ role }: { role: string }) {
  if (role === 'owner') return <Crown className="h-3.5 w-3.5 text-amber-500" />;
  if (role === 'admin') return <ShieldCheck className="h-3.5 w-3.5 text-indigo-500" />;
  return null;
}

// ─── Stat Card ───────────────────────────────────────────────────────────────

interface StatCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  loading?: boolean;
  description?: string;
}

function StatCard({ title, value, icon, loading, description }: StatCardProps) {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-medium text-muted-foreground">{title}</span>
          <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
            {icon}
          </div>
        </div>
        {loading ? (
          <Skeleton className="h-8 w-24" />
        ) : (
          <div className="text-2xl font-bold tracking-tight">{value}</div>
        )}
        {description && (
          <p className="text-xs text-muted-foreground mt-1">{description}</p>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Overview Tab ─────────────────────────────────────────────────────────────

function OverviewTab({
  orgId,
  onInvite,
  onCreateWorkspace,
}: {
  orgId: string;
  onInvite: () => void;
  onCreateWorkspace: () => void;
}) {
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['admin-stats', orgId],
    queryFn: () => adminService.getOrgStats(orgId),
    enabled: !!orgId,
  });

  const { data: subscription, isLoading: subLoading } = useQuery({
    queryKey: ['admin-subscription', orgId],
    queryFn: () => adminService.getCurrentSubscription(orgId),
    enabled: !!orgId,
  });

  return (
    <div className="space-y-6">
      {/* Stats grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Members"
          value={stats?.memberCount ?? 0}
          icon={<Users className="h-4 w-4" />}
          loading={statsLoading}
        />
        <StatCard
          title="Workspaces"
          value={stats?.workspaceCount ?? 0}
          icon={<Building2 className="h-4 w-4" />}
          loading={statsLoading}
        />
        <StatCard
          title="Messages Sent"
          value={stats?.messageCount.toLocaleString() ?? 0}
          icon={<MessageSquare className="h-4 w-4" />}
          loading={statsLoading}
        />
        <StatCard
          title="Storage Used"
          value={formatBytes(stats?.storageMb ?? 0)}
          icon={<HardDrive className="h-4 w-4" />}
          loading={statsLoading}
        />
      </div>

      {/* Plan & Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Current plan */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Current Plan</CardTitle>
          </CardHeader>
          <CardContent>
            {subLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-6 w-32" />
                <Skeleton className="h-4 w-48" />
              </div>
            ) : subscription ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-lg font-bold">{subscription.plan?.name ?? 'Unknown'}</span>
                  <StatusBadge status={subscription.status} />
                </div>
                <p className="text-sm text-muted-foreground">
                  Period:{' '}
                  {formatDate(subscription.current_period_start)} –{' '}
                  {formatDate(subscription.current_period_end)}
                </p>
                {subscription.plan?.price_monthly != null && (
                  <p className="text-sm font-medium">
                    ${subscription.plan.price_monthly}/mo
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No active subscription.</p>
            )}
          </CardContent>
        </Card>

        {/* Quick actions */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Button size="sm" className="justify-start gap-2 w-full" onClick={onInvite}>
              <UserPlus className="h-4 w-4" />
              Invite Member
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="justify-start gap-2 w-full"
              onClick={onCreateWorkspace}
            >
              <Plus className="h-4 w-4" />
              Create Workspace
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ─── Invite Modal ─────────────────────────────────────────────────────────────

function InviteModal({
  open,
  onOpenChange,
  orgId,
  userId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  orgId: string;
  userId: string;
}) {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'admin' | 'member'>('member');
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const { mutate: sendInvite, isPending } = useMutation({
    mutationFn: () => adminService.sendInvitation(orgId, email, role, userId),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['admin-invitations', orgId] });
      const link = `${window.location.origin}/invite/${data.token}`;
      setInviteLink(link);
      toast.success('Invitation sent!');
    },
    onError: (err: Error) => {
      toast.error(err.message ?? 'Failed to send invitation');
    },
  });

  const handleCopy = () => {
    if (!inviteLink) return;
    navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClose = () => {
    setEmail('');
    setRole('member');
    setInviteLink(null);
    setCopied(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite Member</DialogTitle>
          <DialogDescription>
            Send an invitation link to add someone to your organization.
          </DialogDescription>
        </DialogHeader>

        {!inviteLink ? (
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="invite-email">Email address</Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="colleague@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-role">Role</Label>
              <Select value={role} onValueChange={(v) => setRole(v as 'admin' | 'member')}>
                <SelectTrigger id="invite-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="member">Member</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        ) : (
          <div className="py-2 space-y-3">
            <p className="text-sm text-muted-foreground">
              Share this link with <strong>{email}</strong>:
            </p>
            <div className="flex items-center gap-2">
              <Input readOnly value={inviteLink} className="text-xs font-mono" />
              <Button size="icon" variant="outline" onClick={handleCopy}>
                {copied ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>
            {inviteLink ? 'Done' : 'Cancel'}
          </Button>
          {!inviteLink && (
            <Button
              onClick={() => sendInvite()}
              disabled={!email.trim() || isPending}
            >
              {isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Send Invite
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Members Tab ──────────────────────────────────────────────────────────────

function MembersTab({
  orgId,
  currentUserId,
  inviteOpen,
  onInviteClose,
}: {
  orgId: string;
  currentUserId: string;
  inviteOpen: boolean;
  onInviteClose: () => void;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');

  const { data: members, isLoading } = useQuery({
    queryKey: ['admin-members', orgId],
    queryFn: () => adminService.getOrgMembers(orgId),
    enabled: !!orgId,
  });

  const { mutate: updateRole } = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: 'owner' | 'admin' | 'member' }) =>
      adminService.updateMemberRole(orgId, userId, role),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-members', orgId] });
      toast.success('Role updated');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const { mutate: removeMember } = useMutation({
    mutationFn: (userId: string) => adminService.removeMember(orgId, userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-members', orgId] });
      qc.invalidateQueries({ queryKey: ['admin-stats', orgId] });
      toast.success('Member removed');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const filtered = useMemo(() => {
    if (!members) return [];
    const q = search.toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.profile?.full_name?.toLowerCase().includes(q) ||
        m.profile?.email?.toLowerCase().includes(q)
    );
  }, [members, search]);

  return (
    <>
      <InviteModal
        open={inviteOpen}
        onOpenChange={(open) => { if (!open) onInviteClose(); }}
        orgId={orgId}
        userId={currentUserId}
      />

      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search members…"
              className="pl-8 h-9 text-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <span className="text-xs text-muted-foreground ml-auto">
            {filtered.length} member{filtered.length !== 1 ? 's' : ''}
          </span>
        </div>

        <div className="rounded-lg border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground text-xs uppercase tracking-wide">
              <tr>
                <th className="px-4 py-2.5 text-left">Member</th>
                <th className="px-4 py-2.5 text-left">Role</th>
                <th className="px-4 py-2.5 text-left hidden md:table-cell">Joined</th>
                <th className="px-4 py-2.5 text-left hidden md:table-cell">Workspaces</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading &&
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td className="px-4 py-3" colSpan={5}>
                      <Skeleton className="h-8 w-full" />
                    </td>
                  </tr>
                ))}
              {!isLoading && filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground text-sm">
                    No members found.
                  </td>
                </tr>
              )}
              {!isLoading &&
                filtered.map((m) => (
                  <tr key={m.user_id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar className="h-8 w-8 shrink-0">
                          <AvatarImage src={m.profile?.avatar_url ?? ''} />
                          <AvatarFallback className="text-xs bg-primary/10 text-primary">
                            {getInitials(m.profile?.full_name, m.profile?.email)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="font-medium truncate">{m.profile?.full_name ?? '—'}</div>
                          <div className="text-xs text-muted-foreground truncate">{m.profile?.email ?? '—'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <RoleIcon role={m.role} />
                        <Select
                          value={m.role}
                          onValueChange={(v) =>
                            updateRole({ userId: m.user_id, role: v as 'owner' | 'admin' | 'member' })
                          }
                          disabled={m.user_id === currentUserId}
                        >
                          <SelectTrigger className="h-7 text-xs w-28 border-transparent hover:border-border focus:border-border">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="owner">Owner</SelectItem>
                            <SelectItem value="admin">Admin</SelectItem>
                            <SelectItem value="member">Member</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell text-muted-foreground text-xs">
                      {formatDate(m.joined_at)}
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell text-muted-foreground text-xs">
                      {m.workspace_count}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        disabled={m.user_id === currentUserId}
                        onClick={() => {
                          if (confirm(`Remove ${m.profile?.full_name ?? 'this member'}?`)) {
                            removeMember(m.user_id);
                          }
                        }}
                        title="Remove member"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {/* Pending invitations */}
        <PendingInvitations orgId={orgId} />
      </div>
    </>
  );
}

function PendingInvitations({ orgId }: { orgId: string }) {
  const qc = useQueryClient();

  const { data: invitations, isLoading } = useQuery({
    queryKey: ['admin-invitations', orgId],
    queryFn: () => adminService.getInvitations(orgId),
    enabled: !!orgId,
  });

  const { mutate: revoke } = useMutation({
    mutationFn: (id: string) => adminService.revokeInvitation(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-invitations', orgId] });
      toast.success('Invitation revoked');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const pending = (invitations ?? []).filter((i) => i.status === 'pending');

  if (isLoading || pending.length === 0) return null;

  return (
    <div className="rounded-lg border border-border p-4 space-y-3">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <Clock className="h-4 w-4 text-amber-500" />
        Pending Invitations ({pending.length})
      </h3>
      <div className="space-y-2">
        {pending.map((inv) => (
          <div
            key={inv.id}
            className="flex items-center justify-between gap-3 text-sm"
          >
            <div>
              <span className="font-medium">{inv.email}</span>
              <span className="ml-2 text-xs text-muted-foreground">· {inv.role}</span>
              <span className="ml-2 text-xs text-muted-foreground">
                Expires {formatDate(inv.expires_at)}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <StatusBadge status={inv.status} />
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6 text-muted-foreground hover:text-destructive"
                onClick={() => revoke(inv.id)}
                title="Revoke invitation"
              >
                <XCircle className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Workspaces Tab ───────────────────────────────────────────────────────────

function WorkspacesTab({
  orgId,
  onCreateWorkspace,
}: {
  orgId: string;
  onCreateWorkspace: () => void;
}) {
  const qc = useQueryClient();

  const { data: workspaces, isLoading } = useQuery({
    queryKey: ['admin-workspaces', orgId],
    queryFn: () => adminService.getWorkspaces(orgId),
    enabled: !!orgId,
  });

  const { mutate: archive } = useMutation({
    mutationFn: (id: string) => adminService.archiveWorkspace(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-workspaces', orgId] });
      qc.invalidateQueries({ queryKey: ['admin-stats', orgId] });
      toast.success('Workspace archived');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-5 space-y-3">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (!workspaces?.length) {
    return (
      <div className="rounded-lg border border-dashed border-border p-12 text-center space-y-3">
        <Building2 className="h-10 w-10 text-muted-foreground mx-auto" />
        <p className="text-sm text-muted-foreground">No workspaces yet.</p>
        <Button size="sm" onClick={onCreateWorkspace} className="gap-1.5">
          <Plus className="h-4 w-4" />
          Create Workspace
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={onCreateWorkspace} className="gap-1.5">
          <Plus className="h-4 w-4" />
          Create Workspace
        </Button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {workspaces.map((ws) => (
        <Card key={ws.id} className={cn(ws.is_archived && 'opacity-60')}>
          <CardContent className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold truncate">{ws.name}</h3>
                  {ws.is_archived && (
                    <Badge variant="secondary" className="text-xs shrink-0">Archived</Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">/{ws.slug}</p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Users className="h-3.5 w-3.5" />
                {ws.member_count} member{ws.member_count !== 1 ? 's' : ''}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {formatDate(ws.created_at)}
              </span>
            </div>
            <Separator />
            <Button
              size="sm"
              variant="outline"
              className="w-full gap-2 text-xs"
              disabled={!!ws.is_archived}
              onClick={() => {
                if (confirm(`Archive workspace "${ws.name}"?`)) {
                  archive(ws.id);
                }
              }}
            >
              <Archive className="h-3.5 w-3.5" />
              {ws.is_archived ? 'Archived' : 'Archive Workspace'}
            </Button>
          </CardContent>
        </Card>
      ))}
      </div>
    </div>
  );
}

// ─── Billing Tab ──────────────────────────────────────────────────────────────

function BillingTab({ orgId }: { orgId: string }) {
  const { data: subscription, isLoading: subLoading } = useQuery({
    queryKey: ['admin-subscription', orgId],
    queryFn: () => adminService.getCurrentSubscription(orgId),
    enabled: !!orgId,
  });

  const { data: plans, isLoading: plansLoading } = useQuery({
    queryKey: ['admin-plans'],
    queryFn: () => adminService.getPlans(),
  });

  return (
    <div className="space-y-6">
      {/* Current plan card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Current Subscription</CardTitle>
        </CardHeader>
        <CardContent>
          {subLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-6 w-40" />
              <Skeleton className="h-4 w-56" />
              <Skeleton className="h-4 w-32" />
            </div>
          ) : subscription ? (
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="space-y-1 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xl font-bold">{subscription.plan?.name}</span>
                  <StatusBadge status={subscription.status} />
                </div>
                <p className="text-sm text-muted-foreground">
                  Billing period:{' '}
                  <strong>{formatDate(subscription.current_period_start)}</strong> –{' '}
                  <strong>{formatDate(subscription.current_period_end)}</strong>
                </p>
                {subscription.plan?.price_monthly != null && (
                  <p className="text-sm font-semibold text-foreground">
                    ${subscription.plan.price_monthly.toFixed(2)} / month
                    {subscription.plan.price_yearly != null && (
                      <span className="text-xs text-muted-foreground font-normal ml-2">
                        (${subscription.plan.price_yearly.toFixed(2)} / year)
                      </span>
                    )}
                  </p>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => toast.info('Contact sales to change plan')}
              >
                <TrendingUp className="h-4 w-4 mr-2" />
                Upgrade / Downgrade
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No active subscription found.</p>
          )}
        </CardContent>
      </Card>

      {/* Plans comparison */}
      <div>
        <h3 className="text-sm font-semibold mb-3">Available Plans</h3>
        {plansLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="p-5">
                  <Skeleton className="h-5 w-24 mb-3" />
                  <Skeleton className="h-4 w-full mb-2" />
                  <Skeleton className="h-4 w-3/4" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(plans ?? []).map((plan) => {
              const isCurrentPlan = subscription?.plan_id === plan.id;
              const features = Array.isArray(plan.features)
                ? (plan.features as string[])
                : typeof plan.features === 'object' && plan.features !== null
                ? Object.values(plan.features as Record<string, string>)
                : [];

              return (
                <Card
                  key={plan.id}
                  className={cn(
                    'relative',
                    isCurrentPlan && 'ring-2 ring-primary'
                  )}
                >
                  {isCurrentPlan && (
                    <div className="absolute -top-2.5 left-4">
                      <span className="text-[10px] font-bold bg-primary text-primary-foreground px-2 py-0.5 rounded-full">
                        CURRENT
                      </span>
                    </div>
                  )}
                  <CardContent className="p-5 space-y-3">
                    <div>
                      <h4 className="font-semibold">{plan.name}</h4>
                      <p className="text-xs text-muted-foreground">/{plan.slug}</p>
                    </div>
                    <div>
                      <span className="text-2xl font-bold">
                        ${plan.price_monthly?.toFixed(2) ?? '0'}
                      </span>
                      <span className="text-xs text-muted-foreground">/mo</span>
                      {plan.price_yearly != null && (
                        <p className="text-xs text-muted-foreground">
                          ${plan.price_yearly.toFixed(2)}/yr
                        </p>
                      )}
                    </div>
                    <Separator />
                    <ul className="space-y-1 text-xs text-muted-foreground">
                      {plan.max_members != null && (
                        <li className="flex items-center gap-1.5">
                          <Users className="h-3 w-3 shrink-0" />
                          {plan.max_members === -1 ? 'Unlimited' : plan.max_members} members
                        </li>
                      )}
                      {plan.max_storage_mb != null && (
                        <li className="flex items-center gap-1.5">
                          <HardDrive className="h-3 w-3 shrink-0" />
                          {formatBytes(plan.max_storage_mb)} storage
                        </li>
                      )}
                      {plan.max_workspaces != null && (
                        <li className="flex items-center gap-1.5">
                          <Building2 className="h-3 w-3 shrink-0" />
                          {plan.max_workspaces === -1 ? 'Unlimited' : plan.max_workspaces} workspaces
                        </li>
                      )}
                      {features.slice(0, 4).map((f, i) => (
                        <li key={i} className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-500" />
                          {String(f)}
                        </li>
                      ))}
                    </ul>
                    <Button
                      size="sm"
                      variant={isCurrentPlan ? 'secondary' : 'outline'}
                      className="w-full text-xs"
                      disabled={isCurrentPlan}
                      onClick={() => toast.info('Contact sales to change plan')}
                    >
                      {isCurrentPlan ? 'Current Plan' : 'Select Plan'}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Audit Log Tab ────────────────────────────────────────────────────────────

function AuditLogTab({ orgId }: { orgId: string }) {
  const { data: logs, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['admin-audit-log', orgId],
    queryFn: () => adminService.getAuditLog(orgId, 100),
    enabled: !!orgId,
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Last 100 entries, newest first.</p>
        <Button
          size="sm"
          variant="outline"
          className="gap-2"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
          Refresh
        </Button>
      </div>

      <div className="rounded-lg border border-border overflow-hidden">
        <ScrollArea className="h-[480px]">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground text-xs uppercase tracking-wide sticky top-0">
              <tr>
                <th className="px-4 py-2.5 text-left whitespace-nowrap">Time</th>
                <th className="px-4 py-2.5 text-left">Action</th>
                <th className="px-4 py-2.5 text-left hidden md:table-cell">Entity Type</th>
                <th className="px-4 py-2.5 text-left hidden lg:table-cell">Entity ID</th>
                <th className="px-4 py-2.5 text-left hidden lg:table-cell">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading &&
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    <td className="px-4 py-3" colSpan={5}>
                      <Skeleton className="h-5 w-full" />
                    </td>
                  </tr>
                ))}
              {!isLoading && (!logs || logs.length === 0) && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground text-sm">
                    No audit logs found.
                  </td>
                </tr>
              )}
              {!isLoading &&
                (logs ?? []).map((log) => (
                  <tr key={log.id} className="hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                      {formatDateTime(log.created_at)}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground hidden md:table-cell">
                      {log.entity_type}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground font-mono hidden lg:table-cell">
                      {log.entity_id
                        ? `${log.entity_id.substring(0, 8)}…`
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground hidden lg:table-cell">
                      {log.ip_address ?? '—'}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </ScrollArea>
      </div>
    </div>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────

export function AdminDashboard({ defaultTab }: { defaultTab?: string }) {
  const { user } = useAuth();
  const { currentOrg, setCurrentOrg } = useWorkspace();
  const qc = useQueryClient();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(defaultTab || 'overview');
  const [loadingOrg, setLoadingOrg] = useState(!currentOrg);

  useEffect(() => {
    if (defaultTab) {
      setActiveTab(defaultTab);
    }
  }, [defaultTab]);

  useEffect(() => {
    if (user?.id && !currentOrg) {
      setLoadingOrg(true);
      useWorkspaceStore
        .getState()
        .fetchOrganizations(user.id)
        .then((orgs) => {
          if (orgs && orgs.length > 0) {
            setCurrentOrg(orgs[0]);
          }
        })
        .finally(() => {
          setLoadingOrg(false);
        });
    } else if (currentOrg) {
      setLoadingOrg(false);
    }
  }, [user?.id, currentOrg, setCurrentOrg]);

  const orgId = currentOrg?.id ?? '';
  const userId = user?.id ?? '';

  const { data: myOrgRole, isLoading: roleLoading } = useQuery({
    queryKey: ['admin-my-org-role', orgId, userId],
    enabled: !!orgId && !!userId,
    queryFn: async () => {
      const { data } = await supabase
        .from('org_members')
        .select('role')
        .eq('org_id', orgId)
        .eq('user_id', userId)
        .maybeSingle();
      return data?.role ?? null;
    },
  });

  if (loadingOrg || (orgId && roleLoading)) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Loading organization admin console...</p>
      </div>
    );
  }

  if (orgId && myOrgRole && !['owner', 'admin'].includes(myOrgRole)) {
    return (
      <AccessDeniedPage message="Organization Owner or Admin permissions are required to view the Admin Console." />
    );
  }

  if (!orgId) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3 text-center">
        <Building2 className="h-10 w-10 text-muted-foreground" />
        <p className="text-sm font-semibold">No organization found</p>
        <p className="text-xs text-muted-foreground max-w-sm">
          You need an organization to use the admin console. Create or join an organization to get started.
        </p>
        <Button size="sm" onClick={() => (window.location.href = '/onboarding')}>
          Go to Organization Setup
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Admin Dashboard</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage members, workspaces, billing, and audit logs for{' '}
          <strong>{currentOrg?.name}</strong>.
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
        <div className="overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
          <TabsList className="h-9 inline-flex w-auto min-w-full sm:min-w-0 justify-start gap-1">
            <TabsTrigger value="overview" className="text-xs shrink-0">Overview</TabsTrigger>
            <TabsTrigger value="members" className="text-xs shrink-0">Members</TabsTrigger>
            <TabsTrigger value="workspaces" className="text-xs shrink-0">Workspaces</TabsTrigger>
            <TabsTrigger value="billing" className="text-xs shrink-0">Billing</TabsTrigger>
            <TabsTrigger value="audit" className="text-xs shrink-0">Audit Log</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview" className="mt-0">
          <OverviewTab
            orgId={orgId}
            onInvite={() => {
              setActiveTab('members');
              setInviteOpen(true);
            }}
            onCreateWorkspace={() => setCreateWorkspaceOpen(true)}
          />
        </TabsContent>

        <TabsContent value="members" className="mt-0">
          <MembersTab
            orgId={orgId}
            currentUserId={userId}
            inviteOpen={inviteOpen}
            onInviteClose={() => setInviteOpen(false)}
          />
        </TabsContent>

        <TabsContent value="workspaces" className="mt-0">
          <WorkspacesTab
            orgId={orgId}
            onCreateWorkspace={() => setCreateWorkspaceOpen(true)}
          />
        </TabsContent>

        <TabsContent value="billing" className="mt-0">
          <BillingTab orgId={orgId} />
        </TabsContent>

        <TabsContent value="audit" className="mt-0">
          <AuditLogTab orgId={orgId} />
        </TabsContent>
      </Tabs>

      <CreateWorkspaceModal
        open={createWorkspaceOpen}
        onClose={() => setCreateWorkspaceOpen(false)}
        orgId={orgId}
        onCreated={() => {
          void qc.invalidateQueries({ queryKey: ['admin-workspaces', orgId] });
          void qc.invalidateQueries({ queryKey: ['admin-stats', orgId] });
        }}
      />
    </div>
  );
}
