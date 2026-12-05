import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/channel.dart';
import '../core/network/supabase_service.dart';

class ChannelService {
  final SupabaseClient _client;

  ChannelService({SupabaseClient? client})
      : _client = client ?? SupabaseService().client;

  Future<List<Channel>> getWorkspaceChannels(String workspaceId) async {
    try {
      final response = await _client
          .from('channels')
          .select()
          .eq('workspace_id', workspaceId)
          .eq('is_archived', false)
          .order('name');

      final List<dynamic> records = response as List<dynamic>;
      return records
          .map((r) => Channel.fromJson(r as Map<String, dynamic>))
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<Channel?> getChannelById(String channelId) async {
    try {
      final response = await _client
          .from('channels')
          .select()
          .eq('id', channelId)
          .maybeSingle();

      if (response == null) return null;
      return Channel.fromJson(response);
    } catch (_) {
      return null;
    }
  }

  Future<Channel> createChannel({
    required String workspaceId,
    required String name,
    required String slug,
    String? description,
    String? topic,
    bool isPrivate = false,
    required String userId,
  }) async {
    final response = await _client
        .from('channels')
        .insert({
          'workspace_id': workspaceId,
          'name': name.trim(),
          'slug': slug.trim().toLowerCase(),
          'description': description?.trim(),
          'topic': topic?.trim(),
          'is_private': isPrivate,
          'created_by': userId,
        })
        .select()
        .single();

    final channel = Channel.fromJson(response);

    // Auto add creator to channel_members as admin
    await _client.from('channel_members').upsert(
      {
        'channel_id': channel.id,
        'user_id': userId,
        'role': 'admin',
      },
      onConflict: 'channel_id,user_id',
    );

    return channel;
  }

  Future<void> joinChannel(String channelId, String userId) async {
    await _client.from('channel_members').insert({
      'channel_id': channelId,
      'user_id': userId,
      'role': 'member',
    });
  }

  Future<void> leaveChannel(String channelId, String userId) async {
    await _client
        .from('channel_members')
        .delete()
        .eq('channel_id', channelId)
        .eq('user_id', userId);
  }
}
