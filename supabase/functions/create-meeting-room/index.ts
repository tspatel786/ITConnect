import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { AccessToken } from "https://esm.sh/livekit-server-sdk@2.6.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface CreateMeetingPayload {
  meeting_id: string;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const livekitApiKey = Deno.env.get("LIVEKIT_API_KEY") ?? "devkey";
    const livekitApiSecret = Deno.env.get("LIVEKIT_API_SECRET") ?? "secret";
    const livekitUrl = Deno.env.get("LIVEKIT_URL") ?? "ws://localhost:7880";

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing Authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAuthClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    });

    const jwt = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authError } = await supabaseAuthClient.auth.getUser(jwt);

    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const payload: CreateMeetingPayload = await req.json();
    const { meeting_id } = payload;

    if (!meeting_id) {
      return new Response(JSON.stringify({ error: "meeting_id is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    // Fetch meeting details
    const { data: meeting, error: meetingError } = await supabaseAdmin
      .from("meetings")
      .select("*, workspaces(org_id)")
      .eq("id", meeting_id)
      .single();

    if (meetingError || !meeting) {
      return new Response(JSON.stringify({ error: "Meeting not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify user is host or workspace member
    const { data: wsMember } = await supabaseAdmin
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", meeting.workspace_id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!wsMember && meeting.host_id !== user.id) {
      return new Response(JSON.stringify({ error: "Forbidden: Not a workspace member" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const isHost = meeting.host_id === user.id;
    const roomId = meeting.room_id || `itconnect-meeting-${meeting_id}`;

    // Update meeting with room_id and status if needed
    const updates: Record<string, unknown> = { room_id: roomId };
    if (meeting.status === "scheduled" && isHost) {
      updates.status = "active";
      updates.started_at = new Date().toISOString();
    }

    await supabaseAdmin
      .from("meetings")
      .update(updates)
      .eq("id", meeting_id);

    // Add or update participant entry
    await supabaseAdmin
      .from("meeting_participants")
      .upsert(
        {
          meeting_id,
          user_id: user.id,
          role: isHost ? "host" : "participant",
          joined_at: new Date().toISOString(),
        },
        { onConflict: "meeting_id,user_id" }
      );

    // Get user profile for display name
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .single();

    const participantName = profile?.full_name || user.email || user.id;

    // Generate LiveKit token
    const at = new AccessToken(livekitApiKey, livekitApiSecret, {
      identity: user.id,
      name: participantName,
    });

    at.addGrant({
      room: roomId,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      roomAdmin: isHost,
    });

    const token = await at.toJwt();

    return new Response(
      JSON.stringify({
        success: true,
        room_id: roomId,
        token,
        livekit_url: livekitUrl,
        meeting_id,
        is_host: isHost,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
