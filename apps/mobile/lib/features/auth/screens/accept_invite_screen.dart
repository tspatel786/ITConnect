import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../core/constants/app_colors.dart';
import '../../../providers/auth_provider.dart';

class AcceptInviteScreen extends ConsumerStatefulWidget {
  final String token;
  const AcceptInviteScreen({super.key, required this.token});

  @override
  ConsumerState<AcceptInviteScreen> createState() => _AcceptInviteScreenState();
}

class _AcceptInviteScreenState extends ConsumerState<AcceptInviteScreen> {
  bool _loading = true;
  String? _error;
  bool _success = false;

  @override
  void initState() {
    super.initState();
    _acceptInvitation();
  }

  Future<void> _acceptInvitation() async {
    final user = ref.read(currentUserProvider);
    if (user == null) {
      setState(() {
        _loading = false;
        _error = 'Please sign in or register first to accept this invitation.';
      });
      return;
    }

    try {
      final res = await Supabase.instance.client.functions.invoke(
        'accept-invitation',
        body: {'token': widget.token},
      );

      if (res.status >= 200 && res.status < 300) {
        if (mounted) {
          setState(() {
            _loading = false;
            _success = true;
          });
        }
      } else {
        final data = res.data as Map<String, dynamic>?;
        if (mounted) {
          setState(() {
            _loading = false;
            _error = data?['error'] as String? ?? 'Failed to accept invitation';
          });
        }
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _loading = false;
          _error = e.toString();
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Accept Invitation')),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24.0),
          child: _loading
              ? const Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    CircularProgressIndicator(),
                    SizedBox(height: 16),
                    Text('Joining team...'),
                  ],
                )
              : _success
                  ? Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(Icons.check_circle_outline, size: 64, color: AppColors.primary),
                        const SizedBox(height: 16),
                        const Text(
                          'Welcome to the team!',
                          style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'You have successfully joined the organization.',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: AppColors.textSecondary),
                        ),
                        const SizedBox(height: 24),
                        ElevatedButton(
                          onPressed: () => context.go('/home'),
                          child: const Text('Go to Workspace'),
                        ),
                      ],
                    )
                  : Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(Icons.error_outline, size: 64, color: AppColors.error),
                        const SizedBox(height: 16),
                        const Text(
                          'Invitation Error',
                          style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          _error ?? 'Unable to process invitation',
                          textAlign: TextAlign.center,
                          style: const TextStyle(color: AppColors.textSecondary),
                        ),
                        const SizedBox(height: 24),
                        ElevatedButton(
                          onPressed: () => context.go('/home'),
                          child: const Text('Return Home'),
                        ),
                      ],
                    ),
        ),
      ),
    );
  }
}
