# HunGrab Branded Gmail Templates & Customer/Seller Notification Emails

All Supabase Auth emails AND Customer/Seller marketplace email notifications use HunGrab's clean editorial design with the orange cloche logo, **HunGrab** wordmark, `Crave. Pin. Feast.` pill, and marketplace footer.

---

## 1. Auth Emails (Reset Password, Confirm Signup, Magic Link)
These are sent automatically to **every Customer and Seller**:
1. Connect Custom SMTP (Gmail + 16-char App Password, or Brevo SMTP) in **Authentication -> SMTP Settings** with **Sender name** = `HunGrab Auth`.
2. Open **Authentication -> Emails** -> click each template -> switch Body from **Preview** to **Source** -> paste the matching file and **Save changes**:
   - **Reset password** -> Subject: `Reset your password` | File: `reset_password.html`
   - **Confirm signup** -> Subject: `Confirm your email` | File: `confirm_signup.html`
   - **Magic Link** -> Subject: `Sign in to HunGrab` | File: `magic_link.html`
3. Set **Site URL** to `https://hungrab.vercel.app` in **Authentication -> URL Configuration**.

---

## 2. Automatic Email Notifications for Every Order, Reservation, Store Approval & Message
Whenever HunGrab creates a notification in `public.notifications` (for a Seller or Customer):
1. Run `supabase/APPLY_ALL_FIXES.sql` in **SQL Editor**.
2. Deploy Edge Function `supabase/functions/send-email-notification` and set secrets (`SMTP_USER`, `SMTP_PASS` with the same App Password, `FROM_NAME="HunGrab"`).
3. In Supabase Dashboard -> **Database -> Webhooks -> Create a new hook**:
   - **Table:** `notifications` | **Events:** `Insert`
   - **Type:** `Supabase Edge Functions` -> `send-email-notification`
