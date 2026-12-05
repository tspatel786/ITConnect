import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface SendInvitationPayload {
  email: string;
  org_id?: string;
  orgId?: string;
  workspace_id?: string;
  workspaceId?: string;
  role?: string;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const emailFrom = Deno.env.get("EMAIL_FROM") ?? "ITConnect <onboarding@resend.dev>";
    const appUrl = Deno.env.get("APP_URL") ?? "https://itconnect-web.onrender.com";

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing Authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Authenticated client to check requesting user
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

    const payload: SendInvitationPayload = await req.json();
    const email = payload.email?.toLowerCase().trim();
    const org_id = payload.org_id || payload.orgId;
    const workspace_id = payload.workspace_id || payload.workspaceId;
    const role = payload.role || "member";

    if (!email || !org_id) {
      return new Response(JSON.stringify({ error: "email and org_id are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Admin client with full privileges
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    // Verify requesting user is admin/owner of org
    const { data: memberRecord, error: memberCheckError } = await supabaseAdmin
      .from("org_members")
      .select("role")
      .eq("org_id", org_id)
      .eq("user_id", user.id)
      .single();

    if (memberCheckError || !memberRecord || !["owner", "admin"].includes(memberRecord.role)) {
      return new Response(JSON.stringify({ error: "Only organization admins/owners can send invitations" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get organization details
    const { data: orgData, error: orgError } = await supabaseAdmin
      .from("organizations")
      .select("name")
      .eq("id", org_id)
      .single();

    if (orgError || !orgData) {
      return new Response(JSON.stringify({ error: "Organization not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Create or update invitation record
    const { data: invitation, error: inviteError } = await supabaseAdmin
      .from("invitations")
      .upsert(
        {
          org_id,
          workspace_id: workspace_id || null,
          email: email.toLowerCase().trim(),
          role,
          invited_by: user.id,
          status: "pending",
          expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        },
        { onConflict: "org_id,email,status" }
      )
      .select()
      .single();

    if (inviteError || !invitation) {
      return new Response(JSON.stringify({ error: inviteError?.message ?? "Failed to create invitation" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const invitationLink = `${appUrl}/invite/${invitation.token}`;

    // Send invitation email if Resend API key is configured
    let emailSent = false;
    let emailError: string | null = null;
    if (resendApiKey) {
      try {
        const emailRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: emailFrom,
            to: [email],
            subject: `You have been invited to join ${orgData.name} on ITConnect`,
            html: `
              <h2>You're invited to join ${orgData.name}!</h2>
              <p>You have been invited to join the <strong>${orgData.name}</strong> organization on ITConnect as a ${role}.</p>
              <p style="margin: 24px 0;">
                <a href="${invitationLink}" style="background-color: #2563eb; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
                  Accept Invitation
                </a>
              </p>
              <p style="color: #64748b; font-size: 14px;">This invitation link will expire in 7 days.</p>
              <p style="color: #64748b; font-size: 14px;">Or paste this link into your browser: <br>${invitationLink}</p>
            `,
          }),
        });

        emailSent = emailRes.ok;
        if (!emailRes.ok) {
          emailError = await emailRes.text();
          console.error("Resend error:", emailError);
        }
      } catch (err) {
        emailError = (err as Error).message;
        console.error("Resend error:", err);
      }
    } else {
      emailError = "RESEND_API_KEY is not configured in Supabase Secrets";
    }

    return new Response(
      JSON.stringify({
        success: true,
        invitation,
        invitationLink,
        emailSent,
        warning: emailError,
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
