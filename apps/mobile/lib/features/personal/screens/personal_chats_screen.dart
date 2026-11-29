import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/constants/app_colors.dart';
import '../../../providers/auth_provider.dart';
import '../../../repositories/personal_chat_repository.dart';
import '../../../widgets/empty_state.dart';

class PersonalChatsScreen extends ConsumerStatefulWidget {
  const PersonalChatsScreen({super.key});

  @override
  ConsumerState<PersonalChatsScreen> createState() => _PersonalChatsScreenState();
}

class _PersonalChatsScreenState extends ConsumerState<PersonalChatsScreen> {
  final _repo = PersonalChatRepository();
  bool _loading = true;
  List<Map<String, dynamic>> _chats = [];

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
      final rows = await _repo.getMyPersonalChats(user.id);
      if (mounted) setState(() => _chats = rows);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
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
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _chats.isEmpty
              ? EmptyState(
                  icon: Icons.chat_bubble_outline_rounded,
                  title: 'No Personal Chats',
                  description: 'Find friends by mobile number or @username to start chatting.',
                  actionLabel: 'New Chat',
                  onAction: _openNewChatSheet,
                )
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView.builder(
                    itemCount: _chats.length,
                    itemBuilder: (_, idx) {
                      final row = _chats[idx];
                      final chat = row['personal_chats'] as Map<String, dynamic>?;
                      if (chat == null) return const SizedBox.shrink();
                      final name = chat['name'] as String? ?? 'Personal Chat';
                      return ListTile(
                        leading: CircleAvatar(
                          backgroundColor: AppColors.primary.withOpacity(0.1),
                          child: const Icon(Icons.person_outline, color: AppColors.primary),
                        ),
                        title: Text(name, style: const TextStyle(fontWeight: FontWeight.w600)),
                        subtitle: const Text('Tap to open conversation'),
                        onTap: () => context.push('/personal/${chat['id']}'),
                      );
                    },
                  ),
                ),
      floatingActionButton: FloatingActionButton(
        onPressed: _openNewChatSheet,
        backgroundColor: AppColors.primary,
        child: const Icon(Icons.chat_rounded, color: Colors.white),
      ),
    );
  }
}
