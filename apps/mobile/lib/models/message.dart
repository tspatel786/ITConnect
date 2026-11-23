import 'profile.dart';

class Message {
  final String id;
  final String? channelId;
  final String? groupId;
  final String? conversationId;
  final String senderId;
  final String content;
  final String type;
  final String? parentId;
  final bool isEdited;
  final bool isDeleted;
  final DateTime? editedAt;
  final Map<String, dynamic>? metadata;
  final DateTime createdAt;
  final DateTime updatedAt;
  final Profile? sender;

  const Message({
    required this.id,
    this.channelId,
    this.groupId,
    this.conversationId,
    required this.senderId,
    required this.content,
    this.type = 'text',
    this.parentId,
    this.isEdited = false,
    this.isDeleted = false,
    this.editedAt,
    this.metadata,
    required this.createdAt,
    required this.updatedAt,
    this.sender,
  });

  factory Message.fromJson(Map<String, dynamic> json) {
    return Message(
      id: json['id'] as String,
      channelId: json['channel_id'] as String?,
      groupId: json['group_id'] as String?,
      conversationId: json['conversation_id'] as String?,
      senderId: json['sender_id'] as String? ?? '',
      content: json['content'] as String? ?? '',
      type: json['type'] as String? ?? 'text',
      parentId: json['parent_id'] as String?,
      isEdited: json['is_edited'] as bool? ?? false,
      isDeleted: json['is_deleted'] as bool? ?? false,
      editedAt: json['edited_at'] != null
          ? DateTime.parse(json['edited_at'] as String)
          : null,
      metadata: json['metadata'] as Map<String, dynamic>?,
      createdAt: json['created_at'] != null
          ? DateTime.parse(json['created_at'] as String)
          : DateTime.now(),
      updatedAt: json['updated_at'] != null
          ? DateTime.parse(json['updated_at'] as String)
          : DateTime.now(),
      sender: json['profiles'] != null
          ? Profile.fromJson(json['profiles'] as Map<String, dynamic>)
          : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'channel_id': channelId,
      'group_id': groupId,
      'conversation_id': conversationId,
      'sender_id': senderId,
      'content': content,
      'type': type,
      'parent_id': parentId,
      'is_edited': isEdited,
      'is_deleted': isDeleted,
      'edited_at': editedAt?.toIso8601String(),
      'metadata': metadata,
      'created_at': createdAt.toIso8601String(),
      'updated_at': updatedAt.toIso8601String(),
      if (sender != null) 'profiles': sender!.toJson(),
    };
  }

  Message copyWith({
    String? id,
    String? channelId,
    String? groupId,
    String? conversationId,
    String? senderId,
    String? content,
    String? type,
    String? parentId,
    bool? isEdited,
    bool? isDeleted,
    DateTime? editedAt,
    Map<String, dynamic>? metadata,
    DateTime? createdAt,
    DateTime? updatedAt,
    Profile? sender,
  }) {
    return Message(
      id: id ?? this.id,
      channelId: channelId ?? this.channelId,
      groupId: groupId ?? this.groupId,
      conversationId: conversationId ?? this.conversationId,
      senderId: senderId ?? this.senderId,
      content: content ?? this.content,
      type: type ?? this.type,
      parentId: parentId ?? this.parentId,
      isEdited: isEdited ?? this.isEdited,
      isDeleted: isDeleted ?? this.isDeleted,
      editedAt: editedAt ?? this.editedAt,
      metadata: metadata ?? this.metadata,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
      sender: sender ?? this.sender,
    );
  }
}
