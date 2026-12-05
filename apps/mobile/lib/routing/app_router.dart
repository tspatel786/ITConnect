import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../features/admin/screens/admin_screen.dart';
import '../features/auth/screens/accept_invite_screen.dart';
import '../features/auth/screens/forgot_password_screen.dart';
import '../features/auth/screens/login_screen.dart';
import '../features/auth/screens/register_screen.dart';
import '../features/calls/screens/calls_screen.dart';
import '../features/channels/screens/channel_screen.dart';
import '../features/channels/screens/channels_list_screen.dart';
import '../features/home/screens/home_screen.dart';
import '../features/home/screens/main_shell.dart';
import '../features/messages/screens/conversations_list_screen.dart';
import '../features/messages/screens/message_screen.dart';
import '../features/notifications/screens/notifications_screen.dart';
import '../features/onboarding/screens/mode_select_screen.dart';
import '../features/personal/screens/personal_chat_screen.dart';
import '../features/personal/screens/personal_chats_screen.dart';
import '../features/search/screens/search_screen.dart';
import '../features/settings/screens/profile_screen.dart';
import '../features/settings/screens/settings_screen.dart';

final routerProvider = Provider<GoRouter>((ref) {
  return GoRouter(
    initialLocation: '/login',
    redirect: (context, state) {
      final session = Supabase.instance.client.auth.currentSession;
      final isAuth = session != null;
      final isAuthRoute = state.matchedLocation == '/login' ||
          state.matchedLocation == '/register' ||
          state.matchedLocation == '/forgot-password' ||
          state.matchedLocation.startsWith('/invite/');

      if (!isAuth && !isAuthRoute) return '/login';
      if (isAuth &&
          (state.matchedLocation == '/login' ||
              state.matchedLocation == '/register' ||
              state.matchedLocation == '/forgot-password')) {
        return '/home';
      }
      return null;
    },
    routes: [
      GoRoute(
        path: '/login',
        builder: (_, __) => const LoginScreen(),
      ),
      GoRoute(
        path: '/register',
        builder: (_, __) => const RegisterScreen(),
      ),
      GoRoute(
        path: '/forgot-password',
        builder: (_, __) => const ForgotPasswordScreen(),
      ),
      GoRoute(
        path: '/onboarding',
        builder: (_, __) => const ModeSelectScreen(),
      ),
      GoRoute(
        path: '/notifications',
        builder: (_, __) => const NotificationsScreen(),
      ),
      GoRoute(
        path: '/search',
        builder: (_, __) => const SearchScreen(),
      ),
      GoRoute(
        path: '/invite/:token',
        builder: (_, state) => AcceptInviteScreen(
          token: state.pathParameters['token']!,
        ),
      ),
      GoRoute(
        path: '/admin',
        builder: (_, __) => const AdminScreen(),
      ),
      ShellRoute(
        builder: (_, __, child) => MainShell(child: child),
        routes: [
          GoRoute(
            path: '/home',
            builder: (_, __) => const HomeScreen(),
          ),
          GoRoute(
            path: '/personal',
            builder: (_, __) => const PersonalChatsScreen(),
            routes: [
              GoRoute(
                path: ':chatId',
                builder: (_, state) => PersonalChatScreen(
                  chatId: state.pathParameters['chatId']!,
                ),
              ),
            ],
          ),
          GoRoute(
            path: '/channels',
            builder: (_, __) => const ChannelsListScreen(),
            routes: [
              GoRoute(
                path: ':channelId',
                builder: (_, state) => ChannelScreen(
                  channelId: state.pathParameters['channelId']!,
                ),
              ),
            ],
          ),
          GoRoute(
            path: '/messages',
            builder: (_, __) => const ConversationsListScreen(),
            routes: [
              GoRoute(
                path: 'new',
                builder: (_, __) => const ConversationsListScreen(openNewOnMount: true),
              ),
              GoRoute(
                path: ':conversationId',
                builder: (_, state) => MessageScreen(
                  conversationId: state.pathParameters['conversationId']!,
                ),
              ),
            ],
          ),
          GoRoute(
            path: '/calls',
            builder: (_, __) => const CallsScreen(),
          ),
          GoRoute(
            path: '/settings',
            builder: (_, __) => const SettingsScreen(),
          ),
          GoRoute(
            path: '/profile',
            builder: (_, __) => const ProfileScreen(),
          ),
        ],
      ),
    ],
  );
});
