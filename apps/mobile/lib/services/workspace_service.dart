import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/workspace.dart';
import '../models/workspace_member.dart';
import '../core/network/supabase_service.dart';

class WorkspaceService {
  final SupabaseClient _client;

  WorkspaceService({SupabaseClient? client})
      : _client = client ?? SupabaseService().client;

  Future<List<Workspace>> getOrgWorkspaces(String orgId) async {
    try {
      final response = await _client
          .from('workspaces')
          .select()
          .eq('org_id', orgId)
          .eq('is_archived', false)
          .order('name');

      final List<dynamic> records = response as List<dynamic>;
      return records
          .map((r) => Workspace.fromJson(r as Map<String, dynamic>))
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<Workspace?> getWorkspaceById(String workspaceId) async {
    try {
      final response = await _client
          .from('workspaces')
          .select()
          .eq('id', workspaceId)
          .maybeSingle();

      if (response == null) return null;
      return Workspace.fromJson(response);
    } catch (_) {
      return null;
    }
  }

  Future<Workspace> createWorkspace({
    required String orgId,
    required String name,
    required String slug,
    String? description,
    required String userId,
    bool isDefault = false,
  }) async {
    final response = await _client
        .from('workspaces')
        .insert({
          'org_id': orgId,
          'name': name.trim(),
          'slug': slug.trim().toLowerCase(),
          'description': description?.trim(),
          'created_by': userId,
          'is_default': isDefault,
        })
        .select()
        .single();

    final workspace = Workspace.fromJson(response);

    // Add creator as workspace admin member (upsert in case DB trigger already inserted it)
    await _client.from('workspace_members').upsert(
      {
        'workspace_id': workspace.id,
        'user_id': userId,
        'role': 'admin',
      },
      onConflict: 'workspace_id,user_id',
    );

    return workspace;
  }

  Future<List<WorkspaceMember>> getWorkspaceMembers(String workspaceId) async {
    try {
      final response = await _client
          .from('workspace_members')
          .select('*, profiles (*)')
          .eq('workspace_id', workspaceId);

      final List<dynamic> records = response as List<dynamic>;
      return records
          .map((r) => WorkspaceMember.fromJson(r as Map<String, dynamic>))
          .toList();
    } catch (_) {
      return [];
    }
  }
}
