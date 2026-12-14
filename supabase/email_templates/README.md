# HunGrab Branded Gmail Templates

All Supabase Auth emails (Confirm Signup, Reset Password, Magic Link) and transactional email notifications match HunGrab's clean editorial Gmail layout with the orange cloche logo, **HunGrab** wordmark, `Crave. Pin. Feast.` pill, and marketplace footer.

## 1. Set Sender Name & Branded Auth Emails in Supabase Dashboard
1. Open your Supabase project -> **Project Settings** -> **Authentication** -> **SMTP Settings** (recommended for custom sender `HunGrab Auth <noreply@...>`):
   - Set **Sender Name** to `HunGrab Auth`.
2. Open **Authentication** -> **Emails** (Email Templates) and paste each HTML file with its matching Subject:
   - **Confirm signup** -> Subject: `Confirm your email` | Source: `confirm_signup.html`
   - **Reset password** -> Subject: `Reset your password` | Source: `reset_password.html`
   - **Magic Link** -> Subject: `Sign in to HunGrab` | Source: `magic_link.html`
3. Open **Authentication** -> **URL Configuration** and set **Site URL** to `https://hungrab.vercel.app`.

## 2. Optional Transactional Gmail Notifications (Order & Account Updates)
Deploy `supabase/functions/send-email-notification` with `RESEND_API_KEY` and `FROM_EMAIL="HunGrab Auth <noreply@your-verified-domain.com>"` to send matching branded HunGrab Gmail alerts when orders are placed/updated or seller re-registration requests are reviewed.
