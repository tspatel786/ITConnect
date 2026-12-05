import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/constants/app_colors.dart';
import '../../../providers/auth_provider.dart';
import '../../../services/call_signaling_service.dart';

class MainShell extends ConsumerStatefulWidget {
  final Widget child;

  const MainShell({super.key, required this.child});

  @override
  ConsumerState<MainShell> createState() => _MainShellState();
}

class _MainShellState extends ConsumerState<MainShell> {
  String? _subscribedUserId;
  bool _showingIncoming = false;

  @override
  void dispose() {
    CallSignalingService.instance.disposeIncomingCalls();
    super.dispose();
  }

  void _ensureIncomingSubscription(String? userId) {
    if (userId == null || userId == _subscribedUserId) return;
    _subscribedUserId = userId;
    CallSignalingService.instance.subscribeToIncomingCalls(userId, (signal) {
      final ts = (signal['timestamp'] as num?)?.toInt() ?? 0;
      if (DateTime.now().millisecondsSinceEpoch - ts > 30000) return;
      if (!mounted || _showingIncoming) return;
      _showingIncoming = true;
      _showIncomingCallDialog(signal);
    });
  }

  void _showIncomingCallDialog(Map<String, dynamic> signal) {
    final callId = signal['callId'] as String? ?? '';
    final callerName = signal['callerName'] as String? ?? 'Contact';
    final callerAvatar = signal['callerAvatar'] as String?;
    final callType = signal['callType'] as String? ?? 'audio';

    showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => AlertDialog(
        title: Row(
          children: [
            Icon(
              callType == 'video' ? Icons.videocam_rounded : Icons.phone_in_talk,
              color: Colors.green,
            ),
            const SizedBox(width: 10),
            Expanded(child: Text(callerName)),
          ],
        ),
        content: Text(
          'Incoming ${callType == 'video' ? 'video' : 'voice'} call...',
        ),
        actions: [
          TextButton.icon(
            style: TextButton.styleFrom(foregroundColor: Colors.red),
            icon: const Icon(Icons.call_end),
            label: const Text('Decline'),
            onPressed: () {
              Navigator.pop(ctx);
              _showingIncoming = false;
              CallSignalingService.instance.sendCallResponse(callId, 'declined');
            },
          ),
          FilledButton.icon(
            style: FilledButton.styleFrom(backgroundColor: Colors.green),
            icon: const Icon(Icons.call),
            label: const Text('Accept'),
            onPressed: () async {
              Navigator.pop(ctx);
              _showingIncoming = false;
              await CallSignalingService.instance.showContactCallSheet(
                context,
                callId: callId,
                isCaller: false,
                callType: callType,
                peerName: callerName,
                peerAvatarUrl: callerAvatar,
              );
            },
          ),
        ],
      ),
    ).then((_) => _showingIncoming = false);
  }

  int _calculateSelectedIndex(BuildContext context) {
    final location = GoRouterState.of(context).matchedLocation;
    if (location.startsWith('/home')) return 0;
    if (location.startsWith('/personal')) return 1;
    if (location.startsWith('/channels')) return 2;
    if (location.startsWith('/messages')) return 3;
    if (location.startsWith('/calls')) return 4;
    if (location.startsWith('/settings') || location.startsWith('/profile')) return 5;
    return 0;
  }

  void _onItemTapped(int index, BuildContext context) {
    switch (index) {
      case 0:
        context.go('/home');
        break;
      case 1:
        context.go('/personal');
        break;
      case 2:
        context.go('/channels');
        break;
      case 3:
        context.go('/messages');
        break;
      case 4:
        context.go('/calls');
        break;
      case 5:
        context.go('/settings');
        break;
    }
  }

  @override
  Widget build(BuildContext context) {
    final currentUser = ref.watch(currentUserProvider);
    _ensureIncomingSubscription(currentUser?.id);

    final currentIndex = _calculateSelectedIndex(context);

    return Scaffold(
      body: widget.child,
      bottomNavigationBar: BottomNavigationBar(
        currentIndex: currentIndex,
        onTap: (index) => _onItemTapped(index, context),
        type: BottomNavigationBarType.fixed,
        selectedItemColor: AppColors.primary,
        unselectedItemColor: AppColors.textMuted,
        items: const [
          BottomNavigationBarItem(
            icon: Icon(Icons.home_outlined),
            activeIcon: Icon(Icons.home_rounded),
            label: 'Home',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.chat_outlined),
            activeIcon: Icon(Icons.chat_rounded),
            label: 'Personal',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.tag_rounded),
            activeIcon: Icon(Icons.tag_rounded),
            label: 'Channels',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.forum_outlined),
            activeIcon: Icon(Icons.forum_rounded),
            label: 'DMs',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.phone_outlined),
            activeIcon: Icon(Icons.phone_rounded),
            label: 'Calls',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.settings_outlined),
            activeIcon: Icon(Icons.settings_rounded),
            label: 'Settings',
          ),
        ],
      ),
    );
  }
}
