# Put Control online

Takes about 30 minutes. Everything here starts on free plans. Do the parts in order.
Never paste a password, a key or the `.env.render` file into a chat.

**Before you start:** you need your Supabase account and GitHub Desktop, which is already on this PC.

## Part 1. Copy your data to Supabase (10 minutes)

1. Open [Supabase](https://supabase.com/dashboard) and choose the project Control signs in with.
2. Open **Database**, then **Settings**. Under **SSL Configuration**, click **Download Certificate**. Leave the file in Downloads.
3. If you don't know your database password, reset it on the same page and keep it in a password manager.
4. Click **Connect** at the top and choose **Session pooler**. Copy the whole address, which starts with `postgresql://`.
5. Run this on your PC and answer its two questions: the address and the password:

```powershell
powershell -ExecutionPolicy Bypass -File "C:\Users\DELL\AppData\Local\Claude-Data\claude_pzs8sxrjxfjjc\scratch-workspaces\26b1e1c4-d176-4b38-85b9-c781e8ad4ad3\c33d93f2-13ce-4f4e-93d9-d9fd9f36f11f\scratch-2026-12-25-0be26b\control\app\scripts\online-database.ps1"
```

It ends with "Done. Every table matches this PC." If it says "Stopped", read the reason, fix it and run it again.
It only reads the data on this PC. It also makes `.env.render`, a private file you need in Part 3.

## Part 2. Put the code on GitHub (done on 1 January 2027)

The code is at [meta-ads-agents](https://github.com/sudaisshihab44/meta-ads-agents). That folder is public, so anyone can read it. To hide it, open its **Settings** on GitHub, scroll to **Danger Zone** and choose **Change visibility**.

Your passwords and keys stay on this PC. The project is set to leave those files out.

## Part 3. Start it on Render (10 minutes)

After this part, anyone with the address can open the sign-in page. Only people with an account can go further.

1. Create a free account at [Render](https://dashboard.render.com/register) and connect it to GitHub. Allow only **meta-ads-agents**.
2. Click **New**, then **Blueprint**, and choose **meta-ads-agents**.
3. Render asks for four values. `ANTHROPIC_API_KEY` is your pay-per-use Claude key, and you can leave it empty for now. For the other three, open `.env.render` in Notepad and copy the part after each `=`:

```powershell
notepad "C:\Users\DELL\AppData\Local\Claude-Data\claude_pzs8sxrjxfjjc\scratch-workspaces\26b1e1c4-d176-4b38-85b9-c781e8ad4ad3\c33d93f2-13ce-4f4e-93d9-d9fd9f36f11f\scratch-2026-12-25-0be26b\control\app\.env.render"
```

4. Start the deploy and wait until it says **Live**. The first time takes several minutes.
5. Copy the address Render shows. It ends in `.onrender.com`.

## Part 4. Finish in Supabase (5 minutes)

1. Open **Authentication**, then **URL Configuration**. Put your Render address in **Site URL**.
2. Under **Redirect URLs**, add your Render address followed by `/auth/callback`. Keep the localhost one.
3. In the **Authentication** sign-in settings, keep **Allow new users to sign up** on, so people you invite can create their login. A login without an invitation sees nothing in Control.
4. Open **Integrations**, then **Data API**, and turn **Enable Data API** off. Control doesn't use it.

## Check it works

1. Open your Render address and sign in with your usual email and password.
2. Open **My business**. You should see the same name and numbers as on this PC.
3. Open **Team**, type a colleague's email and click **Make a link**. Send them the link yourself.
   - If Supabase has **Confirm email** switched on, they also need to open an email from Supabase. Its built-in email service only reaches people in your Supabase project, so either set up your own email sender there or switch **Confirm email** off. Without an invitation link, a new login sees nothing in Control.
4. Open the address on your phone too.

## Good to know

- **Two copies:** after the move, the online copy and this PC are separate. Use only the online one for real work.
- **Slow first page:** on the free plan, Control sleeps after 15 minutes and takes about a minute to wake. For the $7 plan, change `plan: free` to `plan: 0.5c-512mb` in `render.yaml` and publish again.
- **Pausing:** free Supabase projects pause after a week with little use. Restore the project from its Supabase page.
- **Backups:** free Supabase has no automatic backups.
- **Updates:** publishing new code in GitHub Desktop changes nothing online until you press **Manual Deploy** in Render.
- **Your own Meta app:** when you set it up, add the values from `.env.local` in Render under **Environment**, and add the Render address in the Meta app.
