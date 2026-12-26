# Meraj: first campaign plan

Written 26 December 2026. This is a plan only. Nothing on Meta or on meraj.app was changed.

## The short version

- **Don't publish yet.** Fix the eight "Must do" items first.
- **Then run one small test:** one campaign, one audience, three ads, ₹800 a day for 14 days. The most it can cost is about ₹11,200, plus any tax Meta adds.
- **The angle:** a quiet black ring that counts tasbih and tracks sleep, with no subscription.
- **Good timing:** Ramadan 2027 is expected to start around 8 February, depending on the moon. Aim to test in mid-January.

## 1. Must do before spending

What was found on meraj.app on 26 December 2026:

| # | Problem | Fix |
|---|---|---|
| 1 | The only size sold is 21.6 mm inside, roughly a US size 12. That is a large men's size, and the women's ring is the same. | Sell several sizes and show a size guide. Until then, advertise to men only and put the size in the ad. |
| 2 | The FAQ is about another brand, Taima cookware, including its "500,000+ people" claim. | Replace it with questions about the ring. |
| 3 | A "PRODUCT TESTING" item is on sale for $1. | Hide it. |
| 4 | The men's ring page address says "pure-titanium-signature-pan", but the ring is stainless steel. | Change the address and forward the old one. |
| 5 | Prices are in US dollars and the only payment method seen was card (Stripe). The terms say delivery outside the USA and Canada takes up to 15 days and the buyer pays import duty. | For India: show rupees, offer UPI, and state the full delivered price and time. |
| 6 | No Meta Pixel was found on the pages checked, and none is linked to the ad account. | Install it, then place one test order and check that Meta records one Purchase with the right amount. |
| 7 | The privacy policy says data is not shared for targeted advertising and does not mention Meta. A Pixel would make that untrue. | Update the policy before switching the Pixel on. Never send health readings or zikr counts to Meta. |
| 8 | No Facebook Page named Meraj is available to this login. It can only advertise as "innovatio" or "visava mapsekar". | Create a Meraj Page, or get access to the existing one, and link @merajring. |

Click-by-click steps are in [SITE_FIXES.md](site/SITE_FIXES.md), including old policy pages that clash with your current ones.

Should do:

- Get a few honest reviews. There are none yet.
- Use real photos and video of the ring. The two product pictures have "ChatGPT Image" in their file names. Buyers must see the real product.
- Only show "$99, now $72" if the ring was really sold at $99.
- State the water-resistance rating, the warranty length and which phones the app supports.

**India or the USA?** The shop is set up for American buyers: dollars, a US phone number and faster US delivery. The draft on Meta targets India. This plan is for India, as in your draft. If item 5 can't be fixed, don't run it in India.

## 2. Your limit per order

$72 is about ₹6,687 (at ₹92.87 to the dollar, 25 December 2026).

> Limit per order = price - ring cost - delivery - payment fee - tax - allowance for returns

Put your real numbers into Control and it works this out. **Example only, not your numbers:** if everything except ads costs ₹4,687, the limit is ₹2,000.

| Your limit per order | Orders needed from ₹11,200 to break even |
|---|---|
| ₹1,000 | 12 |
| ₹1,500 | 8 |
| ₹2,000 | 6 |
| ₹2,500 | 5 |

## 3. Campaign settings

| Setting | Choice |
|---|---|
| Campaign name | META_SALES_Broad_IN_2027-01 |
| Goal | Sales, counting **Purchase** on the website |
| Budget | ₹800 a day, one campaign, one ad set |
| Length | 14 days, with an **end date set** |
| Bidding | Highest volume, no cost cap |
| Country | India, only places you can deliver to |
| Age | 18 and over. Suggest 25 to 54 to Meta. |
| Gender | Men, until smaller sizes are on sale. Then everyone. |
| Interests to suggest | Smartwatches, wearable technology, fitness trackers, sleep |
| Placements | Advantage+ (Meta chooses) |
| Special ad category | None |

Why no religious targeting: let the ad do that work. People who care about tasbih will stop for it, and the rules on religion are strict.

Why only one ad set: ₹800 is too small to split.

## 4. The three ads

Send every ad to the ring's own page, not the home page. Button: **Shop now**. Remove any line that isn't true on launch day.

### Ad A: Tasbih on your finger (video, 9:16, 15 seconds)

