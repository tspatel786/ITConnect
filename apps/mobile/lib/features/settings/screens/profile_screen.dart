import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/extensions/context_extensions.dart';
import '../../../core/utils/validators.dart';
import '../../../models/profile.dart';
import '../../../providers/auth_provider.dart';
import '../../../widgets/custom_text_field.dart';
import '../../../widgets/loading_overlay.dart';
import '../../../widgets/user_avatar.dart';
import '../../../repositories/personal_chat_repository.dart';

class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key});

  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _usernameController = TextEditingController();
  final _aboutController = TextEditingController();
  final _statusMessageController = TextEditingController();
  final _phoneController = TextEditingController();
  final _chatRepo = PersonalChatRepository();
  List<Map<String, dynamic>> _blockedUsers = [];
  bool _loadingBlocked = false;
  String _presenceStatus = 'online';
  bool _isLoading = false;
  bool _initialized = false;

  @override
  void initState() {
    super.initState();
    _loadBlockedUsers();
  }

  Future<void> _loadBlockedUsers() async {
    final user = ref.read(currentUserProvider);
    if (user == null) return;
    setState(() => _loadingBlocked = true);
    try {
      final list = await _chatRepo.getBlockedUsers(user.id);
      if (mounted) setState(() => _blockedUsers = list);
    } catch (_) {}
    if (mounted) setState(() => _loadingBlocked = false);
  }

  Future<void> _unblockUser(String blockedId, String name) async {
    final user = ref.read(currentUserProvider);
    if (user == null) return;
    try {
      await _chatRepo.unblockUser(user.id, blockedId);
      if (mounted) {
        context.showSnackBar('$name has been unblocked');
        _loadBlockedUsers();
      }
    } catch (e) {
      if (mounted) context.showSnackBar('Failed to unblock: $e', isError: true);
    }
  }

  Future<void> _pickAndUploadAvatar() async {
    final user = ref.read(currentUserProvider);
    if (user == null) return;
    try {
      final picker = ImagePicker();
      final picked = await picker.pickImage(source: ImageSource.gallery, maxWidth: 800, imageQuality: 85);
      if (picked == null) return;
      setState(() => _isLoading = true);
      final bytes = await picked.readAsBytes();
      final ext = picked.name.contains('.') ? picked.name.split('.').last : 'jpg';
      await ref.read(profileServiceProvider).uploadAvatar(
        userId: user.id,
        bytes: bytes,
        fileExtension: ext,
      );
      ref.invalidate(currentProfileProvider);
      if (mounted) context.showSnackBar('Avatar uploaded successfully');
    } catch (e) {
      if (mounted) context.showSnackBar('Avatar upload failed: $e', isError: true);
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  void _exportPersonalData(Profile? profile) {
    final user = ref.read(currentUserProvider);
    if (user == null || profile == null) return;
    final payload = {
      'user': {
        'id': user.id,
        'email': user.email,
        'full_name': profile.fullName,
        'username': profile.username,
        'about': profile.about,
        'status_message': profile.statusMessage,
        'phone': profile.phone,
        'created_at': profile.createdAt.toIso8601String(),
        'exported_at': DateTime.now().toUtc().toIso8601String(),
      },
      'export_version': '1.0',
      'compliance': 'DPDP Act',
    };
    final jsonStr = const JsonEncoder.withIndent('  ').convert(payload);
    showDialog(
      context: context,
      builder: (dCtx) => AlertDialog(
        title: const Text('Personal Data Export (DPDP)'),
        content: SingleChildScrollView(
          child: SelectableText(jsonStr, style: const TextStyle(fontFamily: 'monospace', fontSize: 11)),
        ),
        actions: [
          TextButton(
            onPressed: () {
              Clipboard.setData(ClipboardData(text: jsonStr));
              Navigator.pop(dCtx);
              context.showSnackBar('DPDP JSON export copied to clipboard');
            },
            child: const Text('Copy JSON'),
          ),
          TextButton(onPressed: () => Navigator.pop(dCtx), child: const Text('Close')),
        ],
      ),
    );
  }

  Future<void> _deleteAccount() async {
    final user = ref.read(currentUserProvider);
    if (user == null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dCtx) => AlertDialog(
        title: const Text('Delete Account'),
        content: const Text('Are you sure you want to permanently erase your personal identity and sign out?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dCtx, false), child: const Text('Cancel')),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AppColors.error),
            onPressed: () => Navigator.pop(dCtx, true),
            child: const Text('Delete', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    try {
      await Supabase.instance.client.from('profiles').update({
        'full_name': 'Deleted User',
        'username': null,
        'phone': null,
        'about': null,
        'status_message': null,
        'avatar_url': null,
      }).eq('id', user.id);
      await ref.read(authServiceProvider).signOut();
      if (mounted) context.go('/login');
    } catch (e) {
      if (mounted) context.showSnackBar('Failed to delete account: $e', isError: true);
    }
  }

  @override
  void dispose() {
    _nameController.dispose();
    _usernameController.dispose();
    _aboutController.dispose();
    _statusMessageController.dispose();
    _phoneController.dispose();
    super.dispose();
  }

  void _populateData(Profile? profile) {
    if (_initialized || profile == null) return;
    _nameController.text = profile.fullName;
    _usernameController.text = profile.username ?? '';
    _aboutController.text = profile.about ?? '';
    _statusMessageController.text = profile.statusMessage ?? '';
    _phoneController.text = profile.phone ?? '';
    _presenceStatus = profile.status;
    _initialized = true;
  }

  Future<void> _handleSave() async {
    if (!_formKey.currentState!.validate()) return;

    final user = ref.read(currentUserProvider);
    if (user == null) return;

    setState(() => _isLoading = true);

    try {
      final profileService = ref.read(profileServiceProvider);
      await profileService.updateProfile(
        userId: user.id,
        fullName: _nameController.text,
        username: _usernameController.text,
        about: _aboutController.text,
        statusMessage: _statusMessageController.text,
        phone: _phoneController.text,
        status: _presenceStatus,
      );

      ref.invalidate(currentProfileProvider);
      if (mounted) {
        context.showSnackBar('Profile updated successfully');
        Navigator.pop(context);
      }
    } catch (e) {
      if (mounted) {
        context.showSnackBar('Failed to update profile: $e', isError: true);
      }
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final profileAsync = ref.watch(currentProfileProvider);

    profileAsync.whenData((profile) {
      _populateData(profile);
    });

    final currentProfile = profileAsync.valueOrNull;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Edit Profile'),
        actions: [
          TextButton(
            onPressed: _isLoading ? null : _handleSave,
            child: const Text(
              'Save',
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
            ),
          ),
        ],
      ),
      body: LoadingOverlay(
        isLoading: _isLoading,
        message: 'Saving changes...',
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20.0),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                // Avatar with camera change button
                Stack(
                  alignment: Alignment.bottomRight,
                  children: [
                    UserAvatar(
                      radius: 46,
                      name: currentProfile?.fullName ?? 'User',
                      avatarUrl: currentProfile?.avatarUrl,
                      status: _presenceStatus,
                      showStatus: true,
                    ),
                    InkWell(
                      onTap: _isLoading ? null : _pickAndUploadAvatar,
                      child: Container(
                        padding: const EdgeInsets.all(6),
                        decoration: BoxDecoration(
                          color: AppColors.primary,
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: Theme.of(context).scaffoldBackgroundColor,
                            width: 2,
                          ),
                        ),
                        child: const Icon(
                          Icons.camera_alt_rounded,
                          size: 16,
                          color: Colors.white,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 28),

                // Presence Status Dropdown
                Align(
                  alignment: Alignment.centerLeft,
                  child: const Text(
                    'Presence Status',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w500,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ),
                const SizedBox(height: 6),
                DropdownButtonFormField<String>(
                  value: _presenceStatus,
                  decoration: const InputDecoration(
                    contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                  ),
                  items: const [
                    DropdownMenuItem(
                      value: 'online',
                      child: Row(
                        children: [
                          Icon(Icons.circle, size: 12, color: AppColors.online),
                          SizedBox(width: 8),
                          Text('Online'),
                        ],
                      ),
                    ),
                    DropdownMenuItem(
                      value: 'away',
                      child: Row(
                        children: [
                          Icon(Icons.circle, size: 12, color: AppColors.away),
                          SizedBox(width: 8),
                          Text('Away'),
                        ],
                      ),
                    ),
                    DropdownMenuItem(
                      value: 'dnd',
                      child: Row(
                        children: [
                          Icon(Icons.circle, size: 12, color: AppColors.dnd),
                          SizedBox(width: 8),
                          Text('Do Not Disturb'),
                        ],
                      ),
                    ),
                    DropdownMenuItem(
                      value: 'offline',
                      child: Row(
                        children: [
                          Icon(Icons.circle, size: 12, color: AppColors.offline),
                          SizedBox(width: 8),
                          Text('Offline'),
                        ],
                      ),
                    ),
                  ],
                  onChanged: (val) {
                    if (val != null) {
                      setState(() => _presenceStatus = val);
                    }
                  },
                ),
                const SizedBox(height: 16),

                // Full Name
                CustomTextField(
                  controller: _nameController,
                  label: 'Full Name',
                  hint: 'John Doe',
                  prefixIcon: const Icon(Icons.person_outline, size: 20),
                  validator: (v) => Validators.validateName(v, 'Full Name'),
                ),
                const SizedBox(height: 16),

                // Username (@handle)
                CustomTextField(
                  controller: _usernameController,
                  label: 'Username',
                  hint: 'taufikpatel',
                  prefixIcon: const Icon(Icons.alternate_email_rounded, size: 20),
                ),
                const SizedBox(height: 16),

                // About (WhatsApp style Bio)
                CustomTextField(
                  controller: _aboutController,
                  label: 'About (WhatsApp Bio)',
                  hint: 'Hey there! I am using ITConnect.',
                  prefixIcon: const Icon(Icons.info_outline_rounded, size: 20),
                ),
                const SizedBox(height: 16),

                // Status Message
                CustomTextField(
                  controller: _statusMessageController,
                  label: 'Status Message',
                  hint: 'What are you working on?',
                  prefixIcon: const Icon(Icons.sentiment_satisfied_alt_outlined, size: 20),
                ),
                const SizedBox(height: 16),

                // Phone (Optional, Unverified Display Only)
                CustomTextField(
                  controller: _phoneController,
                  label: 'Phone Number (Optional, Unverified)',
                  hint: '+1 (555) 000-0000',
                  keyboardType: TextInputType.phone,
                  prefixIcon: const Icon(Icons.phone_outlined, size: 20),
                ),
                const SizedBox(height: 28),

                // Save button
                ElevatedButton(
                  onPressed: _isLoading ? null : _handleSave,
                  child: const Text('Save Changes'),
                ),
                const SizedBox(height: 36),

                // Blocked Contacts Section (WhatsApp Parity)
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Theme.of(context).cardColor,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: Colors.grey.withOpacity(0.2)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          const Icon(Icons.block_rounded, size: 20, color: Colors.red),
                          const SizedBox(width: 8),
                          const Text(
                            'Blocked Contacts',
                            style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                          ),
                          const Spacer(),
                          if (_blockedUsers.isNotEmpty)
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                              decoration: BoxDecoration(
                                color: Colors.red.withOpacity(0.1),
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Text(
                                '${_blockedUsers.length}',
                                style: const TextStyle(fontSize: 12, color: Colors.red, fontWeight: FontWeight.bold),
                              ),
                            ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      const Text(
                        'Blocked contacts cannot send you messages or view your presence.',
                        style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                      ),
                      const SizedBox(height: 12),
                      if (_loadingBlocked)
                        const Center(child: Padding(padding: EdgeInsets.all(8.0), child: CircularProgressIndicator(strokeWidth: 2)))
                      else if (_blockedUsers.isEmpty)
                        const Padding(
                          padding: EdgeInsets.symmetric(vertical: 8.0),
                          child: Text('No blocked contacts.', style: TextStyle(fontSize: 13, color: AppColors.textMuted)),
                        )
                      else
                        ListView.separated(
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          itemCount: _blockedUsers.length,
                          separatorBuilder: (_, __) => const Divider(height: 1),
                          itemBuilder: (ctx, i) {
                            final b = _blockedUsers[i];
                            final name = b['full_name'] as String? ?? 'Contact';
                            final handle = b['username'] as String?;
                            final blockedId = b['id'] as String;
                            return ListTile(
                              contentPadding: EdgeInsets.zero,
                              leading: CircleAvatar(
                                radius: 18,
                                child: Text(name.isNotEmpty ? name[0].toUpperCase() : 'U'),
                              ),
                              title: Text(name, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                              subtitle: handle != null ? Text('@$handle', style: const TextStyle(fontSize: 12, color: Color(0xFF059669))) : null,
                              trailing: TextButton(
                                onPressed: () => _unblockUser(blockedId, name),
                                child: const Text('Unblock', style: TextStyle(color: Colors.red, fontSize: 13)),
                              ),
                            );
                          },
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 20),

                // DPDP Compliance Card
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Theme.of(context).cardColor,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: Colors.grey.withOpacity(0.2)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Row(
                        children: [
                          Icon(Icons.shield_outlined, size: 20, color: AppColors.primary),
                          SizedBox(width: 8),
                          Text(
                            'Data Rights (DPDP Act)',
                            style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          Expanded(
                            child: OutlinedButton.icon(
                              onPressed: () => _exportPersonalData(currentProfile),
                              icon: const Icon(Icons.download_rounded, size: 18),
                              label: const Text('Export JSON'),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: OutlinedButton.icon(
                              onPressed: _deleteAccount,
                              icon: const Icon(Icons.delete_outline, size: 18, color: AppColors.error),
                              label: const Text('Delete Account', style: TextStyle(color: AppColors.error)),
                              style: OutlinedButton.styleFrom(side: const BorderSide(color: AppColors.error)),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 20),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
