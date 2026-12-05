import { useCallback, useEffect, useRef, useState } from 'react';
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

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

interface RemotePeerState {
  peerId: string;
  name: string;
  avatarUrl?: string | null;
  stream: MediaStream | null;
  muted?: boolean;
  videoOff?: boolean;
}

function RemoteVideoTile({ peer }: { peer: RemotePeerState }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const trackCount = peer.stream?.getTracks().length ?? 0;

  useEffect(() => {
    if (!peer.stream) return;
    if (videoRef.current) {
      videoRef.current.srcObject = peer.stream;
      void videoRef.current.play().catch(() => {});
    }
    if (audioRef.current) {
      audioRef.current.srcObject = peer.stream;
      void audioRef.current.play().catch(() => {});
    }
  }, [peer.stream, trackCount]);

  const hasVideo = Boolean(
    peer.stream?.getVideoTracks().some((t) => t.enabled && t.readyState === 'live')
  );

  return (
    <div className="relative rounded-xl bg-slate-900 border border-slate-800 overflow-hidden flex items-center justify-center min-h-[180px]">
      <audio ref={audioRef} autoPlay playsInline />
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        className={cn('w-full h-full object-cover', (!hasVideo || peer.videoOff) && 'hidden')}
      />
      {(!hasVideo || peer.videoOff) && (
        <div className="flex flex-col items-center gap-2 p-4 text-center">
          <Avatar className="h-14 w-14 border border-slate-700">
            <AvatarImage src={peer.avatarUrl || ''} />
            <AvatarFallback className="bg-slate-700 text-white">
              {peer.name.substring(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span className="text-xs font-medium text-slate-200">{peer.name}</span>
        </div>
      )}
      <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5 rounded-md bg-black/65 px-2 py-0.5 text-[11px] text-white">
        <span>{peer.name}</span>
        {peer.muted && <MicOff className="h-3 w-3 text-rose-400" />}
      </div>
    </div>
  );
}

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
  const [remotePeers, setRemotePeers] = useState<Record<string, RemotePeerState>>({});

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const rtcChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const { data: participants = [] } = useQuery({
    queryKey: ['meeting-participants', meeting?.id],
    enabled: !!meeting?.id,
    queryFn: () => meetingService.getParticipants(meeting!.id),
    refetchInterval: 5000,
  });

  // Realtime participant DB updates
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
    setMuted(false);
    setVideoOff(meeting.type === 'audio');
    setScreenSharing(false);
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [meeting]);

  const sendRtcSignal = useCallback((event: string, payload: Record<string, unknown>) => {
    if (!rtcChannelRef.current) return;
    void rtcChannelRef.current.send({
      type: 'broadcast',
      event: 'meeting_signal',
      payload: { type: event, ...payload },
    });
  }, []);

  // Multi-peer WebRTC Mesh + Local Media
  useEffect(() => {
    if (!meeting?.id || !user?.id) return;
    let active = true;
    const myId = user.id;
    const myName = profile?.full_name || user.email?.split('@')[0] || 'Participant';

    const cleanupPeer = (peerId: string) => {
      const pc = peersRef.current.get(peerId);
      if (pc) {
        pc.close();
        peersRef.current.delete(peerId);
      }
      pendingIceRef.current.delete(peerId);
      setRemotePeers((prev) => {
        if (!prev[peerId]) return prev;
        const copy = { ...prev };
        delete copy[peerId];
        return copy;
      });
    };

    const createPeerConnection = (
      peerId: string,
      peerName: string,
      peerAvatar?: string | null
    ): RTCPeerConnection => {
      const existing = peersRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      peersRef.current.set(peerId, pc);

      const streamToPublish = screenStreamRef.current || localStreamRef.current;
      if (streamToPublish) {
        streamToPublish.getTracks().forEach((track) => {
          pc.addTrack(track, streamToPublish);
        });
      } else {
        pc.addTransceiver('audio', { direction: 'recvonly' });
        if (meeting.type !== 'audio') {
          pc.addTransceiver('video', { direction: 'recvonly' });
        }
      }

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendRtcSignal('ice', {
            from: myId,
            to: peerId,
            candidate: e.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (e) => {
        const remoteStream = e.streams[0] || new MediaStream([e.track]);
        setRemotePeers((prev) => ({
          ...prev,
          [peerId]: {
            peerId,
            name: prev[peerId]?.name || peerName,
            avatarUrl: prev[peerId]?.avatarUrl ?? peerAvatar,
            muted: prev[peerId]?.muted ?? false,
            videoOff: prev[peerId]?.videoOff ?? false,
            stream: remoteStream,
          },
        }));
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed') {
          pc.restartIce();
        } else if (pc.connectionState === 'closed') {
          cleanupPeer(peerId);
        }
      };

      return pc;
    };

    const flushIce = async (peerId: string, pc: RTCPeerConnection) => {
      const queued = pendingIceRef.current.get(peerId) || [];
      pendingIceRef.current.delete(peerId);
      for (const c of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(c));
        } catch {
          // ignore stale candidate
        }
      }
    };

    const startMesh = async () => {
      if (navigator.mediaDevices?.getUserMedia) {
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
          // Proceed recv-only if camera/mic denied or unavailable
        }
      }

      if (!active) return;

      const ch = supabase.channel(`meeting-rtc:${meeting.id}`, {
        config: { broadcast: { self: false } },
      });
      rtcChannelRef.current = ch;

      ch.on('broadcast', { event: 'meeting_signal' }, async ({ payload }) => {
        if (!active || !payload) return;
        const msg = payload as Record<string, unknown>;
        const type = msg.type as string;
        const from = msg.from as string;
        const to = msg.to as string | undefined;
        if (!from || from === myId) return;
        if (to && to !== myId) return;

        const fromName = (msg.name as string) || 'Participant';
        const fromAvatar = (msg.avatarUrl as string | null) ?? null;

        if (type === 'join') {
          setRemotePeers((prev) => ({
            ...prev,
            [from]: {
              peerId: from,
              name: fromName,
              avatarUrl: fromAvatar,
              stream: prev[from]?.stream || null,
              muted: Boolean(msg.muted),
              videoOff: Boolean(msg.videoOff),
            },
          }));
          // Tie-breaker: higher UUID creates offer, lower announces presence back
          if (myId > from) {
            const pc = createPeerConnection(from, fromName, fromAvatar);
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sendRtcSignal('offer', {
              from: myId,
              to: from,
              name: myName,
              avatarUrl: profile?.avatar_url || null,
              sdp: offer,
            });
          } else {
            sendRtcSignal('here', {
              from: myId,
              to: from,
              name: myName,
              avatarUrl: profile?.avatar_url || null,
            });
          }
        } else if (type === 'here') {
          const pc = createPeerConnection(from, fromName, fromAvatar);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          sendRtcSignal('offer', {
            from: myId,
            to: from,
            name: myName,
            avatarUrl: profile?.avatar_url || null,
            sdp: offer,
          });
        } else if (type === 'offer') {
          const pc = createPeerConnection(from, fromName, fromAvatar);
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit));
          await flushIce(from, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendRtcSignal('answer', {
            from: myId,
            to: from,
            name: myName,
            avatarUrl: profile?.avatar_url || null,
            sdp: answer,
          });
        } else if (type === 'answer') {
          const pc = peersRef.current.get(from);
          if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit));
            await flushIce(from, pc);
          }
        } else if (type === 'ice') {
          const candidate = msg.candidate as RTCIceCandidateInit | undefined;
          if (!candidate) return;
          const pc = peersRef.current.get(from);
          if (pc && pc.remoteDescription) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(candidate));
            } catch {
              // ignore
            }
          } else {
            const list = pendingIceRef.current.get(from) || [];
            list.push(candidate);
            pendingIceRef.current.set(from, list);
          }
        } else if (type === 'media_state') {
          setRemotePeers((prev) =>
            prev[from]
              ? {
                  ...prev,
                  [from]: {
                    ...prev[from],
                    muted: msg.muted !== undefined ? Boolean(msg.muted) : prev[from].muted,
                    videoOff: msg.videoOff !== undefined ? Boolean(msg.videoOff) : prev[from].videoOff,
                  },
                }
              : prev
          );
        } else if (type === 'leave') {
          cleanupPeer(from);
        }
      });

      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED' && active) {
          sendRtcSignal('join', {
            from: myId,
            name: myName,
            avatarUrl: profile?.avatar_url || null,
            muted: false,
            videoOff: meeting.type === 'audio',
          });
        }
      });
    };

    void startMesh();

    return () => {
      active = false;
      sendRtcSignal('leave', { from: myId });
      peersRef.current.forEach((pc) => pc.close());
      peersRef.current.clear();
      pendingIceRef.current.clear();
      setRemotePeers({});
      if (rtcChannelRef.current) {
        void supabase.removeChannel(rtcChannelRef.current);
        rtcChannelRef.current = null;
      }
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    };
  }, [meeting?.id, meeting?.type, user?.id, profile?.full_name, profile?.avatar_url, sendRtcSignal]);

  const replaceOutboundVideoTrack = async (newTrack: MediaStreamTrack | null) => {
    if (!newTrack) return;
    for (const pc of peersRef.current.values()) {
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) {
        await sender.replaceTrack(newTrack).catch(() => {});
      }
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    if (user?.id) {
      sendRtcSignal('media_state', { from: user.id, muted: next });
    }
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
    if (user?.id) {
      sendRtcSignal('media_state', { from: user.id, videoOff: next });
    }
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
      await replaceOutboundVideoTrack(localStreamRef.current?.getVideoTracks()[0] || null);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenStreamRef.current = stream;
      setScreenSharing(true);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      const screenTrack = stream.getVideoTracks()[0];
      await replaceOutboundVideoTrack(screenTrack || null);
      screenTrack?.addEventListener('ended', () => {
        setScreenSharing(false);
        if (localVideoRef.current && localStreamRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
        void replaceOutboundVideoTrack(localStreamRef.current?.getVideoTracks()[0] || null);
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
  const remoteList = Object.values(remotePeers);

  return (
    <Dialog open={!!meeting} onOpenChange={(open) => !open && void handleLeave()}>
      <DialogContent className="max-w-4xl p-0 overflow-hidden bg-slate-950 text-white border-slate-800">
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
          <div
            className={cn(
              'md:col-span-2 grid gap-3',
              remoteList.length > 0 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
            )}
          >
            {/* Local preview tile */}
            <div className="relative rounded-xl bg-slate-900 border border-slate-800 overflow-hidden flex items-center justify-center min-h-[220px]">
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
                  <Avatar className="h-16 w-16 border-2 border-slate-700">
                    <AvatarImage src={profile?.avatar_url || ''} />
                    <AvatarFallback className="bg-primary text-primary-foreground text-lg">
                      {(profile?.full_name || user?.email || 'U').substring(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-medium text-sm">{profile?.full_name || 'You'}</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {remoteList.length > 0
                        ? `${remoteList.length} peer${remoteList.length > 1 ? 's' : ''} connected`
                        : `Room: ${joinInfo?.room_id || meeting.id}`}
                    </p>
                  </div>
                </div>
              )}
              <div className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-md bg-black/60 px-2.5 py-1 text-xs">
                <span>{profile?.full_name || 'You'} (You)</span>
                {muted && <MicOff className="h-3 w-3 text-rose-400" />}
              </div>
            </div>

            {/* Remote WebRTC peer tiles */}
            {remoteList.map((peer) => (
              <RemoteVideoTile key={peer.peerId} peer={peer} />
            ))}
          </div>

          {/* Participants sidebar */}
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3 flex flex-col">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-300 pb-2.5 border-b border-slate-800">
              <Users className="h-3.5 w-3.5" />
              Participants ({Math.max(activeParticipants.length, 1 + remoteList.length)})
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
