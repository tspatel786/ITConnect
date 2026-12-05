import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/use-auth';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface ChannelWithUnread {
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
  last_read_at: string | null;
  unread_count: number;
}

export interface DMParticipant {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  presence_status: 'online' | 'offline' | 'away' | 'dnd' | null;
  last_seen_at: string | null;
}

export interface DMWithUnread {
  id: string;
  workspace_id: string;
  is_group: boolean;
  name: string | null;
  created_at: string;
  updated_at: string;
  last_read_at: string | null;
  unread_count: number;
  participants: DMParticipant[];
  /** Computed display name: group name, or first other participant's name */
  display_name: string;
  /** For 1-on-1 DMs, the other person's status/presence */
  other_user: DMParticipant | null;
}

export interface GroupWithMember {
  id: string;
  workspace_id: string;
  name: string;
  description: string | null;
  avatar_url: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  last_read_at: string | null;
}

// ─── useWorkspaceChannels ────────────────────────────────────────────────────

export function useWorkspaceChannels(workspaceId: string | undefined) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isValidWs = !!workspaceId && workspaceId !== 'default';

  const query = useQuery({
    queryKey: ['workspace-channels', workspaceId, user?.id],
    enabled: isValidWs && !!user?.id,
    queryFn: async (): Promise<ChannelWithUnread[]> => {
      // 1. Fetch all accessible non-archived channels in this workspace
      //    (RLS already scopes to public workspace channels + private channels the user belongs to)
      const [channelsRes, membershipsRes] = await Promise.all([
        supabase
          .from('channels')
          .select('*')
          .eq('workspace_id', workspaceId!)
          .eq('is_archived', false)
          .order('name', { ascending: true }),
        supabase
          .from('channel_members')
          .select('channel_id, last_read_at')
          .eq('user_id', user!.id),
      ]);

      if (channelsRes.error) throw channelsRes.error;
      const allChannels = channelsRes.data ?? [];
      if (allChannels.length === 0) return [];

      const memberReadMap = new Map<string, string | null>(
        (membershipsRes.data ?? []).map((m) => [m.channel_id, m.last_read_at])
      );

      // 2. Compute unread count for joined channels (excluding own messages & thread replies)
      const channelsWithUnread = await Promise.all(
        allChannels.map(async (ch) => {
          const isMember = memberReadMap.has(ch.id);
          const last_read_at = memberReadMap.get(ch.id) ?? null;
          let unread_count = 0;

          if (isMember) {
            let countQuery = supabase
              .from('messages')
              .select('id', { count: 'exact', head: true })
              .eq('channel_id', ch.id)
              .eq('is_deleted', false)
              .is('parent_id', null)
              .neq('sender_id', user!.id);

            if (last_read_at) {
              countQuery = countQuery.gt('created_at', last_read_at);
            }
            const { count } = await countQuery;
            unread_count = count ?? 0;
          }

          return {
            ...ch,
            last_read_at,
            unread_count,
          } as ChannelWithUnread;
        })
      );

      return channelsWithUnread;
    },
    staleTime: 30_000,
  });

  // Realtime: re-fetch when any channel_member row changes (last_read_at updates)
  useEffect(() => {
    if (!isValidWs || !user?.id) return;

    const sub = supabase
      .channel(`sidebar-channel-members-${workspaceId}-${user.id}-${crypto.randomUUID().slice(0, 8)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'channel_members',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          queryClient.invalidateQueries({
            queryKey: ['workspace-channels', workspaceId, user.id],
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
        },
        () => {
          // A new message anywhere → stale unread counts; throttle via staleTime
          queryClient.invalidateQueries({
            queryKey: ['workspace-channels', workspaceId, user.id],
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(sub);
    };
  }, [workspaceId, user?.id, queryClient]);

  return query;
}

// ─── useWorkspaceDMs ─────────────────────────────────────────────────────────

export function useWorkspaceDMs(
  workspaceId: string | undefined,
  userId: string | undefined
) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['workspace-dms', workspaceId, userId],
    enabled: !!workspaceId && workspaceId !== 'default' && !!userId,
    queryFn: async (): Promise<DMWithUnread[]> => {
      // 1. Fetch conversations where this user is a member
      const { data: myMemberships, error: myErr } = await supabase
        .from('direct_conversation_members')
        .select('conversation_id, last_read_at, direct_conversations(*)')
        .eq('user_id', userId!);

      if (myErr) throw myErr;
      if (!myMemberships || myMemberships.length === 0) return [];

      // Filter to this workspace
      const convRows = myMemberships.filter(
        (m) =>
          m.direct_conversations &&
          (m.direct_conversations as any).workspace_id === workspaceId
      );

      if (convRows.length === 0) return [];

      const convIds = convRows.map((m) => m.conversation_id);

      // 2. Fetch all members of these conversations (excluding self)
      const { data: allMembers, error: membErr } = await supabase
        .from('direct_conversation_members')
        .select('conversation_id, user_id')
        .in('conversation_id', convIds)
        .neq('user_id', userId!);

      if (membErr) throw membErr;

      const otherUserIds = [...new Set((allMembers ?? []).map((m) => m.user_id))];

      // 3. Fetch profiles and presence for those users
      const [profilesRes, presenceRes] = await Promise.all([
        otherUserIds.length > 0
          ? supabase
              .from('profiles')
              .select('id, full_name, avatar_url')
              .in('id', otherUserIds)
          : Promise.resolve({ data: [], error: null }),
        otherUserIds.length > 0
          ? supabase
              .from('user_presence')
              .select('user_id, status, last_seen_at')
              .in('user_id', otherUserIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (profilesRes.error) throw profilesRes.error;
      if (presenceRes.error) throw presenceRes.error;

      const profileMap = new Map(
        (profilesRes.data ?? []).map((p) => [p.id, p])
      );
      const presenceMap = new Map(
        (presenceRes.data ?? []).map((p) => [p.user_id, p])
      );

      // 4. Assemble DMWithUnread objects
      const dmsWithUnread = await Promise.all(
        convRows.map(async (m) => {
          const conv = m.direct_conversations as any;
          const last_read_at = m.last_read_at;

          // Unread count
          let unread_count = 0;
          if (last_read_at) {
            const { count } = await supabase
              .from('messages')
              .select('id', { count: 'exact', head: true })
              .eq('conversation_id', conv.id)
              .eq('is_deleted', false)
              .gt('created_at', last_read_at);
            unread_count = count ?? 0;
          } else {
            const { count } = await supabase
              .from('messages')
              .select('id', { count: 'exact', head: true })
              .eq('conversation_id', conv.id)
              .eq('is_deleted', false);
            unread_count = count ?? 0;
          }

          // Participants (others)
          const memberRows = (allMembers ?? []).filter(
            (mb) => mb.conversation_id === conv.id
          );
          const participants: DMParticipant[] = memberRows.map((mb) => {
            const profile = profileMap.get(mb.user_id);
            const presence = presenceMap.get(mb.user_id);
            return {
              user_id: mb.user_id,
              full_name: profile?.full_name ?? 'Unknown',
              avatar_url: profile?.avatar_url ?? null,
              presence_status: (presence?.status as DMParticipant['presence_status']) ?? null,
              last_seen_at: presence?.last_seen_at ?? null,
            };
          });

          const other_user = participants[0] ?? null;
          const display_name =
            conv.name ||
            (participants.length === 1
              ? participants[0].full_name
              : participants.map((p) => p.full_name.split(' ')[0]).join(', '));

          return {
            id: conv.id,
            workspace_id: conv.workspace_id,
            is_group: conv.is_group,
            name: conv.name,
            created_at: conv.created_at,
            updated_at: conv.updated_at,
            last_read_at,
            unread_count,
            participants,
            display_name,
            other_user,
          } as DMWithUnread;
        })
      );

      return dmsWithUnread;
    },
    staleTime: 30_000,
  });

  // Realtime: invalidate on new DM messages
  useEffect(() => {
    if (!workspaceId || workspaceId === 'default' || !userId) return;

    const sub = supabase
      .channel(`sidebar-dms-${workspaceId}-${userId}-${crypto.randomUUID().slice(0, 8)}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
        },
        () => {
          queryClient.invalidateQueries({
            queryKey: ['workspace-dms', workspaceId, userId],
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'direct_conversation_members',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          queryClient.invalidateQueries({
            queryKey: ['workspace-dms', workspaceId, userId],
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_presence',
        },
        () => {
          queryClient.invalidateQueries({
            queryKey: ['workspace-dms', workspaceId, userId],
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(sub);
    };
  }, [workspaceId, userId, queryClient]);

  return query;
}

// ─── useWorkspaceGroups ───────────────────────────────────────────────────────

export function useWorkspaceGroups(
  workspaceId: string | undefined,
  userId: string | undefined
) {
  const query = useQuery({
    queryKey: ['workspace-groups', workspaceId, userId],
    enabled: !!workspaceId && workspaceId !== 'default' && !!userId,
    queryFn: async (): Promise<GroupWithMember[]> => {
      const { data, error } = await supabase
        .from('group_members')
        .select('last_read_at, groups(*)')
        .eq('user_id', userId!);

      if (error) throw error;
      if (!data || data.length === 0) return [];

      return data
        .filter(
          (m) =>
            m.groups && (m.groups as any).workspace_id === workspaceId
        )
        .map((m) => ({
          ...(m.groups as any),
          last_read_at: m.last_read_at,
        })) as GroupWithMember[];
    },
    staleTime: 60_000,
  });

  return query;
}
