import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface AcceptInvitationPayload {
  token: string;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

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

    const payload: AcceptInvitationPayload = await req.json();
    const { token } = payload;

    if (!token) {
      return new Response(JSON.stringify({ error: "Token is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    // Look up invitation
    const { data: invitation, error: inviteError } = await supabaseAdmin
      .from("invitations")
      .select("*")
      .eq("token", token)
      .eq("status", "pending")
      .single();

    if (inviteError || !invitation) {
      return new Response(JSON.stringify({ error: "Invalid or expired invitation token" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check expiration
    if (new Date(invitation.expires_at) < new Date()) {
      await supabaseAdmin
        .from("invitations")
        .update({ status: "expired" })
        .eq("id", invitation.id);

      return new Response(JSON.stringify({ error: "This invitation has expired" }), {
        status: 410,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Add user to org_members
    const { error: orgMemberError } = await supabaseAdmin
      .from("org_members")
      .upsert(
        {
          org_id: invitation.org_id,
          user_id: user.id,
          role: invitation.role || "member",
          invited_by: invitation.invited_by,
        },
        { onConflict: "org_id,user_id" }
      );

    if (orgMemberError) {
      return new Response(JSON.stringify({ error: orgMemberError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Add user to workspace_members if workspace is specified or default workspace
    if (invitation.workspace_id) {
      await supabaseAdmin
        .from("workspace_members")
        .upsert(
          {
            workspace_id: invitation.workspace_id,
            user_id: user.id,
            role: "member",
          },
          { onConflict: "workspace_id,user_id" }
        );
    } else {
      // Find default workspace of the org and add member
      const { data: defaultWs } = await supabaseAdmin
        .from("workspaces")
        .select("id")
        .eq("org_id", invitation.org_id)
        .eq("is_default", true)
        .maybeSingle();

      if (defaultWs) {
        await supabaseAdmin
          .from("workspace_members")
          .upsert(
            {
              workspace_id: defaultWs.id,
              user_id: user.id,
              role: "member",
            },
            { onConflict: "workspace_id,user_id" }
          );
      }
    }

    // Mark invitation as accepted
    await supabaseAdmin
      .from("invitations")
      .update({ status: "accepted" })
      .eq("id", invitation.id);

    return new Response(
      JSON.stringify({
        success: true,
        org_id: invitation.org_id,
        workspace_id: invitation.workspace_id,
        role: invitation.role,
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
