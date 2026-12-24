/* ==========================================================================
   AURELIS — CHECKOUT INTEGRATION POINT
   --------------------------------------------------------------------------
   This is the ONE place a payment provider gets wired in. Nothing here
   charges anyone today: the storefront collects a bag and hands it to
   `start()`. Until a provider is configured, the button tells the shopper
   that checkout is not open yet and logs the order to the console.

   ---------------------------------------------------------------------------
   PAYPAL (the route being set up now)
   ---------------------------------------------------------------------------
   The receiving account is identified by the merchant ID below. Everything
   PayPal-specific lives in `CONFIG.paypal` and nowhere else.

   Two ways to take the money, both work on a static site with no server:

   A. HOSTED BUTTON (no code beyond this file)
      In the PayPal dashboard: Tools > PayPal buttons > Create button.
      Copy the generated `hosted_button_id` (looks like "ABC123XYZ") into
      CONFIG.paypal.hostedButtonId below. Each product needs its own button
      (or one button per price point) because the amount is fixed inside the
      button. Then set CONFIG.provider = "paypal" and openForOrders = true.
      start() sends the shopper to PayPal's hosted checkout page.

   B. PAYPAL JS SDK (one button set, amount set in the browser)
      Put the app's public client ID into CONFIG.paypal.clientId. The SDK
      script is loaded from paypal.com with that client ID — nothing secret
      ships in this file, because a client ID is public by design.
      start() then renders the PayPal buttons and creates the order in the
      browser with the bag total. Good enough for a single-currency store
      with a flat free-shipping policy; add a serverless function later if
      you want the amount calculated server-side.

   The merchant ID is not used by the SDK itself (it uses the client ID), but
   it is the identifier of the receiving account, so it is kept here for
   reference and for any provider that asks for it.

   ---------------------------------------------------------------------------
   OTHER ROUTES (kept for reference)
   ---------------------------------------------------------------------------
   - Merchant of record (Lemon Squeezy, Paddle): hosted checkout, they handle
     tax; create products in their dashboard and redirect to a checkout URL.
   - A tiny serverless function (Vercel/Cloudflare Worker) holding a secret
     key, creating a Checkout Session server-side: set CONFIG.endpoint.
   - Never put a secret key in this file: it is public on GitHub Pages.
   ========================================================================== */

window.AURELIS_CHECKOUT = (function () {
  "use strict";

  var CONFIG = {
    provider: "paypal",      // "paypal" | "lemonsqueezy" | "paddle" | "serverless"
    openForOrders: true,     // live: PayPal buttons are shown and orders can be placed
    currency: "USD",
    endpoint: "",            // serverless function URL, if that route is chosen

    paypal: {
      merchantId: "LT3XYLX8RVYXL",  // receiving PayPal account (public identifier)
      clientId: "BAAm7LE-N0zQtdXxrOzpu6KuFB4HoIK7uw9ZEwoLchf-1gNqVA4qrdMZHB7jfRG4X1uz3L4XxSx9iL4pgo",  // Aurelis Store app (live)
      hostedButtonId: "",           // <-- or paste a hosted button id here (route A)
      sandbox: false                // true while testing with sandbox credentials
    }
  };

  var SDK_LOADED = false;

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

  function paypalHostedUrl() {
    if (!CONFIG.paypal.hostedButtonId) return null;
    var host = CONFIG.paypal.sandbox ? "https://www.sandbox.paypal.com" : "https://www.paypal.com";
    return host + "/cgi-bin/webscr?cmd=_s-xclick&hosted_button_id=" +
      encodeURIComponent(CONFIG.paypal.hostedButtonId);
  }

  function loadPayPalSdk() {
    return new Promise(function (resolve, reject) {
      if (SDK_LOADED || window.paypal) return resolve(window.paypal);
      if (!CONFIG.paypal.clientId) return reject(new Error("missing client id"));
      var s = document.createElement("script");
      s.src = "https://www.paypal.com/sdk/js?client-id=" +
        encodeURIComponent(CONFIG.paypal.clientId) +
        "&currency=" + encodeURIComponent(CONFIG.currency) +
        (CONFIG.paypal.sandbox ? "&buyer-country=US" : "");
      s.onload = function () { SDK_LOADED = true; resolve(window.paypal); };
      s.onerror = function () { reject(new Error("paypal sdk failed to load")); };
      document.head.appendChild(s);
    });
  }

  /* Renders the PayPal buttons into a container. Called by start() when the
     JS SDK route is configured, and safe to call with an empty bag. */
  function mountPayPal(container, order) {
    return loadPayPalSdk().then(function (paypal) {
      container.innerHTML = "";
      return paypal.Buttons({
        style: { layout: "vertical", shape: "rect", color: "gold", label: "paypal" },
        createOrder: function (data, actions) {
          // Line items + the buyer's address travel with the order, so the
          // payment that lands in PayPal says what was bought and where it
          // ships. No server needed for either.
          var catalog = window.PRODUCTS || [];
          var lines = (order && order.items) || [];
          var items = [];
          for (var i = 0; i < lines.length; i++) {
            var p = null;
            for (var j = 0; j < catalog.length; j++) {
              if (catalog[j].id === lines[i].id) p = catalog[j];
            }
            if (!p) continue;
            items.push({
              name: p.name.slice(0, 127),
              quantity: String(lines[i].qty || 1),
              unit_amount: { value: Number(p.price).toFixed(2), currency_code: CONFIG.currency }
            });
          }
          var unit = {
            description: "Aurelis order",
            amount: { value: Number(order.total).toFixed(2), currency_code: CONFIG.currency }
          };
          if (items.length) {
            var itemTotal = 0;
            for (var k = 0; k < items.length; k++) {
              itemTotal += Number(items[k].unit_amount.value) * Number(items[k].quantity);
            }
            unit.items = items;
            unit.amount.breakdown = {
              item_total: { value: itemTotal.toFixed(2), currency_code: CONFIG.currency }
            };
          }
          return actions.order.create({
            purchase_units: [unit],
            application_context: {
              shipping_preference: "GET_FROM_FILE",
              user_action: "PAY_NOW"
            }
          });
        },
        onApprove: function (data, actions) {
          return actions.order.capture().then(function () {
            toast("Payment received. PayPal is emailing your receipt now.");
            try { localStorage.removeItem("aurelis.cart.v1"); } catch (e) {}
          });
        },
        onError: function () {
          toast("PayPal could not start the payment. Nothing has been charged.");
        }
      }).render(container);
    });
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

    if (CONFIG.provider === "paypal") {
      var hosted = paypalHostedUrl();
      if (hosted) { window.location.href = hosted; return; }
      if (CONFIG.paypal.clientId) {
        var host = document.getElementById("paypal-buttons");
        if (!host) {
          host = document.createElement("div");
          host.id = "paypal-buttons";
          var foot = document.getElementById("cart-foot");
          (foot || document.body).appendChild(host);
        }
        mountPayPal(host, order).catch(function () {
          toast("PayPal is not available right now. Nothing has been charged.");
        });
        return;
      }
      toast("PayPal is being connected. Nothing has been charged.");
      return;
    }

    // ---- Other providers ------------------------------------------------
    // Example (serverless):
    //   fetch(CONFIG.endpoint, { method: "POST",
    //     headers: { "Content-Type": "application/json" },
    //     body: JSON.stringify({ items: order.items, currency: CONFIG.currency })
    //   }).then(r => r.json()).then(d => { window.location.href = d.url; });
    toast("Checkout is being connected.");
  }

  return { start: start, config: CONFIG, toast: toast, mountPayPal: mountPayPal };
})();
