import { supabase } from '@/lib/supabase';
import type { Channel, ChannelMember, Message, MessageReaction } from '@/types';

export interface MessageWithProfile extends Message {
  sender: {
    id: string;
    full_name: string | null;
    avatar_url: string | null;
  } | null;
}

export interface ChannelMemberWithProfile extends ChannelMember {
  profile: {
    id: string;
    full_name: string | null;
    username: string | null;
    avatar_url: string | null;
    status_message: string | null;
  } | null;
  presence?: {
    status: 'online' | 'offline' | 'away' | 'dnd';
    last_seen_at: string;
  } | null;
}

export const channelService = {
  async getChannel(channelId: string): Promise<Channel | null> {
    const { data, error } = await supabase
      .from('channels')
      .select('*')
      .eq('id', channelId)
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  async getChannelMessages(
    channelId: string,
    limit = 50,
    before?: string
  ): Promise<MessageWithProfile[]> {
    let query = supabase
      .from('messages')
      .select(
        `
        *,
        sender:profiles!messages_sender_id_fkey(id, full_name, avatar_url)
      `
      )
      .eq('channel_id', channelId)
      .is('parent_id', null)
      .eq('is_deleted', false)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (before) {
      query = query.lt('created_at', before);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data as unknown as MessageWithProfile[]) || [];
  },

  async sendMessage(
    channelId: string,
    senderId: string,
    content: string,
    type: Message['type'] = 'text'
  ): Promise<Message> {
    const { data, error } = await supabase
      .from('messages')
      .insert({
        channel_id: channelId,
        sender_id: senderId,
        content,
        type,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async markChannelRead(channelId: string, userId: string): Promise<void> {
    const { error } = await supabase.from('channel_members').upsert(
      {
        channel_id: channelId,
        user_id: userId,
        last_read_at: new Date().toISOString(),
      },
      { onConflict: 'channel_id,user_id' }
    );

    if (error) throw error;
  },

  async getChannelMembers(channelId: string): Promise<ChannelMemberWithProfile[]> {
    const { data, error } = await supabase
      .from('channel_members')
      .select(
        `
        *,
        profile:profiles!channel_members_user_id_fkey(id, full_name, username, avatar_url, status_message)
      `
      )
      .eq('channel_id', channelId);

    if (error) throw error;
    const rows = (data as unknown as ChannelMemberWithProfile[]) || [];
    const userIds = rows.map((r) => r.user_id);

    const { data: presences } =
      userIds.length > 0
        ? await supabase
            .from('user_presence')
            .select('user_id, status, last_seen_at')
            .in('user_id', userIds)
        : { data: [] };

    const presenceMap = new Map(
      (presences || []).map((p) => [p.user_id, { status: p.status, last_seen_at: p.last_seen_at }])
    );

    return rows.map((r) => ({
      ...r,
      presence: presenceMap.get(r.user_id) ?? null,
    }));
  },

  async joinChannel(channelId: string, userId: string): Promise<void> {
    const { error } = await supabase.from('channel_members').upsert(
      {
        channel_id: channelId,
        user_id: userId,
        role: 'member',
        last_read_at: new Date().toISOString(),
      },
      { onConflict: 'channel_id,user_id', ignoreDuplicates: true }
    );
    if (error) throw error;
  },

  async addMembers(channelId: string, userIds: string[]): Promise<void> {
    if (userIds.length === 0) return;
    const rows = userIds.map((user_id) => ({
      channel_id: channelId,
      user_id,
      role: 'member' as const,
    }));
    const { error } = await supabase
      .from('channel_members')
      .upsert(rows, { onConflict: 'channel_id,user_id', ignoreDuplicates: true });
    if (error) throw error;
  },

  async getReplyCounts(messageIds: string[]): Promise<Record<string, number>> {
    if (messageIds.length === 0) return {};
    const { data, error } = await supabase
      .from('messages')
      .select('parent_id')
      .in('parent_id', messageIds)
      .eq('is_deleted', false);
    if (error) throw error;
    const counts: Record<string, number> = {};
    for (const row of data || []) {
      if (row.parent_id) {
        counts[row.parent_id] = (counts[row.parent_id] || 0) + 1;
      }
    }
    return counts;
  },

  subscribeToChannel(
    channelId: string,
    callback: (payload: {
      eventType: 'INSERT' | 'UPDATE' | 'DELETE';
      new: Partial<Message>;
      old: Partial<Message>;
    }) => void
  ) {
    return supabase
      .channel(`channel-messages-${channelId}-${crypto.randomUUID().slice(0, 8)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `channel_id=eq.${channelId}`,
        },
        (payload) => {
          callback({
            eventType: payload.eventType as 'INSERT' | 'UPDATE' | 'DELETE',
            new: payload.new as Partial<Message>,
            old: payload.old as Partial<Message>,
          });
        }
      )
      .subscribe();
  },

  async addReaction(messageId: string, userId: string, emoji: string): Promise<void> {
    const { error } = await supabase.from('message_reactions').upsert(
      {
        message_id: messageId,
        user_id: userId,
        emoji,
      },
      { onConflict: 'message_id,user_id,emoji' }
    );

    if (error) throw error;
  },

  async removeReaction(messageId: string, userId: string, emoji: string): Promise<void> {
    const { error } = await supabase
      .from('message_reactions')
      .delete()
      .eq('message_id', messageId)
      .eq('user_id', userId)
      .eq('emoji', emoji);

    if (error) throw error;
  },

  async getReactions(messageIds: string[]): Promise<MessageReaction[]> {
    if (messageIds.length === 0) return [];

    const { data, error } = await supabase
      .from('message_reactions')
      .select('*')
      .in('message_id', messageIds);

    if (error) throw error;
    return data || [];
  },
};
