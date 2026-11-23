export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          avatar_url: string | null;
          status_message: string | null;
          status: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name: string;
          avatar_url?: string | null;
          status_message?: string | null;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          avatar_url?: string | null;
          status_message?: string | null;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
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
      };
      org_settings: {
        Row: {
          id: string;
          org_id: string;
          max_workspaces: number;
          max_members_per_workspace: number;
          storage_limit_mb: number;
          features_enabled: Json;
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
          created_at?: string;
          updated_at?: string;
        };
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
      };
      workspaces: {
        Row: {
          id: string;
          org_id: string;
          name: string;
          slug: string;
          description: string | null;
          created_by: string;
          is_default: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          org_id: string;
          name: string;
          slug: string;
          description?: string | null;
          created_by: string;
          is_default?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          org_id?: string;
          name?: string;
          slug?: string;
          description?: string | null;
          created_by?: string;
          is_default?: boolean;
          created_at?: string;
          updated_at?: string;
        };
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
      };
      channels: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          slug: string;
          description: string | null;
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
          is_private?: boolean;
          is_archived?: boolean;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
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
          role: 'admin' | 'member';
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
          role: 'admin' | 'member';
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
          type: 'text' | 'image' | 'file' | 'system' | 'audio' | 'video';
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
          created_at?: string;
        };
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
          created_at?: string;
          updated_at?: string;
        };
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
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
  };
}
