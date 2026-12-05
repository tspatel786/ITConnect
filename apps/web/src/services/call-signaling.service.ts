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
  private subscribePromises: Map<string, Promise<void>> = new Map();

  private ensureSubscribed(
    channelName: string,
    channel: RealtimeChannel
  ): Promise<void> {
    const existingPromise = this.subscribePromises.get(channelName);
    if (existingPromise) {
      return existingPromise;
    }

    const p = new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      const timer = setTimeout(done, 4000);
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          clearTimeout(timer);
          done();
        } else if (
          status === 'CLOSED' ||
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT'
        ) {
          clearTimeout(timer);
          this.subscribePromises.delete(channelName);
          done();
        }
      });
    });

    this.subscribePromises.set(channelName, p);
    return p;
  }

  /** Subscribe to incoming call requests for a specific user */
  subscribeToIncomingCalls(userId: string, onIncomingCall: CallSignalListener) {
    const channelName = `calls-user-${userId}`;
    const existing = this.activeChannels.get(channelName);
    if (existing) {
      this.subscribePromises.delete(channelName);
      this.activeChannels.delete(channelName);
      void supabase.removeChannel(existing);
    }

    const channel = supabase.channel(channelName, {
      config: { broadcast: { self: false } },
    });

    channel.on('broadcast', { event: 'incoming-call' }, ({ payload }) => {
      onIncomingCall(payload as CallSignalPayload);
    });

    this.activeChannels.set(channelName, channel);
    void this.ensureSubscribed(channelName, channel);

    return () => {
      this.subscribePromises.delete(channelName);
      this.activeChannels.delete(channelName);
      void supabase.removeChannel(channel);
    };
  }

  /** Start a call and broadcast to the recipient */
  async sendIncomingCall(payload: CallSignalPayload) {
    const channelName = `calls-user-${payload.targetUserId}`;
    const existing = this.activeChannels.get(channelName);
    const channel =
      existing ||
      supabase.channel(channelName, {
        config: { broadcast: { self: false } },
      });

    if (existing) {
      await (this.subscribePromises.get(channelName) ?? Promise.resolve());
    } else {
      await this.ensureSubscribed(channelName, channel);
    }

    await channel.send({
      type: 'broadcast',
      event: 'incoming-call',
      payload,
    });

    if (!existing) {
      setTimeout(() => {
        if (!this.activeChannels.has(channelName)) {
          this.subscribePromises.delete(channelName);
          void supabase.removeChannel(channel);
        }
      }, 4000);
    }
  }

  /** Subscribe to call responses (accepted / ready / declined / ended) on a specific call ID */
  subscribeToCallSession(
    callId: string,
    onResponse: CallResponseListener,
    onWebRTCSignal?: WebRTCSignalListener,
    onReady?: () => void
  ) {
    const channelName = `call-session-${callId}`;
    const existing = this.activeChannels.get(channelName);
    if (existing) {
      this.subscribePromises.delete(channelName);
      this.activeChannels.delete(channelName);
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
      });

    this.activeChannels.set(channelName, channel);
    void this.ensureSubscribed(channelName, channel).then(() => {
      onReady?.();
    });

    return () => {
      this.subscribePromises.delete(channelName);
      this.activeChannels.delete(channelName);
      void supabase.removeChannel(channel);
    };
  }

  /** Wait until a call-session channel is subscribed */
  waitForCallSessionReady(callId: string): Promise<void> {
    const channelName = `call-session-${callId}`;
    return this.subscribePromises.get(channelName) ?? Promise.resolve();
  }

  /** Send accept / ready / decline / end response for a call session */
  async sendCallResponse(callId: string, type: CallResponseType) {
    const channelName = `call-session-${callId}`;
    const existing = this.activeChannels.get(channelName);
    const channel =
      existing ||
      supabase.channel(channelName, {
        config: { broadcast: { self: false } },
      });

    if (existing) {
      await (this.subscribePromises.get(channelName) ?? Promise.resolve());
    } else {
      await this.ensureSubscribed(channelName, channel);
    }

    await channel.send({
      type: 'broadcast',
      event: 'call-response',
      payload: { callId, type },
    });

    if (!existing) {
      setTimeout(() => {
        if (!this.activeChannels.has(channelName)) {
          this.subscribePromises.delete(channelName);
          void supabase.removeChannel(channel);
        }
      }, 4000);
    }
  }

  /** Send WebRTC SDP or ICE candidate to peer */
  async sendWebRTCSignal(callId: string, data: WebRTCSignalData) {
    const channelName = `call-session-${callId}`;
    const existing = this.activeChannels.get(channelName);
    const channel =
      existing ||
      supabase.channel(channelName, {
        config: { broadcast: { self: false } },
      });

    if (existing) {
      await (this.subscribePromises.get(channelName) ?? Promise.resolve());
    } else {
      await this.ensureSubscribed(channelName, channel);
    }

    await channel.send({
      type: 'broadcast',
      event: 'webrtc-signal',
      payload: data,
    });
  }
}

export const callSignalingService = new CallSignalingService();
