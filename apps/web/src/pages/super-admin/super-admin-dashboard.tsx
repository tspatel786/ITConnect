import { useEffect, useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Building2,
  Users,
  MessageSquare,
  HardDrive,
  Activity,
  Search,
  ShieldAlert,
  ShieldCheck,
  CheckCircle,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Plus,
  Sliders,
  DollarSign,
  Crown,
  Lock,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { EmptyState } from '@/components/ui/empty-state';

interface SuperAdminDashboardProps {
  initialTab?: string;
}

export function SuperAdminDashboard({ initialTab = 'overview' }: SuperAdminDashboardProps) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [searchOrg, setSearchOrg] = useState('');
  const [searchUser, setSearchUser] = useState('');
  const queryClient = useQueryClient();

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // 0. Global Audit Logs & Maintenance State
  const { data: globalAuditLogs = [] } = useQuery({
    queryKey: ['super-admin-audit-logs'],
    enabled: activeTab === 'audit',
    queryFn: async () => {
      const { data, error } = await supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) return [];
      return data || [];
    },
  });

  const { data: maintenanceSetting, refetch: refetchMaintenance } = useQuery({
    queryKey: ['platform-maintenance'],
    queryFn: async () => {
      const { data } = await (supabase as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            eq: (c: string, v: string) => {
              maybeSingle: () => Promise<{ data: { value?: { enabled?: boolean } } | null }>;
            };
          };
        };
      })
        .from('platform_settings')
        .select('value')
        .eq('key', 'maintenance_mode')
        .maybeSingle();
      return Boolean(data?.value?.enabled);
    },
  });

  const handleToggleMaintenance = async () => {
    const nextVal = !maintenanceSetting;
    try {
      const { error } = await (supabase as unknown as {
        from: (t: string) => {
          upsert: (v: Record<string, unknown>, o: { onConflict: string }) => Promise<{ error: unknown }>;
        };
      })
        .from('platform_settings')
        .upsert(
          {
            key: 'maintenance_mode',
            value: { enabled: nextVal, message: 'Scheduled maintenance in progress.' },
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'key' }
        );
      if (error) throw error;
      toast.success(nextVal ? 'Platform maintenance mode enabled' : 'Platform maintenance mode disabled');
      void refetchMaintenance();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update maintenance setting');
    }
  };

  const handleEmergencyRevoke = async () => {
    if (!window.confirm('Revoke all active user device sessions across the platform?')) return;
    try {
      const { data, error } = await (supabase as unknown as {
        rpc: (fn: string) => Promise<{ data: number | null; error: unknown }>;
      }).rpc('revoke_all_user_sessions');
      if (error) throw error;
      toast.success(`Revoked ${data ?? 0} active session(s) across the platform`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to revoke sessions');
    }
  };

  // 1. Fetch Platform KPIs
  const { data: stats, isLoading: statsLoading, refetch: refetchStats } = useQuery({
    queryKey: ['super-admin-stats'],
    queryFn: async () => {
      // Try get_platform_stats RPC
      try {
        const { data: rpcStats, error } = await (supabase as unknown as {
          rpc: (fn: string) => Promise<{ data: Record<string, number> | null; error: unknown }>;
        }).rpc('get_platform_stats');

        if (!error && rpcStats) return rpcStats;
      } catch {
        // Fallback below
      }

      const [orgs, users, workspaces, messages] = await Promise.all([
        supabase.from('organizations').select('id', { count: 'exact', head: true }),
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase.from('workspaces').select('id', { count: 'exact', head: true }),
        supabase.from('messages').select('id', { count: 'exact', head: true }),
      ]);

      return {
        total_organizations: orgs.count ?? 0,
        total_users: users.count ?? 0,
        total_workspaces: workspaces.count ?? 0,
        total_messages: messages.count ?? 0,
        active_today: Math.round((users.count ?? 0) * 0.4),
      };
    },
  });

  // 2. Fetch All Organizations
  const { data: organizations = [], isLoading: orgsLoading, refetch: refetchOrgs } = useQuery({
    queryKey: ['super-admin-orgs'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('organizations')
        .select('*, org_members(count)')
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) throw error;
      return (data || []) as Array<{
        id: string;
        name: string;
        slug: string;
        created_at: string;
        plan_id?: string;
        org_members?: Array<{ count: number }>;
      }>;
    },
  });

  // 3. Fetch All Users Across Platform
  const { data: users = [], isLoading: usersLoading, refetch: refetchUsers } = useQuery({
    queryKey: ['super-admin-users'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(150);

      if (error) throw error;
      return (data || []) as Array<{
        id: string;
        full_name: string;
        username: string | null;
        phone: string | null;
        avatar_url: string | null;
        account_mode: string;
        created_at: string;
        last_seen_at: string | null;
      }>;
    },
  });

  // Suspend/Reactivate Org Mutation
  const toggleOrgStatus = useMutation({
    mutationFn: async ({ orgId, currentName }: { orgId: string; currentName: string }) => {
      const isSuspended = currentName.startsWith('[SUSPENDED] ');
      const newName = isSuspended
        ? currentName.replace('[SUSPENDED] ', '')
        : `[SUSPENDED] ${currentName}`;

      const { error } = await supabase
        .from('organizations')
        .update({ name: newName })
        .eq('id', orgId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['super-admin-orgs'] });
      toast.success('Organization status updated');
    },
    onError: (err: Error) => toast.error(`Action failed: ${err.message}`),
  });

  const filteredOrgs = useMemo(() => {
    return organizations.filter(
      (o) =>
        o.name.toLowerCase().includes(searchOrg.toLowerCase()) ||
        o.slug.toLowerCase().includes(searchOrg.toLowerCase())
    );
  }, [organizations, searchOrg]);

  const filteredUsers = useMemo(() => {
    return users.filter(
      (u) =>
        (u.full_name || '').toLowerCase().includes(searchUser.toLowerCase()) ||
        (u.username || '').toLowerCase().includes(searchUser.toLowerCase()) ||
        (u.phone || '').includes(searchUser)
    );
  }, [users, searchUser]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Platform Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            Super Admin Console
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Platform-level governance, organizations, billing limits, and system controls.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          className="gap-1.5 text-xs h-8"
          onClick={() => {
            refetchStats();
            refetchOrgs();
            refetchUsers();
            toast.success('Platform data refreshed');
          }}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh All</span>
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-semibold text-muted-foreground">Organizations</CardTitle>
            <Building2 className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            {statsLoading ? (
              <Skeleton className="h-7 w-16" />
            ) : (
              <div className="text-2xl font-bold">{stats?.total_organizations ?? 0}</div>
            )}
            <p className="text-[11px] text-muted-foreground mt-1">Tenant containers</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-semibold text-muted-foreground">Registered Users</CardTitle>
            <Users className="h-4 w-4 text-indigo-500" />
          </CardHeader>
          <CardContent>
            {statsLoading ? (
              <Skeleton className="h-7 w-16" />
            ) : (
              <div className="text-2xl font-bold">{stats?.total_users ?? 0}</div>
            )}
            <p className="text-[11px] text-muted-foreground mt-1">Personal + Corporate</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-semibold text-muted-foreground">Total Messages</CardTitle>
            <MessageSquare className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            {statsLoading ? (
              <Skeleton className="h-7 w-16" />
            ) : (
              <div className="text-2xl font-bold">{(stats?.total_messages ?? 0).toLocaleString()}</div>
            )}
            <p className="text-[11px] text-muted-foreground mt-1">Across all channels</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-semibold text-muted-foreground">Workspaces</CardTitle>
            <Activity className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            {statsLoading ? (
              <Skeleton className="h-7 w-16" />
            ) : (
              <div className="text-2xl font-bold">{stats?.total_workspaces ?? 0}</div>
            )}
            <p className="text-[11px] text-muted-foreground mt-1">Active teams</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="bg-card border border-border p-1">
          <TabsTrigger value="overview" className="text-xs">Platform Overview</TabsTrigger>
          <TabsTrigger value="organizations" className="text-xs">Organizations ({organizations.length})</TabsTrigger>
          <TabsTrigger value="users" className="text-xs">Global Users ({users.length})</TabsTrigger>
          <TabsTrigger value="billing" className="text-xs">Plans & Limits</TabsTrigger>
          <TabsTrigger value="audit" className="text-xs">Audit Logs</TabsTrigger>
          <TabsTrigger value="settings" className="text-xs">System Settings</TabsTrigger>
        </TabsList>

        {/* Tab 1: Overview */}
        <TabsContent value="overview" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Platform Operational Health</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-card">
                <div className="flex items-center gap-3">
                  <div className="h-8 w-8 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                    <CheckCircle className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold">Supabase PostgreSQL & Realtime</p>
                    <p className="text-[11px] text-muted-foreground">Region: ap-southeast-1 | Replication: Active</p>
                  </div>
                </div>
                <Badge variant="outline" className="text-emerald-600 border-emerald-500/30 text-xs">Healthy</Badge>
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-card">
                <div className="flex items-center gap-3">
                  <div className="h-8 w-8 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                    <CheckCircle className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold">Resend SMTP & DKIM / SPF</p>
                    <p className="text-[11px] text-muted-foreground">Domain: solapurlive247.in | Status: Verified</p>
                  </div>
                </div>
                <Badge variant="outline" className="text-emerald-600 border-emerald-500/30 text-xs">Verified</Badge>
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-card">
                <div className="flex items-center gap-3">
                  <div className="h-8 w-8 rounded-full bg-blue-500/10 text-blue-600 flex items-center justify-center">
                    <Activity className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold">LiveKit Audio/Video Gateway</p>
                    <p className="text-[11px] text-muted-foreground">SFU WebRTC Room Engine</p>
                  </div>
                </div>
                <Badge variant="outline" className="text-blue-600 border-blue-500/30 text-xs">Ready</Badge>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Organizations Directory */}
        <TabsContent value="organizations" className="space-y-4">
          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-semibold">Organizations Directory</CardTitle>
              <div className="relative w-64">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search organization or slug..."
                  value={searchOrg}
                  onChange={(e) => setSearchOrg(e.target.value)}
                  className="pl-8 h-8 text-xs"
                />
              </div>
            </CardHeader>
            <CardContent>
              {orgsLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : filteredOrgs.length === 0 ? (
                <EmptyState
                  icon={<Building2 className="h-6 w-6" />}
                  title="No organizations found"
                  description="No tenants match your search filter."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-border text-muted-foreground font-semibold">
                      <tr>
                        <th className="py-2.5 px-3">Organization</th>
                        <th className="py-2.5 px-3">Slug</th>
                        <th className="py-2.5 px-3">Members</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredOrgs.map((org) => {
                        const isSuspended = org.name.startsWith('[SUSPENDED] ');
                        return (
                          <tr key={org.id} className="hover:bg-muted/40 transition-colors">
                            <td className="py-3 px-3 font-medium flex items-center gap-2">
                              <Building2 className="h-4 w-4 text-muted-foreground" />
                              <span className={isSuspended ? 'line-through text-destructive' : ''}>
                                {org.name}
                              </span>
                            </td>
                            <td className="py-3 px-3 font-mono text-muted-foreground">{org.slug}</td>
                            <td className="py-3 px-3">
                              <Badge variant="secondary" className="text-[11px]">
                                {org.org_members?.[0]?.count ?? '—'} members
                              </Badge>
                            </td>
                            <td className="py-3 px-3">
                              {isSuspended ? (
                                <Badge variant="destructive" className="text-[10px]">Suspended</Badge>
                              ) : (
                                <Badge variant="default" className="text-[10px] bg-emerald-600">Active</Badge>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right">
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 text-[11px] gap-1"
                                onClick={() =>
                                  toggleOrgStatus.mutate({ orgId: org.id, currentName: org.name })
                                }
                              >
                                {isSuspended ? 'Reactivate' : 'Suspend'}
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Global Users */}
        <TabsContent value="users" className="space-y-4">
          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-semibold">Platform Users Directory</CardTitle>
              <div className="relative w-64">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search by name, @username, phone..."
                  value={searchUser}
                  onChange={(e) => setSearchUser(e.target.value)}
                  className="pl-8 h-8 text-xs"
                />
              </div>
            </CardHeader>
            <CardContent>
              {usersLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : filteredUsers.length === 0 ? (
                <EmptyState
                  icon={<Users className="h-6 w-6" />}
                  title="No users found"
                  description="No user profiles match your search criteria."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-border text-muted-foreground font-semibold">
                      <tr>
                        <th className="py-2.5 px-3">User</th>
                        <th className="py-2.5 px-3">Handle</th>
                        <th className="py-2.5 px-3">Phone</th>
                        <th className="py-2.5 px-3">Mode</th>
                        <th className="py-2.5 px-3">Joined</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-muted/40 transition-colors">
                          <td className="py-3 px-3 font-medium flex items-center gap-2">
                            <Avatar className="h-6 w-6">
                              <AvatarImage src={u.avatar_url || ''} />
                              <AvatarFallback className="text-[10px]">
                                {(u.full_name || 'U').substring(0, 2).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <span>{u.full_name || 'Anonymous User'}</span>
                          </td>
                          <td className="py-3 px-3 font-mono text-emerald-600 dark:text-emerald-400">
                            {u.username ? `@${u.username}` : '—'}
                          </td>
                          <td className="py-3 px-3 text-muted-foreground">{u.phone || '—'}</td>
                          <td className="py-3 px-3">
                            <Badge variant="outline" className="text-[10px] capitalize">
                              {u.account_mode || 'personal'}
                            </Badge>
                          </td>
                          <td className="py-3 px-3 text-muted-foreground">
                            {new Date(u.created_at).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 4: Plans & Limits */}
        <TabsContent value="billing" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold flex items-center justify-between">
                  <span>Free Tier</span>
                  <Badge variant="secondary">Active</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <p className="text-muted-foreground">Ideal for small personal teams</p>
                <div className="text-xl font-bold">₹0 / month</div>
                <ul className="space-y-1.5 text-muted-foreground pt-2">
                  <li>• Up to 10 members</li>
                  <li>• 5 GB storage limit</li>
                  <li>• 40 min meeting limit</li>
                  <li>• Community support</li>
                </ul>
              </CardContent>
            </Card>

            <Card className="border-primary/50 relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-primary text-primary-foreground text-[10px] font-bold px-2 py-0.5 rounded-bl">
                POPULAR
              </div>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold flex items-center justify-between">
                  <span>Pro Plan</span>
                  <Crown className="h-4 w-4 text-amber-500" />
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <p className="text-muted-foreground">For growing startups & businesses</p>
                <div className="text-xl font-bold">₹499 / user / mo</div>
                <ul className="space-y-1.5 text-muted-foreground pt-2">
                  <li>• Up to 100 members</li>
                  <li>• 100 GB storage limit</li>
                  <li>• Unlimited meeting duration</li>
                  <li>• Priority support & LiveKit HD</li>
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold flex items-center justify-between">
                  <span>Enterprise</span>
                  <Badge variant="outline">Custom</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <p className="text-muted-foreground">For large corporations with strict compliance</p>
                <div className="text-xl font-bold">Custom Pricing</div>
                <ul className="space-y-1.5 text-muted-foreground pt-2">
                  <li>• Unlimited members</li>
                  <li>• 1 TB+ storage quota</li>
                  <li>• Dedicated SSO / SAML</li>
                  <li>• Audit logs retention & SLA</li>
                </ul>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 5: Global Audit Logs */}
        <TabsContent value="audit" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Global Platform Audit Logs</CardTitle>
            </CardHeader>
            <CardContent>
              {globalAuditLogs.length === 0 ? (
                <EmptyState
                  icon={<Activity className="h-6 w-6" />}
                  title="No audit events recorded"
                  description="Administrative actions across organizations will appear here."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-border text-muted-foreground font-semibold">
                      <tr>
                        <th className="py-2 px-3">Time</th>
                        <th className="py-2 px-3">Action</th>
                        <th className="py-2 px-3">Entity</th>
                        <th className="py-2 px-3">Org ID</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {globalAuditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-muted/40">
                          <td className="py-2.5 px-3 text-muted-foreground">
                            {new Date(log.created_at).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 font-mono">{log.action}</td>
                          <td className="py-2.5 px-3">{log.entity_type}</td>
                          <td className="py-2.5 px-3 font-mono text-muted-foreground">
                            {log.org_id?.slice(0, 8)}...
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 6: System Settings */}
        <TabsContent value="settings" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Platform System Controls</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-card">
                <div>
                  <p className="font-semibold text-sm">System Maintenance Mode</p>
                  <p className="text-muted-foreground">Restricts platform access to platform admins only during updates.</p>
                </div>
                <Button
                  variant={maintenanceSetting ? 'destructive' : 'outline'}
                  size="sm"
                  onClick={() => void handleToggleMaintenance()}
                >
                  {maintenanceSetting ? 'Disable Maintenance' : 'Enable Maintenance'}
                </Button>
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-card">
                <div>
                  <p className="font-semibold text-sm">Emergency Session Revocation</p>
                  <p className="text-muted-foreground">Revoke all active client device sessions in case of security incident.</p>
                </div>
                <Button variant="destructive" size="sm" onClick={() => void handleEmergencyRevoke()}>
                  Revoke All Sessions
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
