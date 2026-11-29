import { useEffect, useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { dmService, type MessageWithSender } from '@/services/dm.service';
import { useAuth } from '@/hooks/use-auth';
import { markMessagesRead } from '@/services/message-receipts.service';

const PAGE_SIZE = 50;

export function useDMMessages(conversationId: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [messages, setMessages] = useState<MessageWithSender[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const cursorRef = useRef<string | undefined>(undefined);

  // Initial load
  const loadInitial = useCallback(async () => {
    if (!conversationId) return;
    setLoading(true);
    cursorRef.current = undefined;
    try {
      const rows = await dmService.getConversationMessages(conversationId, PAGE_SIZE);
      const ordered = [...rows].reverse();
      setMessages(ordered);
      setHasMore(rows.length === PAGE_SIZE);
      if (rows.length > 0) {
        cursorRef.current = rows[rows.length - 1].created_at;
      }
      const ids = ordered.map((m) => m.id).filter(Boolean);
      if (ids.length) markMessagesRead(ids).catch(() => {});
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  // Load older messages (infinite scroll upward)
  const loadMore = useCallback(async () => {
    if (!conversationId || loadingMore || !hasMore || !cursorRef.current) return;
    setLoadingMore(true);
    try {
      const rows = await dmService.getConversationMessages(conversationId, PAGE_SIZE, cursorRef.current);
      const ordered = [...rows].reverse();
      setMessages((prev) => [...ordered, ...prev]);
      setHasMore(rows.length === PAGE_SIZE);
      if (rows.length > 0) {
        cursorRef.current = rows[rows.length - 1].created_at;
      }
    } finally {
      setLoadingMore(false);
    }
  }, [conversationId, loadingMore, hasMore]);

  useEffect(() => {
    setMessages([]);
    loadInitial();
  }, [loadInitial]);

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
      loadInitial();
      if (user?.id) {
        dmService.markDMRead(conversationId, user.id).catch(console.error);
      }
    });

    return () => {
      channel.unsubscribe();
    };
  }, [conversationId, queryClient, user?.id, loadInitial]);

  return { messages, loading, loadingMore, hasMore, loadMore, refetch: loadInitial };
}
