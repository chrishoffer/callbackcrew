"""Callback Crew unit math.

Run:  python3 unit_math.py
Prints a summary and writes unit-math.json next to this script.
Every price below was read on 2026-11-10 from the source URL beside it.
Lines marked ASSUMPTION are modelling choices, not quoted prices.
"""
import json
import os

READ_ON = "2026-11-10"
PRICE = 450.00                 # $/shop/month (our offer)
TIERS = [10, 50, 185]

# ---------- assumptions ----------
TEXTS_PER_SHOP = 150           # ASSUMPTION (brief): SMS per shop per month, all treated as 1-segment outbound
MISSED_CALL_MIN = 30           # ASSUMPTION: ~30 forwarded missed calls/month x 1 billed minute each
EMAILS_PER_SHOP = 150          # ASSUMPTION: one review-request email per job, ~150/month
LABOR_HRS = 1.5                # ASSUMPTION (brief): site updates, GBP posts, support
LABOR_RATE = 40.00             # ASSUMPTION (brief): part-time help $/hr
ONE_TIME_AMORTIZE_MONTHS = 6   # amortize one-time 10DLC fees over the 6-month minimum
ONBOARD_HRS = 8                # ASSUMPTION: build site, GBP access, forwarding, 10DLC filing (not sourced)

# ---------- quoted prices ----------
TW_SMS = 0.0083                # Twilio US SMS per segment (outbound)
TW_CARRIER = 0.005             # highest US carrier fee per outbound SMS (Verizon) - conservative
TW_NUMBER = 1.15               # Twilio local number / month
TW_IN_MIN = 0.0085             # Twilio inbound local voice / minute
A2P_BRAND = 4.00               # low-volume standard brand registration, one-time
A2P_VET = 15.00                # campaign vetting, one-time per campaign
A2P_CAMPAIGN_MO = 10.00        # monthly campaign fee, top of Twilio's $1.50-$10 range (conservative)
DOMAIN_YR = 11.81              # Porkbun .com per year
GHL_EMAIL_PER_1000 = 0.675     # HighLevel LC Email
STRIPE_CARD_PCT, STRIPE_CARD_FIXED = 0.029, 0.30
STRIPE_ACH_PCT, STRIPE_ACH_CAP = 0.008, 5.00
STRIPE_BILLING_PCT = 0.007     # Stripe Billing pay-as-you-go for subscriptions
GHL_UNLIMITED = 297.00         # HighLevel agency "Unlimited" plan, unlimited sub-accounts

U = {
    "twilio_sms": "https://www.twilio.com/en-us/sms/pricing/us",
    "twilio_voice": "https://www.twilio.com/en-us/voice/pricing/us",
    "twilio_10dlc": "https://www.twilio.com/en-us/phone-numbers/a2p-10dlc",
    "porkbun": "https://porkbun.com/tld/com",
    "ghl_pricing": "https://www.gohighlevel.com/pricing",
    "ghl_guide": "https://help.gohighlevel.com/support/solutions/articles/155000001156-highlevel-pricing-guide",
    "stripe": "https://stripe.com/pricing",
    "cf_pages": "https://pages.cloudflare.com/",
    "duda": "https://www.duda.co/pricing",
    "duda_biz": "https://www.duda.co/pricing/business-plans",
}

ach_fee = min(PRICE * STRIPE_ACH_PCT, STRIPE_ACH_CAP)
card_fee = PRICE * STRIPE_CARD_PCT + STRIPE_CARD_FIXED

