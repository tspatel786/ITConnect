import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { callSignalingService, type CallSignalPayload } from '@/services/call-signaling.service';
import { toast } from 'sonner';

export function useCallManager() {
  const { user } = useAuth();
  const [incomingCall, setIncomingCall] = useState<CallSignalPayload | null>(null);
  const [activeCallSession, setActiveCallSession] = useState<{
    callId: string;
    isCaller: boolean;
    callType: 'audio' | 'video';
    targetUserId: string;
    peerName: string;
    peerAvatar?: string | null;
    chatId?: string;
  } | null>(null);

  // Listen for incoming calls for the current user
  useEffect(() => {
    if (!user?.id) return;

    const unsubscribe = callSignalingService.subscribeToIncomingCalls(user.id, (signal) => {
      // Ignore stale calls (> 30s old)
      if (Date.now() - signal.timestamp > 30_000) return;
      setIncomingCall(signal);
    });

    return () => {
      unsubscribe();
    };
  }, [user?.id]);

  const startCall = useCallback(
    async (params: {
      targetUserId: string;
      targetUserName: string;
      targetUserAvatar?: string | null;
      callType: 'audio' | 'video';
      chatId?: string;
    }) => {
      if (!user?.id) return;

      const callId = crypto.randomUUID();
      const payload: CallSignalPayload = {
        callId,
        callerId: user.id,
        callerName: user.user_metadata?.full_name || user.email?.split('@')[0] || 'User',
        callerAvatar: user.user_metadata?.avatar_url,
        targetUserId: params.targetUserId,
        callType: params.callType,
        chatId: params.chatId,
        timestamp: Date.now(),
      };

      setActiveCallSession({
        callId,
        isCaller: true,
        callType: params.callType,
        targetUserId: params.targetUserId,
        peerName: params.targetUserName,
        peerAvatar: params.targetUserAvatar,
        chatId: params.chatId,
      });

      try {
        await callSignalingService.sendIncomingCall(payload);
      } catch (err) {
        toast.error('Failed to initiate call');
        setActiveCallSession(null);
      }
    },
    [user]
  );

  const acceptIncomingCall = useCallback(() => {
    if (!incomingCall) return;

    const session = {
      callId: incomingCall.callId,
      isCaller: false,
      callType: incomingCall.callType,
      targetUserId: incomingCall.callerId,
      peerName: incomingCall.callerName,
      peerAvatar: incomingCall.callerAvatar,
      chatId: incomingCall.chatId,
    };

    void callSignalingService.sendCallResponse(incomingCall.callId, 'accepted');
    setActiveCallSession(session);
    setIncomingCall(null);
  }, [incomingCall]);

  const declineIncomingCall = useCallback(() => {
    if (!incomingCall) return;
    void callSignalingService.sendCallResponse(incomingCall.callId, 'declined');
    setIncomingCall(null);
  }, [incomingCall]);

  const endActiveCall = useCallback(() => {
    if (activeCallSession) {
      void callSignalingService.sendCallResponse(activeCallSession.callId, 'ended');
      setActiveCallSession(null);
    }
  }, [activeCallSession]);

  return {
    incomingCall,
    activeCallSession,
    startCall,
    acceptIncomingCall,
    declineIncomingCall,
    endActiveCall,
  };
}
