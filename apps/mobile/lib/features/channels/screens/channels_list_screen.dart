import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/extensions/context_extensions.dart';
import '../../../providers/channel_provider.dart';
import '../../../providers/workspace_provider.dart';
import '../../../widgets/empty_state.dart';

class ChannelsListScreen extends ConsumerStatefulWidget {
  const ChannelsListScreen({super.key});

  @override
  ConsumerState<ChannelsListScreen> createState() => _ChannelsListScreenState();
}

class _ChannelsListScreenState extends ConsumerState<ChannelsListScreen> {
  final _searchController = TextEditingController();
  String _searchQuery = '';

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final channelsAsync = ref.watch(workspaceChannelsProvider);
    final currentWorkspace = ref.watch(currentWorkspaceProvider);

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Channels',
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
            ),
            if (currentWorkspace != null)
              Text(
                currentWorkspace.name,
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.textSecondary,
                  fontWeight: FontWeight.normal,
                ),
              ),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.add_rounded),
            tooltip: 'Create Channel',
            onPressed: () {
              // Show create channel modal
              _showCreateChannelDialog(context, ref);
            },
          ),
        ],
      ),
      body: Column(
        children: [
          // Search box
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            child: TextField(
              controller: _searchController,
              decoration: InputDecoration(
                hintText: 'Search channels...',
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
              onChanged: (val) => setState(() => _searchQuery = val.trim().toLowerCase()),
            ),
          ),
          const SizedBox(height: 8),

          // Channel list
          Expanded(
            child: channelsAsync.when(
              data: (channels) {
                final filtered = channels.where((c) {
                  if (_searchQuery.isEmpty) return true;
                  return c.name.toLowerCase().contains(_searchQuery) ||
                      (c.description?.toLowerCase().contains(_searchQuery) ?? false);
                }).toList();

                if (filtered.isEmpty) {
                  return EmptyState(
                    icon: Icons.tag_rounded,
                    title: 'No channels found',
                    description: _searchQuery.isEmpty
                        ? 'Create a channel to start conversation with your team.'
                        : 'No channels match "$_searchQuery"',
                    actionLabel: _searchQuery.isEmpty ? 'Create Channel' : null,
                    onAction: _searchQuery.isEmpty
                        ? () => _showCreateChannelDialog(context, ref)
                        : null,
                  );
                }

                return ListView.separated(
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  itemCount: filtered.length,
                  separatorBuilder: (_, __) => const Divider(indent: 56, height: 1),
                  itemBuilder: (context, index) {
                    final channel = filtered[index];
                    return ListTile(
                      leading: Container(
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(
                          color: AppColors.surface,
                          borderRadius: BorderRadius.circular(8),
                          border: Border.all(color: AppColors.border),
                        ),
                        child: Icon(
                          channel.isPrivate ? Icons.lock_outline_rounded : Icons.tag_rounded,
                          color: AppColors.primary,
                          size: 20,
                        ),
                      ),
                      title: Text(
                        channel.name,
                        style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15),
                      ),
                      subtitle: channel.description != null && channel.description!.isNotEmpty
                          ? Text(
                              channel.description!,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
                            )
                          : null,
                      trailing: channel.unreadCount > 0
                          ? Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                              decoration: BoxDecoration(
                                color: AppColors.primary,
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Text(
                                '${channel.unreadCount}',
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 12,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            )
                          : const Icon(Icons.chevron_right, size: 20, color: AppColors.textMuted),
                      onTap: () {
                        context.push('/channels/${channel.id}');
                      },
                    );
                  },
                );
              },
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (err, _) => Center(
                child: Text('Error loading channels: $err'),
              ),
            ),
          ),
        ],
      ),
    );
  }

  void _showCreateChannelDialog(BuildContext context, WidgetRef ref) {
    final nameController = TextEditingController();
    final descController = TextEditingController();
    bool isPrivate = false;

    showDialog(
      context: context,
      builder: (dialogCtx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: const Text('Create Channel'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: nameController,
                decoration: const InputDecoration(
                  labelText: 'Channel name',
                  hintText: 'e.g. project-updates',
                  prefixText: '# ',
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: descController,
                decoration: const InputDecoration(
                  labelText: 'Description (optional)',
                  hintText: 'What is this channel about?',
                ),
              ),
              const SizedBox(height: 12),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Private channel', style: TextStyle(fontSize: 14)),
                subtitle: const Text(
                  'Only invited members can view this channel',
                  style: TextStyle(fontSize: 12),
                ),
                value: isPrivate,
                onChanged: (val) => setDialogState(() => isPrivate = val),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogCtx),
              child: const Text('Cancel'),
            ),
            ElevatedButton(
              onPressed: () async {
                final name = nameController.text.trim();
                if (name.isEmpty) return;
                final workspace = ref.read(currentWorkspaceProvider);
                final currentUser = Supabase.instance.client.auth.currentUser;
                if (workspace == null || currentUser == null) return;

                Navigator.pop(dialogCtx);
                try {
                  final channelService = ref.read(channelServiceProvider);
                  final slug = name
                      .toLowerCase()
                      .replaceAll(RegExp(r'\s+'), '-')
                      .replaceAll(RegExp(r'[^a-z0-9-]'), '');
                  final created = await channelService.createChannel(
                    workspaceId: workspace.id,
                    name: name,
                    slug: slug.isEmpty ? 'channel' : slug,
                    description: descController.text.trim(),
                    isPrivate: isPrivate,
                    userId: currentUser.id,
                  );
                  ref.invalidate(workspaceChannelsProvider);
                  if (context.mounted) {
                    context.push('/channels/${created.id}');
                  }
                } catch (e) {
                  if (context.mounted) {
                    context.showSnackBar('Failed to create channel: $e', isError: true);
                  }
                }
              },
              child: const Text('Create'),
            ),
          ],
        ),
      ),
    );
  }
}
