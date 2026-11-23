import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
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
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export function DashboardPage() {
  const navigate = useNavigate();
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const { profile, user } = useAuth();

  const userName = profile?.full_name || user?.email?.split('@')[0] || 'there';

  const quickActions = [
    {
      title: 'New Channel',
      description: 'Create a dedicated space for your team or project conversations',
      icon: Hash,
      color: 'bg-blue-500/10 text-blue-600',
      action: () => navigate(`/w/${workspaceId || 'default'}/channels/general`),
    },
    {
      title: 'Send Message',
      description: 'Directly chat with teammates with instant presence and read receipts',
      icon: MessageSquare,
      color: 'bg-emerald-500/10 text-emerald-600',
      action: () => navigate(`/w/${workspaceId || 'default'}/messages/dm-1`),
    },
    {
      title: 'Start Meeting',
      description: 'Host an HD video or audio conference with screen sharing',
      icon: Video,
      color: 'bg-purple-500/10 text-purple-600',
      action: () => navigate(`/w/${workspaceId || 'default'}`),
    },
    {
      title: 'Invite Members',
      description: 'Expand your workspace by sending email invites to teammates',
      icon: UserPlus,
      color: 'bg-amber-500/10 text-amber-600',
      action: () => navigate(`/w/${workspaceId || 'default'}`),
    },
  ];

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
          <CardContent className="py-12 flex flex-col items-center justify-center text-center">
            <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground mb-3">
              <Clock className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-semibold text-foreground">No recent activity</h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm">
              When channels get messages, calls start, or files are shared, they will appear right here in your activity stream.
            </p>
            <div className="mt-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/w/${workspaceId || 'default'}/channels/general`)}
              >
                Jump to #general channel
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
