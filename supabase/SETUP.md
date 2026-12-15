# Biology-Proj Supabase account setup

This project uses Supabase Auth for email/password accounts and Postgres for public usernames.

## 1. Add your project settings

In the Supabase dashboard, open your project and find the project URL and API keys.

Edit `code/main/supabase-config.js`:
- `url`: your Supabase project URL.
- `anonKey`: the publishable key (or legacy anon key) for the project.

The browser needs only the publishable/anon key. **Never put a secret key or service_role key in GitHub or browser JavaScript.**

## 2. Create the profiles table

Open the Supabase SQL Editor and run the contents of `supabase/schema.sql`.

The script creates:
- A profiles table containing only a user ID and public username.
- A unique username constraint.
- Row Level Security policies.
- A database trigger that creates each profile from the username supplied at signup.

The account's email and password remain in Supabase Auth, not in the public profiles table.

## 3. Configure email sign-in

In Authentication settings:
- Enable email/password sign-in.
- Configure the site URL and allowed redirect URL for the Biology-Proj GitHub Pages site.
- Review your email confirmation settings and make sure the confirmation link returns to the Biology-Proj page.

The current page sends the user back to the main simulator page after signup or password recovery. The password recovery form appears when Supabase sends the PASSWORD_RECOVERY event.

## 4. Test carefully

Use a test email account and a unique username. Usernames must be 3–20 lowercase letters, numbers, or underscores. Passwords must be at least 8 characters in the Biology-Proj form.

Do not share passwords, access tokens, or secret keys in chat, screenshots, GitHub issues, or source code. Public usernames are visible to other users; email addresses are not.

## Notes

Online account sign-in is separate from online world hosting. Creating and joining worlds, invitation codes, visitor permissions, and live multiplayer synchronization still need to be implemented and protected with database policies.
