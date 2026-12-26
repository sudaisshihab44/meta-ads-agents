# Set up your Meta app (read-only)

About 15 minutes. It is free and needs no card. Checked against Meta's docs on 26 December 2026. Button names can change a little.

You need a Facebook account that can open the ad account in Ads Manager.

## 1. Create the app

1. Open https://developers.facebook.com/apps and log in. If asked, register as a developer.
2. Click **Create app** and name it `Control`. If Meta says the name is not allowed, use `Meraj Control`.
3. When asked for a use case, choose **Measure ad performance data with Marketing API**. Do not choose "Create and manage ads".
4. If asked for a business, choose yours. Business verification is not needed to read your own ads.
5. Finish. Leave the app unpublished (in development).

## 2. Create a login that can only read

1. In the left menu, open **Facebook Login for Business**, then **Configurations**, then **Create configuration**.
2. Name it `Read only`.
3. For the token type, choose **User access token**.
4. For permissions, tick only **ads_read**. Leave everything else unticked, above all `ads_management` and `business_management`.
5. Click **Create** and copy the **Configuration ID**.

Meta lists `ads_management` as part of the use case. That is normal. What counts is what you tick in this configuration. If a login ever comes back with more than reading, Control refuses it.

## 3. Allow the way back to Control

1. Open **Facebook Login for Business**, then **Settings**.
2. In **Valid OAuth Redirect URIs**, add exactly:

   http://localhost:3000/agency/meta/callback

3. Save. If Meta says localhost is already allowed during development, that is fine: carry on.

## 4. Copy the app ID and secret

1. Open **App settings**, then **Basic**.
2. Copy the **App ID**. Click **Show** to copy the **App secret**.
3. Never send the secret to anyone or paste it into a chat.

## 5. Save them on this PC

Run `scripts/meta-settings.ps1`. It asks for the App ID, App secret and Configuration ID, saves them on this PC only, and tests them with Meta.

## 6. Connect

1. Open http://localhost:3000/agency/connect and click **Connect with Facebook**.
2. Approve the login.
3. Choose the ad account for each client and click **Save**. The last 30 days load.

## Good to know

- The login lasts about 60 days. Control shows the date, and you click **Connect again**.
- Until Meta reviews the app, only people with a role on it can connect. Reading clients' ad accounts for them needs App Review and business verification.
- **Disconnect Meta** deletes the key and all loaded results from Control.
