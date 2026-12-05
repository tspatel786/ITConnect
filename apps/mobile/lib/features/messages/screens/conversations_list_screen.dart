import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/extensions/context_extensions.dart';
import '../../../providers/auth_provider.dart';
import '../../../providers/workspace_provider.dart';
import '../../../widgets/empty_state.dart';
import '../../../widgets/user_avatar.dart';

class ConversationsListScreen extends ConsumerStatefulWidget {
  final bool openNewOnMount;
  const ConversationsListScreen({super.key, this.openNewOnMount = false});

  @override
  ConsumerState<ConversationsListScreen> createState() =>
      _ConversationsListScreenState();
}

class _ConversationsListScreenState
    extends ConsumerState<ConversationsListScreen> {
  final _searchController = TextEditingController();
  String _searchQuery = '';
  bool _loading = true;
  List<Map<String, dynamic>> _conversations = [];

  @override
  void initState() {
    super.initState();
    _loadConversations();
    if (widget.openNewOnMount) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _showNewDmPicker();
      });
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadConversations() async {
    final ws = ref.read(currentWorkspaceProvider);
    final user = ref.read(currentUserProvider);
    if (ws == null || user == null) {
      if (mounted) setState(() => _loading = false);
      return;
    }

    setState(() => _loading = true);
    try {
      final client = Supabase.instance.client;
      final myRows = await client
          .from('direct_conversation_members')
          .select('conversation_id, last_read_at, direct_conversations(*)')
          .eq('user_id', user.id);

      final convList = <Map<String, dynamic>>[];
      final convIds = <String>[];

      for (final row in myRows) {
        final dc = row['direct_conversations'] as Map<String, dynamic>?;
        if (dc != null && dc['workspace_id'] == ws.id) {
          convIds.add(dc['id'] as String);
          convList.add({
            ...dc,
            'last_read_at': row['last_read_at'],
          });
        }
      }

      if (convIds.isEmpty) {
        if (mounted) {
          setState(() {
            _conversations = [];
            _loading = false;
          });
        }
        return;
      }

      final otherMembers = await client
          .from('direct_conversation_members')
          .select('conversation_id, user_id')
          .inFilter('conversation_id', convIds)
          .neq('user_id', user.id);

      final otherUserIds = otherMembers
          .map((m) => m['user_id'] as String)
          .toSet()
          .toList();

      final profileMap = <String, Map<String, dynamic>>{};
      final presenceMap = <String, Map<String, dynamic>>{};

      if (otherUserIds.isNotEmpty) {
        final profiles = await client
            .from('profiles')
            .select('id, full_name, avatar_url, status_message')
            .inFilter('id', otherUserIds);
        for (final p in profiles) {
          profileMap[p['id'] as String] = Map<String, dynamic>.from(p);
        }

        final presences = await client
            .from('user_presence')
            .select('user_id, status, last_seen_at')
            .inFilter('user_id', otherUserIds);
        for (final pr in presences) {
          presenceMap[pr['user_id'] as String] = Map<String, dynamic>.from(pr);
        }
      }

      final assembled = <Map<String, dynamic>>[];
      for (final conv in convList) {
        final convId = conv['id'] as String;
        final participants = otherMembers
            .where((m) => m['conversation_id'] == convId)
            .map((m) => profileMap[m['user_id'] as String])
            .whereType<Map<String, dynamic>>()
            .toList();

        final firstOther = participants.isNotEmpty ? participants.first : null;
        final isGroup = conv['is_group'] == true;
        final displayName = isGroup
            ? (conv['name'] as String? ?? 'Group DM')
            : (firstOther?['full_name'] as String? ?? 'Direct Message');

        final otherPresence = firstOther != null
            ? presenceMap[firstOther['id'] as String]
            : null;
        final lastSeen = DateTime.tryParse(
            (otherPresence?['last_seen_at'] ?? '').toString());
        final isOnline = otherPresence != null &&
            otherPresence['status'] != 'offline' &&
            lastSeen != null &&
            DateTime.now().difference(lastSeen).inSeconds < 75;

        assembled.add({
          'id': convId,
          'display_name': displayName,
          'avatar_url': firstOther?['avatar_url'],
          'subtitle': isGroup
              ? '${participants.length + 1} members'
              : (firstOther?['status_message'] as String? ??
                  (isOnline ? 'Online' : 'Offline')),
          'is_online': isOnline,
          'updated_at': conv['updated_at'],
        });
      }

      assembled.sort((a, b) => (b['updated_at'] ?? '')
          .toString()
          .compareTo((a['updated_at'] ?? '').toString()));

      if (mounted) {
        setState(() {
          _conversations = assembled;
          _loading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() => _loading = false);
        context.showSnackBar('Failed to load DMs: $e', isError: true);
      }
    }
  }

  Future<void> _startOrOpenDm(String otherUserId) async {
    final ws = ref.read(currentWorkspaceProvider);
    final me = ref.read(currentUserProvider);
    if (ws == null || me == null) return;

    try {
      final client = Supabase.instance.client;
      // Check existing 1:1 conversations in this workspace
      final myMemberships = await client
          .from('direct_conversation_members')
          .select('conversation_id, direct_conversations!inner(id, workspace_id, is_group)')
          .eq('user_id', me.id);

      final myConvIds = <String>[];
      for (final row in myMemberships) {
        final dc = row['direct_conversations'] as Map<String, dynamic>?;
        if (dc != null &&
            dc['workspace_id'] == ws.id &&
            dc['is_group'] == false) {
          myConvIds.add(dc['id'] as String);
        }
      }

      if (myConvIds.isNotEmpty) {
        final match = await client
            .from('direct_conversation_members')
            .select('conversation_id')
            .inFilter('conversation_id', myConvIds)
            .eq('user_id', otherUserId)
            .limit(1);
        if (match.isNotEmpty) {
          final existingId = match.first['conversation_id'] as String;
          if (mounted) context.push('/messages/$existingId');
          return;
        }
      }

      final created = await client
          .from('direct_conversations')
          .insert({
            'workspace_id': ws.id,
            'is_group': false,
          })
          .select()
          .single();

      final newConvId = created['id'] as String;
      await client.from('direct_conversation_members').insert([
        {'conversation_id': newConvId, 'user_id': me.id},
        {'conversation_id': newConvId, 'user_id': otherUserId},
      ]);

      await _loadConversations();
      if (mounted) {
        context.push('/messages/$newConvId');
      }
    } catch (e) {
      if (mounted) {
        context.showSnackBar('Could not start conversation: $e', isError: true);
      }
    }
  }

  Future<void> _showNewDmPicker() async {
    final ws = ref.read(currentWorkspaceProvider);
    final me = ref.read(currentUserProvider);
    if (ws == null || me == null) {
      context.showSnackBar('Select a workspace first', isError: true);
      return;
    }

    final client = Supabase.instance.client;
    List<Map<String, dynamic>> teammates = [];
    try {
      final rows = await client
          .from('workspace_members')
          .select('user_id, profiles(id, full_name, avatar_url, status_message)')
          .eq('workspace_id', ws.id)
          .neq('user_id', me.id);
      teammates = List<Map<String, dynamic>>.from(rows);
    } catch (e) {
      if (mounted) {
        context.showSnackBar('Could not load teammates: $e', isError: true);
      }
      return;
    }

    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Start Direct Message',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 12),
              if (teammates.isEmpty)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 24),
                  child: Center(
                    child: Text('No other teammates in this workspace yet.'),
                  ),
                )
              else
                ConstrainedBox(
                  constraints: BoxConstraints(
                    maxHeight: MediaQuery.of(ctx).size.height * 0.5,
                  ),
                  child: ListView.builder(
                    shrinkWrap: true,
                    itemCount: teammates.length,
                    itemBuilder: (_, idx) {
                      final m = teammates[idx];
                      final profile = m['profiles'] as Map<String, dynamic>?;
                      final uid = m['user_id'] as String;
                      final name =
                          profile?['full_name'] as String? ?? 'Teammate';
                      return ListTile(
                        leading: UserAvatar(
                          name: name,
                          avatarUrl: profile?['avatar_url'] as String?,
                          radius: 20,
                        ),
                        title: Text(name,
                            style:
                                const TextStyle(fontWeight: FontWeight.w600)),
                        subtitle: Text(
                          (profile?['status_message'] ?? 'Workspace member')
                              .toString(),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                        onTap: () {
                          Navigator.pop(ctx);
                          _startOrOpenDm(uid);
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
    final filtered = _conversations.where((c) {
      if (_searchQuery.isEmpty) return true;
      return (c['display_name'] ?? '')
          .toString()
          .toLowerCase()
          .contains(_searchQuery);
    }).toList();

    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Direct Messages',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.edit_square),
            tooltip: 'New Conversation',
            onPressed: _showNewDmPicker,
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            child: TextField(
              controller: _searchController,
              decoration: InputDecoration(
                hintText: 'Search direct messages...',
                prefixIcon: const Icon(Icons.search, size: 20),
                suffixIcon: _searchQuery.isNotEmpty
                    ? IconButton(
                        icon: const Icon(Icons.clear, size: 18),
                        onPressed: () {
                          _searchController.clear();
                          setState(() => _searchQuery = '');
                        },
                      )
                    : null,
                contentPadding: const EdgeInsets.symmetric(vertical: 10),
              ),
              onChanged: (val) =>
                  setState(() => _searchQuery = val.trim().toLowerCase()),
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : filtered.isEmpty
                    ? EmptyState(
                        icon: Icons.chat_bubble_outline_rounded,
                        title: _searchQuery.isEmpty
                            ? 'No Direct Messages Yet'
                            : 'No Matching Conversations',
                        description: _searchQuery.isEmpty
                            ? 'Start a 1:1 direct conversation with any colleague in your workspace.'
                            : 'Try another name.',
                        actionLabel:
                            _searchQuery.isEmpty ? 'New Message' : null,
                        onAction:
                            _searchQuery.isEmpty ? _showNewDmPicker : null,
                      )
                    : RefreshIndicator(
                        onRefresh: _loadConversations,
                        child: ListView.separated(
                          itemCount: filtered.length,
                          separatorBuilder: (_, __) =>
                              const Divider(indent: 72, height: 1),
                          itemBuilder: (_, idx) {
                            final conv = filtered[idx];
                            final name =
                                conv['display_name'] as String? ?? 'User';
                            return ListTile(
                              leading: UserAvatar(
                                name: name,
                                avatarUrl: conv['avatar_url'] as String?,
                                showStatus: true,
                                status: conv['is_online'] == true
                                    ? 'online'
                                    : 'offline',
                                radius: 22,
                              ),
                              title: Text(
                                name,
                                style: const TextStyle(
                                    fontWeight: FontWeight.w600),
                              ),
                              subtitle: Text(
                                (conv['subtitle'] ?? '').toString(),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AppColors.textSecondary,
                                ),
                              ),
                              trailing: const Icon(Icons.chevron_right,
                                  color: AppColors.textMuted),
                              onTap: () =>
                                  context.push('/messages/${conv['id']}'),
                            );
                          },
                        ),
                      ),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton(
        onPressed: _showNewDmPicker,
        backgroundColor: AppColors.primary,
        child: const Icon(Icons.add_comment_rounded, color: Colors.white),
      ),
    );
  }
}
