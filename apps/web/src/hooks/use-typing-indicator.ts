import { useEffect, useRef, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import type { RealtimeChannel } from '@supabase/supabase-js';

interface TypingUser {
  userId: string;
  name: string;
  expiresAt: number;
}

export function useTypingIndicator(
  roomKey: string | undefined,
  currentUserId: string | undefined,
  currentUserName: string
) {
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastSentRef = useRef(0);

  useEffect(() => {
    if (!roomKey || !currentUserId) return;

    const ch = supabase.channel(`typing:${roomKey}`);
    ch.on('broadcast', { event: 'typing' }, ({ payload }) => {
      const p = payload as { userId?: string; name?: string };
      if (!p?.userId || p.userId === currentUserId) return;

      const expiresAt = Date.now() + 3500;
      setTypingUsers((prev) => {
        const filtered = prev.filter((u) => u.userId !== p.userId);
        return [...filtered, { userId: p.userId!, name: p.name || 'Someone', expiresAt }];
      });
    }).subscribe();

    channelRef.current = ch;

    const interval = setInterval(() => {
      const now = Date.now();
      setTypingUsers((prev) => {
        const active = prev.filter((u) => u.expiresAt > now);
        return active.length === prev.length ? prev : active;
      });
    }, 1000);

    return () => {
      clearInterval(interval);
      void supabase.removeChannel(ch);
      channelRef.current = null;
      setTypingUsers([]);
    };
  }, [roomKey, currentUserId]);

  const notifyTyping = useCallback(() => {
    if (!channelRef.current || !currentUserId) return;
    const now = Date.now();
    if (now - lastSentRef.current < 1800) return;
    lastSentRef.current = now;
    void channelRef.current.send({
      type: 'broadcast',
      event: 'typing',
      payload: { userId: currentUserId, name: currentUserName },
    });
  }, [currentUserId, currentUserName]);

  const typingText =
    typingUsers.length === 0
      ? ''
      : typingUsers.length === 1
      ? `${typingUsers[0].name} is typing...`
      : typingUsers.length === 2
      ? `${typingUsers[0].name} and ${typingUsers[1].name} are typing...`
      : `${typingUsers[0].name} and ${typingUsers.length - 1} others are typing...`;

  return { typingUsers, typingText, notifyTyping };
}
