import { supabase } from '@/lib/supabase';
import type { RealtimeChannel } from '@supabase/supabase-js';

export interface MessageWithSender {
  id: string;
  conversation_id: string | null;
  sender_id: string;
  content: string;
  type: 'text' | 'image' | 'file' | 'system' | 'audio' | 'video';
  parent_id: string | null;
  is_edited: boolean;
  is_deleted: boolean;
  edited_at: string | null;
  metadata: unknown;
  created_at: string;
  updated_at: string;
  sender: {
    id: string;
    full_name: string;
    avatar_url: string | null;
    status: string;
    status_message: string | null;
  } | null;
}

export interface ConversationMemberWithProfile {
  id: string;
  conversation_id: string;
  user_id: string;
  joined_at: string;
  last_read_at: string | null;
  profile: {
    id: string;
    full_name: string;
    avatar_url: string | null;
    status: string;
    status_message: string | null;
  } | null;
  presence: {
    status: 'online' | 'offline' | 'away' | 'dnd';
    last_seen_at: string;
  } | null;
}

export const dmService = {
  async getConversation(conversationId: string) {
    const { data, error } = await supabase
      .from('direct_conversations')
      .select('*')
      .eq('id', conversationId)
      .single();

    if (error) throw error;
    return data;
  },

  async getConversationMessages(
    conversationId: string,
    limit = 50,
    before?: string
  ): Promise<MessageWithSender[]> {
    let query = supabase
      .from('messages')
      .select(`
        *,
        sender:profiles!messages_sender_id_fkey(
          id, full_name, avatar_url, status, status_message
        )
      `)
      .eq('conversation_id', conversationId)
      .is('parent_id', null)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (before) {
      query = query.lt('created_at', before);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data as unknown as MessageWithSender[]) || [];
  },

  async sendDM(
    conversationId: string,
    senderId: string,
    content: string,
    type: MessageWithSender['type'] = 'text'
  ) {
    const { data, error } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_id: senderId,
        content,
        type,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async markDMRead(conversationId: string, userId: string) {
    const { error } = await supabase
      .from('direct_conversation_members')
      .upsert(
        {
          conversation_id: conversationId,
          user_id: userId,
          last_read_at: new Date().toISOString(),
        },
        { onConflict: 'conversation_id,user_id' }
      );

    if (error) throw error;
  },

  async getConversationMembers(conversationId: string): Promise<ConversationMemberWithProfile[]> {
    const { data, error } = await supabase
      .from('direct_conversation_members')
      .select(`
        *,
        profile:profiles!direct_conversation_members_user_id_fkey(
          id, full_name, avatar_url, status, status_message
        )
      `)
      .eq('conversation_id', conversationId);

    if (error) throw error;
    const rows = data || [];
    const userIds = rows.map((r) => r.user_id);

    const { data: presences } = userIds.length > 0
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
      profile: Array.isArray(r.profile) ? r.profile[0] ?? null : r.profile,
      presence: presenceMap.get(r.user_id) ?? null,
    })) as unknown as ConversationMemberWithProfile[];
  },

  subscribeToConversation(
    conversationId: string,
    callback: (payload: {
      eventType: 'INSERT' | 'UPDATE' | 'DELETE';
      new: Record<string, unknown>;
      old: Record<string, unknown>;
    }) => void
  ): RealtimeChannel {
    return supabase
      .channel(`dm:${conversationId}:${crypto.randomUUID().slice(0, 8)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) =>
          callback(
            payload as unknown as {
              eventType: 'INSERT' | 'UPDATE' | 'DELETE';
              new: Record<string, unknown>;
              old: Record<string, unknown>;
            }
          )
      )
      .subscribe();
  },

  async startDirectConversation(
    workspaceId: string,
    userAId: string,
    userBId: string
  ): Promise<string> {
    // Try to find existing 1:1 DM between the two users in this workspace
    const { data: existingConvs } = await supabase
      .from('direct_conversations')
      .select(`
        id,
        direct_conversation_members!inner(user_id)
      `)
      .eq('workspace_id', workspaceId)
      .eq('is_group', false);

    if (existingConvs) {
      for (const conv of existingConvs) {
        const members = (conv as unknown as { id: string; direct_conversation_members: { user_id: string }[] }).direct_conversation_members;
        const userIds = members.map((m) => m.user_id).sort();
        if (
          userIds.length === 2 &&
          userIds.includes(userAId) &&
          userIds.includes(userBId)
        ) {
          return conv.id;
        }
      }
    }

    // Create new conversation
    const { data: newConv, error: convError } = await supabase
      .from('direct_conversations')
      .insert({ workspace_id: workspaceId, is_group: false })
      .select()
      .single();

    if (convError) throw convError;

    const { error: membersError } = await supabase
      .from('direct_conversation_members')
      .insert([
        { conversation_id: newConv.id, user_id: userAId },
        { conversation_id: newConv.id, user_id: userBId },
      ]);

    if (membersError) throw membersError;

    return newConv.id;
  },

  async createGroupDM(
    workspaceId: string,
    name: string,
    memberIds: string[]
  ): Promise<string> {
    const { data: conv, error: convError } = await supabase
      .from('direct_conversations')
      .insert({ workspace_id: workspaceId, is_group: true, name })
      .select()
      .single();

    if (convError) throw convError;

    const memberRows = memberIds.map((userId) => ({
      conversation_id: conv.id,
      user_id: userId,
    }));

    const { error: membersError } = await supabase
      .from('direct_conversation_members')
      .insert(memberRows);

    if (membersError) throw membersError;

    return conv.id;
  },

  async editMessage(messageId: string, content: string) {
    const { data, error } = await supabase
      .from('messages')
      .update({ content, is_edited: true, edited_at: new Date().toISOString() })
      .eq('id', messageId)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async deleteMessage(messageId: string) {
    const { error } = await supabase
      .from('messages')
      .update({ is_deleted: true })
      .eq('id', messageId);
    if (error) throw error;
  },

  async addReaction(messageId: string, userId: string, emoji: string) {
    const { error } = await supabase
      .from('message_reactions')
      .upsert({ message_id: messageId, user_id: userId, emoji }, { onConflict: 'message_id,user_id,emoji' });
    if (error) throw error;
  },

  async removeReaction(messageId: string, userId: string, emoji: string) {
    const { error } = await supabase
      .from('message_reactions')
      .delete()
      .eq('message_id', messageId)
      .eq('user_id', userId)
      .eq('emoji', emoji);
    if (error) throw error;
  },

  async getWorkspaceMembers(workspaceId: string) {
    const { data, error } = await supabase
      .from('workspace_members')
      .select(`
        user_id,
        profile:profiles!workspace_members_user_id_fkey(
          id, full_name, avatar_url, status, status_message
        )
      `)
      .eq('workspace_id', workspaceId);

    if (error) throw error;
    const rows = data || [];
    const userIds = rows.map((r) => r.user_id);

    const { data: presences } = userIds.length > 0
      ? await supabase
          .from('user_presence')
          .select('user_id, status, last_seen_at')
          .in('user_id', userIds)
      : { data: [] };

    const presenceMap = new Map(
      (presences || []).map((p) => [p.user_id, { status: p.status, last_seen_at: p.last_seen_at }])
    );

    return rows.map((r) => ({
      user_id: r.user_id,
      profile: Array.isArray(r.profile) ? r.profile[0] ?? null : r.profile,
      presence: presenceMap.get(r.user_id) ?? null,
    }));
  },
};
