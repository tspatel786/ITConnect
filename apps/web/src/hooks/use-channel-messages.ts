import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { channelService } from '@/services/channel.service';
import { useAuth } from '@/hooks/use-auth';

export function useChannelMessages(channelId: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const query = useQuery({
    queryKey: ['channel-messages', channelId],
    queryFn: () => channelService.getChannelMessages(channelId, 50),
    enabled: !!channelId,
    staleTime: 1000 * 30,
  });

  // Mark channel as read on mount / channel change
  useEffect(() => {
    if (channelId && user?.id) {
      channelService.markChannelRead(channelId, user.id).catch(console.error);
    }
  }, [channelId, user?.id]);

  // Real-time subscription
  useEffect(() => {
    if (!channelId) return;

    const subscription = channelService.subscribeToChannel(channelId, (payload) => {
      if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE' || payload.eventType === 'DELETE') {
        queryClient.invalidateQueries({ queryKey: ['channel-messages', channelId] });
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [channelId, queryClient]);

  return query;
}
