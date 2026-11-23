import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/message.dart';
import '../core/network/supabase_service.dart';

class MessageService {
  final SupabaseClient _client;

  MessageService({SupabaseClient? client})
      : _client = client ?? SupabaseService().client;

  Future<List<Message>> getChannelMessages(
    String channelId, {
    int limit = 50,
  }) async {
    try {
      final response = await _client
          .from('messages')
          .select('*, profiles (*)')
          .eq('channel_id', channelId)
          .eq('is_deleted', false)
          .order('created_at', ascending: true)
          .limit(limit);

      final List<dynamic> records = response as List<dynamic>;
      return records
          .map((r) => Message.fromJson(r as Map<String, dynamic>))
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<List<Message>> getDirectMessages(
    String conversationId, {
    int limit = 50,
  }) async {
    try {
      final response = await _client
          .from('messages')
          .select('*, profiles (*)')
          .eq('conversation_id', conversationId)
          .eq('is_deleted', false)
          .order('created_at', ascending: true)
          .limit(limit);

      final List<dynamic> records = response as List<dynamic>;
      return records
          .map((r) => Message.fromJson(r as Map<String, dynamic>))
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<Message> sendMessage({
    required String senderId,
    String? channelId,
    String? groupId,
    String? conversationId,
    required String content,
    String type = 'text',
    String? parentId,
    Map<String, dynamic>? metadata,
  }) async {
    final payload = <String, dynamic>{
      'sender_id': senderId,
      'content': content.trim(),
      'type': type,
      if (channelId != null) 'channel_id': channelId,
      if (groupId != null) 'group_id': groupId,
      if (conversationId != null) 'conversation_id': conversationId,
      if (parentId != null) 'parent_id': parentId,
      if (metadata != null) 'metadata': metadata,
    };

    final response = await _client
        .from('messages')
        .insert(payload)
        .select('*, profiles (*)')
        .single();

    return Message.fromJson(response);
  }

  Future<void> deleteMessage(String messageId) async {
    await _client.from('messages').update({
      'is_deleted': true,
      'content': 'This message was deleted',
      'updated_at': DateTime.now().toIso8601String(),
    }).eq('id', messageId);
  }

  RealtimeChannel subscribeToChannelMessages({
    required String channelId,
    required void Function(Map<String, dynamic> payload) onInsert,
  }) {
    return _client
        .channel('public:messages:channel:$channelId')
        .onPostgresChanges(
          event: PostgresChangeEvent.insert,
          schema: 'public',
          table: 'messages',
          filter: PostgresChangeFilter(
            type: PostgresChangeFilterType.eq,
            column: 'channel_id',
            value: channelId,
          ),
          callback: (payload) => onInsert(payload.newRecord),
        )
        .subscribe();
  }
}
