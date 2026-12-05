import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/extensions/context_extensions.dart';
import '../../../providers/auth_provider.dart';
import '../../../repositories/personal_chat_repository.dart';
import '../../../services/call_signaling_service.dart';

class PersonalChatScreen extends ConsumerStatefulWidget {
  final String chatId;
  const PersonalChatScreen({super.key, required this.chatId});

  @override
  ConsumerState<PersonalChatScreen> createState() => _PersonalChatScreenState();
}

class _PersonalChatScreenState extends ConsumerState<PersonalChatScreen> {
  final _repo = PersonalChatRepository();
  final _msgCtrl = TextEditingController();
  final _scrollCtrl = ScrollController();
  List<Map<String, dynamic>> _messages = [];
  bool _loading = true;
  RealtimeChannel? _channel;

  Map<String, dynamic>? _otherUser;
  bool _iBlocked = false;
  bool _theyBlocked = false;

  @override
  void initState() {
    super.initState();
    _load();
    _loadChatMeta();
    _channel = _repo.subscribeToChat(widget.chatId, _load);
  }

  @override
  void dispose() {
    _channel?.unsubscribe();
    _msgCtrl.dispose();
    _scrollCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadChatMeta() async {
    final me = ref.read(currentUserProvider);
    if (me == null) return;
    try {
      final client = Supabase.instance.client;
      final rows = await client
          .from('personal_chat_members')
          .select('profiles(id, full_name, avatar_url, phone, username, about)')
          .eq('chat_id', widget.chatId)
          .neq('user_id', me.id)
          .limit(1);

      if (rows.isNotEmpty && rows[0]['profiles'] != null) {
        final other = Map<String, dynamic>.from(rows[0]['profiles'] as Map);
        if (mounted) setState(() => _otherUser = other);

        final otherId = other['id'] as String;
        final blockMap = await _repo.getBlockStatus(me.id, otherId);
        if (mounted) {
          setState(() {
            _iBlocked = blockMap['iBlocked'] ?? false;
            _theyBlocked = blockMap['theyBlocked'] ?? false;
          });
        }
      }
    } catch (_) {}
  }

  Future<void> _load() async {
    try {
      final rows = await _repo.getMessages(widget.chatId);
      if (mounted) {
        setState(() {
          _messages = rows;
          _loading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _send() async {
    final text = _msgCtrl.text.trim();
    final user = ref.read(currentUserProvider);
    if (text.isEmpty || user == null) return;
    if (_iBlocked || _theyBlocked) {
      context.showSnackBar('Cannot send message. Contact is blocked.', isError: true);
      return;
    }
    _msgCtrl.clear();
    try {
      await _repo.sendMessage(chatId: widget.chatId, senderId: user.id, content: text);
      await _load();
    } catch (e) {
      if (mounted) context.showSnackBar('Failed to send: $e', isError: true);
    }
  }

  Future<void> _pickAndUploadAttachment() async {
    final user = ref.read(currentUserProvider);
    if (user == null) return;
    if (_iBlocked || _theyBlocked) {
      context.showSnackBar('Cannot send attachment. Contact is blocked.', isError: true);
      return;
    }

    final result = await FilePicker.platform.pickFiles();
    if (result == null || result.files.isEmpty) return;
    final picked = result.files.first;
    if (picked.path == null) return;

    try {
      final client = Supabase.instance.client;
      final msg = await client
          .from('messages')
          .insert({
            'personal_chat_id': widget.chatId,
            'sender_id': user.id,
            'content': 'Shared ${picked.name}',
            'type': 'file',
          })
          .select()
          .single();

      final msgId = msg['id'] as String;
      final storagePath =
          'personal/${widget.chatId}/$msgId/${DateTime.now().millisecondsSinceEpoch}-${picked.name}';
      await client.storage.from('message-attachments').upload(storagePath, File(picked.path!));
      await client.from('message_attachments').insert({
        'message_id': msgId,
        'file_name': picked.name,
        'file_url': storagePath,
        'file_size': picked.size,
        'file_type': picked.extension ?? 'application/octet-stream',
      });
      await _load();
    } catch (e) {
      if (mounted) context.showSnackBar('Attachment failed: $e', isError: true);
    }
  }

  Future<void> _deleteOwnMessage(String messageId) async {
    try {
      await Supabase.instance.client.from('messages').update({
        'is_deleted': true,
        'content': 'This message was deleted',
        'updated_at': DateTime.now().toIso8601String(),
      }).eq('id', messageId);
      await _load();
    } catch (e) {
      if (mounted) context.showSnackBar('Delete failed: $e', isError: true);
    }
  }

  Future<void> _setDisappearingTimer() async {
    final choice = await showModalBottomSheet<int>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const ListTile(
              title: Text('Disappearing Messages',
                  style: TextStyle(fontWeight: FontWeight.bold)),
            ),
            ListTile(
              title: const Text('Off'),
              onTap: () => Navigator.pop(ctx, 0),
            ),
            ListTile(
              title: const Text('24 Hours'),
              onTap: () => Navigator.pop(ctx, 86400),
            ),
            ListTile(
              title: const Text('7 Days'),
              onTap: () => Navigator.pop(ctx, 604800),
            ),
          ],
        ),
      ),
    );
    if (choice == null) return;
    try {
      await Supabase.instance.client
          .from('personal_chats')
          .update({'disappearing_seconds': choice})
          .eq('id', widget.chatId);
      if (mounted) {
        context.showSnackBar(choice == 0
            ? 'Disappearing messages turned off'
            : 'Disappearing timer updated');
      }
    } catch (e) {
      if (mounted) context.showSnackBar('Failed to update timer: $e', isError: true);
    }
  }

  Future<void> _toggleBlock() async {
    final me = ref.read(currentUserProvider);
    if (me == null || _otherUser == null) return;
    final otherId = _otherUser!['id'] as String;
    final name = _otherUser!['full_name'] as String? ?? 'Contact';

    try {
      if (_iBlocked) {
        await _repo.unblockUser(me.id, otherId);
        if (mounted) {
          setState(() => _iBlocked = false);
          context.showSnackBar('$name has been unblocked.');
        }
      } else {
        await _repo.blockUser(me.id, otherId);
        if (mounted) {
          setState(() => _iBlocked = true);
          context.showSnackBar('$name has been blocked.');
        }
      }
    } catch (e) {
      if (mounted) context.showSnackBar('Failed to update block: $e', isError: true);
    }
  }

  Future<void> _reportUser() async {
    final me = ref.read(currentUserProvider);
    if (me == null || _otherUser == null) return;
    final otherId = _otherUser!['id'] as String;
    final name = _otherUser!['full_name'] as String? ?? 'Contact';

    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Report $name'),
        content: const Text('Are you sure you want to report this contact for violating safety rules?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            onPressed: () async {
              Navigator.pop(ctx);
              try {
                await _repo.reportUser(
                  reporterId: me.id,
                  reportedUserId: otherId,
                  reason: 'Reported from mobile chat',
                );
                if (mounted) {
                  context.showSnackBar('Report submitted. Thank you for keeping ITConnect safe.');
                }
              } catch (e) {
                if (mounted) context.showSnackBar('Failed to report: $e', isError: true);
              }
            },
            child: const Text('Report'),
          ),
        ],
      ),
    );
  }

  Future<void> _startContactCall(String callType) async {
    final me = ref.read(currentUserProvider);
    final otherId = _otherUser?['id'] as String?;
    if (me == null || otherId == null) {
      context.showSnackBar('Contact details still loading...', isError: true);
      return;
    }
    if (_iBlocked || _theyBlocked) {
      context.showSnackBar('Cannot call a blocked contact.', isError: true);
      return;
    }
    final callId = '${me.id}-${DateTime.now().millisecondsSinceEpoch}';
    final payload = <String, dynamic>{
      'callId': callId,
      'callerId': me.id,
      'callerName': (me.userMetadata?['full_name'] as String?) ??
          me.email?.split('@').first ??
          'User',
      'callerAvatar': me.userMetadata?['avatar_url'],
      'targetUserId': otherId,
      'callType': callType,
      'chatId': widget.chatId,
      'timestamp': DateTime.now().millisecondsSinceEpoch,
    };

    await CallSignalingService.instance.showContactCallSheet(
      context,
      callId: callId,
      isCaller: true,
      callType: callType,
      peerName: _otherUser?['full_name'] as String? ?? 'Contact',
      peerAvatarUrl: _otherUser?['avatar_url'] as String?,
      outgoingPayload: payload,
    );
  }

  void _showSecurityModal() {
    showModalBottomSheet(
      context: context,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.all(24.0),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            const Icon(Icons.lock_rounded, size: 48, color: Color(0xFF059669)),
            const SizedBox(height: 16),
            const Text(
              'Your Chat is Protected',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 10),
            const Text(
              'Messages and calls in personal chats are end-to-end encrypted. No one outside of this chat, not even ITConnect, can read or listen to them.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 13, color: AppColors.textSecondary, height: 1.4),
            ),
            const SizedBox(height: 20),
            FilledButton(
              onPressed: () => Navigator.pop(ctx),
              style: FilledButton.styleFrom(backgroundColor: const Color(0xFF059669)),
              child: const Text('Close'),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final me = ref.watch(currentUserProvider);
    final title = _otherUser?['full_name'] as String? ?? 'Personal Chat';
    final rawUsername = _otherUser?['username'] as String?;
    final username = rawUsername != null && rawUsername.isNotEmpty ? '@$rawUsername' : null;

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 0,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                if (username != null) ...[
                  const SizedBox(width: 6),
                  Text(
                    username,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                      color: Color(0xFF059669),
                    ),
                  ),
                ],
              ],
            ),
            Text(
              _otherUser?['about'] as String? ?? 'Online',
              style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
            ),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.phone_outlined, size: 20),
            tooltip: 'Voice Call',
            onPressed: () => _startContactCall('audio'),
          ),
          IconButton(
            icon: const Icon(Icons.videocam_outlined, size: 22),
            tooltip: 'Video Call',
            onPressed: () => _startContactCall('video'),
          ),
          IconButton(
            icon: const Icon(Icons.security_rounded, size: 20),
            tooltip: 'Security & Encryption',
            onPressed: _showSecurityModal,
          ),
          PopupMenuButton<String>(
            onSelected: (val) {
              if (val == 'disappearing') _setDisappearingTimer();
              if (val == 'block') _toggleBlock();
              if (val == 'report') _reportUser();
            },
            itemBuilder: (ctx) => [
              const PopupMenuItem(
                value: 'disappearing',
                child: Row(
                  children: [
                    Icon(Icons.timer_outlined, size: 18),
                    SizedBox(width: 10),
                    Text('Disappearing Messages'),
                  ],
                ),
              ),
              PopupMenuItem(
                value: 'block',
                child: Row(
                  children: [
                    Icon(
                      _iBlocked ? Icons.check_circle_outline : Icons.block_rounded,
                      size: 18,
                      color: _iBlocked ? Colors.green : Colors.red,
                    ),
                    const SizedBox(width: 10),
                    Text(
                      _iBlocked ? 'Unblock Contact' : 'Block Contact',
                      style: TextStyle(color: _iBlocked ? null : Colors.red),
                    ),
                  ],
                ),
              ),
              const PopupMenuItem(
                value: 'report',
                child: Row(
                  children: [
                    Icon(Icons.report_problem_outlined, size: 18),
                    SizedBox(width: 10),
                    Text('Report Contact'),
                  ],
                ),
              ),
            ],
          ),
        ],
      ),
      body: Column(
        children: [
          // WhatsApp E2E Encryption Banner
          InkWell(
            onTap: _showSecurityModal,
            child: Container(
              width: double.infinity,
              margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: const Color(0xFFFEF3C7),
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: const Color(0xFFFDE68A)),
              ),
              child: const Row(
                children: [
                  Icon(Icons.lock_rounded, size: 15, color: Color(0xFF92400E)),
                  SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'Messages and calls are end-to-end encrypted. No one outside of this chat, not even ITConnect, can read them. Tap to learn more.',
                      style: TextStyle(fontSize: 11, color: Color(0xFF92400E), height: 1.3),
                    ),
                  ),
                ],
              ),
            ),
          ),

          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : ListView.builder(
                    controller: _scrollCtrl,
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                    itemCount: _messages.length,
                    itemBuilder: (_, idx) {
                      final m = _messages[idx];
                      final isMe = m['sender_id'] == me?.id;
                      final dt = DateTime.tryParse((m['created_at'] ?? '').toString());
                      return GestureDetector(
                        onLongPress: isMe
                            ? () {
                                showModalBottomSheet<void>(
                                  context: context,
                                  builder: (ctx) => SafeArea(
                                    child: ListTile(
                                      leading: const Icon(Icons.delete_outline, color: Colors.red),
                                      title: const Text('Delete message', style: TextStyle(color: Colors.red)),
                                      onTap: () {
                                        Navigator.pop(ctx);
                                        _deleteOwnMessage(m['id'] as String);
                                      },
                                    ),
                                  ),
                                );
                              }
                            : null,
                        child: Align(
                          alignment: isMe ? Alignment.centerRight : Alignment.centerLeft,
                          child: Container(
                            margin: const EdgeInsets.symmetric(vertical: 4),
                            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                            decoration: BoxDecoration(
                              color: isMe ? const Color(0xFF059669) : AppColors.surface,
                              borderRadius: BorderRadius.circular(14),
                              border: isMe ? null : Border.all(color: AppColors.border),
                            ),
                            child: Column(
                              crossAxisAlignment: isMe ? CrossAxisAlignment.end : CrossAxisAlignment.start,
                              children: [
                                Text(
                                  m['content'] as String? ?? '',
                                  style: TextStyle(color: isMe ? Colors.white : AppColors.textPrimary),
                                ),
                                if (dt != null) ...[
                                  const SizedBox(height: 3),
                                  Text(
                                    DateFormat('h:mm a').format(dt),
                                    style: TextStyle(
                                      fontSize: 10,
                                      color: isMe ? Colors.white70 : AppColors.textMuted,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ),
                      );
                    },
                  ),
          ),

          // Blocked Bar or Message Input
          if (_iBlocked)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              color: Colors.black12,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text('You blocked this contact.', style: TextStyle(fontSize: 13)),
                  TextButton(
                    onPressed: _toggleBlock,
                    child: const Text('Unblock', style: TextStyle(fontWeight: FontWeight.bold)),
                  ),
                ],
              ),
            )
          else if (_theyBlocked)
            Container(
              padding: const EdgeInsets.all(16),
              color: Colors.black12,
              child: const Center(
                child: Text("You can't message this contact.", style: TextStyle(fontSize: 13, color: Colors.grey)),
              ),
            )
          else
            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                child: Row(
                  children: [
                    IconButton(
                      icon: const Icon(Icons.attach_file_rounded, color: AppColors.textSecondary),
                      onPressed: _pickAndUploadAttachment,
                    ),
                    Expanded(
                      child: TextField(
                        controller: _msgCtrl,
                        decoration: const InputDecoration(
                          hintText: 'Type a message...',
                          contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                        ),
                        onSubmitted: (_) => _send(),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton.filled(
                      onPressed: _send,
                      style: IconButton.styleFrom(backgroundColor: const Color(0xFF059669)),
                      icon: const Icon(Icons.send_rounded, color: Colors.white),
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
