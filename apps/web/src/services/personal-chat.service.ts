import { supabase } from '@/lib/supabase';
import type { Message } from '@/types';

export interface PersonalChatSummary {
  id: string;
  is_group: boolean;
  name: string | null;
  avatar_url: string | null;
  disappearing_seconds?: number | null;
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

export interface UserStoryItem {
  id: string;
  user_id: string;
  media_url: string | null;
  caption: string | null;
  created_at: string;
  expires_at: string;
  profile?: {
    id: string;
    full_name: string;
    avatar_url: string | null;
    username: string | null;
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

    if (error) {
      console.warn('Error fetching personal_chat_members fallback:', error);
      return [];
    }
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

  async findUserForChat(query: string, excludeUserId: string) {
    const clean = query.trim();
    if (!clean) {
      // Return top available users so the user does not face an empty search view
      const { data } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url, phone, username, about')
        .neq('id', excludeUserId)
        .order('full_name', { ascending: true })
        .limit(15);

      return (data || []) as Array<{
        id: string;
        full_name: string;
        avatar_url: string | null;
        phone: string | null;
        username?: string | null;
        about?: string | null;
      }>;
    }

    const usernameClean = clean.replace(/^@/, '').toLowerCase();
    const isEmail = clean.includes('@') && clean.includes('.');

    // Strictly search by @username (prefix/exact) or full_name (no phone number matching)
    const filters: string[] = [`username.ilike.%${usernameClean}%`, `full_name.ilike.%${clean}%`];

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

  async findUserByPhoneOrUsername(query: string, excludeUserId: string) {
    return this.findUserForChat(query, excludeUserId);
  },

  async getChatDetails(chatId: string, userId: string): Promise<PersonalChatSummary | null> {
    try {
      const db = supabase as unknown as {
        from: (t: string) => {
          select: (c?: string) => {
            eq: (c: string, v: string) => {
              maybeSingle: () => Promise<{ data: any; error: any }>;
              neq?: (c: string, v: string) => {
                limit: (n: number) => Promise<{ data: any; error: any }>;
              };
            };
          };
        };
      };

      const { data: chat, error } = await db
        .from('personal_chats')
        .select('*')
        .eq('id', chatId)
        .maybeSingle();

      if (error || !chat) return null;

      let otherUser: PersonalChatSummary['other_user'] = null;
      if (!chat.is_group) {
        const { data: memberRows } = await db
          .from('personal_chat_members')
          .select('profiles(id, full_name, avatar_url, phone, username, about, last_seen_at)')
          .eq('chat_id', chatId)
          .neq!('user_id', userId)
          .limit(1);

        const first = (memberRows?.[0] as unknown as { profiles?: PersonalChatSummary['other_user'] } | undefined)?.profiles;
        if (first) otherUser = first;
      }

      const { data: myMembership } = await (supabase as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            eq: (c: string, v: string) => {
              eq: (c: string, v: string) => {
                maybeSingle: () => Promise<{ data: Record<string, unknown> | null }>;
              };
            };
          };
        };
      })
        .from('personal_chat_members')
        .select('last_read_at, is_muted, is_pinned, is_archived')
        .eq('chat_id', chatId)
        .eq('user_id', userId)
        .maybeSingle();

      return {
        id: chat.id,
        is_group: Boolean(chat.is_group),
        name: chat.name ?? null,
        avatar_url: chat.avatar_url ?? null,
        disappearing_seconds: (chat.disappearing_seconds as number | null) ?? 0,
        updated_at: chat.updated_at,
        is_muted: Boolean(myMembership?.is_muted),
        is_pinned: Boolean(myMembership?.is_pinned),
        is_archived: Boolean(myMembership?.is_archived),
        last_read_at: (myMembership?.last_read_at as string | null) ?? null,
        unread_count: 0,
        other_user: otherUser,
        last_message: null,
      };
    } catch (err) {
      console.error('Failed to get personal chat details:', err);
      return null;
    }
  },

  async startPersonalChat(otherUserId: string): Promise<string> {
    // 1. Try modern personal_start_direct RPC
    try {
      const { data, error } = await (supabase as unknown as {
        rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: string; error: unknown }>;
      }).rpc('personal_start_direct', { p_other_user_id: otherUserId });

      if (!error && data) return data;
    } catch {
      // Fallback
    }

    // 2. Try legacy start_personal_chat RPC
    try {
      const { data, error } = await (supabase as unknown as {
        rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: string; error: unknown }>;
      }).rpc('start_personal_chat', { p_other_user_id: otherUserId });

