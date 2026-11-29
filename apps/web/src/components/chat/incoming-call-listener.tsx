import React from 'react';
import { useCallManager } from '@/hooks/use-call-manager';
import { IncomingCallDialog } from '@/components/chat/incoming-call-dialog';
import { WhatsAppCallModal } from '@/components/chat/whatsapp-call-modal';

export function IncomingCallListener() {
  const {
    incomingCall,
    activeCallSession,
    acceptIncomingCall,
    declineIncomingCall,
    endActiveCall,
  } = useCallManager();

  return (
    <>
      <IncomingCallDialog
        call={incomingCall}
        onAccept={acceptIncomingCall}
        onDecline={declineIncomingCall}
      />

      {activeCallSession && (
        <WhatsAppCallModal
          open={!!activeCallSession}
          onClose={endActiveCall}
          callId={activeCallSession.callId}
          isCaller={activeCallSession.isCaller}
          type={activeCallSession.callType}
          contactName={activeCallSession.peerName}
          contactAvatarUrl={activeCallSession.peerAvatar}
        />
      )}
    </>
  );
}
