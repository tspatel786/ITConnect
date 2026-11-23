import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/workspace.dart';
import '../services/workspace_service.dart';
import 'organization_provider.dart';

final workspaceServiceProvider = Provider<WorkspaceService>((ref) {
  return WorkspaceService();
});

final orgWorkspacesProvider = FutureProvider<List<Workspace>>((ref) async {
  final currentOrg = ref.watch(currentOrganizationProvider);
  if (currentOrg == null) return [];
  return ref.watch(workspaceServiceProvider).getOrgWorkspaces(currentOrg.id);
});

final currentWorkspaceProvider = StateProvider<Workspace?>((ref) {
  final workspaces = ref.watch(orgWorkspacesProvider).valueOrNull;
  if (workspaces != null && workspaces.isNotEmpty) {
    return workspaces.first;
  }
  return null;
});
