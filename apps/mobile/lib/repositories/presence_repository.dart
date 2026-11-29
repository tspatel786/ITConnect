import 'package:supabase_flutter/supabase_flutter.dart';

class PresenceRepository {
  final SupabaseClient _client;

  PresenceRepository({SupabaseClient? client})
      : _client = client ?? Supabase.instance.client;

  String? get _userId => _client.auth.currentUser?.id;

  /// Upsert the current user's presence as online (or given status).
  Future<void> heartbeat({String status = 'online'}) async {
    final userId = _userId;
    if (userId == null) return;
    try {
      await _client.from('user_presence').upsert({
        'user_id': userId,
        'status': status,
        'last_seen_at': DateTime.now().toIso8601String(),
      }, onConflict: 'user_id');
    } catch (_) {}
  }

  /// Mark current user as offline.
  Future<void> setOffline() async {
    final userId = _userId;
    if (userId == null) return;
    try {
      await _client.from('user_presence').upsert({
        'user_id': userId,
        'status': 'offline',
        'last_seen_at': DateTime.now().toIso8601String(),
      }, onConflict: 'user_id');
    } catch (_) {}
  }

  /// Fetch presence records for a list of user IDs.
  Future<List<Map<String, dynamic>>> getPresence(
      List<String> userIds) async {
    if (userIds.isEmpty) return [];
    try {
      final response = await _client
          .from('user_presence')
          .select()
          .inFilter('user_id', userIds);

      return List<Map<String, dynamic>>.from(response);
    } catch (_) {
      return [];
    }
  }

  /// Subscribe to presence changes for a set of user IDs.
  /// Returns a [RealtimeChannel] that the caller should unsubscribe from.
  RealtimeChannel subscribeToPresence(
    List<String> userIds,
    void Function(List<Map<String, dynamic>> rows) callback,
  ) {
    return _client
        .channel('presence:users:${userIds.length}')
        .onPostgresChanges(
          event: PostgresChangeEvent.all,
          schema: 'public',
          table: 'user_presence',
          filter: userIds.isNotEmpty
              ? PostgresChangeFilter(
                  type: PostgresChangeFilterType.inFilter,
                  column: 'user_id',
                  value: userIds,
                )
              : null,
          callback: (payload) {
            // Re-fetch the full list so the caller always has fresh data.
            getPresence(userIds).then(callback);
          },
        )
        .subscribe();
  }
}
