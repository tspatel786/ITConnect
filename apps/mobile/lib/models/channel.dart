class Channel {
  final String id;
  final String workspaceId;
  final String name;
  final String slug;
  final String? description;
  final String? topic;
  final bool isPrivate;
  final bool isArchived;
  final String createdBy;
  final DateTime createdAt;
  final DateTime updatedAt;
  final int unreadCount;

  const Channel({
    required this.id,
    required this.workspaceId,
    required this.name,
    required this.slug,
    this.description,
    this.topic,
    this.isPrivate = false,
    this.isArchived = false,
    required this.createdBy,
    required this.createdAt,
    required this.updatedAt,
    this.unreadCount = 0,
  });

  factory Channel.fromJson(Map<String, dynamic> json) {
    return Channel(
      id: json['id'] as String,
      workspaceId: json['workspace_id'] as String,
      name: json['name'] as String? ?? '',
      slug: json['slug'] as String? ?? '',
      description: json['description'] as String?,
      topic: json['topic'] as String?,
      isPrivate: json['is_private'] as bool? ?? false,
      isArchived: json['is_archived'] as bool? ?? false,
      createdBy: json['created_by'] as String? ?? '',
      createdAt: json['created_at'] != null
          ? DateTime.parse(json['created_at'] as String)
          : DateTime.now(),
      updatedAt: json['updated_at'] != null
          ? DateTime.parse(json['updated_at'] as String)
          : DateTime.now(),
      unreadCount: json['unread_count'] as int? ?? 0,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'workspace_id': workspaceId,
      'name': name,
      'slug': slug,
      'description': description,
      'topic': topic,
      'is_private': isPrivate,
      'is_archived': isArchived,
      'created_by': createdBy,
      'created_at': createdAt.toIso8601String(),
      'updated_at': updatedAt.toIso8601String(),
    };
  }

  Channel copyWith({
    String? id,
    String? workspaceId,
    String? name,
    String? slug,
    String? description,
    String? topic,
    bool? isPrivate,
    bool? isArchived,
    String? createdBy,
    DateTime? createdAt,
    DateTime? updatedAt,
    int? unreadCount,
  }) {
    return Channel(
      id: id ?? this.id,
      workspaceId: workspaceId ?? this.workspaceId,
      name: name ?? this.name,
      slug: slug ?? this.slug,
      description: description ?? this.description,
      topic: topic ?? this.topic,
      isPrivate: isPrivate ?? this.isPrivate,
      isArchived: isArchived ?? this.isArchived,
      createdBy: createdBy ?? this.createdBy,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
      unreadCount: unreadCount ?? this.unreadCount,
    );
  }
}
