import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { dmService } from '@/services/dm.service';
import { useAuth } from '@/hooks/use-auth';

export function useDMMessages(conversationId: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const query = useQuery({
    queryKey: ['dm-messages', conversationId],
    queryFn: () => dmService.getConversationMessages(conversationId, 50),
    enabled: !!conversationId,
    staleTime: 1000 * 30,
  });

  // Mark as read on mount
  useEffect(() => {
    if (conversationId && user?.id) {
      dmService.markDMRead(conversationId, user.id).catch(console.error);
    }
  }, [conversationId, user?.id]);

  // Realtime subscription
  useEffect(() => {
    if (!conversationId) return;

    const channel = dmService.subscribeToConversation(conversationId, () => {
      queryClient.invalidateQueries({ queryKey: ['dm-messages', conversationId] });
      // Also mark read when new messages come in
      if (user?.id) {
        dmService.markDMRead(conversationId, user.id).catch(console.error);
      }
    });

    return () => {
      channel.unsubscribe();
    };
  }, [conversationId, queryClient, user?.id]);

  return query;
}
