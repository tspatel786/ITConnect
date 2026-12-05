// Message receipts service: delivered/read ticks, mentions, pins, starred messages
import { supabase } from '@/lib/supabase';

export type ReceiptStatus = 'sending' | 'sent' | 'delivered' | 'read';

export interface MessageReceipt {
  messageId: string;
  userId: string;
  deliveredAt: string | null;
  readAt: string | null;
}

// Mark a list of messages as read in a channel/chat
export async function markMessagesRead(messageIds: string[]): Promise<void> {
  if (!messageIds.length) return;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  await supabase.rpc('mark_messages_read', {
    p_user_id: user.id,
    p_message_ids: messageIds,
  });
}

// Get receipt status for a message (for the sender to show ticks)
export async function getReceiptsForMessages(
  messageIds: string[]
): Promise<Record<string, ReceiptStatus>> {
  if (!messageIds.length) return {};

  const { data, error } = await supabase
    .from('message_receipts')
    .select('message_id, delivered_at, read_at')
    .in('message_id', messageIds);

  if (error || !data) return {};

  const result: Record<string, ReceiptStatus> = {};
  for (const id of messageIds) {
    result[id] = 'sent'; // at minimum sent if it's in DB
  }
  for (const r of data as Array<{message_id: string; delivered_at: string | null; read_at: string | null}>) {
    if (r.read_at) result[r.message_id] = 'read';
    else if (r.delivered_at) result[r.message_id] = 'delivered';
  }
  return result;
}

// Subscribe to receipt updates for a set of messages
export function subscribeToReceipts(
  messageIds: string[],
  onUpdate: (messageId: string, status: ReceiptStatus) => void
) {
  const channelName = `receipts-${messageIds.slice(0, 3).join('-')}-${crypto.randomUUID().slice(0, 6)}`;
  const channel = supabase
    .channel(channelName)
    .on(
      'postgres_changes' as 'system',
      {
        event: '*',
        schema: 'public',
        table: 'message_receipts',
        filter: `message_id=in.(${messageIds.join(',')})`,
      },
      (payload: { new?: Record<string, unknown> }) => {
        const r = payload.new as { message_id: string; read_at: string | null; delivered_at: string | null } | undefined;
        if (!r) return;
        const status: ReceiptStatus = r.read_at ? 'read' : r.delivered_at ? 'delivered' : 'sent';
        onUpdate(r.message_id, status);
      }
    )
    .subscribe();
  return channel;
}

// Pin a message
export async function pinMessage(
  messageId: string,
  context: { channelId?: string; conversationId?: string; personalChatId?: string }
): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from('pinned_messages').insert({
    message_id: messageId,
    pinned_by: user.id,
    channel_id: context.channelId ?? null,
    direct_conversation_id: context.conversationId ?? null,
    personal_chat_id: context.personalChatId ?? null,
  });
}

// Unpin a message
export async function unpinMessage(messageId: string): Promise<void> {
  await supabase.from('pinned_messages').delete().eq('message_id', messageId);
}

// Get pinned messages for a channel/conversation
export async function getPinnedMessages(
  context: { channelId?: string; conversationId?: string; personalChatId?: string }
): Promise<Array<Record<string, unknown>>> {
  let query = supabase
    .from('pinned_messages')
    .select('*, messages(id, content, sender_id, created_at, profiles(full_name))');

  if (context.channelId) query = query.eq('channel_id', context.channelId);
  else if (context.conversationId) query = query.eq('direct_conversation_id', context.conversationId);
  else if (context.personalChatId) query = query.eq('personal_chat_id', context.personalChatId);

  const { data } = await query.order('created_at', { ascending: false });
  return (data as Array<Record<string, unknown>>) ?? [];
}

// Star / unstar a message
export async function starMessage(messageId: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from('starred_messages').upsert({ message_id: messageId, user_id: user.id });
}

export async function unstarMessage(messageId: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from('starred_messages').delete().eq('message_id', messageId).eq('user_id', user.id);
}

export async function getStarredMessages(): Promise<Array<Record<string, unknown>>> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase
    .from('starred_messages')
    .select('*, messages(id, content, sender_id, created_at, channel_id, conversation_id, profiles(full_name))')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });
  return (data as Array<Record<string, unknown>>) ?? [];
}

// Extract @mentions from message content and insert them
export async function insertMentions(
  messageId: string,
  content: string,
  context: { channelId?: string; conversationId?: string; personalChatId?: string }
): Promise<void> {
  const mentionRegex = /@([a-zA-Z0-9_.-]+)/g;
  const tokens: string[] = [];
  let match;
  while ((match = mentionRegex.exec(content)) !== null) {
    tokens.push(match[1].toLowerCase());
  }
  if (!tokens.length) return;

  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, username, full_name')
    .limit(500);

  if (!profiles?.length) return;

  const matchedIds = new Set<string>();
  for (const p of profiles as Array<{ id: string; username: string | null; full_name: string | null }>) {
    const uname = (p.username || '').toLowerCase();
    const normalizedName = (p.full_name || '').trim().toLowerCase().replace(/\s+/g, '_');
    if ((uname && tokens.includes(uname)) || (normalizedName && tokens.includes(normalizedName))) {
      matchedIds.add(p.id);
    }
  }

  if (matchedIds.size === 0) return;

  const rows = Array.from(matchedIds).map((mentionedUserId) => ({
    message_id: messageId,
    mentioned_user_id: mentionedUserId,
    channel_id: context.channelId ?? null,
    direct_conversation_id: context.conversationId ?? null,
    personal_chat_id: context.personalChatId ?? null,
  }));
  await supabase.from('mentions').insert(rows);
}

// Get unread mention count for current user
export async function getUnreadMentionCount(): Promise<number> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return 0;
  const { data } = await supabase.rpc('get_unread_mention_count', { p_user_id: user.id });
  return (data as unknown as number) ?? 0;
}
