import { supabase } from './supabase';

interface SendBrandedEmailInput {
  to?: string | null;
  subject: string;
  headline: string;
  body: string;
  badge?: string;
  ctaLabel?: string;
  ctaUrl?: string;
}

/**
 * Fires optional branded HunGrab email notifications via Supabase Edge Function
 * (`supabase/functions/send-email-notification`) including the HunGrab logo and name.
 * Fails silently when the optional Edge Function / Resend secret is not deployed.
 */
export async function sendHunGrabEmailNotification(
  input: SendBrandedEmailInput
): Promise<void> {
  if (!input.to) return;
  try {
    await supabase.functions.invoke('send-email-notification', {
      body: {
        to: input.to,
        subject: input.subject,
        headline: input.headline,
        body: input.body,
        badge: input.badge,
        ctaLabel: input.ctaLabel,
        ctaUrl: input.ctaUrl ?? window.location.origin,
      },
    });
  } catch {
    // Non-blocking: email notification edge function is optional
  }
}
