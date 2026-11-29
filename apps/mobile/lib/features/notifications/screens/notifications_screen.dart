import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import '../../../providers/auth_provider.dart';
import '../../../repositories/notification_repository.dart';
import '../../../widgets/empty_state.dart';

class NotificationsScreen extends ConsumerStatefulWidget {
  const NotificationsScreen({super.key});

  @override
  ConsumerState<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends ConsumerState<NotificationsScreen> {
  final _repo = NotificationRepository();
  bool _loading = true;
  List<Map<String, dynamic>> _items = [];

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
      final rows = await _repo.getUnread(user.id);
      if (mounted) setState(() => _items = rows);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _markAllRead() async {
    final user = ref.read(currentUserProvider);
    if (user == null) return;
    await _repo.markAllRead(user.id);
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Notifications', style: TextStyle(fontWeight: FontWeight.bold)),
        actions: [
          if (_items.isNotEmpty)
            TextButton(
              onPressed: _markAllRead,
              child: const Text('Mark all read'),
            ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _items.isEmpty
              ? const EmptyState(
                  icon: Icons.notifications_none_rounded,
                  title: 'All Caught Up',
                  description: 'No unread notifications right now.',
                )
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView.separated(
                    itemCount: _items.length,
                    separatorBuilder: (_, __) => const Divider(height: 1),
                    itemBuilder: (_, idx) {
                      final n = _items[idx];
                      final dt = DateTime.tryParse((n['created_at'] ?? '').toString());
                      return ListTile(
                        leading: const CircleAvatar(child: Icon(Icons.notifications_active_outlined)),
                        title: Text(n['title'] as String? ?? 'Notification',
                            style: const TextStyle(fontWeight: FontWeight.w600)),
                        subtitle: Text(n['body'] as String? ?? ''),
                        trailing: dt != null
                            ? Text(DateFormat('MMM d, h:mm a').format(dt),
                                style: const TextStyle(fontSize: 11))
                            : null,
                        onTap: () async {
                          await _repo.markRead(n['id'] as String);
                          await _load();
                        },
                      );
                    },
                  ),
                ),
    );
  }
}
