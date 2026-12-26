# Meraj website fixes, click by click

Checked 26 December 2026. Nothing on the site was changed. Button names can differ slightly in your WordPress.

Before you start, make a backup in Hostinger: **Websites > Manage > Files > Backups**.

## 1. Hide the test product (1 minute)

1. **Products > All Products > PRODUCT TESTING > Edit**.
2. Next to **Status**, click **Edit**, choose **Draft**, then **Update**.

## 2. Fix the men's ring address (2 minutes)

1. **Products > Meraj Smart Ring Black For Men > Edit**.
2. Under the name, click **Edit** beside **Permalink**.
3. Type `meraj-smart-ring-black-for-men`, click **OK**, then **Update**.
4. Open the old address in a new tab. WordPress normally forwards it. If you see "Page not found", tell me.

## 3. Paste the new ring description (5 minutes)

Do this after the Size Guide page exists, because the text links to it.

1. Open each ring product and find the big **Product description** box.
2. Click its **Text** (or **Code**) tab, delete the old text and paste `ring-description.html`.
3. Click **Update**. Repeat for the other ring.

The old "Water Resistant" line is left out on purpose until you know the rating.

## 4. Delete the hidden cookware sections (10 minutes)

The home page still contains Taima cookware text. Visitors can't see it, but search engines and ad checks may read it.

1. **Pages > Home > Edit with Elementor**.
2. Open **Structure** (also called Navigator). Hidden sections look faded.
3. Delete the ones that mention Taima, titanium, Teflon or water bottles.
4. Also change these, if you find them: "Save $200" and "4th of July Sale Deals!".
5. Click **Update** and check the page on a phone and a computer.

## 5. Take down the old policy pages (3 minutes)

Buyers can still open these, and they clash with the policies in your footer.

| Page | Problem |
|---|---|
| Terms of Service | Unfinished: 16 blanks such as "[Insert Date]" |
| Data Privacy Policy | A second privacy policy with a different street address |
| Shipping Policy | Empty |
| Returns Policy | Says 14 days from **purchase**, and the buyer pays return postage. Your Terms of Sale say 14 days from **delivery** and don't mention postage. |

**Decided 26 December 2026: 14 days from delivery.**

1. Open **Pages > Term of Sale**. Under "Returns and refunds", replace the first paragraph (it starts "If you change your mind") with:

> If you change your mind, you can return your order for a refund. Contact our support team through our Contact page within 14 days of the day your order is delivered, and include your order number. The 14 days start on the delivery date, not the purchase date. Please wait for our return instructions before sending anything back. You pay the return postage if you change your mind. We pay it if the product is faulty, damaged or not what you ordered.

   Postage, also decided 26 December 2026: the buyer pays if they change their mind. Meraj pays if the ring is faulty, damaged or wrong.
   Then change the "Last updated" date.
2. For each page above: **Pages > Quick Edit > Status: Draft > Update**.

The new FAQ says 14 days from delivery and who pays postage. The size guide says 14 days from delivery.

## 6. Fix the contact form (5 minutes)

The State list has only New York (spelled "Newyork"), Florida and Alabama. Change it to a plain text box, or remove it, so anyone can write to you.

## 7. Update the privacy policy, then add the Pixel

Do it in this order. **This wording is a draft: ask a lawyer or privacy adviser to check it**, because the ring handles health and religious information.

**In "When we share information", replace the first sentence with:**

> We do not sell your personal information or health data. We never use or share health readings or Zikr and Tasbih counts for advertising. If you accept marketing cookies on meraj.app, we share limited website data with Meta to measure and show our ads, as explained under Cookies.

**Add this to the list in the same section:**

> with Meta (Facebook and Instagram), if you accept marketing cookies: pages and products viewed on meraj.app, items added to the cart, purchases and their value, IP address, browser details and cookie identifiers, and contact details from an order in scrambled (hashed) form;

**Replace the first sentence under "Cookies" with:**

> meraj.app uses essential cookies to run the shop and checkout. With your consent, it also uses analytics cookies to understand how the site is used, and marketing cookies, including the Meta Pixel, to measure and show our ads. The Meta Pixel is used only on our website, not in the MERAJ app.

Change the "Last updated" date too.

**Then:**

1. Your policy mentions a cookie banner, but I found no common banner tool on the home page. Add one that keeps the Pixel off until the visitor accepts.
2. Install the official **Facebook for WooCommerce** plugin and connect your Meraj Page, ad account and Pixel.
3. Place one test order. Check Meta Events Manager shows one Purchase with the right amount.

Also ask the adviser about age: the Terms of Use say 18, or younger with a parent's consent, but the Privacy Policy says 16.
