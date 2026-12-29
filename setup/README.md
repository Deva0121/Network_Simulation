# Connect accounts and approval

LabWire uses Supabase, a hosted service, to keep accounts and approvals. The free plan is enough to start. Menu names below may move as Supabase changes its site.

## 1. Create the project

1. Sign up at https://supabase.com and create a project. Save the database password in a password manager.
2. Open **SQL Editor**, paste all of `1-database.sql` and run it.

## 2. Set the sign-in rules

Under **Authentication**:

1. In the **Email** provider settings, turn **Confirm email** off. Supabase's built-in email only reaches members of your own Supabase team, so other people would never get the message. Your approval does the checking instead. Look at each address before you approve it, because nobody has proved that they own it.
2. In the same place, set the minimum password length to 10.
3. In **URL Configuration**, set **Site URL** to the web address where you host LabWire, and add the same address to the redirect list.

## 3. Connect LabWire

1. Copy `.env.example` to `.env`, in the same folder as `package.json`.
2. Fill in the project URL and the **publishable** key. Both are in the project settings, under API keys. The publishable key is meant to be public. Never use a secret key: the build stops if you do.
3. On Windows, double-click `Start-LabWire.cmd`. It installs, builds and opens LabWire. Elsewhere, run `npm install` once, then `npm run build` and `npm run dev`. The output must say **Accounts: connected**. After any change to `.env`, do this step again.
   - If PowerShell says that running scripts is disabled, type `npm.cmd` instead of `npm`.
4. Upload the new `LabWire.html` to your web host as `index.html`.

## 4. Make yourself the administrator

1. Open LabWire, choose **Register** and use your own email address. You will see "Waiting for approval".
2. In the Supabase **SQL Editor**, put your address into `2-make-me-admin.sql` and run it. It must return one row.
3. Back in LabWire, press **Check again**. **Approvals** now appears at the top.

Do this before you share the address with anyone.

## Day to day

- New requests appear under **Approvals**, with a count at the top of every page. LabWire does not email you about them.
- **End access** takes effect the next time that person's page checks in, within 10 minutes.
- To delete someone's data, delete the user under **Authentication** in Supabase. Their LabWire record goes too.
- Free projects are paused after about a week with little activity. While paused, nobody can sign in. Resume the project from the Supabase dashboard.

## Password reset for everyone

Reset links are sent by email, so they reach only your Supabase team until you add your own email sender (SMTP) under **Authentication**. Once that works, you can also turn **Confirm email** back on.

## What the sign-in does and does not protect

It protects your hosted copy, the account list and the right to approve. The database enforces those rules, not the page. It does not keep the lessons secret, because the whole app is one file and its code is public.
