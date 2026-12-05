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
  List<Map<String, dynamic>> _members = [];
  List<Map<String, dynamic>> _mentionSuggestions = [];

  @override
  void initState() {
    super.initState();
    _loadMembers();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final user = ref.read(currentUserProvider);
      if (user != null) {
        ChannelRepository().markChannelRead(widget.channelId, user.id);
      }
    });
  }

  Future<void> _loadMembers() async {
    try {
      final members = await ChannelRepository().getChannelMembers(widget.channelId);
      if (mounted) setState(() => _members = members);
    } catch (_) {}
  }

  void _onComposerChanged(String val) {
    final match = RegExp(r'@([a-zA-Z0-9_]*)$').firstMatch(val);
    if (match == null) {
      if (_mentionSuggestions.isNotEmpty) {
        setState(() => _mentionSuggestions = []);
      }
      return;
    }
    final q = (match.group(1) ?? '').toLowerCase();
    final filtered = _members.where((m) {
      final p = m['profiles'] as Map<String, dynamic>?;
      final name = (p?['full_name'] as String? ?? '').toLowerCase();
      return name.contains(q);
    }).take(5).toList();
    setState(() => _mentionSuggestions = filtered);
  }

  void _insertMention(String name) {
    final handle = name.replaceAll(RegExp(r'\s+'), '_');
    final updated = _messageController.text.replaceFirst(
      RegExp(r'@([a-zA-Z0-9_]*)$'),
      '@$handle ',
    );
    _messageController.text = updated;
    _messageController.selection = TextSelection.fromPosition(
      TextPosition(offset: updated.length),
    );
    setState(() => _mentionSuggestions = []);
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

  Future<void> _pinMessage(String messageId) async {
    final user = ref.read(currentUserProvider);
    if (user == null) return;
    try {
      await Supabase.instance.client.from('pinned_messages').insert({
        'message_id': messageId,
        'channel_id': widget.channelId,
        'pinned_by': user.id,
      });
      if (mounted) context.showSnackBar('Message pinned');
    } catch (e) {
      if (mounted) context.showSnackBar('Failed to pin: $e', isError: true);
    }
  }

  void _showPinnedMessagesSheet() async {
    final rows = await Supabase.instance.client
        .from('pinned_messages')
        .select('id, message_id, created_at, messages(id, content, created_at, profiles(full_name))')
        .eq('channel_id', widget.channelId)
        .order('created_at', ascending: false);

    if (!mounted) return;
    final pinned = List<Map<String, dynamic>>.from(rows);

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
                  const Icon(Icons.push_pin_rounded, color: AppColors.primary),
                  const SizedBox(width: 8),
                  Text(
                    'Pinned Messages (${pinned.length})',
                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                  ),
                ],
              ),
            ),
            const Divider(height: 1),
            if (pinned.isEmpty)
              const Padding(
                padding: EdgeInsets.all(24),
                child: Text('No pinned messages yet.', style: TextStyle(color: AppColors.textSecondary)),
              )
            else
              Flexible(
                child: ListView.separated(
                  shrinkWrap: true,
                  itemCount: pinned.length,
                  separatorBuilder: (_, __) => const Divider(height: 1),
                  itemBuilder: (_, idx) {
                    final item = pinned[idx];
                    final msg = item['messages'] as Map<String, dynamic>?;
                    final sender = msg?['profiles'] as Map<String, dynamic>?;
                    return ListTile(
                      title: Text(sender?['full_name'] as String? ?? 'Member',
                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                      subtitle: Text(msg?['content'] as String? ?? ''),
                      trailing: IconButton(
                        icon: const Icon(Icons.delete_outline, color: AppColors.error, size: 18),
                        onPressed: () async {
                          await Supabase.instance.client
                              .from('pinned_messages')
                              .delete()
                              .eq('id', item['id'] as String);
                          if (ctx.mounted) Navigator.pop(ctx);
                          if (mounted) context.showSnackBar('Unpinned message');
                        },
                      ),
                    );
                  },
                ),
              ),
          ],
        ),
      ),
    );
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
            icon: const Icon(Icons.push_pin_outlined),
            tooltip: 'Pinned Messages',
            onPressed: _showPinnedMessagesSheet,
          ),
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
                                  onLongPress: () => _showMessageActions(message, isMe),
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

          // @Mention Autocomplete Overlay
          if (_mentionSuggestions.isNotEmpty)
            Container(
              constraints: const BoxConstraints(maxHeight: 160),
              decoration: BoxDecoration(
                color: Theme.of(context).cardColor,
                border: const Border(top: BorderSide(color: AppColors.border)),
              ),
              child: ListView.builder(
                shrinkWrap: true,
                itemCount: _mentionSuggestions.length,
                itemBuilder: (_, idx) {
                  final p = _mentionSuggestions[idx]['profiles'] as Map<String, dynamic>?;
                  final name = p?['full_name'] as String? ?? 'Member';
                  return ListTile(
                    dense: true,
                    leading: UserAvatar(radius: 14, name: name, avatarUrl: p?['avatar_url'] as String?),
                    title: Text(name, style: const TextStyle(fontSize: 13)),
                    onTap: () => _insertMention(name),
                  );
                },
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
                      onChanged: _onComposerChanged,
                      onSubmitted: (_) => _sendMessage(),
                      decoration: const InputDecoration(
                        hintText: 'Message channel... (@ to mention)',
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

  void _showMessageActions(dynamic message, bool isMe) {
    showModalBottomSheet(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                children: ['👍', '❤️', '😂', '😮', '🎉']
                    .map(
                      (e) => IconButton(
                        onPressed: () {
                          Navigator.pop(ctx);
                          _addReaction(message.id as String, e);
                        },
                        icon: Text(e, style: const TextStyle(fontSize: 22)),
                      ),
                    )
                    .toList(),
              ),
            ),
            const Divider(height: 1),
            ListTile(
              leading: const Icon(Icons.reply_rounded),
              title: const Text('Reply in thread'),
              onTap: () {
                Navigator.pop(ctx);
                _showThreadBottomSheet(message);
              },
            ),
            ListTile(
              leading: const Icon(Icons.push_pin_outlined),
              title: const Text('Pin message'),
              onTap: () {
                Navigator.pop(ctx);
                _pinMessage(message.id as String);
              },
            ),
            if (isMe) ...[
              ListTile(
                leading: const Icon(Icons.edit_outlined),
                title: const Text('Edit message'),
                onTap: () {
                  Navigator.pop(ctx);
                  _showEditDialog(message);
                },
              ),
              ListTile(
                leading: const Icon(Icons.delete_outline, color: AppColors.error),
                title: const Text('Delete message', style: TextStyle(color: AppColors.error)),
                onTap: () {
                  Navigator.pop(ctx);
                  _showDeleteDialog(message);
                },
              ),
            ],
          ],
        ),
      ),
    );
  }

  void _showEditDialog(dynamic message) {
    final ctrl = TextEditingController(text: message.content as String);
    showDialog(
      context: context,
      builder: (dCtx) => AlertDialog(
        title: const Text('Edit Message'),
        content: TextField(
          controller: ctrl,
          autofocus: true,
          maxLines: 3,
          decoration: const InputDecoration(hintText: 'Enter new content'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dCtx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              final newContent = ctrl.text.trim();
              if (newContent.isEmpty) return;
              Navigator.pop(dCtx);
              try {
                await ref.read(messageRepositoryProvider).editMessage(message.id as String, newContent);
                if (mounted) context.showSnackBar('Message updated');
              } catch (e) {
                if (mounted) context.showSnackBar('Failed to edit: $e', isError: true);
              }
            },
            child: const Text('Save'),
          ),
        ],
      ),
    );
  }

  void _showDeleteDialog(dynamic message) {
    showDialog(
      context: context,
      builder: (dCtx) => AlertDialog(
        title: const Text('Delete Message'),
        content: const Text('Are you sure you want to delete this message?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dCtx), child: const Text('Cancel')),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AppColors.error),
            onPressed: () async {
              Navigator.pop(dCtx);
              try {
                await ref.read(messageRepositoryProvider).deleteMessage(message.id as String);
                if (mounted) context.showSnackBar('Message deleted');
              } catch (e) {
                if (mounted) context.showSnackBar('Failed to delete: $e', isError: true);
              }
            },
            child: const Text('Delete', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
  }

  void _showThreadBottomSheet(dynamic parentMessage) {
    final threadController = TextEditingController();
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => Container(
          height: MediaQuery.of(ctx).size.height * 0.75,
          padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
          child: Column(
            children: [
              AppBar(
                title: const Text('Thread Replies', style: TextStyle(fontSize: 16)),
                leading: IconButton(
                  icon: const Icon(Icons.close),
                  onPressed: () => Navigator.pop(ctx),
                ),
                elevation: 0,
              ),
              Container(
                padding: const EdgeInsets.all(12),
                color: AppColors.surface,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    UserAvatar(
                      radius: 14,
                      name: (parentMessage.sender?.fullName ?? 'Member').toString(),
                      avatarUrl: parentMessage.sender?.avatarUrl?.toString(),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            (parentMessage.sender?.fullName ?? 'Member').toString(),
                            style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13),
                          ),
                          const SizedBox(height: 2),
                          Text((parentMessage.content ?? '').toString(), style: const TextStyle(fontSize: 13)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const Divider(height: 1),
              Expanded(
                child: FutureBuilder<List<dynamic>>(
                  future: ref.read(messageRepositoryProvider).getThreadReplies(parentMessage.id.toString()),
                  builder: (ctx, snapshot) {
                    if (snapshot.connectionState == ConnectionState.waiting) {
                      return const Center(child: CircularProgressIndicator());
                    }
                    final replies = snapshot.data ?? [];
                    if (replies.isEmpty) {
                      return const Center(
                        child: Text('No replies yet. Be the first to reply!', style: TextStyle(color: AppColors.textSecondary)),
                      );
                    }
                    return ListView.separated(
                      padding: const EdgeInsets.all(12),
                      itemCount: replies.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 8),
                      itemBuilder: (_, i) {
                        final r = replies[i];
                        return Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            UserAvatar(
                              radius: 12,
                              name: (r.sender?.fullName ?? 'Member').toString(),
                              avatarUrl: r.sender?.avatarUrl?.toString(),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text((r.sender?.fullName ?? 'Member').toString(), style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 12)),
                                  Text((r.content ?? '').toString(), style: const TextStyle(fontSize: 13)),
                                ],
                              ),
                            ),
                          ],
                        );
                      },
                    );
                  },
                ),
              ),
              SafeArea(
                child: Padding(
                  padding: const EdgeInsets.all(8),
                  child: Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: threadController,
                          decoration: const InputDecoration(
                            hintText: 'Reply in thread...',
                            isDense: true,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      IconButton.filled(
                        icon: const Icon(Icons.send_rounded, size: 18),
                        onPressed: () async {
                          final text = threadController.text.trim();
                          final user = ref.read(currentUserProvider);
                          if (text.isEmpty || user == null) return;
                          threadController.clear();
                          try {
                            await ref.read(messageRepositoryProvider).sendThreadReply(
                                  senderId: user.id,
                                  parentId: parentMessage.id as String,
                                  channelId: widget.channelId,
                                  content: text,
                                );
                            setSheetState(() {});
                          } catch (e) {
                            if (ctx.mounted) ScaffoldMessenger.of(ctx).showSnackBar(SnackBar(content: Text('Failed: $e')));
                          }
                        },
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
