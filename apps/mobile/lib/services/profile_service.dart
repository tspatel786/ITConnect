import 'dart:typed_data';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/profile.dart';
import '../core/network/supabase_service.dart';

class ProfileService {
  final SupabaseClient _client;

  ProfileService({SupabaseClient? client})
      : _client = client ?? SupabaseService().client;

  Future<Profile?> getProfile(String userId) async {
    try {
      final response = await _client
          .from('profiles')
          .select()
          .eq('id', userId)
          .maybeSingle();

      if (response == null) return null;
      return Profile.fromJson(response);
    } catch (e) {
      rethrow;
    }
  }

  Future<Profile> updateProfile({
    required String userId,
    String? fullName,
    String? statusMessage,
    String? status,
    String? phone,
    String? username,
    String? about,
    String? timezone,
  }) async {
    final updates = <String, dynamic>{
      'updated_at': DateTime.now().toIso8601String(),
    };

    if (fullName != null) updates['full_name'] = fullName.trim();
    if (statusMessage != null) updates['status_message'] = statusMessage.trim();
    if (status != null) updates['status'] = status;
    if (phone != null) updates['phone'] = phone.trim();
    if (username != null) {
      final clean = username.trim().toLowerCase().replaceAll('@', '');
      updates['username'] = clean.isEmpty ? null : clean;
    }
    if (about != null) updates['about'] = about.trim();
    if (timezone != null) updates['timezone'] = timezone;

    final response = await _client
        .from('profiles')
        .update(updates)
        .eq('id', userId)
        .select()
        .single();

    return Profile.fromJson(response);
  }

  Future<String> uploadAvatar({
    required String userId,
    required Uint8List bytes,
    required String fileExtension,
  }) async {
    final fileName = '$userId/avatar_${DateTime.now().millisecondsSinceEpoch}.$fileExtension';
    
    await _client.storage.from('avatars').uploadBinary(
      fileName,
      bytes,
      fileOptions: const FileOptions(
        upsert: true,
        contentType: 'image/jpeg',
      ),
    );

    final publicUrl = _client.storage.from('avatars').getPublicUrl(fileName);

    await _client.from('profiles').update({
      'avatar_url': publicUrl,
      'updated_at': DateTime.now().toIso8601String(),
    }).eq('id', userId);

    return publicUrl;
  }

  Future<void> updatePresence(String userId, String status) async {
    await _client.from('profiles').update({
      'status': status,
      'updated_at': DateTime.now().toIso8601String(),
    }).eq('id', userId);
  }
}
