import { supabase } from '@/lib/supabase';
import type { RealtimeChannel } from '@supabase/supabase-js';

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

export type CallResponseType = 'accepted' | 'ready' | 'declined' | 'ended';

type CallSignalListener = (signal: CallSignalPayload) => void;
type CallResponseListener = (event: { callId: string; type: CallResponseType }) => void;
type WebRTCSignalListener = (signal: WebRTCSignalData) => void;

class CallSignalingService {
  private activeChannels: Map<string, RealtimeChannel> = new Map();
  private subscribedChannels: Set<string> = new Set();

  private subscribeAndWait(channelName: string, channel: RealtimeChannel): Promise<void> {
    if (this.subscribedChannels.has(channelName)) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      const timer = setTimeout(done, 3500);
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          this.subscribedChannels.add(channelName);
          clearTimeout(timer);
          done();
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          this.subscribedChannels.delete(channelName);
          clearTimeout(timer);
          done();
        }
      });
    });
  }

  /** Subscribe to incoming call requests for a specific user */
  subscribeToIncomingCalls(userId: string, onIncomingCall: CallSignalListener) {
    const channelName = `calls-user-${userId}`;
    const existing = this.activeChannels.get(channelName);
    if (existing) {
      this.subscribedChannels.delete(channelName);
      void supabase.removeChannel(existing);
    }

    const channel = supabase.channel(channelName, {
      config: { broadcast: { self: false } },
    });

    channel
      .on('broadcast', { event: 'incoming-call' }, ({ payload }) => {
        onIncomingCall(payload as CallSignalPayload);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          this.subscribedChannels.add(channelName);
        }
      });

    this.activeChannels.set(channelName, channel);

    return () => {
      this.subscribedChannels.delete(channelName);
      void supabase.removeChannel(channel);
      this.activeChannels.delete(channelName);
    };
  }

  /** Start a call and broadcast to the recipient */
  async sendIncomingCall(payload: CallSignalPayload) {
    const channelName = `calls-user-${payload.targetUserId}`;
    const existing = this.activeChannels.get(channelName);
    const channel = existing || supabase.channel(channelName);

    if (!existing) {
      await this.subscribeAndWait(channelName, channel);
    }

    await channel.send({
      type: 'broadcast',
      event: 'incoming-call',
      payload,
    });

    if (!existing) {
      setTimeout(() => {
        if (!this.activeChannels.has(channelName)) {
          this.subscribedChannels.delete(channelName);
          void supabase.removeChannel(channel);
        }
      }, 2000);
    }
  }

  /** Subscribe to call responses (accepted / ready / declined / ended) on a specific call ID */
  subscribeToCallSession(
    callId: string,
    onResponse: CallResponseListener,
    onWebRTCSignal?: WebRTCSignalListener
  ) {
    const channelName = `call-session-${callId}`;
    const existing = this.activeChannels.get(channelName);
    if (existing) {
      this.subscribedChannels.delete(channelName);
      void supabase.removeChannel(existing);
    }

    const channel = supabase.channel(channelName, {
      config: { broadcast: { self: false } },
    });

    channel
      .on('broadcast', { event: 'call-response' }, ({ payload }) => {
        onResponse(payload as { callId: string; type: CallResponseType });
      })
      .on('broadcast', { event: 'webrtc-signal' }, ({ payload }) => {
        if (onWebRTCSignal) {
          onWebRTCSignal(payload as WebRTCSignalData);
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          this.subscribedChannels.add(channelName);
        }
      });

    this.activeChannels.set(channelName, channel);

    return () => {
      this.subscribedChannels.delete(channelName);
      void supabase.removeChannel(channel);
      this.activeChannels.delete(channelName);
    };
  }

  /** Send accept / ready / decline / end response for a call session */
  async sendCallResponse(callId: string, type: CallResponseType) {
    const channelName = `call-session-${callId}`;
    const existing = this.activeChannels.get(channelName);
    const channel = existing || supabase.channel(channelName);

    if (!existing) {
      await this.subscribeAndWait(channelName, channel);
    }

    await channel.send({
      type: 'broadcast',
      event: 'call-response',
      payload: { callId, type },
    });

    if (!existing) {
      setTimeout(() => {
        if (!this.activeChannels.has(channelName)) {
          this.subscribedChannels.delete(channelName);
          void supabase.removeChannel(channel);
        }
      }, 2000);
    }
  }

  /** Send WebRTC SDP or ICE candidate to peer */
  async sendWebRTCSignal(callId: string, data: WebRTCSignalData) {
    const channelName = `call-session-${callId}`;
    const existing = this.activeChannels.get(channelName);
    const channel = existing || supabase.channel(channelName);

    if (!existing) {
      await this.subscribeAndWait(channelName, channel);
    }

    await channel.send({
      type: 'broadcast',
      event: 'webrtc-signal',
      payload: data,
    });
  }
}

export const callSignalingService = new CallSignalingService();
