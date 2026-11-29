import { useEffect, useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { channelService, type MessageWithProfile } from '@/services/channel.service';
import { useAuth } from '@/hooks/use-auth';
import { markMessagesRead } from '@/services/message-receipts.service';

const PAGE_SIZE = 50;

export function useChannelMessages(channelId: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [messages, setMessages] = useState<MessageWithProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const cursorRef = useRef<string | undefined>(undefined);

  // Initial load
  const loadInitial = useCallback(async () => {
    if (!channelId) return;
    setLoading(true);
    cursorRef.current = undefined;
    try {
      const rows = await channelService.getChannelMessages(channelId, PAGE_SIZE);
      // Service returns newest-first; reverse for display
      const ordered = [...rows].reverse();
      setMessages(ordered);
      setHasMore(rows.length === PAGE_SIZE);
      // cursor = oldest message
      if (rows.length > 0) {
        cursorRef.current = rows[rows.length - 1].created_at;
      }
      // Mark all visible messages read
      const ids = ordered.map((m) => m.id).filter(Boolean);
      if (ids.length) markMessagesRead(ids).catch(() => {});
    } finally {
      setLoading(false);
    }
  }, [channelId]);

  // Load older messages (infinite scroll upward)
  const loadMore = useCallback(async () => {
    if (!channelId || loadingMore || !hasMore || !cursorRef.current) return;
    setLoadingMore(true);
    try {
      const rows = await channelService.getChannelMessages(channelId, PAGE_SIZE, cursorRef.current);
      const ordered = [...rows].reverse();
      setMessages((prev) => [...ordered, ...prev]);
      setHasMore(rows.length === PAGE_SIZE);
      if (rows.length > 0) {
        cursorRef.current = rows[rows.length - 1].created_at;
      }
    } finally {
      setLoadingMore(false);
    }
  }, [channelId, loadingMore, hasMore]);

  useEffect(() => {
    setMessages([]);
    loadInitial();
  }, [loadInitial]);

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
      if (payload.eventType === 'INSERT') {
        const newMsg = payload.new as MessageWithProfile;
        setMessages((prev) => {
          // Avoid duplicates
          if (prev.some((m) => m.id === newMsg.id)) return prev;
          return [...prev, newMsg];
        });
        // Mark new message read
        if (newMsg.id && newMsg.sender_id !== user?.id) {
          markMessagesRead([newMsg.id]).catch(() => {});
        }
        queryClient.invalidateQueries({ queryKey: ['channel-unread', channelId] });
      } else if (payload.eventType === 'UPDATE') {
        const updated = payload.new as MessageWithProfile;
        setMessages((prev) =>
          prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m))
        );
      } else if (payload.eventType === 'DELETE') {
        const deleted = payload.old as { id: string };
        setMessages((prev) => prev.filter((m) => m.id !== deleted.id));
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [channelId, queryClient, user?.id]);

  return { messages, loading, loadingMore, hasMore, loadMore, refetch: loadInitial };
}
