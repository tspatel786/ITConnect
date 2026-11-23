import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/profile.dart';
import '../core/network/supabase_service.dart';

class AuthService {
  final SupabaseClient _client;

  AuthService({SupabaseClient? client})
      : _client = client ?? SupabaseService().client;

  Session? get currentSession => _client.auth.currentSession;

  User? get currentUser => _client.auth.currentUser;

  Stream<AuthState> get authStateChanges => _client.auth.onAuthStateChange;

  bool get isAuthenticated => currentSession != null;

  Future<AuthResponse> signUp({
    required String email,
    required String password,
    required String fullName,
  }) async {
    final response = await _client.auth.signUp(
      email: email.trim(),
      password: password,
      data: {'full_name': fullName.trim()},
    );

    // Profile is usually auto-created via trigger, but we ensure it exists
    if (response.user != null) {
      try {
        await _client.from('profiles').upsert({
          'id': response.user!.id,
          'full_name': fullName.trim(),
          'status': 'offline',
          'created_at': DateTime.now().toIso8601String(),
          'updated_at': DateTime.now().toIso8601String(),
        });
      } catch (_) {
        // If profile creation trigger already handled it, ignore conflict
      }
    }

    return response;
  }

  Future<AuthResponse> signIn({
    required String email,
    required String password,
  }) async {
    final response = await _client.auth.signInWithPassword(
      email: email.trim(),
      password: password,
    );

    // Update presence status to online on login
    if (response.user != null) {
      try {
        await _client.from('profiles').update({
          'status': 'online',
          'updated_at': DateTime.now().toIso8601String(),
        }).eq('id', response.user!.id);
      } catch (_) {}
    }

    return response;
  }

  Future<void> signOut() async {
    final userId = currentUser?.id;
    if (userId != null) {
      try {
        await _client.from('profiles').update({
          'status': 'offline',
          'updated_at': DateTime.now().toIso8601String(),
        }).eq('id', userId);
      } catch (_) {}
    }
    await _client.auth.signOut();
  }

  Future<void> resetPassword(String email) async {
    await _client.auth.resetPasswordForEmail(email.trim());
  }

  Future<UserResponse> updatePassword(String newPassword) async {
    return await _client.auth.updateUser(
      UserAttributes(password: newPassword),
    );
  }

  Future<Profile?> getProfile(String userId) async {
    try {
      final response = await _client
          .from('profiles')
          .select()
          .eq('id', userId)
          .maybeSingle();

      if (response == null) return null;
      return Profile.fromJson(response);
    } catch (_) {
      return null;
    }
  }
}