per_shop = [
    {"item": f"SMS: {TEXTS_PER_SHOP} segments x (${TW_SMS} Twilio + ${TW_CARRIER} carrier fee)",
     "monthly": TEXTS_PER_SHOP * (TW_SMS + TW_CARRIER), "source_url": U["twilio_sms"]},
    {"item": "Local phone number (Twilio / HighLevel LC Phone, same price)",
     "monthly": TW_NUMBER, "source_url": U["twilio_sms"]},
    {"item": f"Inbound voice for forwarded missed calls: {MISSED_CALL_MIN} min x ${TW_IN_MIN}",
     "monthly": MISSED_CALL_MIN * TW_IN_MIN, "source_url": U["twilio_voice"]},
    {"item": "A2P 10DLC monthly campaign fee (top of $1.50-$10 range)",
     "monthly": A2P_CAMPAIGN_MO, "source_url": U["twilio_10dlc"]},
    {"item": f"A2P 10DLC one-time brand ${A2P_BRAND:.0f} + vetting ${A2P_VET:.0f}, spread over {ONE_TIME_AMORTIZE_MONTHS} mo",
     "monthly": (A2P_BRAND + A2P_VET) / ONE_TIME_AMORTIZE_MONTHS, "source_url": U["twilio_10dlc"]},
    {"item": f"Review-request email: {EMAILS_PER_SHOP} x $0.675/1,000 (HighLevel LC Email)",
     "monthly": EMAILS_PER_SHOP * GHL_EMAIL_PER_1000 / 1000, "source_url": U["ghl_guide"]},
    {"item": "Domain (.com, Porkbun $11.81/yr)",
     "monthly": DOMAIN_YR / 12, "source_url": U["porkbun"]},
    {"item": "Website hosting: Cloudflare Pages free plan (unlimited sites/bandwidth)",
     "monthly": 0.0, "source_url": U["cf_pages"]},
    {"item": "Booking + review automation + missed-call text-back workflows: included in HighLevel sub-account",
     "monthly": 0.0, "source_url": U["ghl_pricing"]},
    {"item": "Stripe card 2.9% + $0.30 on $450",
     "monthly": card_fee, "source_url": U["stripe"]},
    {"item": "Stripe Billing 0.7% of subscription volume",
     "monthly": PRICE * STRIPE_BILLING_PCT, "source_url": U["stripe"]},
]
for r in per_shop:
    r["monthly"] = round(r["monthly"], 4)

fixed = [
    {"item": "HighLevel Unlimited agency plan (unlimited sub-accounts, rebilling)",
     "monthly": GHL_UNLIMITED, "source_url": U["ghl_pricing"]},
]

per_shop_tool = sum(r["monthly"] for r in per_shop)
fixed_total = sum(r["monthly"] for r in fixed)
labor_per_shop = LABOR_HRS * LABOR_RATE


def tier(n, per_shop_cost, fixed_cost):
    rev = n * PRICE
    tool = n * per_shop_cost + fixed_cost
    labor = n * labor_per_shop
    p0 = rev - tool
    p1 = rev - tool - labor
    return {
        "shops": n,
        "revenue_mo": round(rev, 2),
        "tool_cost_mo": round(tool, 2),
        "labor_mo": round(labor, 2),
        "profit_mo_no_labor": round(p0, 2),
        "profit_mo_with_labor": round(p1, 2),
        "profit_yr_no_labor": round(p0 * 12, 2),
        "profit_yr_with_labor": round(p1 * 12, 2),
        "margin_no_labor": round(p0 / rev * 100, 1),
        "margin_with_labor": round(p1 / rev * 100, 1),
    }


tiers = [tier(n, per_shop_tool, fixed_total) for n in TIERS]

# Sensitivities
ach_delta = ach_fee - card_fee                       # switch everyone to ACH
low_campaign_delta = 1.50 - A2P_CAMPAIGN_MO          # low-volume mixed campaign at $1.50
duda_extra_site = 14.00                              # Duda extra Core project "from $14/mo"
duda_white_label = 199.00                            # Duda White Label plan, monthly billing
sens = {
    "ach_instead_of_card": {
        "per_shop_delta_mo": round(ach_delta, 2),
        "note": f"ACH 0.8% capped $5 = ${ach_fee:.2f} vs card ${card_fee:.2f}",
        "tiers": [tier(n, per_shop_tool + ach_delta, fixed_total) for n in TIERS],
        "source_url": U["stripe"]},
    "campaign_fee_1_50": {
        "per_shop_delta_mo": round(low_campaign_delta, 2),
        "note": "10DLC monthly campaign fee at the $1.50 low end instead of $10",
        "tiers": [tier(n, per_shop_tool + low_campaign_delta, fixed_total) for n in TIERS],
        "source_url": U["twilio_10dlc"]},
    "duda_websites_instead_of_cloudflare": {
        "per_shop_delta_mo": duda_extra_site,
        "fixed_delta_mo": duda_white_label,
        "note": "Duda White Label $199/mo (4 projects incl.) + extra Core projects 'from $14/mo' (ignores the 4 included)",
        "tiers": [tier(n, per_shop_tool + duda_extra_site, fixed_total + duda_white_label) for n in TIERS],
        "source_url": U["duda"]},
}

