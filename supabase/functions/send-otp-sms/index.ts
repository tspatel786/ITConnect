import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface SendOtpSmsPayload {
  phone: string;
  otp?: string;
}

const recentRequests = new Map<string, number[]>();

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const provider = (Deno.env.get("SMS_PROVIDER") ?? "msg91").toLowerCase();
    const { phone, otp }: SendOtpSmsPayload = await req.json();

    if (!phone || !/^\+[1-9]\d{6,14}$/.test(phone)) {
      return new Response(JSON.stringify({ error: "Valid E.164 phone number is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // In-memory rate limit: max 5 OTP sends per 10 minutes per phone
    const now = Date.now();
    const history = (recentRequests.get(phone) ?? []).filter((ts) => now - ts < 10 * 60 * 1000);
    if (history.length >= 5) {
      return new Response(JSON.stringify({ error: "Too many OTP requests. Please wait." }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    history.push(now);
    recentRequests.set(phone, history);

    if (provider === "msg91") {
      const authKey = Deno.env.get("MSG91_AUTH_KEY") ?? "";
      const templateId = Deno.env.get("MSG91_DLT_TEMPLATE_ID") ?? "";
      if (!authKey || !templateId) {
        return new Response(
          JSON.stringify({ error: "MSG91_AUTH_KEY and MSG91_DLT_TEMPLATE_ID must be configured" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const res = await fetch("https://control.msg91.com/api/v5/otp", {
        method: "POST",
        headers: {
          authkey: authKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          template_id: templateId,
          mobile: phone.replace("+", ""),
          otp,
        }),
      });
      const json = await res.json();
      return new Response(JSON.stringify({ provider: "msg91", result: json }), {
        status: res.ok ? 200 : 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (provider === "twilio") {
      const accountSid = Deno.env.get("TWILIO_ACCOUNT_SID") ?? "";
      const authToken = Deno.env.get("TWILIO_AUTH_TOKEN") ?? "";
      const fromNumber = Deno.env.get("TWILIO_FROM_NUMBER") ?? "";
      if (!accountSid || !authToken || !fromNumber) {
        return new Response(
          JSON.stringify({ error: "Twilio credentials must be configured" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const form = new URLSearchParams({
        To: phone,
        From: fromNumber,
        Body: `Your ITConnect verification code is: ${otp ?? "******"}`,
      });
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: "Basic " + btoa(`${accountSid}:${authToken}`),
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
        }
      );
      const json = await res.json();
      return new Response(JSON.stringify({ provider: "twilio", sid: json.sid }), {
        status: res.ok ? 200 : 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: `Unsupported SMS_PROVIDER: ${provider}` }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
