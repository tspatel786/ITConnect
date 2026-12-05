import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../../core/constants/app_colors.dart';
import '../../../core/extensions/context_extensions.dart';
import '../../../models/message.dart';
import '../../../providers/auth_provider.dart';
import '../../../providers/message_provider.dart';
import '../../../services/call_signaling_service.dart';
import '../../../widgets/empty_state.dart';
import '../../../widgets/user_avatar.dart';

// ---------------------------------------------------------------------------
// Quick reactions
// ---------------------------------------------------------------------------

const _quickReactions = ['👍', '❤️', '😂'];

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

class MessageScreen extends ConsumerStatefulWidget {
  final String conversationId;

  const MessageScreen({super.key, required this.conversationId});

  @override
  ConsumerState<MessageScreen> createState() => _MessageScreenState();
}

class _MessageScreenState extends ConsumerState<MessageScreen> {
  final _messageController = TextEditingController();
  final _scrollController = ScrollController();
  bool _isSending = false;
  Map<String, dynamic>? _otherProfile;
  String _otherStatus = 'offline';

  @override
  void initState() {
    super.initState();
    _loadOtherMember();
  }

  Future<void> _loadOtherMember() async {
    final user = ref.read(currentUserProvider);
    if (user == null) return;
    try {
      final rows = await Supabase.instance.client
          .from('direct_conversation_members')
          .select('user_id, profiles!direct_conversation_members_user_id_fkey(id, full_name, avatar_url, status)')
          .eq('conversation_id', widget.conversationId)
          .neq('user_id', user.id)
          .limit(1);
      if (rows.isNotEmpty && mounted) {
        final row = rows.first;
        final prof = row['profiles'] as Map<String, dynamic>?;
        setState(() {
          _otherProfile = prof;
          _otherStatus = prof?['status'] as String? ?? 'offline';
        });
      }
    } catch (_) {}
  }

  /// Whether the list is scrolled close enough to the bottom that we should
  /// auto-scroll when a new message arrives.
  bool get _isNearBottom {
    if (!_scrollController.hasClients) return true;
    final pos = _scrollController.position;
    return pos.maxScrollExtent - pos.pixels < 120;
  }

  void _scrollToBottom({bool animated = true}) {
    if (!_scrollController.hasClients) return;
    if (animated) {
      _scrollController.animateTo(
        _scrollController.position.maxScrollExtent,
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeOut,
      );
    } else {
      _scrollController.jumpTo(_scrollController.position.maxScrollExtent);
    }
  }

