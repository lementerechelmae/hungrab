// Supabase Edge Function: Branded HunGrab Email Notification Sender
// Supports BOTH:
//   1. Supabase Database Webhook on public.notifications INSERT (automatically emails Customers, Sellers, and Admins)
//   2. Direct invocations with { to / userId, subject, headline, body, ctaLabel, ctaUrl }
//
// Works with EITHER:
//   - Gmail SMTP secrets (recommended): SMTP_USER, SMTP_PASS (16-char Gmail App Password), FROM_NAME="HunGrab"
//   - OR Resend secret: RESEND_API_KEY, FROM_EMAIL="HunGrab <noreply@yourdomain.com>"

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6.9.16';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const LOGO_URL =
  'https://raw.githubusercontent.com/lementerechelmae/hungrab/main/public/hungrab-cloche.png';
const APP_URL = 'https://hungrab.vercel.app';

interface DirectEmailPayload {
  to?: string;
  userId?: string;
  subject?: string;
  headline?: string;
  body?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  badge?: string;
}

interface NotificationRecord {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: string;
  related_id?: string | null;
}

interface WebhookPayload {
  type?: 'INSERT' | 'UPDATE' | 'DELETE';
  table?: string;
  record?: NotificationRecord;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildHunGrabHtml(params: {
  subject: string;
  headline: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  categoryLabel?: string;
}): string {
  const ctaHtml =
    params.ctaUrl && params.ctaLabel
      ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px;">
          <tr>
            <td style="border-radius:10px;background-color:#FF6B00;">
              <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;padding:12px 26px;font-size:15px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                ${escapeHtml(params.ctaLabel)}
              </a>
            </td>
          </tr>
        </table>`
      : '';

  const categoryHtml = params.categoryLabel
    ? `<div style="margin-bottom:10px;">
        <span style="display:inline-block;background-color:#FFF4ED;color:#FF6B00;font-size:11px;font-weight:700;padding:3px 10px;border-radius:999px;text-transform:uppercase;letter-spacing:0.04em;">
          ${escapeHtml(params.categoryLabel)}
        </span>
      </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.subject)} — HunGrab</title>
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
                  Crave. Pin. Feast.
                </span>
              </div>
            </td>
          </tr>
          <tr>
            <td align="left" style="text-align:left;">
              ${categoryHtml}
              <h1 style="margin:0 0 12px;font-family:'Plus Jakarta Sans','Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:22px;font-weight:700;letter-spacing:-0.01em;color:#1C1917;">
                ${escapeHtml(params.headline)}
              </h1>
              <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#374151;">
                ${escapeHtml(params.body)}
              </p>
              ${ctaHtml}
              <p style="margin:0 0 28px;font-size:14px;line-height:1.6;color:#374151;">
                Click the button above to jump directly to this update inside HunGrab.
              </p>
              <div style="border-top:1px solid #E5E7EB;padding-top:16px;">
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

