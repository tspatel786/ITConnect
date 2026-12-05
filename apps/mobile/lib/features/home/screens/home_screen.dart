import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_constants.dart';
import '../../../core/extensions/context_extensions.dart';
import '../../../providers/auth_provider.dart';
import '../../../providers/channel_provider.dart';
import '../../../providers/organization_provider.dart';
import '../../../providers/workspace_provider.dart';
import '../../../widgets/empty_state.dart';
import '../../../widgets/user_avatar.dart';

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  void _showOrgWorkspacePicker(BuildContext context, WidgetRef ref) {
    showModalBottomSheet(
      context: context,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (bottomSheetContext) {
        return Consumer(
          builder: (context, ref, child) {
            final orgsAsync = ref.watch(userOrganizationsProvider);
            final currentOrg = ref.watch(currentOrganizationProvider);
            final workspacesAsync = ref.watch(orgWorkspacesProvider);
            final currentWorkspace = ref.watch(currentWorkspaceProvider);

            return Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'Select Workspace',
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.close),
                        onPressed: () => Navigator.pop(bottomSheetContext),
                      ),
                    ],
                  ),
                  const Divider(),
                  const SizedBox(height: 8),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'ORGANIZATION',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.bold,
                          color: AppColors.textSecondary,
                          letterSpacing: 0.5,
                        ),
                      ),
                      TextButton.icon(
                        style: TextButton.styleFrom(visualDensity: VisualDensity.compact),
                        icon: const Icon(Icons.add, size: 14),
                        label: const Text('New Org', style: TextStyle(fontSize: 12)),
                        onPressed: () => _showCreateOrgDialog(context, ref, bottomSheetContext),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  orgsAsync.when(
                    data: (orgs) => orgs.isEmpty
                        ? const Text('No organizations found')
                        : Wrap(
                            spacing: 8,
                            children: orgs.map((org) {
                              final isSelected = currentOrg?.id == org.id;
                              return ChoiceChip(
                                label: Text(org.name),
                                selected: isSelected,
                                onSelected: (_) {
                                  ref.read(currentOrganizationProvider.notifier).state = org;
                                },
                              );
                            }).toList(),
                          ),
                    loading: () => const LinearProgressIndicator(),
                    error: (_, __) => const Text('Failed to load organizations'),
                  ),
                  const SizedBox(height: 16),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'WORKSPACE',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.bold,
                          color: AppColors.textSecondary,
                          letterSpacing: 0.5,
                        ),
                      ),
                      if (currentOrg != null)
                        TextButton.icon(
                          style: TextButton.styleFrom(visualDensity: VisualDensity.compact),
                          icon: const Icon(Icons.add, size: 14),
                          label: const Text('New Workspace', style: TextStyle(fontSize: 12)),
                          onPressed: () => _showCreateWorkspaceDialog(context, ref, bottomSheetContext, currentOrg.id),
                        ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  workspacesAsync.when(
                    data: (workspaces) => workspaces.isEmpty
                        ? const Text('No workspaces available')
                        : Column(
                            children: workspaces.map((ws) {
                              final isSelected = currentWorkspace?.id == ws.id;
                              return ListTile(
                                leading: Icon(
                                  Icons.space_dashboard_rounded,
                                  color: isSelected ? AppColors.primary : AppColors.textSecondary,
                                ),
                                title: Text(
                                  ws.name,
                                  style: TextStyle(
                                    fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
                                  ),
                                ),
                                trailing: isSelected ? const Icon(Icons.check, color: AppColors.primary) : null,
                                onTap: () {
                                  ref.read(currentWorkspaceProvider.notifier).state = ws;
                                  Navigator.pop(bottomSheetContext);
                                },
                              );
                            }).toList(),
                          ),
                    loading: () => const LinearProgressIndicator(),
                    error: (_, __) => const Text('Failed to load workspaces'),
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }

  void _showCreateOrgDialog(BuildContext context, WidgetRef ref, BuildContext sheetCtx) {
    final nameCtrl = TextEditingController();
    showDialog(
      context: context,
      builder: (dCtx) => AlertDialog(
        title: const Text('Create Organization'),
        content: TextField(
          controller: nameCtrl,
          autofocus: true,
          decoration: const InputDecoration(hintText: 'Company or Team Name'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dCtx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              final name = nameCtrl.text.trim();
              if (name.isEmpty) return;
              final user = ref.read(currentUserProvider);
              if (user == null) return;
              Navigator.pop(dCtx);
              Navigator.pop(sheetCtx);
              try {
                final slug = name.toLowerCase().replaceAll(RegExp(r'\s+'), '-');
                final org = await ref.read(organizationServiceProvider).createOrganization(
                  name: name,
                  slug: slug,
                  userId: user.id,
                );
                // Also create default workspace
                await ref.read(workspaceServiceProvider).createWorkspace(
                  orgId: org.id,
                  name: 'General',
                  slug: 'general',
                  userId: user.id,
                  isDefault: true,
                );
                ref.invalidate(userOrganizationsProvider);
                ref.read(currentOrganizationProvider.notifier).state = org;
                if (context.mounted) context.showSnackBar('Organization created!');
              } catch (e) {
                if (context.mounted) context.showSnackBar('Failed to create: $e', isError: true);
              }
            },
            child: const Text('Create'),
          ),
        ],
      ),
    );
  }

  void _showCreateWorkspaceDialog(BuildContext context, WidgetRef ref, BuildContext sheetCtx, String orgId) {
    final nameCtrl = TextEditingController();
    showDialog(
      context: context,
      builder: (dCtx) => AlertDialog(
        title: const Text('Create Workspace'),
        content: TextField(
          controller: nameCtrl,
          autofocus: true,
          decoration: const InputDecoration(hintText: 'Workspace Name (e.g. Engineering)'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dCtx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              final name = nameCtrl.text.trim();
              if (name.isEmpty) return;
              final user = ref.read(currentUserProvider);
              if (user == null) return;
              Navigator.pop(dCtx);
              Navigator.pop(sheetCtx);
              try {
                final slug = name.toLowerCase().replaceAll(RegExp(r'\s+'), '-');
                final ws = await ref.read(workspaceServiceProvider).createWorkspace(
                  orgId: orgId,
                  name: name,
                  slug: slug,
                  userId: user.id,
                );
                ref.invalidate(orgWorkspacesProvider);
                ref.read(currentWorkspaceProvider.notifier).state = ws;
                if (context.mounted) context.showSnackBar('Workspace created!');
              } catch (e) {
                if (context.mounted) context.showSnackBar('Failed to create: $e', isError: true);
              }
            },
            child: const Text('Create'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final currentProfile = ref.watch(currentProfileProvider).valueOrNull;
    final currentOrg = ref.watch(currentOrganizationProvider);
    final currentWorkspace = ref.watch(currentWorkspaceProvider);

    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(6),
              decoration: BoxDecoration(
                color: AppColors.primary,
                borderRadius: BorderRadius.circular(8),
              ),
              child: const Icon(Icons.hub_rounded, color: Colors.white, size: 20),
            ),
            const SizedBox(width: 10),
            const Text(
              AppConstants.appName,
              style: TextStyle(fontWeight: FontWeight.bold),
            ),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.search_rounded),
            tooltip: 'Search',
            onPressed: () => context.push('/search'),
          ),
          IconButton(
            icon: const Icon(Icons.notifications_none_rounded),
            tooltip: 'Notifications',
            onPressed: () => context.push('/notifications'),
          ),
          IconButton(
            icon: const Icon(Icons.admin_panel_settings_outlined),
            tooltip: 'Admin Center',
            onPressed: () => context.push('/admin'),
          ),
          Padding(
            padding: const EdgeInsets.only(right: 16, left: 4),
            child: UserAvatar(
              radius: 16,
              avatarUrl: currentProfile?.avatarUrl,
              name: currentProfile?.fullName ?? 'User',
              status: currentProfile?.status ?? 'online',
              showStatus: true,
              onTap: () => context.push('/profile'),
            ),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(userOrganizationsProvider);
          ref.invalidate(orgWorkspacesProvider);
        },
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(16.0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Org / Workspace Switcher card
              InkWell(
                onTap: () => _showOrgWorkspacePicker(context, ref),
                borderRadius: BorderRadius.circular(12),
                child: Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(
                          color: AppColors.primary.withOpacity(0.1),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: const Icon(
                          Icons.business_center_rounded,
                          color: AppColors.primary,
                          size: 20,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              currentOrg?.name ?? 'Organization',
                              style: const TextStyle(
                                fontSize: 12,
                                color: AppColors.textSecondary,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                            Text(
                              currentWorkspace?.name ?? 'Default Workspace',
                              style: const TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.bold,
                                color: AppColors.textPrimary,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const Icon(Icons.keyboard_arrow_down_rounded, color: AppColors.textSecondary),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 20),

              // Quick Actions
              const Text(
                'Quick Actions',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.bold,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  _QuickActionButton(
                    icon: Icons.tag_rounded,
                    label: 'New Channel',
                    color: const Color(0xFF3B82F6),
                    onTap: () => context.go('/channels/create'),
                  ),
                  const SizedBox(width: 12),
                  _QuickActionButton(
                    icon: Icons.chat_bubble_outline_rounded,
                    label: 'New Message',
                    color: const Color(0xFF10B981),
                    onTap: () => context.go('/messages/new'),
                  ),
                  const SizedBox(width: 12),
                  _QuickActionButton(
                    icon: Icons.videocam_outlined,
                    label: 'Start Call',
                    color: const Color(0xFF8B5CF6),
                    onTap: () => context.go('/calls'),
                  ),
                ],
              ),
              const SizedBox(height: 28),

              // Workspace Channels
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'Workspace Channels',
                    style: TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  TextButton(
                    onPressed: () => context.go('/channels'),
                    child: const Text('View All'),
                  ),
                ],
              ),
              const SizedBox(height: 12),

              Consumer(
                builder: (context, ref, _) {
                  final channelsAsync = ref.watch(workspaceChannelsProvider);
                  return channelsAsync.when(
                    data: (channels) {
                      if (channels.isEmpty) {
                        return Card(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(
                                vertical: 36, horizontal: 16),
                            child: EmptyState(
                              icon: Icons.forum_outlined,
                              title: 'Welcome to ITConnect!',
                              description:
                                  'Join your team channels or start a direct message to begin collaborating in real-time.',
                              actionLabel: 'Browse Channels',
                              onAction: () => context.go('/channels'),
                            ),
                          ),
                        );
                      }
                      return Column(
                        children: channels.take(5).map((ch) {
                          return Card(
                            margin: const EdgeInsets.only(bottom: 8),
                            child: ListTile(
                              leading: CircleAvatar(
                                backgroundColor:
                                    AppColors.primary.withOpacity(0.1),
                                child: Icon(
                                  ch.isPrivate
                                      ? Icons.lock_outline_rounded
                                      : Icons.tag_rounded,
                                  color: AppColors.primary,
                                  size: 18,
                                ),
                              ),
                              title: Text(
                                '#${ch.name}',
                                style: const TextStyle(
                                    fontWeight: FontWeight.w600),
                              ),
                              subtitle: ch.description != null &&
                                      ch.description!.isNotEmpty
                                  ? Text(
                                      ch.description!,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontSize: 12),
                                    )
                                  : null,
                              trailing: const Icon(Icons.chevron_right,
                                  color: AppColors.textMuted),
                              onTap: () => context.push('/channels/${ch.id}'),
                            ),
                          );
                        }).toList(),
                      );
                    },
                    loading: () => const Center(
                        child: Padding(
                      padding: EdgeInsets.all(20),
                      child: CircularProgressIndicator(),
                    )),
                    error: (_, __) => const SizedBox.shrink(),
                  );
                },
              ),
            ],
          ),
        ),
      ),
      floatingActionButton: FloatingActionButton(
        onPressed: () => context.go('/messages/new'),
        backgroundColor: AppColors.primary,
        child: const Icon(Icons.edit_outlined, color: Colors.white),
      ),
    );
  }
}

class _QuickActionButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback onTap;

  const _QuickActionButton({
    required this.icon,
    required this.label,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 8),
          decoration: BoxDecoration(
            color: color.withOpacity(0.08),
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: color.withOpacity(0.2)),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: color,
                  shape: BoxShape.circle,
                ),
                child: Icon(icon, color: Colors.white, size: 20),
              ),
              const SizedBox(height: 8),
              Text(
                label,
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: color,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
