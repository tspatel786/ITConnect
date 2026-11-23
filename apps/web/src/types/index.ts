import type { Database } from './database.types';

export type { Database, Json } from './database.types';

export type Profile = Database['public']['Tables']['profiles']['Row'];
export type ProfileInsert = Database['public']['Tables']['profiles']['Insert'];
export type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];

export type Organization = Database['public']['Tables']['organizations']['Row'];
export type OrganizationInsert = Database['public']['Tables']['organizations']['Insert'];
export type OrganizationUpdate = Database['public']['Tables']['organizations']['Update'];

export type OrgMember = Database['public']['Tables']['org_members']['Row'];
export type OrgMemberInsert = Database['public']['Tables']['org_members']['Insert'];
export type OrgMemberUpdate = Database['public']['Tables']['org_members']['Update'];

export type OrgSettings = Database['public']['Tables']['org_settings']['Row'];
export type OrgSettingsInsert = Database['public']['Tables']['org_settings']['Insert'];
export type OrgSettingsUpdate = Database['public']['Tables']['org_settings']['Update'];

export type OrgBranding = Database['public']['Tables']['org_branding']['Row'];
export type OrgBrandingInsert = Database['public']['Tables']['org_branding']['Insert'];
export type OrgBrandingUpdate = Database['public']['Tables']['org_branding']['Update'];

export type Workspace = Database['public']['Tables']['workspaces']['Row'];
export type WorkspaceInsert = Database['public']['Tables']['workspaces']['Insert'];
export type WorkspaceUpdate = Database['public']['Tables']['workspaces']['Update'];

export type WorkspaceMember = Database['public']['Tables']['workspace_members']['Row'];
export type WorkspaceMemberInsert = Database['public']['Tables']['workspace_members']['Insert'];
export type WorkspaceMemberUpdate = Database['public']['Tables']['workspace_members']['Update'];

export type Department = Database['public']['Tables']['departments']['Row'];
export type DepartmentInsert = Database['public']['Tables']['departments']['Insert'];
export type DepartmentUpdate = Database['public']['Tables']['departments']['Update'];

export type DepartmentMember = Database['public']['Tables']['department_members']['Row'];
export type DepartmentMemberInsert = Database['public']['Tables']['department_members']['Insert'];
export type DepartmentMemberUpdate = Database['public']['Tables']['department_members']['Update'];

export type Channel = Database['public']['Tables']['channels']['Row'];
export type ChannelInsert = Database['public']['Tables']['channels']['Insert'];
export type ChannelUpdate = Database['public']['Tables']['channels']['Update'];

export type ChannelMember = Database['public']['Tables']['channel_members']['Row'];
export type ChannelMemberInsert = Database['public']['Tables']['channel_members']['Insert'];
export type ChannelMemberUpdate = Database['public']['Tables']['channel_members']['Update'];

export type Group = Database['public']['Tables']['groups']['Row'];
export type GroupInsert = Database['public']['Tables']['groups']['Insert'];
export type GroupUpdate = Database['public']['Tables']['groups']['Update'];

export type GroupMember = Database['public']['Tables']['group_members']['Row'];
export type GroupMemberInsert = Database['public']['Tables']['group_members']['Insert'];
export type GroupMemberUpdate = Database['public']['Tables']['group_members']['Update'];

export type DirectConversation = Database['public']['Tables']['direct_conversations']['Row'];
export type DirectConversationInsert = Database['public']['Tables']['direct_conversations']['Insert'];
export type DirectConversationUpdate = Database['public']['Tables']['direct_conversations']['Update'];

export type DirectConversationMember = Database['public']['Tables']['direct_conversation_members']['Row'];
export type DirectConversationMemberInsert = Database['public']['Tables']['direct_conversation_members']['Insert'];
export type DirectConversationMemberUpdate = Database['public']['Tables']['direct_conversation_members']['Update'];

export type Message = Database['public']['Tables']['messages']['Row'];
export type MessageInsert = Database['public']['Tables']['messages']['Insert'];
export type MessageUpdate = Database['public']['Tables']['messages']['Update'];

export type MessageReaction = Database['public']['Tables']['message_reactions']['Row'];
export type MessageReactionInsert = Database['public']['Tables']['message_reactions']['Insert'];
export type MessageReactionUpdate = Database['public']['Tables']['message_reactions']['Update'];

export type MessageAttachment = Database['public']['Tables']['message_attachments']['Row'];
export type MessageAttachmentInsert = Database['public']['Tables']['message_attachments']['Insert'];
export type MessageAttachmentUpdate = Database['public']['Tables']['message_attachments']['Update'];

export type Meeting = Database['public']['Tables']['meetings']['Row'];
export type MeetingInsert = Database['public']['Tables']['meetings']['Insert'];
export type MeetingUpdate = Database['public']['Tables']['meetings']['Update'];

export type MeetingParticipant = Database['public']['Tables']['meeting_participants']['Row'];
export type MeetingParticipantInsert = Database['public']['Tables']['meeting_participants']['Insert'];
export type MeetingParticipantUpdate = Database['public']['Tables']['meeting_participants']['Update'];

export type Notification = Database['public']['Tables']['notifications']['Row'];
export type NotificationInsert = Database['public']['Tables']['notifications']['Insert'];
export type NotificationUpdate = Database['public']['Tables']['notifications']['Update'];

export type PushSubscription = Database['public']['Tables']['push_subscriptions']['Row'];
export type PushSubscriptionInsert = Database['public']['Tables']['push_subscriptions']['Insert'];
export type PushSubscriptionUpdate = Database['public']['Tables']['push_subscriptions']['Update'];

export type Plan = Database['public']['Tables']['plans']['Row'];
export type PlanInsert = Database['public']['Tables']['plans']['Insert'];
export type PlanUpdate = Database['public']['Tables']['plans']['Update'];

export type Subscription = Database['public']['Tables']['subscriptions']['Row'];
export type SubscriptionInsert = Database['public']['Tables']['subscriptions']['Insert'];
export type SubscriptionUpdate = Database['public']['Tables']['subscriptions']['Update'];

export type Invitation = Database['public']['Tables']['invitations']['Row'];
export type InvitationInsert = Database['public']['Tables']['invitations']['Insert'];
export type InvitationUpdate = Database['public']['Tables']['invitations']['Update'];

export type UserPresence = Database['public']['Tables']['user_presence']['Row'];
export type UserPresenceInsert = Database['public']['Tables']['user_presence']['Insert'];
export type UserPresenceUpdate = Database['public']['Tables']['user_presence']['Update'];

export type AuditLog = Database['public']['Tables']['audit_logs']['Row'];
export type AuditLogInsert = Database['public']['Tables']['audit_logs']['Insert'];
export type AuditLogUpdate = Database['public']['Tables']['audit_logs']['Update'];
