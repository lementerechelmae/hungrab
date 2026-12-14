// Supabase Edge Function: Branded HunGrab Email Notification Sender
// Deploy with: supabase functions deploy send-email-notification
// Set secret:  supabase secrets set RESEND_API_KEY=re_xxx FROM_EMAIL="HunGrab <notifications@yourdomain.com>"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const LOGO_URL =
  'https://raw.githubusercontent.com/lementerechelmae/hungrab/main/public/hungrab-logo.png';

interface EmailPayload {
  to: string;
  subject: string;
  headline: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  badge?: string;
}

function buildHunGrabHtml(payload: EmailPayload): string {
  const ctaHtml =
    payload.ctaUrl && payload.ctaLabel
      ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0 8px;">
          <tr>
            <td style="border-radius:12px;background-color:#FF6B00;">
              <a href="${payload.ctaUrl}" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;">
                ${payload.ctaLabel}
              </a>
            </td>
          </tr>
        </table>`
      : '';

  return `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background-color:#FCFBF9;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1C1917;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FCFBF9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E7E5E4;border-radius:24px;overflow:hidden;">
          <tr>
            <td style="background-color:#1C1917;padding:22px 28px;">
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="vertical-align:middle;padding-right:12px;">
                    <img src="${LOGO_URL}" alt="HunGrab Logo" width="42" height="42" style="display:block;border-radius:12px;background-color:#FF6B00;" />
                  </td>
                  <td style="vertical-align:middle;">
                    <span style="font-size:21px;font-weight:800;color:#FFFFFF;">Hun<span style="color:#FF6B00;">Grab</span></span>
                    <div style="font-size:11px;font-weight:600;color:#FF8C3A;margin-top:2px;">Crave. Pin. Feast.</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              ${payload.badge ? `<span style="display:inline-block;background-color:#FFF4ED;color:#FF6B00;font-size:11px;font-weight:800;text-transform:uppercase;padding:5px 12px;border-radius:999px;">${payload.badge}</span>` : ''}
              <h1 style="margin:14px 0 10px;font-size:22px;font-weight:800;color:#1C1917;">${payload.headline}</h1>
              <p style="margin:0;font-size:14px;line-height:1.6;color:#6B7280;">${payload.body}</p>
              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#FCFBF9;padding:14px 28px;border-top:1px solid #E7E5E4;text-align:center;">
              <p style="margin:0;font-size:11px;color:#6B7280;"><strong style="color:#1C1917;">HunGrab</strong> Marketplace Notification</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const payload = (await req.json()) as EmailPayload;
    if (!payload.to || !payload.subject || !payload.headline) {
      return new Response(JSON.stringify({ error: 'Missing required email fields.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const resendKey = Deno.env.get('RESEND_API_KEY');
    const fromEmail = Deno.env.get('FROM_EMAIL') || 'HunGrab <onboarding@resend.dev>';

    if (!resendKey) {
      return new Response(
        JSON.stringify({ skipped: true, reason: 'RESEND_API_KEY secret not set.' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [payload.to],
        subject: `[HunGrab] ${payload.subject}`,
        html: buildHunGrabHtml(payload),
      }),
    });

    const data = await res.json();
    return new Response(JSON.stringify(data), {
      status: res.ok ? 200 : 502,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Email send error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