- **Main text:** A quiet black ring with a built-in tasbih counter. Keep count without a phone in your hand. No subscription.
- **Headline:** Tasbih, on your finger
- **Description:** Black steel. 3.3 g.
- **Video:** 0-3 s: close-up of a thumb tapping the ring. 3-8 s: phone face down on a table while counting continues. 8-12 s: the count appears in the app. 12-15 s: ring, price, "No subscription".
- **Check first:** counting really works without the phone nearby.

### Ad B: Sleep and heart rate (picture, 4:5)

- **Main text:** Sleep, heart rate and activity, tracked by a 3.3 g ring. 5-7 days on a 1-hour charge. For general wellness, not medical use.
- **Headline:** A tracker without a screen
- **Description:** No monthly fee
- **Picture:** real ring on a hand, beside the real app sleep screen.

### Ad C: One price (carousel, 1:1, four cards)

- **Main text:** One ring. One price. No subscription. Tracks sleep, heart rate and activity, and counts tasbih.
- **Headline:** Pay once. No subscription.
- **Description:** See sizes and delivery
- **Cards:** 1. The ring. 2. Tasbih counter. 3. Sleep and heart rate. 4. "Pay once", with the delivered price in rupees.

### Words to avoid

| Don't write | Why |
|---|---|
| "Are you Muslim?", "For Muslims like you" | Meta bans ads that suggest they know someone's religion |
| "Sleeping badly?", "Stressed?" | Same rule, for health |
| "Medical-grade", "detects", "prevents", "monitors blood pressure" | Your own health page says it is not a medical device |
| "500,000+ customers" | That claim belongs to another brand |
| "Prayer reminders" | Your story page mentions them, but the product page doesn't. Confirm they work first. |

## 5. While it runs

| When | What to do |
|---|---|
| Day 1 | Check the ads are approved, the link opens on a phone and the Pixel counts visits. |
| Days 2-5 | Change nothing unless something is broken. Big edits restart Meta's learning. |
| Day 7 | Look at spend, visits to the ring page, carts and orders. |
| Day 14 | Decide, using the rules below. |

- **Stop at once** if checkout or tracking breaks, or the ring is out of stock.
- **Stop** if you have spent three times your limit with no orders. With a ₹2,000 limit, that is ₹6,000.
- **Many visits, no carts:** fix the page, price or sizes, not the ads.
- **Carts, no orders:** fix payment, delivery cost or trust.
- **Cost per order under your limit, with 5 or more orders:** raise the budget about 20%, then wait 3-5 days.

Compare Meta's count with real shop orders. Trust the shop.

**What to expect:** Meta's system is usually said to need about 50 orders a week to settle. ₹800 a day can't reach that at this price. This test shows whether people want the ring and which ad they prefer. A handful of orders won't prove a steady profit.

## 6. Final check before publishing

- [ ] All eight "Must do" items are finished
- [ ] Limit per order worked out in Control
- [ ] Test order placed on a phone; Meta shows exactly one Purchase
- [ ] In Meta Events Manager, "data source categories" checked. If the site is marked health and wellness, Meta may limit Purchase tracking.
- [ ] Facebook Page chosen, and @merajring linked
- [ ] Old draft "New Sales Campaign" not published by accident
- [ ] Ad set shows India, men (for now), ₹800 a day and an end date
- [ ] Every claim, price and size in the ads matches the ring page
- [ ] Account spending limit set, for example ₹12,000
- [ ] Someone is ready to answer comments and messages every day

## 7. Others advertising in India

A search of Meta's public ad library for "tasbih ring" found 11 active ads: 10 from ZiqrKart and 1 from CuvaLife, a ₹499 prayer counter. Similar rings were listed online from about ₹2,100. At about ₹6,700, Meraj must show what those don't: sleep and heart tracking in one plain ring.

## Sources

- [Meta: personal attributes rule](https://transparency.meta.com/policies/ad-standards/objectionable-content/privacy-violations-personal-attributes/)
- [Meta: health and wellness rule](https://transparency.meta.com/policies/ad-standards/restricted-goods-services/health-wellness)
- [Health and wellness tracking limits (third party)](https://www.customerlabs.com/docs/destinations/ad-platforms/meta-health-and-wellness/restrictions/)
- [Learning phase (third party)](https://hightouch.com/blog/the-learning-phase)
- [Dollar to rupee rate](https://tradingeconomics.com/india/currency)
- [iQIBLA ring on Flipkart](https://www.flipkart.com/iqibla-zikr1-22f-smart-ring/p/itmfde3e475a60ec)
- [Meraj terms of sale](https://meraj.app/term-of-sale/), [health page](https://meraj.app/health-disclaimer/), [privacy policy](https://meraj.app/privacy-policy/)
