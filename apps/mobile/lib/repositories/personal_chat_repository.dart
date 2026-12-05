import 'dart:async';
import 'dart:io';

import 'package:supabase_flutter/supabase_flutter.dart';

class PersonalChatRepository {
  final SupabaseClient _client;

  PersonalChatRepository({SupabaseClient? client})
      : _client = client ?? Supabase.instance.client;

  Future<List<Map<String, dynamic>>> getMyPersonalChats(String userId) async {
    try {
      final res = await _client.rpc('personal_my_chats', params: {'p_user_id': userId});
      if (res != null) {
        return List<Map<String, dynamic>>.from(res as List);
      }
    } catch (_) {}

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
        .or('full_name.ilike.%$clean%,username.ilike.%${clean.replaceAll('@', '')}%')
        .limit(20);
    return List<Map<String, dynamic>>.from(rows);
  }

  Future<String> startPersonalChat(String otherUserId) async {
    try {
      final result = await _client.rpc(
        'personal_start_direct',
        params: {'p_other_user_id': otherUserId},
      );
      if (result != null) return result as String;
    } catch (_) {}

    final result = await _client.rpc(
      'start_personal_chat',
      params: {'p_other_user_id': otherUserId},
    );
    return result as String;
  }

  Future<String> createGroupChat({
    required String name,
    required List<String> memberIds,
    String? avatarUrl,
  }) async {
    final result = await _client.rpc(
      'personal_create_group',
      params: {
        'p_name': name,
        'p_member_ids': memberIds,
        'p_avatar_url': avatarUrl,
      },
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

  Future<void> togglePinChat(String chatId, String userId, bool isPinned) async {
    await _client
        .from('personal_chat_members')
        .update({'is_pinned': isPinned})
        .match({'chat_id': chatId, 'user_id': userId});
  }

  Future<void> toggleMuteChat(String chatId, String userId, bool isMuted) async {
    await _client
        .from('personal_chat_members')
        .update({'is_muted': isMuted})
        .match({'chat_id': chatId, 'user_id': userId});
  }

  Future<List<Map<String, dynamic>>> getActiveStories() async {
    try {
      final rows = await _client
          .from('user_stories')
          .select('*, profile:profiles!user_stories_user_id_fkey(id, full_name, avatar_url, username)')
          .gt('expires_at', DateTime.now().toUtc().toIso8601String())
          .order('created_at', ascending: false);
      return List<Map<String, dynamic>>.from(rows);
    } catch (_) {
      return [];
    }
  }

  Future<void> createStory(
    String userId,
    String caption, {
    File? imageFile,
  }) async {
    String? mediaUrl;
    if (imageFile != null) {
      final rawName = imageFile.path.split(RegExp(r'[/\\]')).last;
      final safeName = rawName.replaceAll(RegExp(r'[^a-zA-Z0-9._-]'), '_');
      final path = '$userId/${DateTime.now().millisecondsSinceEpoch}-$safeName';
      await _client.storage.from('stories').upload(path, imageFile);
      mediaUrl = _client.storage.from('stories').getPublicUrl(path);
    }

    await _client.from('user_stories').insert({
      'user_id': userId,
      if (caption.trim().isNotEmpty) 'caption': caption.trim(),
      if (mediaUrl != null) 'media_url': mediaUrl,
    });
  }

  Future<void> deleteStory(String storyId) async {
    await _client.from('user_stories').delete().eq('id', storyId);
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

  Future<void> unblockUser(String blockerId, String blockedId) async {
    await _client
        .from('blocks')
        .delete()
        .match({'blocker_id': blockerId, 'blocked_id': blockedId});
  }

  Future<Map<String, bool>> getBlockStatus(String userId, String otherUserId) async {
    final rows = await _client
        .from('blocks')
        .select('blocker_id, blocked_id')
        .or('and(blocker_id.eq.$userId,blocked_id.eq.$otherUserId),and(blocker_id.eq.$otherUserId,blocked_id.eq.$userId)');
    final list = List<Map<String, dynamic>>.from(rows);
    final iBlocked = list.any((r) => r['blocker_id'] == userId && r['blocked_id'] == otherUserId);
    final theyBlocked = list.any((r) => r['blocker_id'] == otherUserId && r['blocked_id'] == userId);
    return {'iBlocked': iBlocked, 'theyBlocked': theyBlocked};
  }

  Future<List<Map<String, dynamic>>> getBlockedUsers(String userId) async {
    final rows = await _client
        .from('blocks')
        .select('id, blocked_id, created_at')
        .eq('blocker_id', userId);
    if (rows.isEmpty) return [];

    final blockedIds = rows.map((r) => r['blocked_id'] as String).toList();
    final profiles = await _client
        .from('profiles')
        .select('id, full_name, username, avatar_url, phone')
        .inFilter('id', blockedIds);

    return List<Map<String, dynamic>>.from(profiles);
  }

  Future<void> reportUser({
    required String reporterId,
    required String reportedUserId,
    required String reason,
  }) async {
    await _client.from('reports').insert({
      'reporter_id': reporterId,
      'reported_user_id': reportedUserId,
      'reason': reason,
    });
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
