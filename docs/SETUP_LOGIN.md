# Turning on Google login and saved history

The code is already deployed. It stays hidden until these steps are done.
Do them in order. It takes about 15 minutes.

## 1. Create the database in Vercel (Supabase)

1. Open https://vercel.com → project **careerlens** → **Storage** tab.
2. **Create Database** → choose **Supabase** → accept → pick the free plan and a region (Mumbai/Singapore is closest to India).
3. When asked which projects to connect, select **careerlens** and tick all environments (Production, Preview, Development).

Vercel now adds `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to the project automatically. The app reads them by itself.

## 2. Create the tables and the PDF storage

1. From the Vercel Storage tab, click **Open in Supabase**.
2. In Supabase: **SQL Editor** → **New query**.
3. Paste everything from [`supabase/schema.sql`](../supabase/schema.sql) and click **Run**. It should say "Success".

This creates the `analyses` and `chat_messages` tables, the private `resumes` bucket, and the security rules.

## 3. Create the Google login keys

1. Open https://console.cloud.google.com → create a project (for example "CareerLens").
2. **APIs & Services → OAuth consent screen** (also called "Google Auth Platform"): user type **External**, app name **CareerLens**, add your email, save.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**
   - Application type: **Web application**
   - Authorized redirect URI: `https://<your-project-ref>.supabase.co/auth/v1/callback`
     (copy the exact URL from Supabase → Authentication → Sign In / Providers → Google, which shows it as "Callback URL")
4. Copy the **Client ID** and **Client secret**.

## 4. Switch on Google in Supabase

1. Supabase → **Authentication → Sign In / Providers → Google** → enable.
2. Paste the Client ID and Client secret → **Save**.
3. Supabase → **Authentication → URL Configuration**
   - Site URL: `https://careerlens-seven.vercel.app`
   - Redirect URLs: add `https://careerlens-seven.vercel.app` and `http://localhost:5173`

## 5. Redeploy

New environment variables only apply to a new build. Redeploy the **careerlens** project (or ask Claude to do it). Then a **Sign in with Google** button appears at the top right.

## What gets saved

| Data | Where |
|---|---|
| Each analysis (skills, matched roles, gaps) | `analyses` table (PostgreSQL) |
| Uploaded resume PDFs | private `resumes` storage bucket, in a folder per user |
| AI advisor questions and answers | `chat_messages` table |
| User accounts | Supabase Auth (`auth.users`) |

Row Level Security means each user can only read, add or delete their own data, even though the browser talks to the database directly.
