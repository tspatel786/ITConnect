import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import {
  Hash,
  MessageSquare,
  Video,
  UserPlus,
  Clock,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useWorkspace } from '@/hooks/use-workspace';
import { useWorkspaceChannels, useWorkspaceDMs } from '@/hooks/use-workspace-data';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

interface RecentMessageItem {
  id: string;
  content: string;
  created_at: string;
  channel_id: string | null;
  conversation_id: string | null;
  group_id: string | null;
  sender: {
    full_name: string | null;
  } | null;
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { workspaceId: paramWsId } = useParams<{ workspaceId: string }>();
  const { currentWorkspace, workspaces } = useWorkspace();
  const workspaceId =
    (paramWsId && paramWsId !== 'default' ? paramWsId : currentWorkspace?.id) ||
    workspaces[0]?.id ||
    '';
  const { profile, user } = useAuth();

  const { data: channels = [] } = useWorkspaceChannels(workspaceId);
  const { data: dms = [] } = useWorkspaceDMs(workspaceId, user?.id);

  const channelIds = channels.map((c) => c.id);
  const dmIds = dms.map((d) => d.id);

  const { data: recentActivity = [], isLoading: activityLoading } = useQuery({
    queryKey: ['dashboard-recent-activity', workspaceId, channelIds.join(','), dmIds.join(',')],
    enabled: !!workspaceId && workspaceId !== 'default' && (channelIds.length > 0 || dmIds.length > 0),
    queryFn: async () => {
      const filters: string[] = [];
      if (channelIds.length) filters.push(`channel_id.in.(${channelIds.join(',')})`);
      if (dmIds.length) filters.push(`conversation_id.in.(${dmIds.join(',')})`);

      const { data, error } = await supabase
        .from('messages')
        .select('id, content, created_at, channel_id, conversation_id, group_id, sender:profiles!messages_sender_id_fkey(full_name)')
        .or(filters.join(','))
        .eq('is_deleted', false)
        .is('parent_id', null)
        .order('created_at', { ascending: false })
        .limit(8);

      if (error) throw error;
      return (data as unknown as RecentMessageItem[]) || [];
    },
  });

  const userName = profile?.full_name || user?.email?.split('@')[0] || 'there';
  const firstChannelId = channels[0]?.id;
  const firstDmId = dms[0]?.id;

  const quickActions = [
    {
      title: 'Browse Channels',
      description: 'Jump into team channels for project updates and threaded discussions',
      icon: Hash,
      color: 'bg-blue-500/10 text-blue-600',
      action: () =>
        navigate(
          firstChannelId
            ? `/w/${workspaceId}/channels/${firstChannelId}`
            : `/w/${workspaceId}`
        ),
    },
    {
      title: 'Direct Messages',
      description: 'Chat 1:1 with teammates with instant presence and file sharing',
      icon: MessageSquare,
      color: 'bg-emerald-500/10 text-emerald-600',
      action: () =>
        navigate(
          firstDmId ? `/w/${workspaceId}/messages/${firstDmId}` : `/w/${workspaceId}`
        ),
    },
    {
      title: 'Start Meeting',
      description: 'Host an HD video or audio conference with screen sharing',
      icon: Video,
      color: 'bg-purple-500/10 text-purple-600',
      action: () => navigate(`/w/${workspaceId}/meetings`),
    },
    {
      title: 'Invite Members',
      description: 'Expand your workspace by sending invites and managing roles',
      icon: UserPlus,
      color: 'bg-amber-500/10 text-amber-600',
      action: () => navigate('/admin'),
    },
  ];

  const channelMap = new Map(channels.map((c) => [c.id, c.name]));

  return (
    <div className="p-6 md:p-8 space-y-8 max-w-7xl mx-auto">
      {/* Welcome Banner */}
      <div className="rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 text-white p-6 md:p-8 shadow-sm relative overflow-hidden">
        <div className="relative z-10 space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-xs font-semibold backdrop-blur-xs">
            <Sparkles className="h-3.5 w-3.5" />
            Workspace Active
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
            Welcome back, {userName}!
          </h1>
          <p className="text-sm md:text-base text-blue-100 font-medium">
            Collaborate in real-time, jump into meetings, and keep your teams aligned effortlessly.
          </p>
        </div>
      </div>

      {/* Quick Actions Grid */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold tracking-tight text-foreground">Quick Actions</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Card
                key={action.title}
                className="hover:border-primary/50 hover:shadow-md transition-all cursor-pointer group"
                onClick={action.action}
              >
                <CardHeader className="p-5 pb-3">
                  <div
                    className={`h-10 w-10 rounded-lg flex items-center justify-center mb-3 ${action.color}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <CardTitle className="text-base font-semibold group-hover:text-primary transition-colors flex items-center justify-between">
                    <span>{action.title}</span>
                    <ArrowRight className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-opacity transform group-hover:translate-x-1" />
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-5 pt-0">
                  <CardDescription className="text-xs leading-relaxed">
                    {action.description}
                  </CardDescription>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Recent Activity Section */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold tracking-tight text-foreground">Recent Activity</h2>
        <Card className="border-border">
          {activityLoading ? (
            <CardContent className="p-4 space-y-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </CardContent>
          ) : recentActivity.length === 0 ? (
            <CardContent className="py-12 flex flex-col items-center justify-center text-center">
              <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground mb-3">
                <Clock className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-semibold text-foreground">No recent activity</h3>
              <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                When channels get messages, calls start, or files are shared, they will appear right here in your activity stream.
              </p>
              {firstChannelId && (
                <div className="mt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/w/${workspaceId}/channels/${firstChannelId}`)}
                  >
                    Jump to #{channels[0]?.name}
                  </Button>
                </div>
              )}
            </CardContent>
          ) : (
            <CardContent className="p-0 divide-y divide-border">
              {recentActivity.map((item) => {
                const target = item.channel_id
                  ? `/w/${workspaceId}/channels/${item.channel_id}`
                  : `/w/${workspaceId}/messages/${item.conversation_id}`;
                const locationLabel = item.channel_id
                  ? `#${channelMap.get(item.channel_id) || 'channel'}`
                  : 'Direct Message';

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(target)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-4 hover:bg-muted/40 transition-colors text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-foreground">
                          {item.sender?.full_name || 'Teammate'}
                        </span>
                        <span className="text-muted-foreground">in {locationLabel}</span>
                      </div>
                      <p className="text-sm text-muted-foreground truncate mt-0.5">
                        {item.content}
                      </p>
                    </div>
                    <span className="text-[11px] text-muted-foreground shrink-0">
                      {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
                    </span>
                  </button>
                );
              })}
            </CardContent>
          )}
        </Card>
      </div>
    </div>
  );
}
