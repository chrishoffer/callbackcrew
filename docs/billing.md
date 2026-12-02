# Billing: Stripe and PandaDoc setup

How you set up billing yourself, in the Stripe and PandaDoc websites. No terminal. Claude never logs into either account and never creates anything in them. When a step says "paste it into the chat," Claude updates the site config and rebuilds.

How billing works (decided Dec 2, 2026):

- There's **no public pay button** on the site. Prospects book a 15-minute call.
- After the call, you send the customer agreement from a PandaDoc template for e-signature.
- **Only after it's signed** does the customer get the Stripe Payment Link, either on the private "start your plan" page (`start.html`: not in the menu, hidden from Google) or in an email from you.
- Stripe's "agree to terms" checkbox is turned on as a backup.

Menu names in Stripe and PandaDoc change. Where a button or menu might be named differently in your account, it's marked **[to confirm in your account]**. Look for the closest match.

---

## 1. Order of operations for each new customer

1. **Call.** The 15-minute call (booked through your HubSpot meetings link). They say yes.
2. **Agreement.** You send the agreement from the PandaDoc template (section 5 below), filled in for them.
3. **Signed.** PandaDoc emails you when they've signed. Then you sign as the sender, if you haven't already.
4. **Start link.** You send them the "start your plan" page link (`https://[DOMAIN]/start.html` **[to confirm the page address once it's built]**) or the Stripe Payment Link itself.
5. **Payment.** They pay through Stripe. Stripe emails you a receipt and the subscription shows under Customers.
6. **Onboarding day 0.** Send the setup form link and book the setup call ([onboarding-checklist.md](onboarding-checklist.md)).

Don't send the start link before the agreement is signed. If someone pays without signing, pause, get the agreement signed, and refund them if they back out.

---

## 2. Create the product and monthly price in Stripe

The price comes from the site config (`src/config/site.json`, `plans.standard.price`), **currently $450 a month [to confirm before creating]**. If you change the price, tell Claude so the config and the Stripe price match. There's no setup fee (the config's `setup` is 0), so you won't add a one-time charge.

1. Log in to the Stripe Dashboard at dashboard.stripe.com.
   You should see your account's home page.
2. In the left menu, click **Product catalog** **[to confirm in your account]**.
   You should see a list of products (empty if this is your first one).
3. Click **+ Add product** (top right).
   A panel opens with a product form.
4. In **Name**, type `Callback Crew plan`.
   *(Callback Crew is still the working name. If the name changes, you can rename the product later; it doesn't affect existing subscriptions.)*
5. In **Description**, type a short line, for example: `Website with booking, Google profile upkeep, missed-call text-back, review requests and a monthly report.`
   This shows on the payment page.
6. Under pricing, choose **Recurring**.
   You should see a billing period dropdown.
7. In **Amount**, type the price from the site config (currently 450 [to confirm before creating]), currency **USD**.
8. Set **Billing period** to **Monthly**.
9. Leave any setup fee or one-time price empty.
10. Click **Add product**.
    You should see "Callback Crew plan" in the product list with "$450.00 USD / month" (or whatever price you entered).

---

## 3. Set the terms address (needed for the "agree to terms" checkbox)

Stripe's terms checkbox links to one terms address set on your account, not on each link **[to confirm in your account]**. That address is `[AGREEMENT_TERMS_URL]`: a web page with the agreement terms. Where that page lives isn't decided yet **[to confirm: a terms page on your site that Claude builds, or another link you choose]**. Do this section once you have it.

1. Click the gear icon (top right) to open **Settings**.
2. Click **Business** → **Public details** **[to confirm in your account]**.
   You should see fields for your public business name, support email, phone and website.
3. Find **Terms of service** and paste `[AGREEMENT_TERMS_URL]` (the real address).
4. While you're here, check your support email and phone. They show on receipts.
5. Click **Save**.
   You should see a "saved" message.

---

## 4. Create the Payment Link

1. In the left menu, click **Payment Links** **[to confirm in your account; it may sit under Product catalog or "More"]**.
   You should see a list of payment links.
2. Click **+ New** (or **Create payment link**).
   You should see a form on the left and a preview of the payment page on the right.
3. Under **Product**, pick **Callback Crew plan**.
   The preview should show the name and the monthly price.
4. Leave **Let customers adjust quantity** off.
5. Leave **promotion codes** off.

**Collect business name and phone**

6. Turn on **Collect business name** if your account shows it **[to confirm in your account]**. If it doesn't, click **Add custom field**, choose **Text**, and label it `Business name`.
   The preview should show the new field.
7. Turn on **Require customers to provide a phone number** (wording may differ).
   The preview should show a phone field.
8. Leave address collection off unless your accountant wants it for sales tax **[to confirm with your accountant]**.

**Agree to terms (the backup)**

9. Turn on **Require customers to accept your terms of service** **[to confirm in your account]**.
   The preview should show a checkbox with a link to your terms. If Stripe says you need to add a terms address first, do section 3, then come back.

**Payment methods**

10. Look at the payment methods the link will offer. These are usually set in **Settings → Payments → Payment methods**, not on the link **[to confirm in your account]**.
11. Make sure **Cards** is on.
12. Turn on **ACH Direct Debit (US bank account)** if it's offered for subscriptions on your account **[to confirm availability on Stripe's pricing page]**.
    Why: per `reference/research/unit-math.md` (prices read Nov 10, 2026), card costs 2.9% + $0.30, about $13.35 on $450, while ACH is 0.8% capped at $5, about $3.60. If everyone paid by ACH, profit at 10 shops goes from $39,138 to $40,308 a year. **[to confirm on Stripe's pricing page]**
    Bank payments take a few days to clear, and a failed bank payment shows up later than a declined card. That's fine for a monthly plan.

**After payment**

13. Click the **After payment** tab.
14. Choose **Show confirmation page** and type a custom message, for example:
    > Thanks, you're all set. I'll email you the setup form today and we'll book a 30-minute setup call. Questions? Call or text me at [BUSINESS_PHONE]. Chris
    You should see the message in the preview.
15. Click **Create link** (top right).
    You should see the new link with a **Copy** button. It looks like `https://buy.stripe.com/...`.
16. Click **Copy**, and paste the link into the chat with Claude.
    Claude puts it in the site config as `plans.standard.stripe_link` (it replaces `[STRIPE_PAYMENT_LINK_STANDARD]`), rebuilds, and sends you a preview of the start page with the real link. The link is only used on `start.html` and in your emails, never as a public button.

**Test it once**

17. Open the link in a private browser window.
    You should see the plan name, price, business name and phone fields, the terms checkbox, and card (and bank, if you turned it on).
18. Don't pay. Close the window. If you want a full test with a fake card, do it in Stripe's test mode or a sandbox with a test copy of the product and link **[to confirm in your account]**.

---

## 5. Customer portal (card updates and invoices)

The customer portal lets customers update their card or bank, and download invoices, without calling you.

1. Click the gear icon → **Billing** → **Customer portal** **[to confirm in your account]**.
   You should see the portal settings.
2. Turn on: update payment method, view invoice history **[to confirm settings]**.
3. Turn **off** "customers can cancel subscriptions" **[to confirm settings]**. Cancels come through you, so you can check the 6-month minimum and the notice period.
4. Turn off plan switching for now (there's only one plan) **[to confirm settings]**.
5. Click **Save**.
6. Copy the portal login link if Stripe shows one **[to confirm in your account]**, and paste it into the chat. Claude adds it to the welcome email and the agreement's "how to update your card" line.

**What happens if a payment fails**

7. Click the gear icon → **Billing** → **Revenue recovery** (or **Subscriptions and emails**) **[to confirm in your account]**.
8. Turn on automatic retries (Smart Retries) and the emails that tell customers a payment failed and give them a link to update their card **[to confirm settings]**.
9. Choose what happens after all retries fail. Pick **mark the subscription unpaid** or **leave it past due** rather than cancel, so you decide **[to confirm settings]**. The agreement says you may pause the service after a payment is late by a set number of days **[to confirm]**.

---

## 6. The 6-month minimum and cancelling

**Stripe doesn't enforce the minimum.** A Stripe subscription runs month to month until it's cancelled. The 6-month minimum (`[MIN_MONTHS]`, from the site config) is in the signed agreement, and that's what holds it. Keep every signed copy in PandaDoc and a backup copy in your files.

To cancel a subscription after the minimum (or when you agree to end it early):

1. Check the agreement: is the minimum over, and has the notice period passed **[to confirm: notice period]**?
2. In Stripe, click **Customers** in the left menu and open the customer.
   You should see their subscription to Callback Crew plan.
3. Click the subscription, then **Actions** (or the **...** menu) → **Cancel subscription** **[to confirm in your account]**.
4. Choose **At end of current period**, so they get the month they paid for.
5. Leave refunds and prorating off unless you've agreed otherwise.
6. Click **Cancel subscription**.
   The subscription should show "Cancels [date]".
7. Email the customer the date service ends, and do the hand-off steps in the agreement (domain and Google profile stay theirs; remove your access).

For early cancel terms during the minimum: **[to confirm: early-cancel terms]**.

---

## 7. PandaDoc: set up the agreement template

The agreement text for PandaDoc is in [agreement-pandadoc.md](agreement-pandadoc.md). The plain version is [agreement-draft.md](agreement-draft.md). **Both are drafts. Get a lawyer to review before the first customer signs.**

Which PandaDoc plan you need for templates, custom variables, and reminders **[cost: check]**. PandaDoc's payment block and redirect after signing may need a higher plan **[cost: check]**; you don't need either for this flow.

**Make the template (once)**

1. Log in to PandaDoc at app.pandadoc.com.
   You should see your documents dashboard.
2. Click **Templates** in the left menu **[to confirm in your account]**.
3. Click **+ Template** (or **New template**) → **Blank template** **[to confirm in your account]**.
   You should see an empty template editor.
4. Name it `Callback Crew customer agreement`.
5. Ask Claude for the text of `agreement-pandadoc.md` in the chat (or open it on GitHub), copy everything between the two DRAFT banners, and paste it into the template.
   You should see the sections and the bracketed fields like `[Client.Company]`.
6. Open the **Roles** setting (often in the right panel, or under **Recipients** at the top) **[to confirm in your account]**.
7. Add a role named `Sender`. That's you.
8. Add a role named `Client`. That's the customer.
   You should see both roles listed.
9. Set the signing order: **Client first, then Sender** **[to confirm in your account]**. That way you sign last, once you've checked their details.

**Variables (merge fields)**

10. Open the **Variables** panel (the `{ }` or `[ ]` icon in the right panel) **[to confirm in your account]**.
    You should see built-in ones like `Client.FirstName` and `Client.Company`.
11. Add these custom variables, exactly as named (fill in the value from the site config each time you send):

| Variable | Filled with | Where the value comes from |
|---|---|---|
| `[Plan.Name]` | The Callback Crew plan | site config `plans.standard.name` |
| `[Plan.Price]` | Monthly fee, for example $450 | site config `plans.standard.price` |
| `[Plan.SetupFee]` | Setup fee, for example $0 | site config `plans.standard.setup` |
| `[Plan.MinMonths]` | Minimum months, for example 6 | site config `plans.standard.min_months` |
| `[Start.Date]` | The day service starts | You, per customer |
| `[Agreement.TermsURL]` | The terms address | `[AGREEMENT_TERMS_URL]` |
| `[Sender.LegalName]` | Your legal business name | `[PROVIDER_LEGAL_NAME]` |

Built-in ones the template also uses: `[Client.Company]`, `[Client.FirstName]`, `[Client.LastName]`, `[Client.Email]`, `[Sender.FirstName]`, `[Sender.LastName]`, `[Sender.Email]` **[to confirm field names in PandaDoc]**. Ask Claude for the current values before each send, so the agreement never disagrees with the site config.

**Signature and date fields**

12. At the **Signatures** section at the end, drag a **Signature** field onto the line under "For the customer," and assign it to **Client**.
13. Drag a **Date** field next to it, assigned to **Client** **[to confirm: PandaDoc may fill the signing date on its own]**.
14. Drag a **Text** field for the customer's printed name and title, assigned to **Client**.
15. Do the same three under "For [Sender.LegalName]," assigned to **Sender**.
    You should see the fields in two colors, one per role.

**The payment step at the end**

16. Leave the last section ("Next step: start your plan") as written. It tells the customer the start link comes after both of you sign. Don't paste the Stripe link into the template. That keeps to the rule that the link comes only after signing.
17. Click **Save**.

**Notifications**

18. In PandaDoc settings, make sure you get an email when a document is **completed** (signed by everyone) **[to confirm in your account]**. That email is your cue to send the start link.

---

## 8. PandaDoc: send it to each customer

1. Ask Claude in the chat for the current plan values (price, setup fee, minimum months). Claude reads them from the site config.
2. In PandaDoc, click **+ New** (or **+ Document**) → **Use a template** → `Callback Crew customer agreement` **[to confirm in your account]**.
3. Add the customer as the **Client** role: their email, first name, last name and business name.
   You should see the `[Client...]` fields fill in on the page.
4. Add yourself as **Sender**.
5. Fill in the custom variables: `Plan.Price`, `Plan.SetupFee`, `Plan.MinMonths`, `Start.Date`, `Plan.Name`, `Agreement.TermsURL`, `Sender.LegalName`.
6. Read the document from top to bottom. No bracket should be left empty or showing its name.
7. Click **Send**. Write a short note, for example:
   > Hi [first name], here's the agreement we talked about, in plain English. Read it over, and call me with any questions before you sign. Once it's signed, I'll send the link to start your plan. Chris
8. When PandaDoc says it's signed by the customer, sign it yourself.
   The status should change to **Completed**.
9. Download the signed PDF and save it to your customer folder.
10. Send the start link: the `start.html` page address, or the Stripe Payment Link, by email.
11. When Stripe shows the payment, go to day 0 of the onboarding checklist.

---

## 9. What this costs

From `reference/research/unit-math.md`, prices read **Nov 10, 2026 [to confirm on Stripe's pricing page]**:

- **Card:** 2.9% + $0.30 per payment. On $450, that's $13.35 a month.
- **Stripe Billing (subscriptions):** 0.7% of subscription volume. On $450, that's $3.15 a month.
- **ACH (US bank account):** 0.8%, capped at $5. On $450, that's $3.60 a month.

So a card-paying customer costs about $16.50 a month in Stripe fees, and a bank-paying customer about $6.75. About half of each shop's tool cost is Stripe. If the price changes, these change with it.

PandaDoc is a separate monthly cost for your account **[cost: check]**. It isn't in the unit math yet.
