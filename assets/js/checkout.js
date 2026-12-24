/* ==========================================================================
   AURELIS — CHECKOUT INTEGRATION POINT
   --------------------------------------------------------------------------
   This is the ONE place a payment provider gets wired in. Nothing here
   charges anyone today: the storefront collects a bag and hands it to
   `start()`. Until a provider is configured, the button tells the shopper
   that checkout is not open yet and logs the order to the console.

   To go live, replace the body of `start()` with a call to the provider you
   settle on, and set `provider` below. The three routes that fit a static
   site with no server of our own:

   1. Hosted checkout link (fastest, works today)
      Provider: Lemon Squeezy or Paddle (merchant of record), or Stripe
      Payment Links if the account is available.
      - Create the products in the provider dashboard.
      - Build a checkout URL per item, or use their cart API:
          var res = await fetch("https://api.lemonsqueezy.com/v1/checkouts", {...})
      - Redirect: window.location.href = checkoutUrl;
      Note: a hosted checkout needs the buyer to enter a shipping address in
      the provider's form; enable shipping collection there.

   2. Payment link per product + manual fulfilment
      Provider: PayPal Business / Payoneer checkout / any provider that gives
      a static payment URL.
      - Store each product's payment URL in data.js as `payUrl`.
      - start(): redirect to the matching URL with the item's price.

   3. A tiny serverless function (Vercel/Cloudflare Worker) holding the
      provider secret, creating a Checkout Session server-side.
      - Set ENDPOINT to that function's URL and POST { items: [...] }.
      - Never put a secret key in this file: it is public on GitHub Pages.

   Whatever you choose, keep the provider's fees in mind (typically 2.9%+$0.30
   for a card processor, 5%+$0.50 for a merchant of record) and add the
   provider's tax handling before taking real orders.
   ========================================================================== */

window.AURELIS_CHECKOUT = (function () {
  "use strict";

  var CONFIG = {
    provider: null,        // e.g. "lemonsqueezy" | "paddle" | "paypal" | "stripe-link"
    endpoint: "",          // serverless function URL, if using option 3
    currency: "USD",
    openForOrders: false   // flip to true only after a provider is live and tested
  };

  function toast(msg) {
    var t = document.getElementById("toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "toast";
      t.className = "toast";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove("show"); }, 4200);
  }

  function start(order) {
    if (!CONFIG.openForOrders || !CONFIG.provider) {
      // ---- Not wired yet -------------------------------------------------
      // Logged so a test order can be inspected in the console, and shown to
      // the shopper so the button never pretends to have taken money.
      console.info("[Aurelis] checkout requested", order);
      toast("Checkout opens shortly. Nothing has been charged.");
      return;
    }

    // ---- Wire the provider here -----------------------------------------
    // Example (serverless):
    //   fetch(CONFIG.endpoint, { method: "POST",
    //     headers: { "Content-Type": "application/json" },
    //     body: JSON.stringify({ items: order.items, currency: CONFIG.currency })
    //   }).then(r => r.json()).then(d => { window.location.href = d.url; });
    toast("Checkout is being connected.");
  }

  return { start: start, config: CONFIG, toast: toast };
})();
