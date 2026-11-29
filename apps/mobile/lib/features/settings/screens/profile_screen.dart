import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/extensions/context_extensions.dart';
import '../../../core/utils/validators.dart';
import '../../../models/profile.dart';
import '../../../providers/auth_provider.dart';
import '../../../widgets/custom_text_field.dart';
import '../../../widgets/loading_overlay.dart';
import '../../../widgets/user_avatar.dart';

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
  String _presenceStatus = 'online';
  bool _isLoading = false;
  bool _initialized = false;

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
                      onTap: () {
                        context.showSnackBar('Choose avatar from gallery or camera');
                      },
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

                // Phone
                CustomTextField(
                  controller: _phoneController,
                  label: 'Phone Number',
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
              ],
            ),
          ),
        ),
      ),
    );
  }
}
