import { useEffect, useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { dmService, type MessageWithSender } from '@/services/dm.service';
import { useAuth } from '@/hooks/use-auth';
import { markMessagesRead } from '@/services/message-receipts.service';
import { claimNotification, playChime } from '@/lib/chat-notify';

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
    void loadInitial();
  }, [loadInitial]);

  // Mark as read on mount
  useEffect(() => {
    if (conversationId && user?.id) {
      dmService.markDMRead(conversationId, user.id).catch(console.error);
    }
  }, [conversationId, user?.id]);

  // Incremental realtime subscription (avoids re-fetching 50 rows on every message)
  useEffect(() => {
    if (!conversationId) return;

    const channel = dmService.subscribeToConversation(conversationId, async (payload) => {
      if (payload.eventType === 'INSERT') {
        const raw = payload.new as unknown as MessageWithSender;
        if (raw.parent_id) return;

        let hydrated = raw;
        if (!hydrated.sender && hydrated.sender_id) {
          const { data: senderProfile } = await supabase
            .from('profiles')
            .select('id, full_name, avatar_url, status, status_message')
            .eq('id', hydrated.sender_id)
            .maybeSingle();
          if (senderProfile) {
            hydrated = { ...hydrated, sender: senderProfile };
          }
        }

        setMessages((prev) => {
          if (prev.some((m) => m.id === hydrated.id)) return prev;
          return [...prev, hydrated];
        });

        if (hydrated.sender_id !== user?.id) {
          void claimNotification(hydrated.id).then((claimed) => {
            if (claimed) playChime();
          });
          if (hydrated.id) markMessagesRead([hydrated.id]).catch(() => {});
          if (user?.id) dmService.markDMRead(conversationId, user.id).catch(console.error);
        }
        void queryClient.invalidateQueries({ queryKey: ['dm-unread', conversationId] });
      } else if (payload.eventType === 'UPDATE') {
        const updated = payload.new as unknown as MessageWithSender;
        setMessages((prev) =>
          prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m))
        );
      } else if (payload.eventType === 'DELETE') {
        const deleted = payload.old as { id: string };
        setMessages((prev) => prev.filter((m) => m.id !== deleted.id));
      }
    });

    return () => {
      void channel.unsubscribe();
    };
  }, [conversationId, queryClient, user?.id]);

  return { messages, loading, loadingMore, hasMore, loadMore, refetch: loadInitial };
}