onboarding = {
    "hours": ONBOARD_HRS,
    "cost": ONBOARD_HRS * LABOR_RATE,
    "note": "ASSUMPTION, not sourced. $0 setup fee means this is recovered from monthly margin.",
}
contrib_with_labor = PRICE - per_shop_tool - labor_per_shop
payback_months = onboarding["cost"] / contrib_with_labor
min_term_contrib = 6 * contrib_with_labor - onboarding["cost"] - (A2P_BRAND + A2P_VET) * 0  # 10DLC already amortized

out = {
    "read_on": READ_ON,
    "assumptions": {
        "price_per_shop_mo": PRICE,
        "texts_per_shop_mo": TEXTS_PER_SHOP,
        "sms_segments_per_text": 1,
        "carrier_fee_used": "Verizon $0.005 outbound (highest listed), applied to all texts",
        "local_numbers_per_shop": 1,
        "missed_call_minutes_per_shop_mo": MISSED_CALL_MIN,
        "missed_call_method": "Shop's carrier line set to conditional (no-answer/busy) forwarding to the shop's Twilio/LC Phone number; that number answers, plays a short greeting/voicemail and fires the text-back. Billed as inbound voice minutes.",
        "review_request_emails_per_shop_mo": EMAILS_PER_SHOP,
        "hosting": "Cloudflare Pages free plan; booking via HighLevel calendars (Cal.com free plan is a fallback)",
        "payments": "Card via Stripe + Stripe Billing (conservative); ACH shown as sensitivity",
        "labor_hours_per_shop_mo": LABOR_HRS,
        "labor_rate": LABOR_RATE,
        "one_time_10dlc_amortized_months": ONE_TIME_AMORTIZE_MONTHS,
        "excluded": "Founder's own time, sales/marketing spend, insurance, accounting, software for our own business, taxes, churn beyond the minimum term",
    },
    "per_shop_costs": per_shop,
    "per_shop_tool_total_mo": round(per_shop_tool, 2),
    "fixed_costs": fixed,
    "fixed_total_mo": round(fixed_total, 2),
    "labor_per_shop_mo": round(labor_per_shop, 2),
    "tiers": tiers,
    "sensitivities": sens,
    "onboarding_and_churn": {
        "onboarding": onboarding,
        "contribution_per_shop_mo_with_labor": round(contrib_with_labor, 2),
        "onboarding_payback_months": round(payback_months, 2),
        "net_over_6_month_minimum_after_onboarding": round(min_term_contrib, 2),
        "note": "With a 6-month minimum and $0 setup, a shop that leaves at month 6 still nets the figure above. Each shop that churns must be replaced to hold a tier; at 185 shops, 2%/mo churn means ~3.7 new shops/month just to stay flat (ASSUMPTION for illustration).",
    },
}

path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "unit-math.json")
with open(path, "w") as f:
    json.dump(out, f, indent=2)

print(f"Per-shop tool cost: ${per_shop_tool:.2f}/mo   fixed: ${fixed_total:.2f}/mo   labor: ${labor_per_shop:.2f}/shop/mo")
for r in per_shop:
    print(f"  {r['monthly']:>8.2f}  {r['item']}")
print()
print(f"{'shops':>5} {'rev/mo':>10} {'tools/mo':>9} {'labor/mo':>9} {'profit no-lab':>13} {'profit w/lab':>12} {'mgn':>6} {'mgn w/l':>7} {'yr no-lab':>11} {'yr w/lab':>11}")
for t in tiers:
    print(f"{t['shops']:>5} {t['revenue_mo']:>10,.0f} {t['tool_cost_mo']:>9,.2f} {t['labor_mo']:>9,.0f} "
          f"{t['profit_mo_no_labor']:>13,.2f} {t['profit_mo_with_labor']:>12,.2f} {t['margin_no_labor']:>5}% {t['margin_with_labor']:>6}% "
          f"{t['profit_yr_no_labor']:>11,.0f} {t['profit_yr_with_labor']:>11,.0f}")
print()
for k, s in sens.items():
    print(k, [(t['shops'], t['margin_with_labor'], t['profit_yr_with_labor']) for t in s['tiers']])
print("onboarding payback months:", round(payback_months, 2), " net over 6-mo minimum:", round(min_term_contrib, 2))
