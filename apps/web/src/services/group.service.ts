import { supabase } from '@/lib/supabase';
import type { Group, GroupMember, Message } from '@/types';

export interface GroupMessageWithProfile extends Message {
  sender: {
    id: string;
    full_name: string | null;
    avatar_url: string | null;
  } | null;
}

export interface GroupMemberWithProfile extends GroupMember {
  profile: {
    id: string;
    full_name: string | null;
    avatar_url: string | null;
    status_message: string | null;
  } | null;
}

export const groupService = {
  async getGroup(groupId: string): Promise<Group | null> {
    const { data, error } = await supabase
      .from('groups')
      .select('*')
      .eq('id', groupId)
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  async createGroup(params: {
    workspaceId: string;
    creatorId: string;
    name: string;
    description?: string;
    memberIds: string[];
  }): Promise<Group> {
    const { data: group, error } = await supabase
      .from('groups')
      .insert({
        workspace_id: params.workspaceId,
        name: params.name,
        description: params.description || null,
        created_by: params.creatorId,
      })
      .select()
      .single();

    if (error) throw error;

    const uniqueIds = Array.from(new Set([params.creatorId, ...params.memberIds]));
    const rows = uniqueIds.map((uid) => ({
      group_id: group.id,
      user_id: uid,
      role: (uid === params.creatorId ? 'admin' : 'member') as 'admin' | 'member',
    }));

    const { error: memberError } = await supabase.from('group_members').insert(rows);
    if (memberError) throw memberError;

    return group;
  },

  async getGroupMessages(groupId: string, limit = 50): Promise<GroupMessageWithProfile[]> {
    const { data, error } = await supabase
      .from('messages')
      .select(
        `
        *,
        sender:profiles!messages_sender_id_fkey(id, full_name, avatar_url)
      `
      )
      .eq('group_id', groupId)
      .is('parent_id', null)
      .eq('is_deleted', false)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return (data as unknown as GroupMessageWithProfile[]) || [];
  },

  async sendMessage(
    groupId: string,
    senderId: string,
    content: string,
    type: Message['type'] = 'text'
  ): Promise<Message> {
    const { data, error } = await supabase
      .from('messages')
      .insert({
        group_id: groupId,
        sender_id: senderId,
        content,
        type,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async markGroupRead(groupId: string, userId: string): Promise<void> {
    await supabase.from('group_members').upsert(
      {
        group_id: groupId,
        user_id: userId,
        last_read_at: new Date().toISOString(),
      },
      { onConflict: 'group_id,user_id' }
    );
  },

  async getGroupMembers(groupId: string): Promise<GroupMemberWithProfile[]> {
    const { data, error } = await supabase
      .from('group_members')
      .select(
        `
        *,
        profile:profiles!group_members_user_id_fkey(id, full_name, avatar_url, status_message)
      `
      )
      .eq('group_id', groupId);

    if (error) throw error;
    return (data as unknown as GroupMemberWithProfile[]) || [];
  },

  async addMembers(groupId: string, userIds: string[]): Promise<void> {
    if (userIds.length === 0) return;
    const rows = userIds.map((user_id) => ({
      group_id: groupId,
      user_id,
      role: 'member' as const,
    }));
    const { error } = await supabase
      .from('group_members')
      .upsert(rows, { onConflict: 'group_id,user_id' });
    if (error) throw error;
  },

  async removeMember(groupId: string, userId: string): Promise<void> {
    const { error } = await supabase
      .from('group_members')
      .delete()
      .eq('group_id', groupId)
      .eq('user_id', userId);
    if (error) throw error;
  },

  subscribeToGroup(groupId: string, callback: () => void) {
    return supabase
      .channel(`group-messages-${groupId}-${crypto.randomUUID().slice(0, 8)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `group_id=eq.${groupId}`,
        },
        callback
      )
      .subscribe();
  },
};
