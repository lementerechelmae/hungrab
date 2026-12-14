# HunGrab Branded Gmail Templates

All Supabase Auth emails (Confirm Signup, Reset Password, Magic Link) and transactional email notifications display the **HunGrab** PNG logo and web app name.

## 1. Set Sender Name & Branded Auth Emails in Supabase Dashboard
1. Open your Supabase project -> **Authentication** -> **Emails** (or **Email Templates**).
2. Set **Sender Name** to `HunGrab`.
3. Paste the contents of each template into Supabase:
   - **Confirm signup** -> `confirm_signup.html`
   - **Reset password** -> `reset_password.html`
   - **Magic Link** -> `magic_link.html`

## 2. Optional Transactional Gmail Notifications (Order & Account Updates)
Deploy `supabase/functions/send-email-notification` with `RESEND_API_KEY` (or custom SMTP relay) to send branded HunGrab Gmail alerts when orders are placed/updated or seller re-registration requests are reviewed.
