import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/channel.dart';
import '../services/channel_service.dart';
import 'workspace_provider.dart';

final channelServiceProvider = Provider<ChannelService>((ref) {
  return ChannelService();
});

final workspaceChannelsProvider = FutureProvider<List<Channel>>((ref) async {
  final currentWorkspace = ref.watch(currentWorkspaceProvider);
  if (currentWorkspace == null) return [];
  return ref.watch(channelServiceProvider).getWorkspaceChannels(currentWorkspace.id);
});

final channelDetailsProvider = FutureProvider.family<Channel?, String>((ref, channelId) async {
  return ref.watch(channelServiceProvider).getChannelById(channelId);
});
