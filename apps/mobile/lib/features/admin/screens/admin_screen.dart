import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/extensions/context_extensions.dart';
import '../../../providers/organization_provider.dart';
import '../../../providers/workspace_provider.dart';
import '../../../widgets/empty_state.dart';
import '../../../widgets/user_avatar.dart';

class AdminScreen extends ConsumerStatefulWidget {
  const AdminScreen({super.key});

  @override
  ConsumerState<AdminScreen> createState() => _AdminScreenState();
}

class _AdminScreenState extends ConsumerState<AdminScreen> {
  bool _loading = false;
  List<Map<String, dynamic>> _members = [];
  String? _inviteLink;

  @override
  void initState() {
    super.initState();
    _loadMembers();
  }

  Future<void> _loadMembers() async {
    final org = ref.read(currentOrganizationProvider);
    if (org == null) return;
    setState(() => _loading = true);
    try {
      final rows = await Supabase.instance.client
          .from('org_members')
          .select('*, profiles (*)')
          .eq('org_id', org.id);
      if (mounted) {
        setState(() {
          _members = List<Map<String, dynamic>>.from(rows);
          _loading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _generateInvite() async {
    final org = ref.read(currentOrganizationProvider);
    final ws = ref.read(currentWorkspaceProvider);
    if (org == null) return;

    try {
      final res = await Supabase.instance.client.functions.invoke(
        'send-invitation',
        body: {
          'email': 'link-invite@example.com',
          'orgId': org.id,
          'workspaceId': ws?.id,
          'role': 'member',
        },
      );
      final data = res.data as Map<String, dynamic>?;
      final link = data?['inviteUrl'] as String? ?? 'https://itconnect-web.onrender.com/invite/link';
      setState(() => _inviteLink = link);
      Clipboard.setData(ClipboardData(text: link));
      if (mounted) context.showSnackBar('Invite link copied to clipboard!');
    } catch (e) {
      if (mounted) context.showSnackBar('Failed to generate invite: $e', isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final org = ref.watch(currentOrganizationProvider);
    final ws = ref.watch(currentWorkspaceProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Admin Center', style: TextStyle(fontWeight: FontWeight.bold)),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                // Org Info Card
                Card(
                  elevation: 0,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                    side: const BorderSide(color: AppColors.border),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          org?.name ?? 'Organization',
                          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Workspace: ${ws?.name ?? 'General'}',
                          style: const TextStyle(color: AppColors.textSecondary, fontSize: 13),
                        ),
                        const SizedBox(height: 12),
                        ElevatedButton.icon(
                          onPressed: _generateInvite,
                          icon: const Icon(Icons.link_rounded, size: 18),
                          label: const Text('Copy Invite Link'),
                        ),
                        if (_inviteLink != null) ...[
                          const SizedBox(height: 8),
                          SelectableText(
                            _inviteLink!,
                            style: const TextStyle(fontSize: 11, color: AppColors.primary),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 24),

                // Members Header
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'Members (${_members.length})',
                      style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                    ),
                    IconButton(
                      icon: const Icon(Icons.refresh),
                      onPressed: _loadMembers,
                    ),
                  ],
                ),
                const SizedBox(height: 8),

                // Members List
                if (_members.isEmpty)
                  const EmptyState(
                    icon: Icons.group_outlined,
                    title: 'No Members',
                    description: 'Invite team members using the link above.',
                  )
                else
                  ..._members.map((m) {
                    final profile = m['profiles'] as Map<String, dynamic>?;
                    final name = profile?['full_name'] as String? ?? 'Team Member';
                    final role = m['role'] as String? ?? 'member';

                    return ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: UserAvatar(
                        name: name,
                        avatarUrl: profile?['avatar_url'] as String?,
                        radius: 20,
                      ),
                      title: Text(name, style: const TextStyle(fontWeight: FontWeight.w600)),
                      subtitle: Text((profile?['status_message'] ?? profile?['username'] ?? '').toString()),
                      trailing: Chip(
                        label: Text(
                          role.toUpperCase(),
                          style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold),
                        ),
                        backgroundColor: role == 'owner'
                            ? AppColors.primary.withOpacity(0.15)
                            : AppColors.surface,
                      ),
                    );
                  }),
              ],
            ),
    );
  }
}
