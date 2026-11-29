import { supabase } from '@/lib/supabase';
import type { Meeting, MeetingParticipant } from '@/types';

export interface MeetingWithHost extends Meeting {
  host?: {
    id: string;
    full_name: string | null;
    avatar_url: string | null;
  } | null;
}

export interface MeetingRoomJoinInfo {
  token: string;
  url: string;
  room_id: string;
  meeting_id: string;
  role: string;
}

export interface MeetingParticipantWithProfile extends MeetingParticipant {
  profile: {
    id: string;
    full_name: string | null;
    avatar_url: string | null;
  } | null;
}

export const meetingService = {
  async getWorkspaceMeetings(workspaceId: string): Promise<MeetingWithHost[]> {
    const { data, error } = await supabase
      .from('meetings')
      .select(
        `
        *,
        host:profiles!meetings_host_id_fkey(id, full_name, avatar_url)
      `
      )
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) throw error;
    return (data as unknown as MeetingWithHost[]) || [];
  },

  async createMeeting(params: {
    workspaceId: string;
    hostId: string;
    title: string;
    description?: string;
    type?: Meeting['type'];
    scheduledAt?: string | null;
    instant?: boolean;
  }): Promise<Meeting> {
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('meetings')
      .insert({
        workspace_id: params.workspaceId,
        host_id: params.hostId,
        title: params.title,
        description: params.description || null,
        type: params.type || 'video',
        status: params.instant ? 'active' : 'scheduled',
        started_at: params.instant ? now : null,
        scheduled_at: params.scheduledAt || null,
      })
      .select()
      .single();

    if (error) throw error;

    await supabase.from('meeting_participants').upsert(
      {
        meeting_id: data.id,
        user_id: params.hostId,
        role: 'host',
        joined_at: params.instant ? now : null,
      },
      { onConflict: 'meeting_id,user_id' }
    );

    return data;
  },

  async joinMeetingRoom(meetingId: string, userId: string): Promise<MeetingRoomJoinInfo> {
    // Try invoking the create-meeting-room Supabase Edge Function for a LiveKit JWT
    try {
      const { data, error } = await supabase.functions.invoke('create-meeting-room', {
        body: { meeting_id: meetingId },
      });
      if (!error && data?.token) {
        return data as MeetingRoomJoinInfo;
      }
    } catch {
      // Fallback below when edge functions aren't deployed locally
    }

    const roomId = `itconnect-meeting-${meetingId}`;
    await supabase
      .from('meetings')
      .update({ room_id: roomId, status: 'active', started_at: new Date().toISOString() })
      .eq('id', meetingId);

    await supabase.from('meeting_participants').upsert(
      {
        meeting_id: meetingId,
        user_id: userId,
        role: 'participant',
        joined_at: new Date().toISOString(),
        left_at: null,
      },
      { onConflict: 'meeting_id,user_id' }
    );

    return {
      token: '',
      url: import.meta.env.VITE_LIVEKIT_URL || 'ws://localhost:7880',
      room_id: roomId,
      meeting_id: meetingId,
      role: 'participant',
    };
  },

  async leaveMeeting(meetingId: string, userId: string): Promise<void> {
    await supabase
      .from('meeting_participants')
      .update({ left_at: new Date().toISOString() })
      .eq('meeting_id', meetingId)
      .eq('user_id', userId);
  },

  async endMeeting(meetingId: string): Promise<void> {
    const { error } = await supabase
      .from('meetings')
      .update({ status: 'ended', ended_at: new Date().toISOString() })
      .eq('id', meetingId);
    if (error) throw error;
  },

  async getParticipants(meetingId: string): Promise<MeetingParticipantWithProfile[]> {
    const { data, error } = await supabase
      .from('meeting_participants')
      .select(
        `
        *,
        profile:profiles!meeting_participants_user_id_fkey(id, full_name, avatar_url)
      `
      )
      .eq('meeting_id', meetingId);

    if (error) throw error;
    return (data as unknown as MeetingParticipantWithProfile[]) || [];
  },

  async updateParticipantMedia(
    meetingId: string,
    userId: string,
    updates: { is_muted?: boolean; is_video_off?: boolean }
  ): Promise<void> {
    await supabase
      .from('meeting_participants')
      .update(updates)
      .eq('meeting_id', meetingId)
      .eq('user_id', userId);
  },
};
