import { supabase } from '@/lib/supabase';
import type { Message } from '@/types';

export interface PersonalChatSummary {
  id: string;
  is_group: boolean;
  name: string | null;
  avatar_url: string | null;
  updated_at: string;
  is_muted: boolean;
  is_pinned: boolean;
  is_archived: boolean;
  last_read_at: string | null;
  unread_count: number;
  other_user: {
    id: string;
    full_name: string;
    avatar_url: string | null;
    phone: string | null;
    username: string | null;
    about: string | null;
    last_seen_at: string | null;
  } | null;
  last_message: {
    content: string;
    created_at: string;
    sender_id: string;
  } | null;
}

export interface PersonalMessageWithSender extends Message {
  sender: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
}

export const personalChatService = {
  async getMyPersonalChats(userId: string): Promise<PersonalChatSummary[]> {
    // 1. High-Performance Single-RPC Call (Ported from D:\HRMSWeb chat_my_conversations)
    try {
      const { data: rpcData, error: rpcError } = await (supabase as unknown as {
        rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data: PersonalChatSummary[] | null; error: unknown }>;
      }).rpc('personal_my_chats', { p_user_id: userId });

      if (!rpcError && rpcData && Array.isArray(rpcData)) {
        return rpcData.map((c) => ({
          ...c,
          unread_count: Number(c.unread_count || 0),
        }));
      }
    } catch {
      // Fallback below if RPC is not yet registered on remote DB
    }

    // 2. Resilient Fallback
    const db = supabase as unknown as {
      from: (t: string) => {
        select: (c: string) => {
          eq: (c: string, v: string) => Promise<{ data: unknown[]; error: unknown }>;
        };
      };
    };

    const { data: myRows, error } = await db
      .from('personal_chat_members')
      .select('chat_id, last_read_at, is_muted, is_pinned, is_archived, personal_chats(*)')
      .eq('user_id', userId);

    if (error) throw error;
    const rows = (myRows || []) as Array<{
      chat_id: string;
      last_read_at: string | null;
      is_muted: boolean;
      is_pinned: boolean;
      is_archived: boolean;
      personal_chats: {
        id: string;
        is_group: boolean;
        name: string | null;
        avatar_url: string | null;
        updated_at: string;
      } | null;
    }>;

    const results = await Promise.all(
      rows
        .filter((r) => r.personal_chats)
        .map(async (r) => {
          const chat = r.personal_chats!;
          let otherUser: PersonalChatSummary['other_user'] = null;

          if (!chat.is_group) {
            const { data: otherRows } = await (supabase as unknown as {
              from: (t: string) => {
                select: (c: string) => {
                  eq: (c: string, v: string) => {
                    neq: (c: string, v: string) => {
                      limit: (n: number) => Promise<{ data: unknown[] }>;
                    };
                  };
                };
              };
            })
              .from('personal_chat_members')
              .select(
                'profiles(id, full_name, avatar_url, phone, username, about, last_seen_at)'
              )
              .eq('chat_id', chat.id)
              .neq('user_id', userId)
              .limit(1);

            const first = (otherRows?.[0] as { profiles?: PersonalChatSummary['other_user'] } | undefined)
              ?.profiles;
            if (first) otherUser = first;
          }

          const { data: latestMsgs } = await supabase
            .from('messages')
            .select('content, created_at, sender_id')
            .eq('personal_chat_id' as unknown as 'channel_id', chat.id)
            .eq('is_deleted', false)
            .order('created_at', { ascending: false })
            .limit(1);

          let unreadCount = 0;
          let countQ = supabase
            .from('messages')
            .select('id', { count: 'exact', head: true })
            .eq('personal_chat_id' as unknown as 'channel_id', chat.id)
            .eq('is_deleted', false)
            .neq('sender_id', userId);
          if (r.last_read_at) {
            countQ = countQ.gt('created_at', r.last_read_at);
          }
          const { count } = await countQ;
          unreadCount = count ?? 0;

          return {
            id: chat.id,
            is_group: chat.is_group,
            name: chat.name,
            avatar_url: chat.avatar_url,
            updated_at: chat.updated_at,
            is_muted: r.is_muted,
            is_pinned: r.is_pinned,
            is_archived: r.is_archived,
            last_read_at: r.last_read_at,
            unread_count: unreadCount,
            other_user: otherUser,
            last_message: latestMsgs?.[0] ?? null,
          };
        })
    );

    return results.sort((a, b) => {
      if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
      const tA = a.last_message?.created_at ?? a.updated_at;
      const tB = b.last_message?.created_at ?? b.updated_at;
      return new Date(tB).getTime() - new Date(tA).getTime();
    });
  },

  async findUserByPhoneOrUsername(query: string, excludeUserId: string) {
    const clean = query.trim();
    if (!clean) return [];

    const usernameClean = clean.replace(/^@/, '').toLowerCase();
    const digits = clean.replace(/\D/g, '');

    const filters: string[] = [`username.ilike.%${usernameClean}%`, `full_name.ilike.%${clean}%`];
    if (digits.length >= 4) {
      filters.push(`phone.ilike.%${digits}%`);
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, avatar_url, phone, username, about')
      .neq('id', excludeUserId)
      .or(filters.join(','))
      .limit(15);

    if (error) throw error;
    return (data || []) as Array<{
      id: string;
      full_name: string;
      avatar_url: string | null;
      phone: string | null;
      username?: string | null;
      about?: string | null;
    }>;
  },

  async startPersonalChat(otherUserId: string): Promise<string> {
    try {
      const { data, error } = await (supabase as unknown as {
        rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: string; error: unknown }>;
      }).rpc('personal_start_direct', { p_other_user_id: otherUserId });

      if (!error && data) return data;
    } catch {
      // Fallback to legacy function name
    }

    const { data, error } = await (supabase as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: string; error: unknown }>;
    }).rpc('start_personal_chat', { p_other_user_id: otherUserId });

    if (error) throw error;
    return data;
  },

  async createGroupChat(name: string, memberIds: string[], avatarUrl?: string): Promise<string> {
    const { data, error } = await (supabase as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: string; error: unknown }>;
    }).rpc('personal_create_group', {
      p_name: name,
      p_member_ids: memberIds,
      p_avatar_url: avatarUrl || null,
    });

    if (error) throw error;
    return data;
  },

  async getMessages(chatId: string, limit = 50): Promise<PersonalMessageWithSender[]> {
    const { data, error } = await supabase
      .from('messages')
      .select('*, sender:profiles!messages_sender_id_fkey(id, full_name, avatar_url)')
      .eq('personal_chat_id' as unknown as 'channel_id', chatId)
      .is('parent_id', null)
      .eq('is_deleted', false)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return (data as unknown as PersonalMessageWithSender[]) || [];
  },

  async sendMessage(
    chatId: string,
    senderId: string,
    content: string,
    type: Message['type'] = 'text'
  ) {
    const { data, error } = await supabase
      .from('messages')
      .insert({
        personal_chat_id: chatId,
        sender_id: senderId,
        content,
        type,
      } as unknown as never)
      .select()
      .single();

    if (error) throw error;
    return data as Message;
  },

  async markRead(chatId: string, userId: string) {
    await (supabase as unknown as {
      from: (t: string) => {
        update: (v: unknown) => {
          eq: (c: string, v: string) => { eq: (c: string, v: string) => Promise<unknown> };
        };
      };
    })
      .from('personal_chat_members')
      .update({ last_read_at: new Date().toISOString() })
      .eq('chat_id', chatId)
      .eq('user_id', userId);
  },

  async blockUser(blockerId: string, blockedId: string) {
    const { error } = await (supabase as unknown as {
      from: (t: string) => { upsert: (v: unknown, o: unknown) => Promise<{ error: unknown }> };
    })
      .from('blocks')
      .upsert(
        { blocker_id: blockerId, blocked_id: blockedId },
        { onConflict: 'blocker_id,blocked_id' }
      );
    if (error) throw error;
  },

  async unblockUser(blockerId: string, blockedId: string) {
    const { error } = await supabase
      .from('blocks' as unknown as 'profiles')
      .delete()
      .match({ blocker_id: blockerId, blocked_id: blockedId });
    if (error) throw error;
  },

  async getBlockStatus(
    userId: string,
    otherUserId: string
  ): Promise<{ iBlocked: boolean; theyBlocked: boolean }> {
    const { data, error } = await (supabase as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          or: (f: string) => Promise<{
            data: Array<{ blocker_id: string; blocked_id: string }> | null;
            error: unknown;
          }>;
        };
      };
    })
      .from('blocks')
      .select('blocker_id, blocked_id')
      .or(
        `and(blocker_id.eq.${userId},blocked_id.eq.${otherUserId}),and(blocker_id.eq.${otherUserId},blocked_id.eq.${userId})`
      );

    if (error || !data) return { iBlocked: false, theyBlocked: false };

    const iBlocked = data.some((r) => r.blocker_id === userId && r.blocked_id === otherUserId);
    const theyBlocked = data.some((r) => r.blocker_id === otherUserId && r.blocked_id === userId);
    return { iBlocked, theyBlocked };
  },

  async getBlockedUsers(userId: string) {
    const { data: blockRows, error } = await (supabase as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          eq: (c: string, v: string) => Promise<{
            data: Array<{ id: string; blocked_id: string; created_at: string }> | null;
            error: unknown;
          }>;
        };
      };
    })
      .from('blocks')
      .select('id, blocked_id, created_at')
      .eq('blocker_id', userId);

    if (error || !blockRows || blockRows.length === 0) return [];

    const blockedIds = blockRows.map((b) => b.blocked_id);
    const { data: userProfiles } = await supabase
      .from('profiles')
      .select('id, full_name, username, avatar_url, phone, about')
      .in('id', blockedIds);

    return (userProfiles || []).map((p) => {
      const match = blockRows.find((b) => b.blocked_id === p.id);
      return {
        ...p,
        blocked_at: match?.created_at,
      };
    });
  },

  async reportUser(reporterId: string, reportedUserId: string, reason: string) {
    const { error } = await (supabase as unknown as {
      from: (t: string) => { insert: (v: unknown) => Promise<{ error: unknown }> };
    })
      .from('reports')
      .insert({
        reporter_id: reporterId,
        reported_user_id: reportedUserId,
        reason,
      });
    if (error) throw error;
  },

  subscribeToPersonalChat(
    chatId: string,
    callback: (payload: { eventType: string; new: Record<string, unknown> }) => void
  ) {
    return supabase
      .channel(`personal-chat-${chatId}-${crypto.randomUUID().slice(0, 8)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `personal_chat_id=eq.${chatId}`,
        },
        (payload) => callback(payload as unknown as { eventType: string; new: Record<string, unknown> })
      )
      .subscribe();
  },
};
