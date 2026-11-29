class Profile {
  final String id;
  final String fullName;
  final String? avatarUrl;
  final String? statusMessage;
  final String status;
  final String? phone;
  final String? username;
  final String? about;
  final String? timezone;
  final DateTime createdAt;
  final DateTime updatedAt;

  const Profile({
    required this.id,
    required this.fullName,
    this.avatarUrl,
    this.statusMessage,
    this.status = 'offline',
    this.phone,
    this.username,
    this.about,
    this.timezone = 'UTC',
    required this.createdAt,
    required this.updatedAt,
  });

  factory Profile.fromJson(Map<String, dynamic> json) {
    return Profile(
      id: json['id'] as String,
      fullName: json['full_name'] as String? ?? '',
      avatarUrl: json['avatar_url'] as String?,
      statusMessage: json['status_message'] as String?,
      status: json['status'] as String? ?? 'offline',
      phone: json['phone'] as String?,
      username: json['username'] as String?,
      about: json['about'] as String?,
      timezone: json['timezone'] as String? ?? 'UTC',
      createdAt: json['created_at'] != null
          ? DateTime.parse(json['created_at'] as String)
          : DateTime.now(),
      updatedAt: json['updated_at'] != null
          ? DateTime.parse(json['updated_at'] as String)
          : DateTime.now(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'full_name': fullName,
      'avatar_url': avatarUrl,
      'status_message': statusMessage,
      'status': status,
      'phone': phone,
      'username': username,
      'about': about,
      'timezone': timezone,
      'created_at': createdAt.toIso8601String(),
      'updated_at': updatedAt.toIso8601String(),
    };
  }

  Profile copyWith({
    String? id,
    String? fullName,
    String? avatarUrl,
    String? statusMessage,
    String? status,
    String? phone,
    String? username,
    String? about,
    String? timezone,
    DateTime? createdAt,
    DateTime? updatedAt,
  }) {
    return Profile(
      id: id ?? this.id,
      fullName: fullName ?? this.fullName,
      avatarUrl: avatarUrl ?? this.avatarUrl,
      statusMessage: statusMessage ?? this.statusMessage,
      status: status ?? this.status,
      phone: phone ?? this.phone,
      username: username ?? this.username,
      about: about ?? this.about,
      timezone: timezone ?? this.timezone,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }

  bool get isOnline => status == 'online';
}
