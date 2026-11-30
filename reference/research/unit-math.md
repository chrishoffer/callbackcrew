# Callback Crew: unit math

Prices were read on 2026-11-10. `unit_math.py` computes every number below and writes `unit-math.json`. Re-run it after changing any input: `python3 unit_math.py`.

## Base stack modeled

- **HighLevel "Unlimited" agency plan, $297/mo fixed.** Gives one sub-account per shop. Covers the booking calendar, missed-call text-back workflow, review-request workflow, contact records and inbox. Its phone and SMS usage is billed at "precisely the same amount as Twilio," so Twilio rates are used below.
- **Websites on Cloudflare Pages free plan.** Unlimited sites and bandwidth, 500 builds a month, 100 custom domains per project.
- **Missed-call capture.** Each shop sets conditional call forwarding (no answer or busy) on its existing line to its own Twilio or HighLevel number. US codes are typically `*92` + number for no answer and `*90` for busy, but codes vary by carrier ([OneLocal guide](https://intercom.help/onelocal/en/articles/5026905-how-to-add-conditional-call-forwarding-from-your-business-line)). That number answers, plays a short greeting or takes voicemail, and fires the text. Cost is inbound minutes only. Some carriers charge the shop for forwarding.
- **Billing through Stripe**, with card payment as the conservative case.

## Assumptions

| Assumption | Value |
|---|---|
| Price | $450 per shop per month |
| Texts | 150 per shop per month, each 1 segment, all priced as outbound with the highest carrier fee (Verizon $0.005) |
| Phone numbers | 1 local number per shop |
| Forwarded missed calls | 30 minutes per shop per month, assuming 1 billed minute per call (my assumption) |
| Review-request emails | 150 per shop per month |
| 10DLC campaign fee | $10/mo, the top of Twilio's $1.50 to $10 range. The $1.50 case is shown as a sensitivity. |
| One-time 10DLC fees | $4 brand + $15 vetting, spread over the 6-month minimum. Each shop is its own business, so each needs its own brand and campaign. |
| Labor | 1.5 hrs per shop per month at $40/hr = $60 per shop |
| Not included | Founder time, sales and ad spend, insurance, accounting, our own software, taxes |

## Per-shop monthly tool cost: $34.15

| Item | $/mo | Source |
|---|---|---|
| SMS: 150 × ($0.0083 Twilio + $0.005 carrier fee) | 2.00 | [Twilio SMS US](https://www.twilio.com/en-us/sms/pricing/us) |
| Local number | 1.15 | [Twilio SMS US](https://www.twilio.com/en-us/sms/pricing/us) |
| Inbound voice: 30 min × $0.0085 | 0.26 | [Twilio Voice US](https://www.twilio.com/en-us/voice/pricing/us) |
| 10DLC monthly campaign fee | 10.00 | [Twilio A2P 10DLC](https://www.twilio.com/en-us/phone-numbers/a2p-10dlc) |
| 10DLC one-time $19, spread over 6 months | 3.17 | [Twilio A2P 10DLC](https://www.twilio.com/en-us/phone-numbers/a2p-10dlc) |
| Review emails: 150 × $0.675 per 1,000 | 0.10 | [HighLevel pricing guide](https://help.gohighlevel.com/support/solutions/articles/155000001156-highlevel-pricing-guide) |
| Domain (.com $11.81/yr) | 0.98 | [Porkbun .com](https://porkbun.com/tld/com) |
| Hosting (Cloudflare Pages free) | 0.00 | [Cloudflare Pages](https://pages.cloudflare.com/) |
| Booking, text-back and review workflows (in HighLevel) | 0.00 | [HighLevel pricing](https://www.gohighlevel.com/pricing) |
| Stripe card: 2.9% + $0.30 on $450 | 13.35 | [Stripe pricing](https://stripe.com/pricing) |
| Stripe Billing: 0.7% of subscription volume | 3.15 | [Stripe pricing](https://stripe.com/pricing) |

**Fixed costs:** HighLevel Unlimited at $297/mo ([source](https://www.gohighlevel.com/pricing)).

About half the per-shop tool cost is Stripe. Telecom is small; the 10DLC campaign fee is the biggest telecom line.

## Results by number of shops

| Shops | Revenue/mo | Tools/mo | Labor/mo | Profit/mo (no labor) | Profit/mo (with labor) | Margin (no labor) | Margin (with labor) | Profit/yr (no labor) | Profit/yr (with labor) |
|---|---|---|---|---|---|---|---|---|---|
| 10 | $4,500 | $638.52 | $600 | $3,861.48 | $3,261.48 | 85.8% | 72.5% | $46,338 | $39,138 |
| 50 | $22,500 | $2,004.61 | $3,000 | $20,495.39 | $17,495.39 | 91.1% | 77.8% | $245,945 | $209,945 |
| 185 | $83,250 | $6,615.16 | $11,100 | $76,634.84 | $65,534.84 | 92.1% | 78.7% | $919,618 | $786,418 |

At 185 shops, revenue is $999,000 a year. Labor (≈$133k/yr) is the cost that matters; at 185 shops it is about 278 hours a month, which is more than one full-time person.

## Sensitivities (margin with labor, profit per year with labor)

| Scenario | 10 shops | 50 shops | 185 shops |
|---|---|---|---|
| Base (card) | 72.5% / $39,138 | 77.8% / $209,945 | 78.7% / $786,418 |
| Everyone pays by ACH (0.8% capped at $5 = $3.60 vs $13.35 for card) | 74.6% / $40,308 | 79.9% / $215,795 | 80.9% / $808,063 |
| 10DLC campaign fee $1.50 instead of $10 | 74.4% / $40,158 | 79.6% / $215,045 | 80.6% / $805,288 |
| Sites on Duda White Label instead of Cloudflare (+$199/mo fixed, +$14/site) | 64.9% / $35,070 | 73.8% / $199,157 | 75.4% / $752,950 |

Duda figures: the White Label plan is $199/mo billed monthly ($149 annual) and includes 4 projects. Extra Core projects are "from $14/mo" and include Bookings with 1 seat ([Duda pricing](https://www.duda.co/pricing), [Duda business plans](https://www.duda.co/pricing/business-plans)). The model doesn't credit the 4 included projects, so this case is slightly high.

## Other tools checked but not in the base model

- **Telnyx, a Twilio alternative.** SMS is $0.004 per part plus carrier fee, a local number is $1.00/mo, and voice is $0.002/min plus SIP fee ([messaging](https://telnyx.com/pricing/messaging), [voice](https://telnyx.com/pricing/call-control)). 10DLC fees are passed through at cost: $4.50 brand, $15 vetting, then $1.50/mo for low-volume mixed or $10/mo for standard or customer care ([Telnyx 10DLC fees](https://support.telnyx.com/en/articles/5634625-10dlc-fees-and-charges)). On 150 texts it saves only about $1 per shop per month, which isn't worth leaving HighLevel's built-in phone service.
- **Booking tools, if not built in.** Cal.com is free for 1 user; Teams is $12/user/mo billed yearly ([cal.com/pricing](https://cal.com/pricing)). Calendly is free for 1 event type; Standard is $10/seat/mo ([calendly.com/pricing](https://calendly.com/pricing)).
- **Other hosting.** Netlify Free gives 300 credits/mo; Pro is $20 to $25/mo ([netlify.com/pricing](https://www.netlify.com/pricing/)). Cloudflare Pages Pro is $20/mo billed annually or $25 monthly.
- **HighLevel add-ons you might want.** Online listings management is $30/mo per sub-account. AI Employee, which includes Reviews AI, is $97/mo per location on the Unlimited plan ([pricing](https://www.gohighlevel.com/pricing)). Either would add $30 to $97 per shop; neither is in the base case.

## Churn and the 6-month minimum

- **Margin per shop.** With labor, each shop contributes about $355.85 a month ($450 − $34.15 tools − $60 labor).
- **Onboarding cost.** Assume 8 hours to onboard a shop, valued at $320. This is my assumption, not a sourced number. It covers the site build, GBP access, call forwarding, 10DLC filing and review-link setup.
- **Payback.** With $0 setup, onboarding pays back in about 0.9 months, so the 6-month minimum comfortably covers it. A shop that leaves at month 6 still nets about $1,815.
- **Replacement needed.** To hold 185 shops at an illustrative 2% monthly churn, you'd need about 3.7 new shops a month just to stay level. Acquisition cost isn't modeled.
- **Shared phone setup.** Because every shop runs on one HighLevel account, keep each shop's 10DLC brand under the shop's own EIN. That avoids one shop's messaging problems affecting the others.
