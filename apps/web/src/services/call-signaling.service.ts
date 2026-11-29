import { supabase } from '@/lib/supabase';

export interface CallSignalPayload {
  callId: string;
  callerId: string;
  callerName: string;
  callerAvatar?: string | null;
  targetUserId: string;
  callType: 'audio' | 'video';
  chatId?: string;
  timestamp: number;
}

export interface WebRTCSignalData {
  callId: string;
  senderId: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

type CallSignalListener = (signal: CallSignalPayload) => void;
type CallResponseListener = (event: { callId: string; type: 'accepted' | 'declined' | 'ended' }) => void;
type WebRTCSignalListener = (signal: WebRTCSignalData) => void;

class CallSignalingService {
  private activeChannels: Map<string, ReturnType<typeof supabase.channel>> = new Map();

  /** Subscribe to incoming call requests for a specific user */
  subscribeToIncomingCalls(userId: string, onIncomingCall: CallSignalListener) {
    const channelName = `calls-user-${userId}`;
    if (this.activeChannels.has(channelName)) {
      void supabase.removeChannel(this.activeChannels.get(channelName)!);
    }

    const channel = supabase.channel(channelName, {
      config: { broadcast: { self: false } },
    });

    channel
      .on('broadcast', { event: 'incoming-call' }, ({ payload }) => {
        onIncomingCall(payload as CallSignalPayload);
      })
      .subscribe();

    this.activeChannels.set(channelName, channel);

    return () => {
      void supabase.removeChannel(channel);
      this.activeChannels.delete(channelName);
    };
  }

  /** Start a call and broadcast to the recipient */
  async sendIncomingCall(payload: CallSignalPayload) {
    const channelName = `calls-user-${payload.targetUserId}`;
    const channel = supabase.channel(channelName);
    await channel.subscribe();
    await channel.send({
      type: 'broadcast',
      event: 'incoming-call',
      payload,
    });
  }

  /** Subscribe to call responses (accepted / declined / ended) on a specific call ID */
  subscribeToCallSession(
    callId: string,
    onResponse: CallResponseListener,
    onWebRTCSignal?: WebRTCSignalListener
  ) {
    const channelName = `call-session-${callId}`;
    const channel = supabase.channel(channelName, {
      config: { broadcast: { self: false } },
    });

    channel
      .on('broadcast', { event: 'call-response' }, ({ payload }) => {
        onResponse(payload as { callId: string; type: 'accepted' | 'declined' | 'ended' });
      })
      .on('broadcast', { event: 'webrtc-signal' }, ({ payload }) => {
        if (onWebRTCSignal) {
          onWebRTCSignal(payload as WebRTCSignalData);
        }
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }

  /** Send accept / decline / end response for a call session */
  async sendCallResponse(callId: string, type: 'accepted' | 'declined' | 'ended') {
    const channelName = `call-session-${callId}`;
    const channel = supabase.channel(channelName);
    await channel.subscribe();
    await channel.send({
      type: 'broadcast',
      event: 'call-response',
      payload: { callId, type },
    });
  }

  /** Send WebRTC SDP or ICE candidate to peer */
  async sendWebRTCSignal(callId: string, data: WebRTCSignalData) {
    const channelName = `call-session-${callId}`;
    const channel = supabase.channel(channelName);
    await channel.subscribe();
    await channel.send({
      type: 'broadcast',
      event: 'webrtc-signal',
      payload: data,
    });
  }
}

export const callSignalingService = new CallSignalingService();
