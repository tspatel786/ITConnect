import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/extensions/context_extensions.dart';
import '../../../providers/auth_provider.dart';
import '../../../repositories/personal_chat_repository.dart';
import '../../../widgets/empty_state.dart';
import '../../../widgets/user_avatar.dart';

class PersonalChatsScreen extends ConsumerStatefulWidget {
  const PersonalChatsScreen({super.key});

  @override
  ConsumerState<PersonalChatsScreen> createState() => _PersonalChatsScreenState();
}

class _PersonalChatsScreenState extends ConsumerState<PersonalChatsScreen> {
  final _repo = PersonalChatRepository();
  bool _loading = true;
  List<Map<String, dynamic>> _chats = [];
  List<Map<String, dynamic>> _stories = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final user = ref.read(currentUserProvider);
    if (user == null) return;
    setState(() => _loading = true);
    try {
      final results = await Future.wait([
        _repo.getMyPersonalChats(user.id),
        _repo.getActiveStories(),
      ]);
      if (mounted) {
        setState(() {
          _chats = results[0];
          _stories = results[1];
        });
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _openCreateStoryDialog() {
    final user = ref.read(currentUserProvider);
    if (user == null) return;
    final ctrl = TextEditingController();
    File? selectedImage;

    showDialog<void>(
      context: context,
      builder: (dCtx) => StatefulBuilder(
        builder: (dCtx, setDialogState) => AlertDialog(
          title: const Text('Post 24h Status'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: ctrl,
                autofocus: true,
                maxLength: 200,
                decoration: const InputDecoration(hintText: "What's on your mind?"),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  OutlinedButton.icon(
                    icon: const Icon(Icons.photo_library_outlined, size: 18),
                    label: Text(selectedImage == null ? 'Add Photo' : 'Change Photo'),
                    onPressed: () async {
                      final picked = await ImagePicker().pickImage(
                        source: ImageSource.gallery,
                        imageQuality: 85,
                      );
                      if (picked != null) {
                        setDialogState(() => selectedImage = File(picked.path));
                      }
                    },
                  ),
                  if (selectedImage != null) ...[
                    const SizedBox(width: 8),
                    IconButton(
                      icon: const Icon(Icons.close, color: Colors.red, size: 18),
                      onPressed: () => setDialogState(() => selectedImage = null),
                    ),
                  ],
                ],
              ),
              if (selectedImage != null)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(8),
                    child: Image.file(selectedImage!, height: 110, fit: BoxFit.cover),
                  ),
                ),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(dCtx), child: const Text('Cancel')),
            FilledButton(
              onPressed: () async {
                final text = ctrl.text.trim();
                if (text.isEmpty && selectedImage == null) {
                  context.showSnackBar('Enter text or pick a photo', isError: true);
                  return;
                }
                Navigator.pop(dCtx);
                try {
                  await _repo.createStory(user.id, text, imageFile: selectedImage);
                  if (mounted) {
                    context.showSnackBar('Status posted for 24 hours');
                    _load();
                  }
                } catch (e) {
                  if (mounted) context.showSnackBar('Failed: $e', isError: true);
                }
              },
              child: const Text('Post'),
            ),
          ],
        ),
      ),
    );
  }

  void _viewStoryGroup(List<Map<String, dynamic>> stories) {
    final user = ref.read(currentUserProvider);
    int idx = 0;

    showDialog<void>(
      context: context,
      builder: (dCtx) => StatefulBuilder(
        builder: (dCtx, setDialogState) {
          final story = stories[idx];
          final profile = story['profile'] as Map<String, dynamic>?;
          final name = profile?['full_name'] as String? ?? 'Status';
          final isMine = story['user_id'] == user?.id;

          return AlertDialog(
            title: Row(
              children: [
                Expanded(
                  child: Text(
                    stories.length > 1 ? '$name (${idx + 1}/${stories.length})' : name,
                    style: const TextStyle(fontSize: 16),
                  ),
                ),
                if (isMine)
                  IconButton(
                    icon: const Icon(Icons.delete_outline, color: Colors.red),
                    onPressed: () async {
                      Navigator.pop(dCtx);
                      await _repo.deleteStory(story['id'] as String);
                      _load();
                    },
                  ),
              ],
            ),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (story['media_url'] != null) ...[
                  Image.network(
                    story['media_url'] as String,
                    height: 200,
                    fit: BoxFit.contain,
                    errorBuilder: (_, __, ___) => const Icon(Icons.broken_image_outlined, size: 48),
                  ),
                  const SizedBox(height: 12),
                ],
                if (story['caption'] != null && (story['caption'] as String).isNotEmpty)
                  Text(
                    story['caption'] as String,
                    style: const TextStyle(fontSize: 15),
                  ),
              ],
            ),
            actions: [
              if (idx > 0)
                TextButton(
                  onPressed: () => setDialogState(() => idx--),
                  child: const Text('Prev'),
                ),
              if (idx < stories.length - 1)
                TextButton(
                  onPressed: () => setDialogState(() => idx++),
                  child: const Text('Next'),
                ),
              TextButton(onPressed: () => Navigator.pop(dCtx), child: const Text('Close')),
            ],
          );
        },
      ),
    );
  }

  void _showChatOptions(Map<String, dynamic> row, String chatId, String title) {
    final user = ref.read(currentUserProvider);
    if (user == null) return;
    final isPinned = row['is_pinned'] == true;
    final isMuted = row['is_muted'] == true;

    showModalBottomSheet(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: Icon(isPinned ? Icons.push_pin_outlined : Icons.push_pin_rounded),
              title: Text(isPinned ? 'Unpin "$title"' : 'Pin "$title"'),
              onTap: () async {
                Navigator.pop(ctx);
                await _repo.togglePinChat(chatId, user.id, !isPinned);
                _load();
              },
            ),
            ListTile(
              leading: Icon(isMuted ? Icons.notifications_active_outlined : Icons.notifications_off_outlined),
              title: Text(isMuted ? 'Unmute notifications' : 'Mute notifications'),
              onTap: () async {
                Navigator.pop(ctx);
                await _repo.toggleMuteChat(chatId, user.id, !isMuted);
                _load();
              },
            ),
          ],
        ),
      ),
    );
  }

  void _openNewChatSheet() {
    final user = ref.read(currentUserProvider);
    if (user == null) return;
    final searchCtrl = TextEditingController();
    List<Map<String, dynamic>> results = [];

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => Padding(
          padding: EdgeInsets.only(
            left: 16,
            right: 16,
            top: 16,
            bottom: MediaQuery.of(ctx).viewInsets.bottom + 16,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('New Personal Chat', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
              const SizedBox(height: 12),
              TextField(
                controller: searchCtrl,
                decoration: const InputDecoration(
                  hintText: 'Search by @username or name',
                  prefixIcon: Icon(Icons.search),
                ),
                onChanged: (q) async {
                  final found = await _repo.searchUsers(q, user.id);
                  setSheetState(() => results = found);
                },
              ),
              const SizedBox(height: 12),
              SizedBox(
                height: 240,
                child: ListView.builder(
                  itemCount: results.length,
                  itemBuilder: (_, idx) {
                    final u = results[idx];
                    return ListTile(
                      leading: CircleAvatar(child: Text((u['full_name'] as String? ?? 'U')[0].toUpperCase())),
                      title: Text(u['full_name'] as String? ?? 'User'),
                      subtitle: Text((u['username'] != null ? '@${u['username']}' : (u['about'] ?? 'Available on ITConnect')).toString()),
                      onTap: () async {
                        final chatId = await _repo.startPersonalChat(u['id'] as String);
                        if (ctx.mounted) Navigator.pop(ctx);
                        if (mounted) context.push('/personal/$chatId');
                      },
                    );
                  },
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Personal Chats', style: TextStyle(fontWeight: FontWeight.bold)),
        actions: [
          IconButton(
            icon: const Icon(Icons.business_rounded),
            tooltip: 'Switch to Company',
            onPressed: () => context.go('/home'),
          ),
        ],
      ),
      body: Column(
        children: [
          // 24-Hour Stories Strip (grouped per user)
          Builder(
            builder: (context) {
              final grouped = <String, List<Map<String, dynamic>>>{};
              for (final s in _stories) {
                final uid = s['user_id'] as String? ?? '';
                if (uid.isEmpty) continue;
                grouped.putIfAbsent(uid, () => []).add(s);
              }
              final entries = grouped.entries.toList();
              return SizedBox(
                height: 92,
                child: ListView.builder(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  itemCount: 1 + entries.length,
                  itemBuilder: (_, idx) {
                    if (idx == 0) {
                      return Padding(
                        padding: const EdgeInsets.only(right: 12),
                        child: GestureDetector(
                          onTap: _openCreateStoryDialog,
                          child: Column(
                            children: [
                              Container(
                                width: 52,
                                height: 52,
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: AppColors.primary.withOpacity(0.1),
                                  border: Border.all(color: AppColors.primary, width: 1.5),
                                ),
                                child: const Icon(Icons.add, color: AppColors.primary),
                              ),
                              const SizedBox(height: 4),
                              const Text('My Status', style: TextStyle(fontSize: 11)),
                            ],
                          ),
                        ),
                      );
                    }
                    final userStories = entries[idx - 1].value;
                    final first = userStories.first;
                    final profile = first['profile'] as Map<String, dynamic>?;
                    final name = (profile?['full_name'] as String? ?? 'Status').split(' ').first;
                    return Padding(
                      padding: const EdgeInsets.only(right: 12),
                      child: GestureDetector(
                        onTap: () => _viewStoryGroup(userStories),
                        child: Column(
                          children: [
                            Container(
                              padding: const EdgeInsets.all(2),
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                border: Border.all(color: const Color(0xFF059669), width: 2),
                              ),
                              child: UserAvatar(
                                radius: 23,
                                name: name,
                                avatarUrl: profile?['avatar_url'] as String?,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(name, style: const TextStyle(fontSize: 11), overflow: TextOverflow.ellipsis),
                          ],
                        ),
                      ),
                    );
                  },
                ),
              );
            },
          ),
          const Divider(height: 1),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _chats.isEmpty
                    ? EmptyState(
                        icon: Icons.chat_bubble_outline_rounded,
                        title: 'No Personal Chats',
                        description: 'Find friends by @username or name to start chatting.',
                        actionLabel: 'New Chat',
                        onAction: _openNewChatSheet,
                      )
                    : RefreshIndicator(
                        onRefresh: _load,
                        child: ListView.builder(
                          itemCount: _chats.length,
                          itemBuilder: (_, idx) {
                            final row = _chats[idx];
                            // Support both flat personal_my_chats RPC and fallback nested personal_chats
                            final nestedChat = row['personal_chats'] as Map<String, dynamic>?;
                            final chatId = (row['id'] ?? nestedChat?['id'] ?? row['chat_id']) as String?;
                            if (chatId == null) return const SizedBox.shrink();

                            final otherUser = row['other_user'] as Map<String, dynamic>?;
                            final lastMsg = row['last_message'] as Map<String, dynamic>?;
                            final isGroup = (row['is_group'] ?? nestedChat?['is_group']) == true;
                            final title = isGroup
                                ? ((row['name'] ?? nestedChat?['name']) as String? ?? 'Group Chat')
                                : (otherUser?['full_name'] as String? ??
                                    (row['name'] ?? nestedChat?['name']) as String? ??
                                    'Personal Chat');
                            final subtitle = lastMsg?['content'] as String? ??
                                (otherUser?['username'] != null ? '@${otherUser!['username']}' : 'Tap to open conversation');
                            final unread = (row['unread_count'] as num?)?.toInt() ?? 0;
                            final isPinned = row['is_pinned'] == true;
                            final isMuted = row['is_muted'] == true;

                            return ListTile(
                              leading: UserAvatar(
                                radius: 22,
                                name: title,
                                avatarUrl: otherUser?['avatar_url'] as String?,
                              ),
                              title: Row(
                                children: [
                                  if (isPinned) ...[
                                    const Icon(Icons.push_pin_rounded, size: 14, color: Color(0xFF059669)),
                                    const SizedBox(width: 4),
                                  ],
                                  if (isMuted) ...[
                                    const Icon(Icons.volume_off_rounded, size: 14, color: AppColors.textMuted),
                                    const SizedBox(width: 4),
                                  ],
                                  Expanded(
                                    child: Text(
                                      title,
                                      style: const TextStyle(fontWeight: FontWeight.w600),
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                ],
                              ),
                              subtitle: Text(subtitle, maxLines: 1, overflow: TextOverflow.ellipsis),
                              trailing: unread > 0
                                  ? CircleAvatar(
                                      radius: 10,
                                      backgroundColor: const Color(0xFF059669),
                                      child: Text(
                                        unread > 99 ? '99+' : '$unread',
                                        style: const TextStyle(fontSize: 10, color: Colors.white),
                                      ),
                                    )
                                  : null,
                              onTap: () => context.push('/personal/$chatId'),
                              onLongPress: () => _showChatOptions(row, chatId, title),
                            );
                          },
                        ),
                      ),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton(
        onPressed: _openNewChatSheet,
        backgroundColor: AppColors.primary,
        child: const Icon(Icons.chat_rounded, color: Colors.white),
      ),
    );
  }
}
