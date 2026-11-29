import 'dart:async';
import 'package:supabase_flutter/supabase_flutter.dart';

class PersonalChatRepository {
  final SupabaseClient _client;

  PersonalChatRepository({SupabaseClient? client})
      : _client = client ?? Supabase.instance.client;

  Future<List<Map<String, dynamic>>> getMyPersonalChats(String userId) async {
    final rows = await _client
        .from('personal_chat_members')
        .select('chat_id, last_read_at, is_muted, is_pinned, personal_chats(*)')
        .eq('user_id', userId);
    return List<Map<String, dynamic>>.from(rows);
  }

  Future<List<Map<String, dynamic>>> searchUsers(String query, String excludeUserId) async {
    final clean = query.trim();
    if (clean.length < 2) return [];
    final rows = await _client
        .from('profiles')
        .select('id, full_name, avatar_url, phone, username, about')
        .neq('id', excludeUserId)
        .or('full_name.ilike.%$clean%,username.ilike.%${clean.replaceAll('@', '')}%,phone.ilike.%$clean%')
        .limit(20);
    return List<Map<String, dynamic>>.from(rows);
  }

  Future<String> startPersonalChat(String otherUserId) async {
    final result = await _client.rpc(
      'start_personal_chat',
      params: {'p_other_user_id': otherUserId},
    );
    return result as String;
  }

  Future<List<Map<String, dynamic>>> getMessages(String chatId, {int limit = 50}) async {
    final rows = await _client
        .from('messages')
        .select('*, sender:profiles!messages_sender_id_fkey(id, full_name, avatar_url)')
        .eq('personal_chat_id', chatId)
        .isFilter('parent_id', null)
        .eq('is_deleted', false)
        .order('created_at', ascending: true)
        .limit(limit);
    return List<Map<String, dynamic>>.from(rows);
  }

  Future<void> sendMessage({
    required String chatId,
    required String senderId,
    required String content,
    String type = 'text',
  }) async {
    await _client.from('messages').insert({
      'personal_chat_id': chatId,
      'sender_id': senderId,
      'content': content,
      'type': type,
    });
  }

  RealtimeChannel subscribeToChat(String chatId, void Function() onChange) {
    return _client
        .channel('mobile-personal-$chatId-${DateTime.now().millisecondsSinceEpoch}')
        .onPostgresChanges(
          event: PostgresChangeEvent.all,
          schema: 'public',
          table: 'messages',
          filter: PostgresChangeFilter(
            type: PostgresChangeFilterType.eq,
            column: 'personal_chat_id',
            value: chatId,
          ),
          callback: (_) => onChange(),
        )
        .subscribe();
  }

  Future<void> blockUser(String blockerId, String blockedId) async {
    await _client.from('blocks').upsert({
      'blocker_id': blockerId,
      'blocked_id': blockedId,
    }, onConflict: 'blocker_id,blocked_id');
  }

  Future<void> registerDeviceToken(String userId, String token, String platform) async {
    await _client.from('device_tokens').upsert({
      'user_id': userId,
      'token': token,
      'platform': platform,
      'is_active': true,
      'last_used_at': DateTime.now().toIso8601String(),
    }, onConflict: 'user_id,token');
  }
}
