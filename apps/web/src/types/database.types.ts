export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          avatar_url: string | null;
          status_message: string | null;
          status: string;
          phone: string | null;
          phone_verified_at: string | null;
          username: string | null;
          is_personal: boolean;
          account_mode: string;
          about: string | null;
          privacy_settings: Json;
          last_seen_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name: string;
          avatar_url?: string | null;
          status_message?: string | null;
          status?: string;
          phone?: string | null;
          phone_verified_at?: string | null;
          username?: string | null;
          is_personal?: boolean;
          account_mode?: string;
          about?: string | null;
          privacy_settings?: Json;
          last_seen_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          avatar_url?: string | null;
          status_message?: string | null;
          status?: string;
          phone?: string | null;
          phone_verified_at?: string | null;
          username?: string | null;
          is_personal?: boolean;
          account_mode?: string;
          about?: string | null;
          privacy_settings?: Json;
          last_seen_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      organizations: {
        Row: {
          id: string;
          name: string;
          slug: string;
          logo_url: string | null;
          description: string | null;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          logo_url?: string | null;
          description?: string | null;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          logo_url?: string | null;
          description?: string | null;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'organizations_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      org_members: {
        Row: {
          id: string;
          org_id: string;
          user_id: string;
          role: 'owner' | 'admin' | 'member';
          joined_at: string;
          invited_by: string | null;
        };
        Insert: {
          id?: string;
          org_id: string;
          user_id: string;
          role: 'owner' | 'admin' | 'member';
          joined_at?: string;
          invited_by?: string | null;
        };
        Update: {
          id?: string;
          org_id?: string;
          user_id?: string;
          role?: 'owner' | 'admin' | 'member';
          joined_at?: string;
          invited_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'org_members_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'org_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'org_members_invited_by_fkey';
            columns: ['invited_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      org_settings: {
        Row: {
          id: string;
          org_id: string;
          max_workspaces: number;
          max_members_per_workspace: number;
          storage_limit_mb: number;
          features_enabled: Json;
          allow_guest_access: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          org_id: string;
          max_workspaces?: number;
          max_members_per_workspace?: number;
          storage_limit_mb?: number;
          features_enabled?: Json;
          allow_guest_access?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          org_id?: string;
          max_workspaces?: number;
          max_members_per_workspace?: number;
          storage_limit_mb?: number;
          features_enabled?: Json;
          allow_guest_access?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'org_settings_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: true;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          }
        ];
      };
      org_branding: {
        Row: {
          id: string;
          org_id: string;
          primary_color: string;
          secondary_color: string | null;
          logo_url: string | null;
          favicon_url: string | null;
          custom_domain: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          org_id: string;
          primary_color: string;
          secondary_color?: string | null;
          logo_url?: string | null;
          favicon_url?: string | null;
          custom_domain?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          org_id?: string;
          primary_color?: string;
          secondary_color?: string | null;
          logo_url?: string | null;
          favicon_url?: string | null;
          custom_domain?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'org_branding_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: true;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          }
        ];
      };
      workspaces: {
        Row: {
          id: string;
          org_id: string;
          name: string;
          slug: string;
          description: string | null;
          icon_url: string | null;
          created_by: string;
          is_default: boolean;
          is_archived: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          org_id: string;
          name: string;
          slug: string;
          description?: string | null;
          icon_url?: string | null;
          created_by: string;
          is_default?: boolean;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          org_id?: string;
          name?: string;
          slug?: string;
          description?: string | null;
          icon_url?: string | null;
          created_by?: string;
          is_default?: boolean;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'workspaces_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'workspaces_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      workspace_members: {
        Row: {
          id: string;
          workspace_id: string;
          user_id: string;
          role: 'admin' | 'moderator' | 'member' | 'guest';
          joined_at: string;
          last_active_at: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          user_id: string;
          role: 'admin' | 'moderator' | 'member' | 'guest';
          joined_at?: string;
          last_active_at?: string | null;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          user_id?: string;
          role?: 'admin' | 'moderator' | 'member' | 'guest';
          joined_at?: string;
          last_active_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'workspace_members_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'workspace_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      departments: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          description: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          description?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          name?: string;
          description?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'departments_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          }
        ];
      };
      department_members: {
        Row: {
          id: string;
          department_id: string;
          user_id: string;
          role: 'head' | 'member';
          joined_at: string;
        };
        Insert: {
          id?: string;
          department_id: string;
          user_id: string;
          role: 'head' | 'member';
          joined_at?: string;
        };
        Update: {
          id?: string;
          department_id?: string;
          user_id?: string;
          role?: 'head' | 'member';
          joined_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'department_members_department_id_fkey';
            columns: ['department_id'];
            isOneToOne: false;
            referencedRelation: 'departments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'department_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      channels: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          slug: string;
          description: string | null;
          topic: string | null;
          is_private: boolean;
          is_archived: boolean;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          slug: string;
          description?: string | null;
          topic?: string | null;
          is_private?: boolean;
          is_archived?: boolean;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          name?: string;
          slug?: string;
          description?: string | null;
          topic?: string | null;
          is_private?: boolean;
          is_archived?: boolean;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'channels_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'channels_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      channel_members: {
        Row: {
          id: string;
          channel_id: string;
          user_id: string;
          role: 'admin' | 'member';
          joined_at: string;
          last_read_at: string | null;
          notifications_enabled: boolean;
        };
        Insert: {
          id?: string;
          channel_id: string;
          user_id: string;
          role?: 'admin' | 'member';
          joined_at?: string;
          last_read_at?: string | null;
          notifications_enabled?: boolean;
        };
        Update: {
          id?: string;
          channel_id?: string;
          user_id?: string;
          role?: 'admin' | 'member';
          joined_at?: string;
          last_read_at?: string | null;
          notifications_enabled?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'channel_members_channel_id_fkey';
            columns: ['channel_id'];
            isOneToOne: false;
            referencedRelation: 'channels';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'channel_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      groups: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          description: string | null;
          avatar_url: string | null;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          description?: string | null;
          avatar_url?: string | null;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          name?: string;
          description?: string | null;
          avatar_url?: string | null;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'groups_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'groups_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      group_members: {
        Row: {
          id: string;
          group_id: string;
          user_id: string;
          role: 'admin' | 'member';
          joined_at: string;
          last_read_at: string | null;
        };
        Insert: {
          id?: string;
          group_id: string;
          user_id: string;
          role?: 'admin' | 'member';
          joined_at?: string;
          last_read_at?: string | null;
        };
        Update: {
          id?: string;
          group_id?: string;
          user_id?: string;
          role?: 'admin' | 'member';
          joined_at?: string;
          last_read_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'group_members_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'group_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      direct_conversations: {
        Row: {
          id: string;
          workspace_id: string;
          is_group: boolean;
          name: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          is_group?: boolean;
          name?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          is_group?: boolean;
          name?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'direct_conversations_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          }
        ];
      };
      direct_conversation_members: {
        Row: {
          id: string;
          conversation_id: string;
          user_id: string;
          joined_at: string;
          last_read_at: string | null;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          user_id: string;
          joined_at?: string;
          last_read_at?: string | null;
        };
        Update: {
          id?: string;
          conversation_id?: string;
          user_id?: string;
          joined_at?: string;
          last_read_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'direct_conversation_members_conversation_id_fkey';
            columns: ['conversation_id'];
            isOneToOne: false;
            referencedRelation: 'direct_conversations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'direct_conversation_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      messages: {
        Row: {
          id: string;
          channel_id: string | null;
          group_id: string | null;
          conversation_id: string | null;
          sender_id: string;
          content: string;
          type: 'text' | 'image' | 'file' | 'system' | 'audio' | 'video';
          parent_id: string | null;
          is_edited: boolean;
          is_deleted: boolean;
          edited_at: string | null;
          metadata: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          channel_id?: string | null;
          group_id?: string | null;
          conversation_id?: string | null;
          sender_id: string;
          content: string;
          type?: 'text' | 'image' | 'file' | 'system' | 'audio' | 'video';
          parent_id?: string | null;
          is_edited?: boolean;
          is_deleted?: boolean;
          edited_at?: string | null;
          metadata?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          channel_id?: string | null;
          group_id?: string | null;
          conversation_id?: string | null;
          sender_id?: string;
          content?: string;
          type?: 'text' | 'image' | 'file' | 'system' | 'audio' | 'video';
          parent_id?: string | null;
          is_edited?: boolean;
          is_deleted?: boolean;
          edited_at?: string | null;
          metadata?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'messages_channel_id_fkey';
            columns: ['channel_id'];
            isOneToOne: false;
            referencedRelation: 'channels';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_conversation_id_fkey';
            columns: ['conversation_id'];
            isOneToOne: false;
            referencedRelation: 'direct_conversations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_sender_id_fkey';
            columns: ['sender_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_parent_id_fkey';
            columns: ['parent_id'];
            isOneToOne: false;
            referencedRelation: 'messages';
            referencedColumns: ['id'];
          }
        ];
      };
      message_reactions: {
        Row: {
          id: string;
          message_id: string;
          user_id: string;
          emoji: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          message_id: string;
          user_id: string;
          emoji: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          message_id?: string;
          user_id?: string;
          emoji?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'message_reactions_message_id_fkey';
            columns: ['message_id'];
            isOneToOne: false;
            referencedRelation: 'messages';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'message_reactions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      message_attachments: {
        Row: {
          id: string;
          message_id: string;
          file_name: string;
          file_url: string;
          file_size: number;
          file_type: string;
          thumbnail_url: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          message_id: string;
          file_name: string;
          file_url: string;
          file_size: number;
          file_type: string;
          thumbnail_url?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          message_id?: string;
          file_name?: string;
          file_url?: string;
          file_size?: number;
          file_type?: string;
          thumbnail_url?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'message_attachments_message_id_fkey';
            columns: ['message_id'];
            isOneToOne: false;
            referencedRelation: 'messages';
            referencedColumns: ['id'];
          }
        ];
      };
      meetings: {
        Row: {
          id: string;
          workspace_id: string;
          title: string;
          description: string | null;
          type: 'audio' | 'video' | 'screen_share';
          status: 'scheduled' | 'active' | 'ended' | 'cancelled';
          room_id: string | null;
          host_id: string;
          scheduled_at: string | null;
          started_at: string | null;
          ended_at: string | null;
          max_participants: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          title: string;
          description?: string | null;
          type: 'audio' | 'video' | 'screen_share';
          status: 'scheduled' | 'active' | 'ended' | 'cancelled';
          room_id?: string | null;
          host_id: string;
          scheduled_at?: string | null;
          started_at?: string | null;
          ended_at?: string | null;
          max_participants?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          title?: string;
          description?: string | null;
          type?: 'audio' | 'video' | 'screen_share';
          status?: 'scheduled' | 'active' | 'ended' | 'cancelled';
          room_id?: string | null;
          host_id?: string;
          scheduled_at?: string | null;
          started_at?: string | null;
          ended_at?: string | null;
          max_participants?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'meetings_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'meetings_host_id_fkey';
            columns: ['host_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      meeting_participants: {
        Row: {
          id: string;
          meeting_id: string;
          user_id: string;
          role: 'host' | 'co-host' | 'participant';
          joined_at: string | null;
          left_at: string | null;
          is_muted: boolean;
          is_video_off: boolean;
        };
        Insert: {
          id?: string;
          meeting_id: string;
          user_id: string;
          role: 'host' | 'co-host' | 'participant';
          joined_at?: string | null;
          left_at?: string | null;
          is_muted?: boolean;
          is_video_off?: boolean;
        };
        Update: {
          id?: string;
          meeting_id?: string;
          user_id?: string;
          role?: 'host' | 'co-host' | 'participant';
          joined_at?: string | null;
          left_at?: string | null;
          is_muted?: boolean;
          is_video_off?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'meeting_participants_meeting_id_fkey';
            columns: ['meeting_id'];
            isOneToOne: false;
            referencedRelation: 'meetings';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'meeting_participants_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          type: 'message' | 'mention' | 'reaction' | 'invitation' | 'meeting' | 'system';
          title: string;
          body: string;
          data: Json | null;
          is_read: boolean;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          type: 'message' | 'mention' | 'reaction' | 'invitation' | 'meeting' | 'system';
          title: string;
          body: string;
          data?: Json | null;
          is_read?: boolean;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          type?: 'message' | 'mention' | 'reaction' | 'invitation' | 'meeting' | 'system';
          title?: string;
          body?: string;
          data?: Json | null;
          is_read?: boolean;
          read_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      push_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          keys: Json;
          device_type: 'web' | 'android' | 'ios';
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          endpoint: string;
          keys: Json;
          device_type: 'web' | 'android' | 'ios';
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          endpoint?: string;
          keys?: Json;
          device_type?: 'web' | 'android' | 'ios';
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'push_subscriptions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      plans: {
        Row: {
          id: string;
          name: string;
          slug: string;
          description: string | null;
          price_monthly: number;
          price_yearly: number;
          max_members: number;
          max_storage_mb: number;
          max_workspaces: number;
          features: Json;
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          description?: string | null;
          price_monthly: number;
          price_yearly: number;
          max_members: number;
          max_storage_mb: number;
          max_workspaces: number;
          features?: Json;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          description?: string | null;
          price_monthly?: number;
          price_yearly?: number;
          max_members?: number;
          max_storage_mb?: number;
          max_workspaces?: number;
          features?: Json;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      subscriptions: {
        Row: {
          id: string;
          org_id: string;
          plan_id: string;
          status: 'active' | 'cancelled' | 'past_due' | 'trialing';
          current_period_start: string;
          current_period_end: string;
          stripe_subscription_id: string | null;
          razorpay_subscription_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          org_id: string;
          plan_id: string;
          status: 'active' | 'cancelled' | 'past_due' | 'trialing';
          current_period_start: string;
          current_period_end: string;
          stripe_subscription_id?: string | null;
          razorpay_subscription_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          org_id?: string;
          plan_id?: string;
          status?: 'active' | 'cancelled' | 'past_due' | 'trialing';
          current_period_start?: string;
          current_period_end?: string;
          stripe_subscription_id?: string | null;
          razorpay_subscription_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'subscriptions_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: true;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'subscriptions_plan_id_fkey';
            columns: ['plan_id'];
            isOneToOne: false;
            referencedRelation: 'plans';
            referencedColumns: ['id'];
          }
        ];
      };
      invitations: {
        Row: {
          id: string;
          org_id: string;
          workspace_id: string | null;
          email: string;
          role: string;
          token: string;
          invited_by: string;
          status: 'pending' | 'accepted' | 'expired' | 'revoked';
          expires_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          org_id: string;
          workspace_id?: string | null;
          email: string;
          role: string;
          token: string;
          invited_by: string;
          status?: 'pending' | 'accepted' | 'expired' | 'revoked';
          expires_at: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          org_id?: string;
          workspace_id?: string | null;
          email?: string;
          role?: string;
          token?: string;
          invited_by?: string;
          status?: 'pending' | 'accepted' | 'expired' | 'revoked';
          expires_at?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'invitations_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invitations_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invitations_invited_by_fkey';
            columns: ['invited_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      user_presence: {
        Row: {
          user_id: string;
          status: 'online' | 'offline' | 'away' | 'dnd';
          last_seen_at: string;
          custom_status: string | null;
        };
        Insert: {
          user_id: string;
          status: 'online' | 'offline' | 'away' | 'dnd';
          last_seen_at?: string;
          custom_status?: string | null;
        };
        Update: {
          user_id?: string;
          status?: 'online' | 'offline' | 'away' | 'dnd';
          last_seen_at?: string;
          custom_status?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'user_presence_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      audit_logs: {
        Row: {
          id: string;
          org_id: string;
          user_id: string;
          action: string;
          entity_type: string;
          entity_id: string;
          metadata: Json | null;
          ip_address: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          org_id: string;
          user_id: string;
          action: string;
          entity_type: string;
          entity_id: string;
          metadata?: Json | null;
          ip_address?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          org_id?: string;
          user_id?: string;
          action?: string;
          entity_type?: string;
          entity_id?: string;
          metadata?: Json | null;
          ip_address?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'audit_logs_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'audit_logs_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      message_receipts: {
        Row: {
          id: string;
          message_id: string;
          user_id: string;
          delivered_at: string | null;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          message_id: string;
          user_id: string;
          delivered_at?: string | null;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          message_id?: string;
          user_id?: string;
          delivered_at?: string | null;
          read_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      mentions: {
        Row: {
          id: string;
          message_id: string;
          mentioned_user_id: string;
          channel_id: string | null;
          direct_conversation_id: string | null;
          personal_chat_id: string | null;
          is_read: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          message_id: string;
          mentioned_user_id: string;
          channel_id?: string | null;
          direct_conversation_id?: string | null;
          personal_chat_id?: string | null;
          is_read?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          message_id?: string;
          mentioned_user_id?: string;
          channel_id?: string | null;
          direct_conversation_id?: string | null;
          personal_chat_id?: string | null;
          is_read?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      pinned_messages: {
        Row: {
          id: string;
          message_id: string;
          channel_id: string | null;
          direct_conversation_id: string | null;
          personal_chat_id: string | null;
          pinned_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          message_id: string;
          channel_id?: string | null;
          direct_conversation_id?: string | null;
          personal_chat_id?: string | null;
          pinned_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          message_id?: string;
          channel_id?: string | null;
          direct_conversation_id?: string | null;
          personal_chat_id?: string | null;
          pinned_by?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      starred_messages: {
        Row: {
          id: string;
          message_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          message_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          message_id?: string;
          user_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      personal_chats: {
        Row: {
          id: string;
          name: string | null;
          is_group: boolean;
          created_by: string | null;
          disappearing_seconds: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name?: string | null;
          is_group?: boolean;
          created_by?: string | null;
          disappearing_seconds?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string | null;
          is_group?: boolean;
          created_by?: string | null;
          disappearing_seconds?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      personal_chat_members: {
        Row: {
          id: string;
          chat_id: string;
          user_id: string;
          role: string;
          last_read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          chat_id: string;
          user_id: string;
          role?: string;
          last_read_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          chat_id?: string;
          user_id?: string;
          role?: string;
          last_read_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      mark_messages_read: {
        Args: {
          p_user_id: string;
          p_message_ids: string[];
        };
        Returns: void;
      };
      get_unread_mention_count: {
        Args: {
          p_user_id: string;
        };
        Returns: number;
      };
      start_personal_chat: {
        Args: {
          target_user_id: string;
        };
        Returns: string;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
