import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  Video,
  Phone,
  Plus,
  Calendar,
  Clock,
  Radio,
  Play,
  Users,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { useWorkspace } from '@/hooks/use-workspace';
import { meetingService, type MeetingRoomJoinInfo } from '@/services/meeting.service';
import type { Meeting } from '@/types';
import { MeetingRoomModal } from './meeting-room-modal';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export function MeetingsPage() {
  const { workspaceId: paramWsId } = useParams<{ workspaceId: string }>();
  const { currentWorkspace, workspaces } = useWorkspace();
  const workspaceId =
    (paramWsId && paramWsId !== 'default' ? paramWsId : currentWorkspace?.id) ||
    workspaces[0]?.id ||
    '';
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<Meeting['type']>('video');
  const [scheduledAt, setScheduledAt] = useState('');

  const [activeMeeting, setActiveMeeting] = useState<Meeting | null>(null);
  const [joinInfo, setJoinInfo] = useState<MeetingRoomJoinInfo | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const { data: meetings = [], isLoading } = useQuery({
    queryKey: ['workspace-meetings', workspaceId],
    enabled: !!workspaceId && workspaceId !== 'default',
    queryFn: () => meetingService.getWorkspaceMeetings(workspaceId),
  });

  const handleJoin = async (meeting: Meeting) => {
    if (!user) return;
    setJoiningId(meeting.id);
    try {
      const info = await meetingService.joinMeetingRoom(meeting.id, user.id);
      setJoinInfo(info);
      setActiveMeeting(meeting);
      void queryClient.invalidateQueries({ queryKey: ['workspace-meetings', workspaceId] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not join meeting');
    } finally {
      setJoiningId(null);
    }
  };

  // Auto-join from ?join=<meetingId>
  useEffect(() => {
    const joinId = searchParams.get('join');
    if (!joinId || !meetings.length || activeMeeting) return;
    const found = meetings.find((m) => m.id === joinId);
    if (found) {
      void handleJoin(found);
      searchParams.delete('join');
      setSearchParams(searchParams, { replace: true });
    }
  }, [meetings, searchParams, activeMeeting]);

  const startInstantMutation = useMutation({
    mutationFn: async () => {
      if (!workspaceId || !user) throw new Error('Missing workspace');
      const meeting = await meetingService.createMeeting({
        workspaceId,
        hostId: user.id,
        title: 'Instant Team Huddle',
        type: 'video',
        instant: true,
      });
      const info = await meetingService.joinMeetingRoom(meeting.id, user.id);
      return { meeting, info };
    },
    onSuccess: ({ meeting, info }) => {
      void queryClient.invalidateQueries({ queryKey: ['workspace-meetings', workspaceId] });
      setJoinInfo(info);
      setActiveMeeting(meeting);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to start meeting'),
  });

  const scheduleMutation = useMutation({
    mutationFn: async () => {
      if (!workspaceId || !user) throw new Error('Missing workspace');
      return meetingService.createMeeting({
        workspaceId,
        hostId: user.id,
        title: title.trim(),
        description: description.trim() || undefined,
        type,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
        instant: !scheduledAt,
      });
    },
    onSuccess: (meeting) => {
      void queryClient.invalidateQueries({ queryKey: ['workspace-meetings', workspaceId] });
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      setScheduledAt('');
      toast.success(scheduledAt ? 'Meeting scheduled' : 'Meeting created');
      if (!scheduledAt) {
        void handleJoin(meeting);
      }
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to create meeting'),
  });

  const activeList = meetings.filter((m) => m.status === 'active');
  const scheduledList = meetings.filter((m) => m.status === 'scheduled');
  const pastList = meetings.filter((m) => m.status === 'ended' || m.status === 'cancelled');

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Meetings & Calls</h1>
          <p className="text-sm text-muted-foreground mt-1">
            HD audio, video conferencing, and screen sharing powered by LiveKit.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setCreateOpen(true)}
            className="gap-2"
          >
            <Calendar className="h-4 w-4" />
            Schedule
          </Button>
          <Button
            onClick={() => startInstantMutation.mutate()}
            disabled={startInstantMutation.isPending}
            className="gap-2"
          >
            {startInstantMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Video className="h-4 w-4" />
            )}
            Instant Meeting
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : meetings.length === 0 ? (
        <Card>
          <CardContent className="py-16 flex flex-col items-center text-center">
            <div className="h-14 w-14 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-4">
              <Video className="h-7 w-7" />
            </div>
            <h3 className="font-semibold text-lg">No meetings yet</h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-sm">
              Start an instant huddle with your team or schedule a meeting for later.
            </p>
            <div className="flex gap-2 mt-5">
              <Button onClick={() => startInstantMutation.mutate()} className="gap-2">
                <Video className="h-4 w-4" />
                Start Instant Meeting
              </Button>
              <Button variant="outline" onClick={() => setCreateOpen(true)} className="gap-2">
                <Plus className="h-4 w-4" />
                Schedule Meeting
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {activeList.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <Radio className="h-3.5 w-3.5 text-emerald-500 animate-pulse" />
                Live Now ({activeList.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeList.map((m) => (
                  <Card key={m.id} className="border-emerald-500/40 bg-emerald-500/5">
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <CardTitle className="text-base">{m.title}</CardTitle>
                          <CardDescription className="text-xs mt-0.5">
                            Hosted by {m.host?.full_name || 'Team member'}
                          </CardDescription>
                        </div>
                        <Badge className="bg-emerald-500 text-white">Live</Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="flex items-center justify-between pt-2">
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        {m.type === 'audio' ? <Phone className="h-3.5 w-3.5" /> : <Video className="h-3.5 w-3.5" />}
                        <span className="capitalize">{m.type.replace('_', ' ')}</span>
                      </span>
                      <Button
                        size="sm"
                        onClick={() => void handleJoin(m)}
                        disabled={joiningId === m.id}
                        className="gap-1.5"
                      >
                        {joiningId === m.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                        Join Now
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          )}

          {scheduledList.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                Upcoming ({scheduledList.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {scheduledList.map((m) => (
                  <Card key={m.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <CardTitle className="text-base">{m.title}</CardTitle>
                          {m.description && (
                            <CardDescription className="text-xs mt-0.5">{m.description}</CardDescription>
                          )}
                        </div>
                        <Badge variant="secondary">Scheduled</Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="flex items-center justify-between pt-2">
                      <div className="text-xs text-muted-foreground flex items-center gap-2">
                        <Clock className="h-3.5 w-3.5" />
                        <span>
                          {m.scheduled_at
                            ? format(new Date(m.scheduled_at), 'MMM d, h:mm a')
                            : 'Ready anytime'}
                        </span>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => void handleJoin(m)} className="gap-1.5">
                        <Users className="h-3.5 w-3.5" />
                        Start & Join
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          )}

          {pastList.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                Past Meetings ({pastList.length})
              </h2>
              <div className="divide-y divide-border rounded-lg border border-border bg-card">
                {pastList.map((m) => (
                  <div key={m.id} className="px-4 py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{m.title}</p>
                      <p className="text-xs text-muted-foreground">
                        Hosted by {m.host?.full_name || 'Member'} ·{' '}
                        {format(new Date(m.created_at), 'MMM d, yyyy h:mm a')}
                      </p>
                    </div>
                    <Badge variant="outline" className="capitalize text-xs">
                      {m.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Schedule / Create Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New Meeting</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="mtg-title">Meeting title</Label>
              <Input
                id="mtg-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Sprint Planning, Weekly Sync"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mtg-type">Type</Label>
              <Select value={type} onValueChange={(v) => setType(v as Meeting['type'])}>
                <SelectTrigger id="mtg-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="video">Video Call</SelectItem>
                  <SelectItem value="audio">Audio Huddle</SelectItem>
                  <SelectItem value="screen_share">Screen Share</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mtg-time">Schedule for (optional — leave blank to start now)</Label>
              <Input
                id="mtg-time"
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mtg-desc">Agenda / Description</Label>
              <Textarea
                id="mtg-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional notes..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={title.trim().length < 2 || scheduleMutation.isPending}
              onClick={() => scheduleMutation.mutate()}
            >
              {scheduleMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {scheduledAt ? 'Schedule' : 'Start Meeting'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MeetingRoomModal
        meeting={activeMeeting}
        joinInfo={joinInfo}
        onClose={() => {
          setActiveMeeting(null);
          setJoinInfo(null);
        }}
      />
    </div>
  );
}
