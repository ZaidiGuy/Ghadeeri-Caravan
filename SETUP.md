# Going live: connect the free database

The site works in three modes and picks one by itself:

| Mode | When | Where data is saved |
|---|---|---|
| Demo | `js/config.js` is empty | Only in the browser you're using |
| Claude preview | Opened as the Claude preview link | The preview's own database |
| Live | `js/config.js` has your Supabase keys | Your free Supabase database |

## 1. Create the free Supabase project (about 10 minutes)

1. Go to https://supabase.com, sign up (free plan), and click **New project**.
   Pick a region close to Pakistan (for example Mumbai or Singapore) and save the database password somewhere safe.
2. Open **SQL Editor → New query**, paste everything from `supabase/schema.sql`, and click **Run**.
3. Open **Authentication → Users → Add user**, and create the admin login (your email and a strong password).
4. Back in **SQL Editor**, run this with your email:
   ```sql
   insert into public.admins (email) values ('your-email@example.com');
   ```
5. Open **Authentication → Sign In / Providers** and turn **off** "Allow new users to sign up", so nobody else can create an account.
6. Open **Project Settings → API** and copy the **Project URL** and the **anon public** key.

## 2. Put the keys in the site

Edit `js/config.js`:

```js
supabaseUrl: "https://xxxx.supabase.co",
supabaseAnonKey: "eyJ...",
```

The anon key is meant to be public. The rules in `schema.sql` make sure visitors can only:
- read groups and announcements,
- add a newsletter signup,
- send a registration request.

Only admins (emails in the `admins` table) can see pilgrims, passports, payments and subscribers.
Photos and passport copies go to a private storage bucket and open through links that expire after an hour.

## 3. Use the admin page

Go to `/admin.html` (there is also a small "Admin" link in the footer) and sign in.

- **Groups**: announce a group with dates, price, seats and a picture. It appears on the Ziarat or Hajj/Umrah page and the home page.
- **Announcements**: text that scrolls in the orange news bar (English and Urdu).
- **Pilgrims**: pick a group, add each person with passport number, family or individual, photo, passport copy (PDF or picture) and payment status (not paid / advance / partial, rest after return / paid in full). Website registrations arrive here as "Requested" for you to review.
- **Excel**: "Download Excel" saves the current list as .xlsx. "Import from Excel" reads a sheet with the same column names (use "Blank Excel template" to start), matching existing people by passport number.
- **Subscribers**: newsletter list, with Excel download and copy-all buttons for WhatsApp numbers and emails.

## Free plan limits (check https://supabase.com/pricing for current numbers)

500 MB database and 1 GB file storage, which is thousands of pilgrims and a few thousand passport scans.
A free project pauses after a week with no visits; opening the site or the dashboard wakes it.
