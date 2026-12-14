// Supabase Edge Function: Branded HunGrab Email Notification Sender
// Deploy with: supabase functions deploy send-email-notification
// Set secret:  supabase secrets set RESEND_API_KEY=re_xxx FROM_EMAIL="HunGrab Auth <noreply@yourdomain.com>"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const LOGO_URL =
  'https://raw.githubusercontent.com/lementerechelmae/hungrab/main/public/hungrab-cloche.png';
const APP_URL = 'https://hungrab.vercel.app';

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
      ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px;">
          <tr>
            <td style="border-radius:10px;background-color:#FF6B00;">
              <a href="${payload.ctaUrl}" style="display:inline-block;padding:12px 26px;font-size:15px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                ${payload.ctaLabel}
              </a>
            </td>
          </tr>
        </table>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${payload.subject} — HunGrab</title>
</head>
<body style="margin:0;padding:0;background-color:#F9FAFB;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1C1917;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F9FAFB;padding:44px 20px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:500px;">
          <tr>
            <td align="center" style="padding-bottom:32px;">
              <table role="presentation" cellspacing="0" cellpadding="0" align="center">
                <tr>
                  <td style="vertical-align:middle;padding-right:10px;">
                    <img src="${LOGO_URL}" alt="HunGrab" width="36" height="36" style="display:block;border:0;" />
                  </td>
                  <td style="vertical-align:middle;">
                    <span style="font-family:'Plus Jakarta Sans','Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:26px;font-weight:800;letter-spacing:-0.02em;color:#1C1917;">
                      <span style="color:#FF6B00;">Hun</span>Grab
                    </span>
                  </td>
                </tr>
              </table>
              <div style="margin-top:8px;">
                <span style="display:inline-block;background-color:#FFF4ED;color:#FF6B00;font-size:12px;font-weight:700;padding:4px 12px;border-radius:6px;">
                  ${payload.badge || 'Crave. Pin. Feast.'}
                </span>
              </div>
            </td>
          </tr>
          <tr>
            <td align="left" style="text-align:left;">
              <h1 style="margin:0 0 12px;font-family:'Plus Jakarta Sans','Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:22px;font-weight:700;letter-spacing:-0.01em;color:#1C1917;">
                ${payload.headline}
              </h1>
              <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#374151;">
                ${payload.body}
              </p>
              ${ctaHtml}
              <div style="border-top:1px solid #E5E7EB;padding-top:16px;margin-top:4px;">
                <p style="margin:0 0 4px;font-size:12px;line-height:1.5;color:#6B7280;">
                  HunGrab &mdash; Hungry Grab Multi-Vendor Food &amp; Beverage Marketplace
                </p>
                <p style="margin:0;font-size:12px;line-height:1.5;">
                  <a href="${APP_URL}" style="color:#6B7280;text-decoration:underline;">${APP_URL}</a>
                </p>
              </div>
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
    const fromEmail = Deno.env.get('FROM_EMAIL') || 'HunGrab Auth <onboarding@resend.dev>';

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
        subject: payload.subject,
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
