import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/message.dart';
import '../services/message_service.dart';

final messageServiceProvider = Provider<MessageService>((ref) {
  return MessageService();
});

final channelMessagesProvider = FutureProvider.family<List<Message>, String>((ref, channelId) async {
  return ref.watch(messageServiceProvider).getChannelMessages(channelId);
});

final directMessagesProvider = FutureProvider.family<List<Message>, String>((ref, conversationId) async {
  return ref.watch(messageServiceProvider).getDirectMessages(conversationId);
});
