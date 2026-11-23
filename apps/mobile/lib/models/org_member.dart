import 'profile.dart';

class OrgMember {
  final String id;
  final String orgId;
  final String userId;
  final String role;
  final DateTime joinedAt;
  final String? invitedBy;
  final Profile? profile;

  const OrgMember({
    required this.id,
    required this.orgId,
    required this.userId,
    this.role = 'member',
    required this.joinedAt,
    this.invitedBy,
    this.profile,
  });

  factory OrgMember.fromJson(Map<String, dynamic> json) {
    return OrgMember(
      id: json['id'] as String,
      orgId: json['org_id'] as String,
      userId: json['user_id'] as String,
      role: json['role'] as String? ?? 'member',
      joinedAt: json['joined_at'] != null
          ? DateTime.parse(json['joined_at'] as String)
          : DateTime.now(),
      invitedBy: json['invited_by'] as String?,
      profile: json['profiles'] != null
          ? Profile.fromJson(json['profiles'] as Map<String, dynamic>)
          : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'org_id': orgId,
      'user_id': userId,
      'role': role,
      'joined_at': joinedAt.toIso8601String(),
      'invited_by': invitedBy,
      if (profile != null) 'profiles': profile!.toJson(),
    };
  }

  OrgMember copyWith({
    String? id,
    String? orgId,
    String? userId,
    String? role,
    DateTime? joinedAt,
    String? invitedBy,
    Profile? profile,
  }) {
    return OrgMember(
      id: id ?? this.id,
      orgId: orgId ?? this.orgId,
      userId: userId ?? this.userId,
      role: role ?? this.role,
      joinedAt: joinedAt ?? this.joinedAt,
      invitedBy: invitedBy ?? this.invitedBy,
      profile: profile ?? this.profile,
    );
  }

  bool get isOwner => role == 'owner';
  bool get isAdmin => role == 'admin' || role == 'owner';
}
