import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/organization.dart';
import '../services/organization_service.dart';
import 'auth_provider.dart';

final organizationServiceProvider = Provider<OrganizationService>((ref) {
  return OrganizationService();
});

final userOrganizationsProvider = FutureProvider<List<Organization>>((ref) async {
  final user = ref.watch(currentUserProvider);
  if (user == null) return [];
  return ref.watch(organizationServiceProvider).getUserOrganizations(user.id);
});

final currentOrganizationProvider = StateProvider<Organization?>((ref) {
  final orgs = ref.watch(userOrganizationsProvider).valueOrNull;
  if (orgs != null && orgs.isNotEmpty) {
    return orgs.first;
  }
  return null;
});
