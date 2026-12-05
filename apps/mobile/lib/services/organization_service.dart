import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/organization.dart';
import '../models/org_member.dart';
import '../core/network/supabase_service.dart';

class OrganizationService {
  final SupabaseClient _client;

  OrganizationService({SupabaseClient? client})
      : _client = client ?? SupabaseService().client;

  Future<Organization> createOrganization({
    required String name,
    required String slug,
    String? description,
    String? website,
    required String userId,
  }) async {
    final orgData = await _client
        .from('organizations')
        .insert({
          'name': name.trim(),
          'slug': slug.trim().toLowerCase(),
          'description': description?.trim(),
          'website': website?.trim(),
          'created_by': userId,
          'is_active': true,
        })
        .select()
        .single();

    final org = Organization.fromJson(orgData);

    // Add creator as owner member (upsert in case DB trigger already inserted it)
    await _client.from('org_members').upsert(
      {
        'org_id': org.id,
        'user_id': userId,
        'role': 'owner',
      },
      onConflict: 'org_id,user_id',
    );

    return org;
  }

  Future<List<Organization>> getUserOrganizations(String userId) async {
    try {
      final response = await _client
          .from('org_members')
          .select('organizations (*)')
          .eq('user_id', userId);

      final List<dynamic> records = response as List<dynamic>;
      return records
          .where((r) => r['organizations'] != null)
          .map((r) => Organization.fromJson(r['organizations'] as Map<String, dynamic>))
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<Organization?> getOrganizationById(String orgId) async {
    try {
      final response = await _client
          .from('organizations')
          .select()
          .eq('id', orgId)
          .maybeSingle();

      if (response == null) return null;
      return Organization.fromJson(response);
    } catch (_) {
      return null;
    }
  }

  Future<List<OrgMember>> getOrganizationMembers(String orgId) async {
    try {
      final response = await _client
          .from('org_members')
          .select('*, profiles (*)')
          .eq('org_id', orgId);

      final List<dynamic> records = response as List<dynamic>;
      return records
          .map((r) => OrgMember.fromJson(r as Map<String, dynamic>))
          .toList();
    } catch (_) {
      return [];
    }
  }
}