function ctaForNotification(
  notif: { title?: string; type?: string; related_id?: string | null },
  role?: string | null
): { ctaLabel: string; ctaUrl: string; categoryLabel: string } {
  const titleLower = (notif.title || '').toLowerCase();
  const type = notif.type || 'system';
  const relatedId = notif.related_id || '';
  const isMessage = titleLower.includes('message') && Boolean(relatedId);

  if (role === 'admin') {
    if (titleLower.includes('re-registration')) {
      return {
        ctaLabel: 'Review Seller Appeal',
        ctaUrl: `${APP_URL}/admin?tab=sellers&sellerTab=appeals`,
        categoryLabel: 'Seller Re-Registration',
      };
    }
    if (type === 'seller_status' || titleLower.includes('store')) {
      return {
        ctaLabel: 'Review Store Application',
        ctaUrl: `${APP_URL}/admin?tab=sellers&sellerTab=pending`,
        categoryLabel: 'Store Approval Needed',
      };
    }
    if (type === 'order') {
      return {
        ctaLabel: 'Inspect Orders',
        ctaUrl: `${APP_URL}/admin?tab=orders`,
        categoryLabel: 'Platform Order Alert',
      };
    }
    return {
      ctaLabel: 'Open Admin Console',
      ctaUrl: `${APP_URL}/admin`,
      categoryLabel: 'Admin Notification',
    };
  }

  if (role === 'seller') {
    if (isMessage) {
      return {
        ctaLabel: 'Reply to Customer Message',
        ctaUrl: `${APP_URL}/seller?tab=orders&chatOrderId=${encodeURIComponent(relatedId)}`,
        categoryLabel: 'New Customer Message',
      };
    }
    if (type === 'reservation') {
      return {
        ctaLabel: 'View Dine-In Reservation',
        ctaUrl: `${APP_URL}/seller?tab=reservations`,
        categoryLabel: 'Dine-In Reservation',
      };
    }
    if (type === 'order') {
      return {
        ctaLabel: 'Open Store Order',
        ctaUrl: relatedId
          ? `${APP_URL}/seller?tab=orders&orderId=${encodeURIComponent(relatedId)}`
          : `${APP_URL}/seller?tab=orders`,
        categoryLabel: 'Store Order Update',
      };
    }
    if (type === 'inventory' || titleLower.includes('stock') || titleLower.includes('product')) {
      return {
        ctaLabel: 'Manage Products',
        ctaUrl: `${APP_URL}/seller?tab=products`,
        categoryLabel: 'Product & Stock Alert',
      };
    }
    if (type === 'seller_status' || titleLower.includes('business') || titleLower.includes('store')) {
      return {
        ctaLabel: 'View Store Status',
        ctaUrl: `${APP_URL}/seller?tab=business`,
        categoryLabel: 'Store Approval Update',
      };
    }
    return {
      ctaLabel: 'Open Seller Dashboard',
      ctaUrl: `${APP_URL}/seller`,
      categoryLabel: 'Seller Notification',
    };
  }

  // Customer (default)
  if (isMessage) {
    return {
      ctaLabel: 'Reply to Seller Message',
      ctaUrl: `${APP_URL}/customer?tab=orders&chatOrderId=${encodeURIComponent(relatedId)}`,
      categoryLabel: 'New Seller Message',
    };
  }
  if (type === 'reservation') {
    return {
      ctaLabel: 'View My Reservation',
      ctaUrl: `${APP_URL}/customer?tab=reservations`,
      categoryLabel: 'Reservation Update',
    };
  }
  if (type === 'order') {
    return {
      ctaLabel: 'Track My Order',
      ctaUrl: relatedId
        ? `${APP_URL}/customer?tab=orders&orderId=${encodeURIComponent(relatedId)}`
        : `${APP_URL}/customer?tab=orders`,
      categoryLabel: 'Order Status Update',
    };
  }
  return {
    ctaLabel: 'Open My HunGrab Account',
    ctaUrl: `${APP_URL}/customer?tab=settings`,
    categoryLabel: 'Account Notification',
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const raw = (await req.json()) as DirectEmailPayload & WebhookPayload;

    let toEmail = raw.to?.trim() || '';
    let recipientRole: string | null = null;
    let subject = raw.subject?.trim() || '';
    let headline = raw.headline?.trim() || '';
    let body = raw.body?.trim() || '';
    let ctaLabel = raw.ctaLabel?.trim();
    let ctaUrl = raw.ctaUrl?.trim();
    let categoryLabel = raw.badge?.trim() || '';

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const adminClient =
      supabaseUrl && serviceKey ? createClient(supabaseUrl, serviceKey) : null;

    // Handle Supabase Database Webhook on public.notifications INSERT
    if (raw.record && raw.record.user_id) {
      headline = headline || raw.record.title;
      subject = subject || raw.record.title;
      body = body || raw.record.message;

      if (adminClient) {
        const { data: prof } = await adminClient
          .from('profiles')
          .select('email, role')
          .eq('id', raw.record.user_id)
          .maybeSingle();

        if (prof?.email) {
          toEmail = prof.email;
          recipientRole = prof.role ?? null;
        }
      }

      const defaultCta = ctaForNotification(raw.record, recipientRole);
      ctaLabel = ctaLabel || defaultCta.ctaLabel;
      ctaUrl = ctaUrl || defaultCta.ctaUrl;
      categoryLabel = categoryLabel || defaultCta.categoryLabel;
    } else if (!toEmail && raw.userId && adminClient) {
      const { data: prof } = await adminClient
        .from('profiles')
        .select('email, role')
        .eq('id', raw.userId)
        .maybeSingle();

      if (prof?.email) {
        toEmail = prof.email;
        recipientRole = prof.role ?? null;
      }
      const defaultCta = ctaForNotification({ title: headline, type: 'system' }, recipientRole);
      ctaLabel = ctaLabel || defaultCta.ctaLabel;
      ctaUrl = ctaUrl || defaultCta.ctaUrl;
      categoryLabel = categoryLabel || defaultCta.categoryLabel;
    }

    if (!toEmail || !subject || !headline || !body) {
      return new Response(
        JSON.stringify({ skipped: true, reason: 'Missing recipient email or notification text.' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const html = buildHunGrabHtml({
      subject,
      headline,
      body,
      ctaLabel,
      ctaUrl,
      categoryLabel,
    });

    // Option A: Gmail / Custom SMTP (uses your same Gmail + App Password setup!)
    const smtpUser = Deno.env.get('SMTP_USER');
    const smtpPass = Deno.env.get('SMTP_PASS');
    const smtpHost = Deno.env.get('SMTP_HOST') || 'smtp.gmail.com';
    const smtpPort = Number(Deno.env.get('SMTP_PORT') || '465');
    const fromName = Deno.env.get('FROM_NAME') || 'HunGrab';

    if (smtpUser && smtpPass) {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      const info = await transporter.sendMail({
        from: `${fromName} <${smtpUser}>`,
        to: toEmail,
        subject,
        html,
      });

      return new Response(
        JSON.stringify({ sent: true, provider: 'smtp', messageId: info.messageId }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Option B: Resend API fallback
    const resendKey = Deno.env.get('RESEND_API_KEY');
    const fromEmail = Deno.env.get('FROM_EMAIL') || 'HunGrab Auth <onboarding@resend.dev>';

    if (resendKey) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [toEmail],
          subject,
          html,
        }),
      });

      const data = await res.json();
      return new Response(JSON.stringify(data), {
        status: res.ok ? 200 : 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(
      JSON.stringify({
        skipped: true,
        reason: 'Neither SMTP_USER/SMTP_PASS nor RESEND_API_KEY secrets are configured.',
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Email send error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
