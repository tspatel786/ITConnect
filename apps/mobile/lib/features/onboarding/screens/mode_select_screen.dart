import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../core/constants/app_colors.dart';

class ModeSelectScreen extends StatelessWidget {
  const ModeSelectScreen({super.key});

  Future<void> _selectMode(BuildContext context, String mode, String route) async {
    final user = Supabase.instance.client.auth.currentUser;
    if (user != null) {
      await Supabase.instance.client.from('profiles').update({
        'account_mode': mode,
        'is_personal': mode != 'company',
      }).eq('id', user.id);
    }
    if (context.mounted) context.go(route);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'How would you like to use ITConnect?',
                style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 8),
              const Text(
                'You can switch between Personal chats and Company workspaces anytime.',
                style: TextStyle(color: AppColors.textSecondary),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 32),
              Card(
                child: ListTile(
                  contentPadding: const EdgeInsets.all(16),
                  leading: const CircleAvatar(
                    backgroundColor: Color(0x1A10B981),
                    child: Icon(Icons.chat_rounded, color: Color(0xFF10B981)),
                  ),
                  title: const Text('Use Personally', style: TextStyle(fontWeight: FontWeight.bold)),
                  subtitle: const Text('Chat 1:1 or in personal groups with friends — no company needed.'),
                  trailing: const Icon(Icons.arrow_forward_ios_rounded, size: 16),
                  onTap: () => _selectMode(context, 'personal', '/personal'),
                ),
              ),
              const SizedBox(height: 16),
              Card(
                child: ListTile(
                  contentPadding: const EdgeInsets.all(16),
                  leading: const CircleAvatar(
                    backgroundColor: Color(0x1A2563EB),
                    child: Icon(Icons.business_rounded, color: AppColors.primary),
                  ),
                  title: const Text('Create / Join a Company', style: TextStyle(fontWeight: FontWeight.bold)),
                  subtitle: const Text('Workspaces, channels, departments, meetings & team controls.'),
                  trailing: const Icon(Icons.arrow_forward_ios_rounded, size: 16),
                  onTap: () => _selectMode(context, 'company', '/home'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
