import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/extensions/context_extensions.dart';
import '../../../providers/auth_provider.dart';
import '../../../providers/channel_provider.dart';
import '../../../providers/message_provider.dart';
import '../../../repositories/channel_repository.dart';
import '../../../widgets/empty_state.dart';
import '../../../widgets/user_avatar.dart';

class ChannelScreen extends ConsumerStatefulWidget {
  final String channelId;

  const ChannelScreen({super.key, required this.channelId});

  @override
  ConsumerState<ChannelScreen> createState() => _ChannelScreenState();
}

class _ChannelScreenState extends ConsumerState<ChannelScreen> {
  final _messageController = TextEditingController();
  final _scrollController = ScrollController();
  bool _isSending = false;
  int _lastCount = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final user = ref.read(currentUserProvider);
      if (user != null) {
        ChannelRepository().markChannelRead(widget.channelId, user.id);
      }
    });
  }

  @override
  void dispose() {
    _messageController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollController.hasClients) {
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent + 60,
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Future<void> _sendMessage() async {
    final text = _messageController.text.trim();
    if (text.isEmpty) return;

    final user = ref.read(currentUserProvider);
    if (user == null) {
      context.showSnackBar('You must be signed in to post.', isError: true);
      return;
    }

    _messageController.clear();
    setState(() => _isSending = true);

    try {
      await ref.read(messageRepositoryProvider).sendMessage(
            senderId: user.id,
            channelId: widget.channelId,
            content: text,
          );
      _scrollToBottom();
    } catch (e) {
      if (mounted) {
        context.showSnackBar('Failed to send message: $e', isError: true);
      }
    } finally {
      if (mounted) {
        setState(() => _isSending = false);
      }
    }
  }

  Future<void> _pickAndUploadAttachment() async {
    final user = ref.read(currentUserProvider);
    if (user == null) return;

    final result = await FilePicker.platform.pickFiles();
    if (result == null || result.files.isEmpty) return;

    final picked = result.files.first;
    if (picked.path == null) return;

    setState(() => _isSending = true);
    try {
      final file = File(picked.path!);
      final client = Supabase.instance.client;
      final msg = await ref.read(messageRepositoryProvider).sendMessage(
            senderId: user.id,
            channelId: widget.channelId,
            content: 'Shared ${picked.name}',
            type: 'file',
          );
      final storagePath =
          'channels/${widget.channelId}/${msg.id}/${DateTime.now().millisecondsSinceEpoch}-${picked.name}';
      await client.storage.from('message-attachments').upload(storagePath, file);
      await client.from('message_attachments').insert({
        'message_id': msg.id,
        'file_name': picked.name,
        'file_url': storagePath,
        'file_size': picked.size,
        'file_type': picked.extension ?? 'application/octet-stream',
      });
      _scrollToBottom();
    } catch (e) {
      if (mounted) {
        context.showSnackBar('Upload failed: $e', isError: true);
      }
    } finally {
      if (mounted) setState(() => _isSending = false);
    }
  }

  Future<void> _addReaction(String messageId, String emoji) async {
    final user = ref.read(currentUserProvider);
    if (user == null) return;
    try {
      await Supabase.instance.client.from('message_reactions').upsert({
        'message_id': messageId,
        'user_id': user.id,
        'emoji': emoji,
      }, onConflict: 'message_id,user_id,emoji');
      if (mounted) context.showSnackBar('Reacted with $emoji');
    } catch (_) {}
  }

  void _showMembersSheet() async {
    final members = await ChannelRepository().getChannelMembers(widget.channelId);
    if (!mounted) return;
    showModalBottomSheet(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  const Icon(Icons.group_outlined),
                  const SizedBox(width: 8),
                  Text(
                    'Channel Members (${members.length})',
                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                  ),
                ],
              ),
            ),
            const Divider(height: 1),
            Flexible(
              child: ListView.builder(
                shrinkWrap: true,
                itemCount: members.length,
                itemBuilder: (_, idx) {
                  final row = members[idx];
                  final profile = row['profiles'] as Map<String, dynamic>?;
                  final name = profile?['full_name'] as String? ?? 'Member';
                  final role = row['role'] as String? ?? 'member';
                  return ListTile(
                    leading: UserAvatar(
                      radius: 18,
                      name: name,
                      avatarUrl: profile?['avatar_url'] as String?,
                    ),
                    title: Text(name),
                    trailing: role != 'member'
                        ? Chip(label: Text(role, style: const TextStyle(fontSize: 11)))
                        : null,
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final channelAsync = ref.watch(channelDetailsProvider(widget.channelId));
    final messagesAsync = ref.watch(realtimeChannelMessagesProvider(widget.channelId));
    final currentUser = ref.watch(currentUserProvider);

    return Scaffold(
      appBar: AppBar(
        title: channelAsync.when(
          data: (channel) => Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    channel?.isPrivate == true
                        ? Icons.lock_outline_rounded
                        : Icons.tag_rounded,
                    size: 18,
                    color: AppColors.primary,
                  ),
                  const SizedBox(width: 4),
                  Text(
                    channel?.name ?? 'Channel',
                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                  ),
                ],
              ),
              if (channel?.topic != null && channel!.topic!.isNotEmpty)
                Text(
                  channel.topic!,
                  style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                ),
            ],
          ),
          loading: () => const Text('Loading channel...'),
          error: (_, __) => const Text('Channel'),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.info_outline_rounded),
            tooltip: 'Channel Members',
            onPressed: _showMembersSheet,
          ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: messagesAsync.when(
              data: (messages) {
                if (messages.isEmpty) {
                  return EmptyState(
                    icon: Icons.chat_bubble_outline_rounded,
                    title: 'Welcome to this channel!',
                    description: 'This is the start of the channel. Send a message to say hello.',
                  );
                }

                if (messages.length != _lastCount) {
                  _lastCount = messages.length;
                  _scrollToBottom();
                }

                return ListView.builder(
                  controller: _scrollController,
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                  itemCount: messages.length,
                  itemBuilder: (context, index) {
                    final message = messages[index];
                    final isMe = message.senderId == currentUser?.id;
                    final timeStr = DateFormat('h:mm a').format(message.createdAt);

                    return Padding(
                      padding: const EdgeInsets.only(bottom: 12.0),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          UserAvatar(
                            radius: 18,
                            name: message.sender?.fullName ?? 'Member',
                            avatarUrl: message.sender?.avatarUrl,
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Text(
                                      message.sender?.fullName ?? (isMe ? 'You' : 'Member'),
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w600,
                                        fontSize: 14,
                                        color: AppColors.textPrimary,
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    Text(
                                      timeStr,
                                      style: const TextStyle(
                                        fontSize: 11,
                                        color: AppColors.textMuted,
                                      ),
                                    ),
                                    if (message.isEdited) ...[
                                      const SizedBox(width: 4),
                                      const Text(
                                        '(edited)',
                                        style: TextStyle(
                                          fontSize: 11,
                                          color: AppColors.textMuted,
                                          fontStyle: FontStyle.italic,
                                        ),
                                      ),
                                    ],
                                  ],
                                ),
                                const SizedBox(height: 4),
                                InkWell(
                                  onLongPress: () {
                                    showModalBottomSheet(
                                      context: context,
                                      builder: (ctx) => SafeArea(
                                        child: Padding(
                                          padding: const EdgeInsets.symmetric(vertical: 12),
                                          child: Row(
                                            mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                                            children: ['👍', '❤️', '😂', '😮', '🎉']
                                                .map(
                                                  (e) => IconButton(
                                                    onPressed: () {
                                                      Navigator.pop(ctx);
                                                      _addReaction(message.id, e);
                                                    },
                                                    icon: Text(e, style: const TextStyle(fontSize: 22)),
                                                  ),
                                                )
                                                .toList(),
                                          ),
                                        ),
                                      ),
                                    );
                                  },
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                                    decoration: BoxDecoration(
                                      color: isMe
                                          ? AppColors.primary.withOpacity(0.08)
                                          : AppColors.surface,
                                      borderRadius: BorderRadius.circular(8),
                                      border: Border.all(
                                        color: isMe
                                            ? AppColors.primary.withOpacity(0.2)
                                            : AppColors.border,
                                      ),
                                    ),
                                    child: Text(
                                      message.content,
                                      style: const TextStyle(
                                        fontSize: 14,
                                        color: AppColors.textPrimary,
                                        height: 1.35,
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    );
                  },
                );
              },
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (err, _) => Center(child: Text('Failed to load messages: $err')),
            ),
          ),

          // Message Composer
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: Theme.of(context).scaffoldBackgroundColor,
              border: const Border(
                top: BorderSide(color: AppColors.border),
              ),
            ),
            child: SafeArea(
              top: false,
              child: Row(
                children: [
                  IconButton(
                    icon: const Icon(Icons.attach_file_rounded, color: AppColors.textSecondary),
                    onPressed: _isSending ? null : _pickAndUploadAttachment,
                  ),
                  Expanded(
                    child: TextField(
                      controller: _messageController,
                      maxLines: null,
                      keyboardType: TextInputType.multiline,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => _sendMessage(),
                      decoration: const InputDecoration(
                        hintText: 'Message channel...',
                        isDense: true,
                        contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Container(
                    decoration: const BoxDecoration(
                      color: AppColors.primary,
                      shape: BoxShape.circle,
                    ),
                    child: IconButton(
                      icon: _isSending
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : const Icon(Icons.send_rounded, color: Colors.white, size: 18),
                      onPressed: _isSending ? null : _sendMessage,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
