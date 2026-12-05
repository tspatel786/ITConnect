import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  Volume2,
  VolumeX,
  MonitorUp,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  callSignalingService,
  type CallSignalPayload,
  type WebRTCSignalData,
} from '@/services/call-signaling.service';
import { toast } from 'sonner';

export interface WhatsAppCallModalProps {
  open: boolean;
  onClose: () => void;
  callId?: string;
  isCaller?: boolean;
  type: 'audio' | 'video';
  contactName: string;
  contactUsername?: string | null;
  contactAvatarUrl?: string | null;
  outgoingSignalPayload?: CallSignalPayload | null;
  onCallEnded?: (durationSeconds: number, callType: 'audio' | 'video') => void;
}

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export function WhatsAppCallModal({
  open,
  onClose,
  callId: providedCallId,
  isCaller = true,
  type: initialType,
  contactName,
  contactUsername,
  contactAvatarUrl,
  outgoingSignalPayload,
  onCallEnded,
}: WhatsAppCallModalProps) {
  const [callType, setCallType] = useState<'audio' | 'video'>(initialType);
  const [callStatus, setCallStatus] = useState<'calling' | 'ringing' | 'connected'>(
    isCaller ? 'calling' : 'connected'
  );
  const [iceStatus, setIceStatus] = useState<string>('initializing');
  const [muted, setMuted] = useState(false);
  const [videoOff, setVideoOff] = useState(initialType === 'audio');
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [duration, setDuration] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [hasRemoteAudio, setHasRemoteAudio] = useState(false);
  const [hasLocalStream, setHasLocalStream] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const ringtoneCtxRef = useRef<AudioContext | null>(null);
  const durationTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const offerSentRef = useRef(false);
  const peerReadyRef = useRef(false);
  const mediaReadyRef = useRef(false);
  const endedRef = useRef(false);
  const durationRef = useRef(0);

  const fallbackCallIdRef = useRef(crypto.randomUUID());
  const callId = providedCallId || fallbackCallIdRef.current;

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  // Reset modal state when opened for a new call
  useEffect(() => {
    if (!open) return;
    endedRef.current = false;
    offerSentRef.current = false;
    peerReadyRef.current = !isCaller;
    mediaReadyRef.current = false;
    pendingIceCandidatesRef.current = [];
    remoteStreamRef.current = null;
    setCallType(initialType);
    setCallStatus(isCaller ? 'calling' : 'connected');
    setIceStatus('initializing');
    setMuted(false);
    setVideoOff(initialType === 'audio');
    setSpeakerMuted(false);
    setScreenSharing(false);
    setDuration(0);
    setHasRemoteVideo(false);
    setHasRemoteAudio(false);
    setHasLocalStream(false);
  }, [open, callId, initialType, isCaller]);

  // Ensure <video> / <audio> elements always receive streams even across re-renders
  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = screenStreamRef.current || localStreamRef.current;
    }
  }, [open, hasLocalStream, callType, videoOff, screenSharing]);

  useEffect(() => {
    const stream = remoteStreamRef.current;
    if (!stream) return;
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = stream;
      void remoteVideoRef.current.play().catch(() => {});
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = stream;
      void remoteAudioRef.current.play().catch(() => {});
    }
  }, [hasRemoteVideo, hasRemoteAudio, callType, open]);

  // Ringing audio for caller + periodic ring re-broadcast until answered
  useEffect(() => {
    if (!open || !isCaller || callStatus === 'connected') return;

    let active = true;
    const retryRingInterval = setInterval(() => {
      if (!active || !outgoingSignalPayload) return;
      void callSignalingService.sendIncomingCall({
        ...outgoingSignalPayload,
        timestamp: Date.now(),
      });
    }, 3000);

    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        const ctx = new AC();
        ringtoneCtxRef.current = ctx;

        const playRing = () => {
          if (!active || !ctx || ctx.state === 'closed') return;
          try {
            const now = ctx.currentTime;
            const osc1 = ctx.createOscillator();
            const osc2 = ctx.createOscillator();
            const gain = ctx.createGain();

            osc1.frequency.value = 440;
            osc2.frequency.value = 480;

            gain.gain.setValueAtTime(0.08, now);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);

            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(ctx.destination);

            osc1.start(now);
            osc2.start(now);
            osc1.stop(now + 1.2);
            osc2.stop(now + 1.2);
          } catch {
            // ignore audio error
          }
        };

        playRing();
        const ringInterval = setInterval(playRing, 3200);

        return () => {
          active = false;
          clearInterval(retryRingInterval);
          clearInterval(ringInterval);
          try {
            void ctx.close();
          } catch {
            // ignore
          }
        };
      }
    } catch {
      // ignore
    }

    return () => {
      active = false;
      clearInterval(retryRingInterval);
    };
  }, [open, isCaller, callStatus, outgoingSignalPayload]);

  // Duration timer
  useEffect(() => {
    if (!open || callStatus !== 'connected') return;
    durationTimerRef.current = setInterval(() => {
      setDuration((d) => d + 1);
    }, 1000);
    return () => {
      if (durationTimerRef.current) clearInterval(durationTimerRef.current);
    };
  }, [open, callStatus]);

  // Setup WebRTC and Local Media
  useEffect(() => {
    if (!open) return;
    let isMounted = true;
    let unsubscribeSignal: (() => void) | null = null;
    let readyRetryTimer: ReturnType<typeof setInterval> | null = null;

    const cleanupMediaAndPeer = () => {
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      remoteStreamRef.current = null;
      pcRef.current?.close();
      pcRef.current = null;
    };

    const finishCall = (notifyPeer: boolean) => {
      if (endedRef.current) return;
      endedRef.current = true;
      cleanupMediaAndPeer();
      if (notifyPeer) {
        void callSignalingService.sendCallResponse(callId, 'ended');
      }
      if (ringtoneCtxRef.current) {
        try {
          void ringtoneCtxRef.current.close();
        } catch {
          // ignore
        }
      }
      onCallEnded?.(durationRef.current, callType);
      onClose();
    };

    async function initWebRTC() {
      try {
        const pc = new RTCPeerConnection(ICE_SERVERS);
        pcRef.current = pc;

        const sendOfferIfReady = async () => {
          if (!isCaller || !isMounted || pc.signalingState === 'closed') return;
          if (!peerReadyRef.current || !mediaReadyRef.current) return;

          if (offerSentRef.current && pc.localDescription) {
            await callSignalingService.sendWebRTCSignal(callId, {
              callId,
              senderId: 'caller',
              sdp: pc.localDescription.toJSON(),
            });
            return;
          }
          offerSentRef.current = true;
          const offer = await pc.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: initialType === 'video',
          });
          await pc.setLocalDescription(offer);
          await callSignalingService.sendWebRTCSignal(callId, {
            callId,
            senderId: 'caller',
            sdp: offer,
          });
        };

        // Handle remote stream & audio playback
        pc.ontrack = (event) => {
          const remoteStream = event.streams[0] || new MediaStream([event.track]);
          remoteStreamRef.current = remoteStream;
          if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = remoteStream;
            void remoteVideoRef.current.play().catch(() => {});
          }
          if (remoteAudioRef.current) {
            remoteAudioRef.current.srcObject = remoteStream;
            void remoteAudioRef.current.play().catch(() => {});
          }
          if (event.track.kind === 'video') {
            setHasRemoteVideo(true);
            setCallType('video');
          } else {
            setHasRemoteAudio(true);
          }
        };

        pc.oniceconnectionstatechange = () => {
          if (!isMounted) return;
          setIceStatus(pc.iceConnectionState);
          if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
            setCallStatus('connected');
          } else if (pc.iceConnectionState === 'failed' && isCaller && pc.signalingState === 'stable') {
            pc.restartIce();
          }
        };

        // ICE candidate exchange
        pc.onicecandidate = (event) => {
          if (event.candidate) {
            void callSignalingService.sendWebRTCSignal(callId, {
              callId,
              senderId: isCaller ? 'caller' : 'receiver',
              candidate: event.candidate.toJSON(),
            });
          }
        };

        // 1. Subscribe to call-session FIRST so we never miss early accepted/ready signals
        unsubscribeSignal = callSignalingService.subscribeToCallSession(
          callId,
          async (event) => {
            if (!isMounted) return;
            if (event.type === 'accepted' || event.type === 'ready') {
              peerReadyRef.current = true;
              setCallStatus('connected');
              if (isCaller) {
                await sendOfferIfReady();
              }
            } else if (event.type === 'declined') {
              toast.info('Call declined');
              finishCall(false);
            } else if (event.type === 'ended') {
              toast.info('Call ended by peer');
              finishCall(false);
            }
          },
          async (signalData: WebRTCSignalData) => {
            if (!isMounted || pc.signalingState === 'closed') return;
            try {
              if (signalData.sdp) {
                await pc.setRemoteDescription(new RTCSessionDescription(signalData.sdp));
                for (const c of pendingIceCandidatesRef.current) {
                  await pc.addIceCandidate(new RTCIceCandidate(c));
                }
                pendingIceCandidatesRef.current = [];

                if (signalData.sdp.type === 'offer') {
                  if (readyRetryTimer) {
                    clearInterval(readyRetryTimer);
                    readyRetryTimer = null;
                  }
                  const answer = await pc.createAnswer();
                  await pc.setLocalDescription(answer);
                  await callSignalingService.sendWebRTCSignal(callId, {
                    callId,
                    senderId: 'receiver',
                    sdp: answer,
                  });
                }
              } else if (signalData.candidate) {
                if (pc.remoteDescription) {
                  await pc.addIceCandidate(new RTCIceCandidate(signalData.candidate));
                } else {
                  pendingIceCandidatesRef.current.push(signalData.candidate);
                }
              }
            } catch (sigErr) {
              console.warn('WebRTC signaling error:', sigErr);
            }
          }
        );

        await callSignalingService.waitForCallSessionReady(callId);

        // 2. Acquire local media (graceful fallback to recv-only transceivers if mic/cam denied)
        if (navigator.mediaDevices?.getUserMedia) {
          try {
            const stream = await navigator.mediaDevices.getUserMedia({
              audio: true,
              video: initialType === 'video',
            });
            if (!isMounted) {
              stream.getTracks().forEach((t) => t.stop());
              pc.close();
              return;
            }
            localStreamRef.current = stream;
            if (localVideoRef.current) {
              localVideoRef.current.srcObject = stream;
            }
            stream.getTracks().forEach((track) => pc.addTrack(track, stream));
            setHasLocalStream(true);
          } catch (mediaErr) {
            console.warn('Media permission error:', mediaErr);
            toast.warning('Microphone/camera unavailable; continuing receive-only.');
            pc.addTransceiver('audio', { direction: 'recvonly' });
            if (initialType === 'video') {
              pc.addTransceiver('video', { direction: 'recvonly' });
            }
          }
        } else {
          pc.addTransceiver('audio', { direction: 'recvonly' });
          if (initialType === 'video') {
            pc.addTransceiver('video', { direction: 'recvonly' });
          }
        }

        mediaReadyRef.current = true;

        if (isCaller) {
          // If receiver already accepted/sent ready while getUserMedia was resolving, send offer now
          await sendOfferIfReady();
        } else {
          // Receiver has mounted, subscribed, and added local tracks -> signal ready (with retry until offer arrives)
          setCallStatus('connected');
          await callSignalingService.sendCallResponse(callId, 'ready');
          readyRetryTimer = setInterval(() => {
            if (!isMounted || pc.remoteDescription || pc.signalingState === 'closed') {
              if (readyRetryTimer) clearInterval(readyRetryTimer);
              return;
            }
            void callSignalingService.sendCallResponse(callId, 'ready');
          }, 1800);
        }
      } catch (err) {
        console.warn('WebRTC initialization error:', err);
      }
    }

    void initWebRTC();

    return () => {
      isMounted = false;
      if (readyRetryTimer) clearInterval(readyRetryTimer);
      unsubscribeSignal?.();
      cleanupMediaAndPeer();
    };
  }, [open, callId, isCaller, initialType]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const toggleVideo = async () => {
    const next = !videoOff;
    if (!next && (!localStreamRef.current || localStreamRef.current.getVideoTracks().length === 0)) {
      try {
        const videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
        const videoTrack = videoStream.getVideoTracks()[0];
        if (videoTrack) {
          if (!localStreamRef.current) {
            localStreamRef.current = videoStream;
          } else {
            localStreamRef.current.addTrack(videoTrack);
          }
          setHasLocalStream(true);
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = localStreamRef.current;
          }
          if (pcRef.current && pcRef.current.signalingState !== 'closed') {
            const existingVideoSender = pcRef.current
              .getSenders()
              .find((s) => s.track?.kind === 'video');
            if (existingVideoSender) {
              await existingVideoSender.replaceTrack(videoTrack);
            } else {
              pcRef.current.addTrack(videoTrack, localStreamRef.current);
              const offer = await pcRef.current.createOffer();
              await pcRef.current.setLocalDescription(offer);
              await callSignalingService.sendWebRTCSignal(callId, {
                callId,
                senderId: isCaller ? 'caller' : 'receiver',
                sdp: offer,
              });
            }
          }
          setCallType('video');
          setVideoOff(false);
          return;
        }
      } catch {
        toast.error('Camera permission denied');
        return;
      }
    }

    setVideoOff(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const toggleScreenShare = async () => {
    if (screenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setScreenSharing(false);
      const camTrack = localStreamRef.current?.getVideoTracks()[0];
      if (camTrack && pcRef.current) {
        const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(camTrack);
      }
      if (localVideoRef.current && localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      return;
    }

    try {
      if (!navigator.mediaDevices?.getDisplayMedia) return;
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenStreamRef.current = stream;
      setScreenSharing(true);
      const screenTrack = stream.getVideoTracks()[0];
      if (screenTrack && pcRef.current) {
        const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(screenTrack);
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      if (screenTrack) {
        screenTrack.onended = () => {
          setScreenSharing(false);
          const camTrack = localStreamRef.current?.getVideoTracks()[0];
          if (camTrack && pcRef.current) {
            const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
            if (sender) void sender.replaceTrack(camTrack);
          }
          if (localVideoRef.current && localStreamRef.current) {
            localVideoRef.current.srcObject = localStreamRef.current;
          }
        };
      }
    } catch {
      // cancelled
    }
  };

  const handleEndCall = () => {
    if (endedRef.current) return;
    endedRef.current = true;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    remoteStreamRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
    void callSignalingService.sendCallResponse(callId, 'ended');
    if (ringtoneCtxRef.current) {
      try {
        void ringtoneCtxRef.current.close();
      } catch {
        // ignore
      }
    }
    if (onCallEnded) {
      onCallEnded(duration, callType);
    }
    onClose();
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  if (!open) return null;

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex flex-col bg-slate-950 text-white select-none animate-in fade-in duration-200',
        fullscreen ? 'p-0' : 'p-2 sm:p-4'
      )}
    >
      <audio ref={remoteAudioRef} autoPlay playsInline muted={speakerMuted} />

      {/* Top Header Bar */}
      <div className="flex items-center justify-between px-4 py-3 bg-black/40 backdrop-blur-md rounded-2xl border border-white/10 shrink-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar className="h-10 w-10 border border-white/20 shrink-0">
            <AvatarImage src={contactAvatarUrl || ''} />
            <AvatarFallback className="bg-emerald-600 text-white font-bold text-xs">
              {contactName.substring(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="font-bold text-sm truncate">{contactName}</p>
            <div className="flex items-center gap-1.5 text-xs">
              {callStatus === 'connected' ? (
                <>
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="font-mono text-emerald-400 font-semibold">
                    {formatTimer(duration)}
                  </span>
                  {iceStatus !== 'connected' && iceStatus !== 'completed' && (
                    <span className="text-[10px] text-amber-300/80 ml-1">({iceStatus})</span>
                  )}
                </>
              ) : (
                <span className="text-white/70 capitalize animate-pulse">{callStatus}...</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-white/80 hover:text-white hover:bg-white/10"
            onClick={() => setFullscreen((f) => !f)}
            title={fullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          >
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      {/* Main Call Viewport */}
      <div className="flex-1 min-h-0 relative my-2 rounded-2xl overflow-hidden bg-slate-900 flex items-center justify-center border border-white/10 shadow-2xl">
        {/* Always keep remote <video> mounted when video call so ref is never null */}
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className={cn(
            'w-full h-full object-cover',
            (callType !== 'video' || !hasRemoteVideo) && 'hidden'
          )}
        />

        {callType === 'video' ? (
          <>
            {!hasRemoteVideo && (
              <div className="w-full h-full flex flex-col items-center justify-center bg-radial from-slate-800 to-slate-950 p-6 text-center">
                <Avatar className="h-28 w-28 sm:h-36 sm:w-36 border-4 border-emerald-500/30 shadow-2xl mb-4">
                  <AvatarImage src={contactAvatarUrl || ''} />
                  <AvatarFallback className="bg-emerald-600 text-white text-3xl font-bold">
                    {contactName.substring(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <p className="text-lg font-bold">{contactName}</p>
                {contactUsername && (
                  <p className="text-xs text-emerald-400 font-mono">@{contactUsername}</p>
                )}
                <p className="text-xs text-white/60 mt-1">
                  {callStatus === 'connected' ? 'Connected • Waiting for peer video...' : 'Ringing...'}
                </p>
              </div>
            )}

            {/* Local Video Picture-in-Picture Preview */}
            <div className="absolute top-4 right-4 w-28 h-38 sm:w-40 sm:h-54 rounded-xl overflow-hidden border-2 border-emerald-500 shadow-2xl bg-black z-20">
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={cn(
                  'w-full h-full object-cover',
                  !screenSharing && 'scale-x-[-1]',
                  videoOff && !screenSharing && 'hidden'
                )}
              />
              {videoOff && !screenSharing && (
                <div className="w-full h-full flex items-center justify-center text-xs text-white/60">
                  Camera Off
                </div>
              )}
              <span className="absolute bottom-1.5 left-2 text-[10px] bg-black/60 px-1.5 py-0.5 rounded text-white font-medium">
                You
              </span>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center p-6 text-center">
            <div className="relative mb-6">
              <Avatar className="h-32 w-32 sm:h-40 sm:w-40 border-4 border-emerald-500/40 shadow-2xl">
                <AvatarImage src={contactAvatarUrl || ''} />
                <AvatarFallback className="bg-emerald-600 text-white text-4xl font-bold">
                  {contactName.substring(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              {callStatus === 'connected' && (
                <span className="absolute bottom-1 right-1 h-7 w-7 rounded-full bg-emerald-500 border-4 border-slate-900 flex items-center justify-center">
                  <Volume2 className="h-3.5 w-3.5 text-white animate-pulse" />
                </span>
              )}
            </div>

            <h3 className="text-2xl font-bold tracking-tight text-white">{contactName}</h3>
            {contactUsername && (
              <p className="text-sm text-emerald-400 font-mono mt-0.5">@{contactUsername}</p>
            )}

            <div className="mt-4 px-3.5 py-1 rounded-full bg-white/10 backdrop-blur-md text-xs font-medium text-white/90">
              {callStatus === 'connected' ? (
                <span className="text-emerald-400 font-mono font-semibold">
                  In Call • {formatTimer(duration)}
                </span>
              ) : (
                <span className="capitalize">{callStatus}...</span>
              )}
            </div>
            <p className="text-xs text-white/50 mt-2">
              {hasRemoteAudio ? 'Audio connected' : 'End-to-end encrypted voice call'}
            </p>
          </div>
        )}
      </div>

      {/* Control Actions Bar */}
      <div className="px-4 py-3 bg-black/60 backdrop-blur-md rounded-2xl border border-white/10 shrink-0 flex items-center justify-center gap-3 sm:gap-4 z-20">
        <Button
          variant="outline"
          size="icon"
          className={cn(
            'h-12 w-12 rounded-full border-0 transition-transform active:scale-95',
            muted ? 'bg-rose-600 text-white hover:bg-rose-700' : 'bg-white/15 text-white hover:bg-white/25'
          )}
          onClick={toggleMute}
          title={muted ? 'Unmute microphone' : 'Mute microphone'}
        >
          {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </Button>

        <Button
          variant="outline"
          size="icon"
          className={cn(
            'h-12 w-12 rounded-full border-0 transition-transform active:scale-95',
            videoOff ? 'bg-rose-600 text-white hover:bg-rose-700' : 'bg-white/15 text-white hover:bg-white/25'
          )}
          onClick={() => void toggleVideo()}
          title={videoOff ? 'Turn video on' : 'Turn video off'}
        >
          {videoOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
        </Button>

        <Button
          variant="outline"
          size="icon"
          className={cn(
            'h-12 w-12 rounded-full border-0 transition-transform active:scale-95',
            speakerMuted
              ? 'bg-rose-600 text-white hover:bg-rose-700'
              : 'bg-white/15 text-white hover:bg-white/25'
          )}
          onClick={() => setSpeakerMuted((s) => !s)}
          title={speakerMuted ? 'Unmute speaker' : 'Mute speaker'}
        >
          {speakerMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </Button>

        {callType === 'video' && (
          <Button
            variant="outline"
            size="icon"
            className={cn(
              'h-12 w-12 rounded-full border-0 transition-transform active:scale-95 hidden sm:flex',
              screenSharing
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-white/15 text-white hover:bg-white/25'
            )}
            onClick={() => void toggleScreenShare()}
            title={screenSharing ? 'Stop sharing screen' : 'Share screen'}
          >
            <MonitorUp className="h-5 w-5" />
          </Button>
        )}

        <Button
          size="icon"
          className="h-13 w-13 rounded-full bg-rose-600 hover:bg-rose-700 text-white shadow-xl transition-transform active:scale-95 ml-2"
          onClick={handleEndCall}
          title="End call"
        >
          <PhoneOff className="h-6 w-6" />
        </Button>
      </div>
    </div>
  );
}
