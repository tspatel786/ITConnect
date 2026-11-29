import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  PhoneOff,
  Users,
  Copy,
  Radio,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/use-auth';
import { meetingService, type MeetingRoomJoinInfo } from '@/services/meeting.service';
import type { Meeting } from '@/types';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

interface MeetingRoomModalProps {
  meeting: Meeting | null;
  joinInfo: MeetingRoomJoinInfo | null;
  onClose: () => void;
}

export function MeetingRoomModal({ meeting, joinInfo, onClose }: MeetingRoomModalProps) {
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();

  const [muted, setMuted] = useState(false);
  const [videoOff, setVideoOff] = useState(meeting?.type === 'audio');
  const [screenSharing, setScreenSharing] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  const { data: participants = [] } = useQuery({
    queryKey: ['meeting-participants', meeting?.id],
    enabled: !!meeting?.id,
    queryFn: () => meetingService.getParticipants(meeting!.id),
    refetchInterval: 5000,
  });

  // Realtime participant updates
  useEffect(() => {
    if (!meeting?.id) return;
    const ch = supabase
      .channel(`meeting-parts-${meeting.id}-${crypto.randomUUID().slice(0, 8)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'meeting_participants',
          filter: `meeting_id=eq.${meeting.id}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['meeting-participants', meeting.id] });
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [meeting?.id, queryClient]);

  // Call duration timer
  useEffect(() => {
    if (!meeting) return;
    setElapsed(0);
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [meeting]);

  // Local media preview (best-effort)
  useEffect(() => {
    if (!meeting) return;
    let active = true;
    const initMedia = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: meeting.type !== 'audio',
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      } catch {
        // User may deny or have no camera/mic
      }
    };
    void initMedia();

    return () => {
      active = false;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    };
  }, [meeting]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    if (meeting && user) {
      void meetingService.updateParticipantMedia(meeting.id, user.id, { is_muted: next });
    }
  };

  const toggleVideo = () => {
    const next = !videoOff;
    setVideoOff(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
    if (meeting && user) {
      void meetingService.updateParticipantMedia(meeting.id, user.id, { is_video_off: next });
    }
  };

  const toggleScreenShare = async () => {
    if (screenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setScreenSharing(false);
      if (localVideoRef.current && localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenStreamRef.current = stream;
      setScreenSharing(true);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        setScreenSharing(false);
        if (localVideoRef.current && localStreamRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
      });
    } catch {
      toast.info('Screen share cancelled');
    }
  };

  const handleLeave = async () => {
    if (meeting && user) {
      await meetingService.leaveMeeting(meeting.id, user.id);
    }
    onClose();
  };

  const handleEndForAll = async () => {
    if (!meeting) return;
    await meetingService.endMeeting(meeting.id);
    toast.success('Meeting ended');
    void queryClient.invalidateQueries({ queryKey: ['workspace-meetings'] });
    onClose();
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (!meeting) return null;
  const isHost = meeting.host_id === user?.id;
  const activeParticipants = participants.filter((p) => !p.left_at);

  return (
    <Dialog open={!!meeting} onOpenChange={(open) => !open && void handleLeave()}>
      <DialogContent className="max-w-3xl p-0 overflow-hidden bg-slate-950 text-white border-slate-800">
        <DialogHeader className="px-5 py-3.5 border-b border-slate-800 flex flex-row items-center justify-between space-y-0">
          <div className="flex items-center gap-3 min-w-0">
            <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30 gap-1">
              <Radio className="h-3 w-3 animate-pulse" />
              Live
            </Badge>
            <DialogTitle className="text-base font-semibold text-white truncate">
              {meeting.title}
            </DialogTitle>
            <span className="text-xs font-mono text-slate-400">{formatDuration(elapsed)}</span>
          </div>
          <div className="flex items-center gap-2 pr-6">
            <Button
              variant="ghost"
              size="sm"
              className="text-xs text-slate-300 hover:text-white hover:bg-slate-800 gap-1.5"
              onClick={() => {
                void navigator.clipboard.writeText(
                  `${window.location.origin}/w/${meeting.workspace_id}/meetings?join=${meeting.id}`
                );
                toast.success('Meeting link copied');
              }}
            >
              <Copy className="h-3.5 w-3.5" />
              Copy link
            </Button>
          </div>
        </DialogHeader>

        {/* Video stage */}
        <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4 min-h-[340px]">
          <div className="md:col-span-2 relative rounded-xl bg-slate-900 border border-slate-800 overflow-hidden flex items-center justify-center min-h-[260px]">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={cn(
                'w-full h-full object-cover',
                videoOff && !screenSharing && 'hidden'
              )}
            />
            {(videoOff || !localStreamRef.current) && !screenSharing && (
              <div className="flex flex-col items-center gap-3 text-center p-6">
                <Avatar className="h-20 w-20 border-2 border-slate-700">
                  <AvatarImage src={profile?.avatar_url || ''} />
                  <AvatarFallback className="bg-primary text-primary-foreground text-xl">
                    {(profile?.full_name || user?.email || 'U').substring(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-medium text-sm">{profile?.full_name || 'You'}</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {joinInfo?.token
                      ? `Connected to LiveKit room ${joinInfo.room_id}`
                      : `Room: ${joinInfo?.room_id || meeting.id}`}
                  </p>
                </div>
              </div>
            )}
            <div className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-md bg-black/60 px-2.5 py-1 text-xs">
              <span>{profile?.full_name || 'You'}</span>
              {muted && <MicOff className="h-3 w-3 text-rose-400" />}
            </div>
          </div>

          {/* Participants sidebar */}
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3 flex flex-col">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-300 pb-2.5 border-b border-slate-800">
              <Users className="h-3.5 w-3.5" />
              Participants ({activeParticipants.length || 1})
            </div>
            <div className="flex-1 overflow-y-auto space-y-2 py-2.5">
              {activeParticipants.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar className="h-6 w-6">
                      <AvatarImage src={p.profile?.avatar_url || ''} />
                      <AvatarFallback className="text-[10px] bg-slate-700 text-white">
                        {(p.profile?.full_name || 'U').substring(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate text-slate-200">
                      {p.profile?.full_name || 'Participant'}
                      {p.user_id === user?.id && ' (you)'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {p.is_muted && <MicOff className="h-3 w-3 text-rose-400" />}
                    {p.role === 'host' && (
                      <Badge variant="secondary" className="text-[9px] px-1 py-0 bg-slate-800 text-slate-300">
                        Host
                      </Badge>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom controls */}
        <div className="px-5 py-4 bg-slate-900/90 border-t border-slate-800 flex items-center justify-center gap-3">
          <Button
            variant={muted ? 'destructive' : 'secondary'}
            size="icon"
            className="h-11 w-11 rounded-full"
            onClick={toggleMute}
            title={muted ? 'Unmute' : 'Mute'}
          >
            {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </Button>
          <Button
            variant={videoOff ? 'destructive' : 'secondary'}
            size="icon"
            className="h-11 w-11 rounded-full"
            onClick={toggleVideo}
            title={videoOff ? 'Turn camera on' : 'Turn camera off'}
          >
            {videoOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
          </Button>
          <Button
            variant={screenSharing ? 'default' : 'secondary'}
            size="icon"
            className="h-11 w-11 rounded-full"
            onClick={() => void toggleScreenShare()}
            title="Share screen"
          >
            <MonitorUp className="h-5 w-5" />
          </Button>
          <Button
            variant="destructive"
            className="h-11 px-5 rounded-full gap-2 ml-2"
            onClick={() => void handleLeave()}
          >
            <PhoneOff className="h-4 w-4" />
            Leave
          </Button>
          {isHost && (
            <Button
              variant="outline"
              size="sm"
              className="border-rose-500/40 text-rose-400 hover:bg-rose-500/10"
              onClick={() => void handleEndForAll()}
            >
              End for all
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
