import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../../providers/organization_provider.dart';
import '../../../providers/workspace_provider.dart';

/// Lightweight data class exposing auth state to the UI.
class AuthStateData {
  final bool isAuthenticated;
  final User? currentUser;
  final Session? currentSession;

  const AuthStateData({
    required this.isAuthenticated,
    this.currentUser,
    this.currentSession,
  });

  factory AuthStateData.unauthenticated() => const AuthStateData(
        isAuthenticated: false,
      );

  factory AuthStateData.fromState(AuthState state) {
    final session = state.session;
    return AuthStateData(
      isAuthenticated: session != null,
      currentUser: session?.user,
      currentSession: session,
    );
  }
}

/// Notifier that listens to Supabase auth state changes and clears
/// workspace / org state on sign-out.
class AuthStateNotifier extends AsyncNotifier<AuthStateData> {
  @override
  Future<AuthStateData> build() async {
    final authStream = Supabase.instance.client.auth.onAuthStateChange;

    // Keep the provider alive and reactive to auth events.
    final sub = authStream.listen((authState) {
      if (authState.event == AuthChangeEvent.signedOut) {
        // Clear org / workspace selections on logout.
        ref.invalidate(currentOrganizationProvider);
        ref.invalidate(currentWorkspaceProvider);
        ref.invalidate(orgWorkspacesProvider);
        ref.invalidate(userOrganizationsProvider);
      }
      state = AsyncData(AuthStateData.fromState(authState));
    });

    ref.onDispose(sub.cancel);

    // Seed from current session synchronously so callers don't see a gap.
    final client = Supabase.instance.client;
    final session = client.auth.currentSession;
    return AuthStateData(
      isAuthenticated: session != null,
      currentUser: session?.user,
      currentSession: session,
    );
  }
}

final authStateProviderNew =
    AsyncNotifierProvider<AuthStateNotifier, AuthStateData>(
  AuthStateNotifier.new,
);

/// Convenience provider — true when a session is active.
final isAuthenticatedProvider = Provider<bool>((ref) {
  return ref
      .watch(authStateProviderNew)
      .maybeWhen(data: (d) => d.isAuthenticated, orElse: () => false);
});

/// Convenience provider — the current Supabase [User], or null.
final currentUserNewProvider = Provider<User?>((ref) {
  return ref
      .watch(authStateProviderNew)
      .maybeWhen(data: (d) => d.currentUser, orElse: () => null);
});

/// Convenience provider — the current [Session], or null.
final currentSessionProvider = Provider<Session?>((ref) {
  return ref
      .watch(authStateProviderNew)
      .maybeWhen(data: (d) => d.currentSession, orElse: () => null);
});
