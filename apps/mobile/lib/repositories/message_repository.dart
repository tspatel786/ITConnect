import 'package:supabase_flutter/supabase_flutter.dart';

import '../models/message.dart';

class MessageRepository {
  final SupabaseClient _client;

  MessageRepository({SupabaseClient? client})
      : _client = client ?? Supabase.instance.client;

  /// Fetch direct messages for a conversation with optional pagination.
  Future<List<Message>> getDirectMessages(
    String conversationId, {
    int limit = 50,
    DateTime? before,
  }) async {
    try {
      var query = _client
          .from('messages')
          .select('*, profiles (*)')
          .eq('conversation_id', conversationId)
          .eq('is_deleted', false);

      if (before != null) {
        query = query.lt('created_at', before.toIso8601String());
      }

      final response = await query
          .order('created_at', ascending: true)
          .limit(limit);
      return response.map(Message.fromJson).toList();
    } catch (_) {
      return [];
    }
  }

  /// Fetch channel messages with optional pagination.
  Future<List<Message>> getChannelMessages(
    String channelId, {
    int limit = 50,
    DateTime? before,
  }) async {
    try {
      var query = _client
          .from('messages')
          .select('*, profiles (*)')
          .eq('channel_id', channelId)
          .eq('is_deleted', false);

      if (before != null) {
        query = query.lt('created_at', before.toIso8601String());
      }

      final response = await query
          .order('created_at', ascending: true)
          .limit(limit);
      return response.map(Message.fromJson).toList();
    } catch (_) {
      return [];
    }
  }

  /// Insert a new message.
  Future<Message> sendMessage({
    required String senderId,
    String? conversationId,
    String? channelId,
    required String content,
    String type = 'text',
  }) async {
    final payload = <String, dynamic>{
      'sender_id': senderId,
      'content': content.trim(),
      'type': type,
      if (conversationId != null) 'conversation_id': conversationId,
      if (channelId != null) 'channel_id': channelId,
    };

    final response = await _client
        .from('messages')
        .insert(payload)
        .select('*, profiles (*)')
        .single();

    return Message.fromJson(response);
  }

  /// Soft-delete a message.
  Future<void> deleteMessage(String messageId) async {
    await _client.from('messages').update({
      'is_deleted': true,
      'content': 'This message was deleted',
      'updated_at': DateTime.now().toIso8601String(),
    }).eq('id', messageId);
  }

  /// Edit message content.
  Future<void> editMessage(String messageId, String content) async {
    await _client.from('messages').update({
      'content': content.trim(),
      'is_edited': true,
      'edited_at': DateTime.now().toIso8601String(),
      'updated_at': DateTime.now().toIso8601String(),
    }).eq('id', messageId);
  }

  /// Fetch thread replies for a parent message.
  Future<List<Message>> getThreadReplies(String parentId) async {
    try {
      final response = await _client
          .from('messages')
          .select('*, profiles (*)')
          .eq('parent_id', parentId)
          .eq('is_deleted', false)
          .order('created_at', ascending: true);
      return response.map(Message.fromJson).toList();
    } catch (_) {
      return [];
    }
  }

  /// Get reply count for a message.
  Future<int> getReplyCount(String parentId) async {
    try {
      final response = await _client
          .from('messages')
          .select('id')
          .eq('parent_id', parentId)
          .eq('is_deleted', false);
      return response.length;
    } catch (_) {
      return 0;
    }
  }

  /// Send a thread reply.
  Future<Message> sendThreadReply({
    required String senderId,
    required String parentId,
    String? channelId,
    String? conversationId,
    required String content,
  }) async {
    final payload = <String, dynamic>{
      'sender_id': senderId,
      'parent_id': parentId,
      'content': content.trim(),
      'type': 'text',
      if (conversationId != null) 'conversation_id': conversationId,
      if (channelId != null) 'channel_id': channelId,
    };
    final response = await _client
        .from('messages')
        .insert(payload)
        .select('*, profiles (*)')
        .single();
    return Message.fromJson(response);
  }

  /// Subscribe to new/updated messages in a DM conversation.
  /// Returns a [RealtimeChannel] that the caller can unsubscribe from.
  RealtimeChannel subscribeToConversation(
    String conversationId,
    void Function(Map<String, dynamic> payload) callback,
  ) {
    return _client
        .channel('repo:messages:conv:$conversationId')
        .onPostgresChanges(
          event: PostgresChangeEvent.all,
          schema: 'public',
          table: 'messages',
          filter: PostgresChangeFilter(
            type: PostgresChangeFilterType.eq,
            column: 'conversation_id',
            value: conversationId,
          ),
          callback: (payload) => callback(payload.newRecord),
        )
        .subscribe();
  }

  /// Subscribe to new/updated messages in a channel.
  RealtimeChannel subscribeToChannel(
    String channelId,
    void Function(Map<String, dynamic> payload) callback,
  ) {
    return _client
        .channel('repo:messages:channel:$channelId')
        .onPostgresChanges(
          event: PostgresChangeEvent.all,
          schema: 'public',
          table: 'messages',
          filter: PostgresChangeFilter(
            type: PostgresChangeFilterType.eq,
            column: 'channel_id',
            value: channelId,
          ),
          callback: (payload) => callback(payload.newRecord),
        )
        .subscribe();
  }
}
