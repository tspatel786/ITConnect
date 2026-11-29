import React, { useEffect, useRef } from 'react';
import { Phone, PhoneOff, Video } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import type { CallSignalPayload } from '@/services/call-signaling.service';

interface IncomingCallDialogProps {
  call: CallSignalPayload | null;
  onAccept: () => void;
  onDecline: () => void;
}

export function IncomingCallDialog({ call, onAccept, onDecline }: IncomingCallDialogProps) {
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Play ringing chime when incoming call appears
  useEffect(() => {
    if (!call) return;
    let active = true;

    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        const ctx = new AC();
        audioCtxRef.current = ctx;

        const ring = () => {
          if (!active || !ctx || ctx.state === 'closed') return;
          try {
            const now = ctx.currentTime;
            const osc1 = ctx.createOscillator();
            const osc2 = ctx.createOscillator();
            const gain = ctx.createGain();

            osc1.frequency.value = 523.25; // C5
            osc2.frequency.value = 659.25; // E5

            gain.gain.setValueAtTime(0.1, now);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);

            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(ctx.destination);

            osc1.start(now);
            osc2.start(now);
            osc1.stop(now + 1.2);
            osc2.stop(now + 1.2);
          } catch {
            // ignore
          }
        };

        ring();
        const interval = setInterval(ring, 2800);

        return () => {
          active = false;
          clearInterval(interval);
          try {
            ctx.close();
          } catch {}
        };
      }
    } catch {}
  }, [call]);

  if (!call) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-sm rounded-3xl bg-slate-900 border border-white/10 p-6 text-center text-white shadow-2xl space-y-5 animate-in zoom-in-95 duration-200">
        <div className="relative mx-auto w-24 h-24">
          <Avatar className="w-24 h-24 border-4 border-emerald-500/40 shadow-xl">
            <AvatarImage src={call.callerAvatar || ''} />
            <AvatarFallback className="bg-emerald-600 text-white font-bold text-2xl">
              {call.callerName.substring(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span className="absolute bottom-0 right-0 h-6 w-6 rounded-full bg-emerald-500 border-2 border-slate-900 flex items-center justify-center animate-ping" />
        </div>

        <div className="space-y-1">
          <h3 className="text-xl font-bold">{call.callerName}</h3>
          <p className="text-xs text-emerald-400 font-medium flex items-center justify-center gap-1.5">
            {call.callType === 'video' ? <Video className="h-3.5 w-3.5" /> : <Phone className="h-3.5 w-3.5" />}
            <span>Incoming {call.callType === 'video' ? 'Video Call' : 'Audio Call'}...</span>
          </p>
        </div>

        {/* Action Buttons: Accept / Decline */}
        <div className="flex items-center justify-center gap-8 pt-2">
          {/* Decline */}
          <div className="flex flex-col items-center gap-1.5">
            <Button
              size="icon"
              className="h-14 w-14 rounded-full bg-rose-600 hover:bg-rose-700 text-white shadow-lg transition-transform active:scale-95"
              onClick={onDecline}
              title="Decline"
            >
              <PhoneOff className="h-6 w-6" />
            </Button>
            <span className="text-xs text-white/70">Decline</span>
          </div>

          {/* Accept */}
          <div className="flex flex-col items-center gap-1.5">
            <Button
              size="icon"
              className="h-14 w-14 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg transition-transform active:scale-95 animate-pulse"
              onClick={onAccept}
              title="Accept"
            >
              <Phone className="h-6 w-6" />
            </Button>
            <span className="text-xs text-emerald-400 font-semibold">Accept</span>
          </div>
        </div>
      </div>
    </div>
  );
}
