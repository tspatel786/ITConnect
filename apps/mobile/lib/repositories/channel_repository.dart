import 'package:supabase_flutter/supabase_flutter.dart';

import '../models/channel.dart';

class ChannelRepository {
  final SupabaseClient _client;

  ChannelRepository({SupabaseClient? client})
      : _client = client ?? Supabase.instance.client;

  /// Fetch all non-archived channels for a workspace.
  Future<List<Channel>> getWorkspaceChannels(String workspaceId) async {
    try {
      final response = await _client
          .from('channels')
          .select()
          .eq('workspace_id', workspaceId)
          .eq('is_archived', false)
          .order('name');

      return response.map(Channel.fromJson).toList();
    } catch (_) {
      return [];
    }
  }

  /// Fetch members of a channel with their profile data.
  Future<List<Map<String, dynamic>>> getChannelMembers(
      String channelId) async {
    try {
      final response = await _client
          .from('channel_members')
          .select('*, profiles (*)')
          .eq('channel_id', channelId);

      return List<Map<String, dynamic>>.from(response);
    } catch (_) {
      return [];
    }
  }

  /// Upsert the last_read_at timestamp for a user in a channel.
  Future<void> markChannelRead(String channelId, String userId) async {
    try {
      await _client.from('channel_members').upsert({
        'channel_id': channelId,
        'user_id': userId,
        'last_read_at': DateTime.now().toIso8601String(),
      }, onConflict: 'channel_id,user_id');
    } catch (_) {}
  }

  /// Add a user to a channel as a member.
  Future<void> joinChannel(String channelId, String userId) async {
    await _client.from('channel_members').insert({
      'channel_id': channelId,
      'user_id': userId,
      'role': 'member',
    });
  }

  /// Remove a user from a channel.
  Future<void> leaveChannel(String channelId, String userId) async {
    await _client
        .from('channel_members')
        .delete()
        .eq('channel_id', channelId)
        .eq('user_id', userId);
  }
}