      if (!error && data) return data;
    } catch {
      // Fallback
    }

    // 3. Resilient client-side fallback (direct table inserts)
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Authentication required');

    // Check existing 1:1 chat between user.id and otherUserId
    const { data: myMemberships } = await supabase
      .from('personal_chat_members')
      .select('chat_id')
      .eq('user_id', user.id);

    const myChatIds = (myMemberships || []).map((m: { chat_id: string }) => m.chat_id);
    if (myChatIds.length > 0) {
      const { data: existingOther } = await supabase
        .from('personal_chat_members')
        .select('chat_id, personal_chats!inner(is_group)')
        .eq('user_id', otherUserId)
        .in('chat_id', myChatIds)
        .eq('personal_chats.is_group', false)
        .limit(1);

      if (existingOther && existingOther.length > 0) {
        return existingOther[0].chat_id;
      }
    }

    // Create new personal chat
    const { data: newChat, error: chatErr } = await supabase
      .from('personal_chats')
      .insert({ is_group: false, created_by: user.id })
      .select('id')
      .single();

    if (chatErr || !newChat) throw chatErr || new Error('Failed to create personal chat');

    // Add both members
    const { error: memErr } = await supabase
      .from('personal_chat_members')
      .insert([
        { chat_id: newChat.id, user_id: user.id, role: 'admin' },
        { chat_id: newChat.id, user_id: otherUserId, role: 'member' },
      ]);

    if (memErr) throw memErr;
    return newChat.id;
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
    type: Message['type'] = 'text',
    disappearingSeconds?: number | null
  ) {
    const expiresAt =
      disappearingSeconds && disappearingSeconds > 0
        ? new Date(Date.now() + disappearingSeconds * 1000).toISOString()
        : null;

    const { data, error } = await supabase
      .from('messages')
      .insert({
        personal_chat_id: chatId,
        sender_id: senderId,
        content,
        type,
        ...(expiresAt ? { expires_at: expiresAt } : {}),
      } as unknown as never)
      .select()
      .single();

    if (error) throw error;
    return data as Message;
  },

  async updateDisappearingTimer(chatId: string, seconds: number) {
    const { error } = await (supabase as unknown as {
      from: (t: string) => {
        update: (v: Record<string, unknown>) => { eq: (c: string, v: string) => Promise<{ error: unknown }> };
      };
    })
      .from('personal_chats')
      .update({ disappearing_seconds: seconds })
      .eq('id', chatId);
    if (error) throw error;
  },

  async togglePinChat(chatId: string, userId: string, isPinned: boolean) {
    const { error } = await (supabase as unknown as {
      from: (t: string) => {
        update: (v: Record<string, unknown>) => {
          eq: (c: string, v: string) => { eq: (c: string, v: string) => Promise<{ error: unknown }> };
        };
      };
    })
      .from('personal_chat_members')
      .update({ is_pinned: isPinned })
      .eq('chat_id', chatId)
      .eq('user_id', userId);
    if (error) throw error;
  },

  async toggleMuteChat(chatId: string, userId: string, isMuted: boolean) {
    const { error } = await (supabase as unknown as {
      from: (t: string) => {
        update: (v: Record<string, unknown>) => {
          eq: (c: string, v: string) => { eq: (c: string, v: string) => Promise<{ error: unknown }> };
        };
      };
    })
      .from('personal_chat_members')
      .update({ is_muted: isMuted })
      .eq('chat_id', chatId)
      .eq('user_id', userId);
    if (error) throw error;
  },

  async getActiveStories(): Promise<UserStoryItem[]> {
    const { data, error } = await (supabase as unknown as {
      from: (t: string) => {
        select: (c: string) => {
          gt: (c: string, v: string) => {
            order: (c: string, o: { ascending: boolean }) => Promise<{ data: UserStoryItem[] | null; error: unknown }>;
          };
        };
      };
    })
      .from('user_stories')
      .select('*, profile:profiles!user_stories_user_id_fkey(id, full_name, avatar_url, username)')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('getActiveStories join error, falling back:', error);
      const { data: rawStories } = await (supabase as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            gt: (c: string, v: string) => {
              order: (c: string, o: { ascending: boolean }) => Promise<{ data: UserStoryItem[] | null }>;
            };
          };
        };
      })
        .from('user_stories')
        .select('*')
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false });
      return rawStories || [];
    }

    return (data || []).map((item) => ({
      ...item,
      profile: Array.isArray(item.profile) ? (item.profile[0] ?? null) : item.profile,
    }));
  },

  async createStory(userId: string, caption: string, file?: File): Promise<UserStoryItem> {
    let mediaUrl: string | null = null;
    if (file) {
      if (file.size > 15 * 1024 * 1024) {
        throw new Error('Status media exceeds the 15 MB limit.');
      }
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${userId}/${Date.now()}-${safeName}`;
      const { error: uploadErr } = await supabase.storage
        .from('stories')
        .upload(path, file, {
          contentType: file.type || 'application/octet-stream',
          upsert: false,
        });
      if (uploadErr) throw uploadErr;
      const { data: pub } = supabase.storage.from('stories').getPublicUrl(path);
      mediaUrl = pub.publicUrl;
    }

    const { data, error } = await (supabase as unknown as {
      from: (t: string) => {
        insert: (v: Record<string, unknown>) => {
          select: (c: string) => { single: () => Promise<{ data: UserStoryItem; error: unknown }> };
        };
      };
    })
      .from('user_stories')
      .insert({
        user_id: userId,
        caption: caption.trim() || null,
        media_url: mediaUrl,
      })
      .select('*, profile:profiles!user_stories_user_id_fkey(id, full_name, avatar_url, username)')
      .single();

    if (error) throw error;
    return {
      ...data,
      profile: Array.isArray(data.profile) ? (data.profile[0] ?? null) : data.profile,
    };
  },

  async deleteStory(storyId: string): Promise<void> {
    const { error } = await (supabase as unknown as {
      from: (t: string) => { delete: () => { eq: (c: string, v: string) => Promise<{ error: unknown }> } };
    })
      .from('user_stories')
      .delete()
      .eq('id', storyId);
    if (error) throw error;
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