  @override
  void dispose() {
    _messageController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  Future<void> _sendMessage() async {
    final text = _messageController.text.trim();
    if (text.isEmpty) return;

    final user = ref.read(currentUserProvider);
    if (user == null) {
      context.showSnackBar('Please sign in to send messages', isError: true);
      return;
    }

    _messageController.clear();
    setState(() => _isSending = true);

    try {
      final repo = ref.read(messageRepositoryProvider);
      await repo.sendMessage(
        senderId: user.id,
        conversationId: widget.conversationId,
        content: text,
      );

      // The realtime stream will update the list; just ensure we scroll.
      WidgetsBinding.instance.addPostFrameCallback((_) => _scrollToBottom());
    } catch (e) {
      if (mounted) {
        context.showSnackBar('Failed to send message: $e', isError: true);
      }
    } finally {
      if (mounted) setState(() => _isSending = false);
    }
  }

  Future<void> _addReaction(String messageId, String emoji) async {
    final userId = ref.read(currentUserProvider)?.id;
    if (userId == null) return;
    try {
      await Supabase.instance.client.from('message_reactions').upsert({
        'message_id': messageId,
        'user_id': userId,
        'emoji': emoji,
      }, onConflict: 'message_id,user_id,emoji');
    } catch (_) {}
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
            conversationId: widget.conversationId,
            content: 'Shared ${picked.name}',
            type: 'file',
          );
      final storagePath =
          'dms/${widget.conversationId}/${msg.id}/${DateTime.now().millisecondsSinceEpoch}-${picked.name}';
      await client.storage.from('message-attachments').upload(storagePath, file);
      await client.from('message_attachments').insert({
        'message_id': msg.id,
        'file_name': picked.name,
        'file_url': storagePath,
        'file_size': picked.size,
        'file_type': picked.extension ?? 'application/octet-stream',
      });
      WidgetsBinding.instance.addPostFrameCallback((_) => _scrollToBottom());
    } catch (e) {
      if (mounted) {
        context.showSnackBar('Upload failed: $e', isError: true);
      }
    } finally {
      if (mounted) setState(() => _isSending = false);
    }
  }

  Future<void> _startCall({required String type}) async {
    final user = ref.read(currentUserProvider);
    final otherId = _otherProfile?['id'] as String?;
    if (user == null || otherId == null) {
      context.showSnackBar('Recipient not available yet', isError: true);
      return;
    }

    final otherName = _otherProfile?['full_name'] as String? ?? 'Teammate';
    final callId = '${user.id}-${DateTime.now().millisecondsSinceEpoch}';
    final payload = <String, dynamic>{
      'callId': callId,
      'callerId': user.id,
      'callerName': (user.userMetadata?['full_name'] as String?) ??
          user.email?.split('@').first ??
          'User',
      'callerAvatar': user.userMetadata?['avatar_url'],
      'targetUserId': otherId,
      'callType': type,
      'chatId': widget.conversationId,
      'timestamp': DateTime.now().millisecondsSinceEpoch,
    };

    try {
      await ref.read(messageRepositoryProvider).sendMessage(
            senderId: user.id,
            conversationId: widget.conversationId,
            content: 'Started a ${type == 'audio' ? 'voice' : 'video'} call',
          );
    } catch (_) {}

    if (!mounted) return;
    await CallSignalingService.instance.showContactCallSheet(
      context,
      callId: callId,
      isCaller: true,
      callType: type,
      peerName: otherName,
      peerAvatarUrl: _otherProfile?['avatar_url'] as String?,
      outgoingPayload: payload,
    );
  }

  @override
  Widget build(BuildContext context) {
    // Use the realtime stream provider instead of the one-shot FutureProvider.
    final messagesAsync =
        ref.watch(realtimeDirectMessagesProvider(widget.conversationId));
    final currentUser = ref.watch(currentUserProvider);

    // Auto-scroll when new messages arrive (only if near bottom).
    ref.listen<AsyncValue<List<Message>>>(
      realtimeDirectMessagesProvider(widget.conversationId),
      (_, next) {
        if (next is AsyncData<List<Message>> && _isNearBottom) {
          WidgetsBinding.instance
              .addPostFrameCallback((_) => _scrollToBottom());
        }
      },
    );

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 0,
        title: Row(
          children: [
            UserAvatar(
              radius: 18,
              name: _otherProfile?['full_name'] as String? ?? 'Direct Message',
              avatarUrl: _otherProfile?['avatar_url'] as String?,
              status: _otherStatus,
              showStatus: true,
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    _otherProfile?['full_name'] as String? ?? 'Direct Message',
                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                    overflow: TextOverflow.ellipsis,
                  ),
                  Text(
                    _otherStatus[0].toUpperCase() + _otherStatus.substring(1),
                    style: TextStyle(
                      fontSize: 12,
                      color: _otherStatus == 'online' ? AppColors.online : AppColors.textSecondary,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.phone_outlined),
            tooltip: 'Audio Call',
            onPressed: () => _startCall(type: 'audio'),
          ),
          IconButton(
            icon: const Icon(Icons.videocam_outlined),
            tooltip: 'Video Call',
            onPressed: () => _startCall(type: 'video'),
          ),
        ],
      ),
      body: Column(
        children: [
          // ── Messages list ──────────────────────────────────────────────
          Expanded(
            child: messagesAsync.when(
              data: (messages) {
                if (messages.isEmpty) {
                  return const EmptyState(
                    icon: Icons.chat_bubble_outline_rounded,
                    title: 'Start of Conversation',
                    description:
                        'This is the very beginning of your direct message history.',
                  );
                }

                return ListView.builder(
                  controller: _scrollController,
                  padding: const EdgeInsets.symmetric(
                      horizontal: 16, vertical: 12),
                  itemCount: messages.length,
                  itemBuilder: (context, index) {
                    final message = messages[index];
                    final isMe = message.senderId == currentUser?.id;
                    return _MessageBubble(
                      message: message,
                      isMe: isMe,
                      onReact: _addReaction,
                    );
                  },
                );
              },
              loading: () =>
                  const Center(child: CircularProgressIndicator()),
              error: (err, _) =>
                  Center(child: Text('Error loading messages: $err')),
            ),
          ),

          // ── Composer ───────────────────────────────────────────────────
          Container(
            padding:
                const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: Theme.of(context).scaffoldBackgroundColor,
              border: const Border(
                  top: BorderSide(color: AppColors.border)),
            ),
            child: SafeArea(
              top: false,
              child: Row(
                children: [
                  IconButton(
                    icon: const Icon(Icons.attach_file_rounded,
                        color: AppColors.textSecondary),
                    onPressed: _isSending ? null : _pickAndUploadAttachment,
                  ),
                  Expanded(
                    child: TextField(
                      controller: _messageController,
                      maxLines: null,
                      keyboardType: TextInputType.multiline,
                      decoration: const InputDecoration(
                        hintText: 'Type a message...',
                        isDense: true,
                        contentPadding: EdgeInsets.symmetric(
                            horizontal: 16, vertical: 10),
                      ),
                      onSubmitted: (_) => _sendMessage(),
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
                          : const Icon(Icons.send_rounded,
                              color: Colors.white, size: 18),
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

// ---------------------------------------------------------------------------
// Message bubble
// ---------------------------------------------------------------------------

class _MessageBubble extends StatelessWidget {
  final Message message;
  final bool isMe;
  final Future<void> Function(String messageId, String emoji) onReact;

  const _MessageBubble({
    required this.message,
    required this.isMe,
    required this.onReact,
  });

  @override
  Widget build(BuildContext context) {
    final timeStr = DateFormat('h:mm a').format(message.createdAt);
    final sender = message.sender;

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment:
            isMe ? MainAxisAlignment.end : MainAxisAlignment.start,
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          // Avatar (shown for others only)
          if (!isMe) ...[
            UserAvatar(
              avatarUrl: sender?.avatarUrl,
              name: sender?.fullName ?? 'User',
              radius: 16,
            ),
            const SizedBox(width: 8),
          ],

          // Bubble + meta
          Column(
            crossAxisAlignment:
                isMe ? CrossAxisAlignment.end : CrossAxisAlignment.start,
            children: [
              // Sender name (shown for others only)
              if (!isMe && sender != null) ...[
                Text(
                  sender.fullName,
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: AppColors.textSecondary,
                  ),
                ),
                const SizedBox(height: 2),
              ],

              // Bubble
              Container(
                constraints: BoxConstraints(
                  maxWidth: MediaQuery.of(context).size.width * 0.72,
                ),
                padding: const EdgeInsets.symmetric(
                    horizontal: 14, vertical: 10),
                decoration: BoxDecoration(
                  color:
                      isMe ? AppColors.primary : AppColors.surface,
                  borderRadius: BorderRadius.only(
                    topLeft: const Radius.circular(16),
                    topRight: const Radius.circular(16),
                    bottomLeft: Radius.circular(isMe ? 16 : 4),
                    bottomRight: Radius.circular(isMe ? 4 : 16),
                  ),
                  border: isMe
                      ? null
                      : Border.all(color: AppColors.border),
                ),
                child: Column(
                  crossAxisAlignment: isMe
                      ? CrossAxisAlignment.end
                      : CrossAxisAlignment.start,
                  children: [
                    Text(
                      message.content,
                      style: TextStyle(
                        fontSize: 14,
                        color: isMe
                            ? Colors.white
                            : AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          timeStr,
                          style: TextStyle(
                            fontSize: 10,
                            color: isMe
                                ? Colors.white70
                                : AppColors.textMuted,
                          ),
                        ),
                        if (message.isEdited) ...[
                          const SizedBox(width: 4),
                          Text(
                            '(edited)',
                            style: TextStyle(
                              fontSize: 10,
                              fontStyle: FontStyle.italic,
                              color: isMe
                                  ? Colors.white54
                                  : AppColors.textMuted,
                            ),
                          ),
                        ],
                        if (isMe) ...[
                          const SizedBox(width: 4),
                          const Icon(
                            Icons.done_all_rounded,
                            size: 13,
                            color: Colors.white70,
                          ),
                        ],
                      ],
                    ),
                  ],
                ),
              ),

              // Quick reaction row
              const SizedBox(height: 2),
              _ReactionRow(
                messageId: message.id,
                isMe: isMe,
                onReact: onReact,
              ),
            ],
          ),

          // Spacer for "my" messages where avatar would appear
          if (isMe) const SizedBox(width: 40),
        ],
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Reaction row
// ---------------------------------------------------------------------------

class _ReactionRow extends StatelessWidget {
  final String messageId;
  final bool isMe;
  final Future<void> Function(String messageId, String emoji) onReact;

  const _ReactionRow({
    required this.messageId,
    required this.isMe,
    required this.onReact,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: _quickReactions
          .map(
            (emoji) => GestureDetector(
              onTap: () => onReact(messageId, emoji),
              child: Container(
                margin: const EdgeInsets.only(right: 4),
                padding: const EdgeInsets.symmetric(
                    horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppColors.border),
                ),
                child: Text(emoji,
                    style: const TextStyle(fontSize: 13)),
              ),
            ),
          )
          .toList(),
    );
  }
}
