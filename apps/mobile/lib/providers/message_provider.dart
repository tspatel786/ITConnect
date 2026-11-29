import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/message.dart';
import '../repositories/message_repository.dart';
import '../services/message_service.dart';

final messageServiceProvider = Provider<MessageService>((ref) {
  return MessageService();
});

final messageRepositoryProvider = Provider<MessageRepository>((ref) {
  return MessageRepository();
});

final channelMessagesProvider =
    FutureProvider.family<List<Message>, String>((ref, channelId) async {
  return ref.watch(messageServiceProvider).getChannelMessages(channelId);
});

final directMessagesProvider =
    FutureProvider.family<List<Message>, String>((ref, conversationId) async {
  return ref.watch(messageServiceProvider).getDirectMessages(conversationId);
});

// ---------------------------------------------------------------------------
// Realtime StreamProviders
// ---------------------------------------------------------------------------

/// Emits the full list of DM messages each time the Supabase realtime
/// subscription fires a change for the given conversation.
final realtimeDirectMessagesProvider =
    StreamProvider.family<List<Message>, String>((ref, conversationId) {
  final repo = ref.watch(messageRepositoryProvider);
  final controller = StreamController<List<Message>>();

  // Load initial messages immediately.
  repo
      .getDirectMessages(conversationId)
      .then((msgs) {
        if (!controller.isClosed) controller.add(msgs);
      })
      .catchError((_) {});

  // Subscribe to realtime and re-fetch on every change.
  final realtimeChannel = repo.subscribeToConversation(conversationId, (_) {
    repo.getDirectMessages(conversationId).then((msgs) {
      if (!controller.isClosed) controller.add(msgs);
    });
  });

  ref.onDispose(() {
    realtimeChannel.unsubscribe();
    controller.close();
  });

  return controller.stream;
});

/// Emits the full list of channel messages each time the Supabase realtime
/// subscription fires a change for the given channel.
final realtimeChannelMessagesProvider =
    StreamProvider.family<List<Message>, String>((ref, channelId) {
  final repo = ref.watch(messageRepositoryProvider);
  final controller = StreamController<List<Message>>();

  // Load initial messages immediately.
  repo
      .getChannelMessages(channelId)
      .then((msgs) {
        if (!controller.isClosed) controller.add(msgs);
      })
      .catchError((_) {});

  // Subscribe to realtime and re-fetch on every change.
  final realtimeChannel = repo.subscribeToChannel(channelId, (_) {
    repo.getChannelMessages(channelId).then((msgs) {
      if (!controller.isClosed) controller.add(msgs);
    });
  });

  ref.onDispose(() {
    realtimeChannel.unsubscribe();
    controller.close();
  });

  return controller.stream;
});
