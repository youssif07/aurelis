/* Aurelis storefront logic: catalog rendering, cart, drawer. No dependencies. */
(function () {
  "use strict";

  var CART_KEY = "aurelis.cart.v1";
  var products = window.PRODUCTS || [];

  function byId(id) {
    for (var i = 0; i < products.length; i++) if (products[i].id === id) return products[i];
    return null;
  }

  function money(n) {
    return "$" + Number(n).toFixed(2).replace(/\.00$/, "");
  }

  function getCart() {
    try {
      var raw = localStorage.getItem(CART_KEY);
      var cart = raw ? JSON.parse(raw) : [];
      return Array.isArray(cart) ? cart.filter(function (l) { return byId(l.id); }) : [];
    } catch (e) { return []; }
  }

  function saveCart(cart) {
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {}
    paintCartCount();
  }

  function addToCart(id, qty) {
    qty = qty || 1;
    var cart = getCart();
    var found = null;
    for (var i = 0; i < cart.length; i++) if (cart[i].id === id) found = cart[i];
    if (found) found.qty += qty;
    else cart.push({ id: id, qty: qty });
    saveCart(cart);
    renderDrawer();
    openDrawer();
  }

  function setQty(id, qty) {
    var cart = getCart();
    cart = cart.map(function (l) { return l.id === id ? { id: id, qty: Math.max(1, qty) } : l; });
    saveCart(cart);
    renderDrawer();
  }

  function removeItem(id) {
    saveCart(getCart().filter(function (l) { return l.id !== id; }));
    renderDrawer();
  }

  function cartTotal() {
    return getCart().reduce(function (sum, l) {
      var p = byId(l.id);
      return sum + (p ? p.price * l.qty : 0);
    }, 0);
  }

  function paintCartCount() {
    var count = getCart().reduce(function (n, l) { return n + l.qty; }, 0);
    var els = document.querySelectorAll("[data-cart-count]");
    for (var i = 0; i < els.length; i++) {
      els[i].textContent = count;
      els[i].style.display = count ? "" : "none";
    }
  }

  /* ---------- drawer ---------- */
  function ensureDrawer() {
    if (document.getElementById("cart-drawer")) return;
    var html =
      '<div class="overlay" id="cart-overlay" data-close-cart></div>' +
      '<aside class="drawer" id="cart-drawer" aria-label="Shopping bag">' +
      '  <div class="drawer-head"><h3>Your bag</h3><button class="close-x" data-close-cart aria-label="Close">&times;</button></div>' +
      '  <div class="drawer-body" id="cart-body"></div>' +
      '  <div class="drawer-foot" id="cart-foot"></div>' +
      "</aside>";
    var host = document.createElement("div");
    host.innerHTML = html;
    document.body.appendChild(host);
    document.addEventListener("click", function (e) {
      if (e.target && e.target.hasAttribute && e.target.hasAttribute("data-close-cart")) closeDrawer();
    });
  }

  function openDrawer() {
    ensureDrawer();
    document.getElementById("cart-overlay").classList.add("open");
    document.getElementById("cart-drawer").classList.add("open");
  }

  function closeDrawer() {
    var o = document.getElementById("cart-overlay");
    var d = document.getElementById("cart-drawer");
    if (o) o.classList.remove("open");
    if (d) d.classList.remove("open");
  }

  function renderDrawer() {
    ensureDrawer();
    var body = document.getElementById("cart-body");
    var foot = document.getElementById("cart-foot");
    var cart = getCart();
    if (!cart.length) {
      body.innerHTML = '<p class="empty">Your bag is empty. The catalog is a good place to start.</p>';
      foot.innerHTML = '<a class="btn wide ghost" href="shop.html">Browse the catalog</a>';
      paintCartCount();
      return;
    }
    body.innerHTML = cart.map(function (l) {
      var p = byId(l.id);
      return (
        '<div class="line-item">' +
        '<img src="' + p.image + '" alt="' + p.name + '">' +
        "<div><h4>" + p.name + "</h4>" +
        '<div class="muted" style="font-size:.8rem">Qty ' + l.qty + " · " + money(p.price * l.qty) + "</div>" +
        '<button class="rm" data-remove="' + p.id + '">Remove</button></div>' +
        '<div style="font-size:.9rem">' + money(p.price * l.qty) + "</div>" +
        "</div>"
      );
    }).join("");
    foot.innerHTML =
      '<div class="totals"><span>Subtotal</span><strong>' + money(cartTotal()) + "</strong></div>" +
      '<p class="muted" style="font-size:.78rem;margin-bottom:12px">Shipping is free worldwide. Duties and taxes are calculated at checkout.</p>' +
      '<button class="btn wide" id="checkout-btn">Checkout</button>';
    body.querySelectorAll("[data-remove]").forEach(function (b) {
      b.addEventListener("click", function () { removeItem(b.getAttribute("data-remove")); });
    });
    document.getElementById("checkout-btn").addEventListener("click", function () {
      window.AURELIS_CHECKOUT.start({ items: getCart(), total: cartTotal() });
    });
    paintCartCount();
  }

  /* ---------- rendering ---------- */
  function cardHTML(p) {
    return (
      '<a class="card" href="product.html?id=' + p.id + '">' +
      '<div class="thumb">' + (p.tag ? '<span class="badge">' + p.tag + "</span>" : "") +
      '<img src="' + p.image + '" alt="' + p.name + '" loading="lazy" width="600" height="600"></div>' +
      '<div class="meta"><h3>' + p.name + "</h3>" +
      '<div class="price">' + money(p.price) + (p.compare ? " <s>" + money(p.compare) + "</s>" : "") + "</div>" +
      '<div class="sub">' + p.short + "</div></div></a>"
    );
  }

  function renderGrid(selector, list) {
    var el = document.querySelector(selector);
    if (!el) return;
    el.innerHTML = list.map(cardHTML).join("");
  }

  /* ---------- product page ---------- */
  function renderProduct() {
    var host = document.getElementById("pdp");
    if (!host) return;
    var id = new URLSearchParams(location.search).get("id");
    var p = byId(id);
    if (!p) {
      host.innerHTML = '<div class="wrap" style="grid-column:1/-1"><h1>Not found</h1>' +
        '<p class="muted">That product is not in the catalog. <a href="shop.html" style="text-decoration:underline">See everything</a>.</p></div>';
      return;
    }
    document.title = p.name + " — Aurelis";
    var imgs = [p.image, p.image2].filter(Boolean);
    host.innerHTML =
      '<div class="pdp-gallery">' +
      '<img class="main" id="pdp-main" src="' + imgs[0] + '" alt="' + p.name + '">' +
      '<div class="pdp-thumbs">' + imgs.map(function (src, i) {
        return '<button data-src="' + src + '" aria-label="View image ' + (i + 1) + '"><img src="' + src + '" alt=""></button>';
      }).join("") + "</div></div>" +
      '<div class="pdp-info">' +
      '<div class="eyebrow">' + (p.category === "atelier" ? "The Atelier" : "Tech") + "</div>" +
      "<h1>" + p.name + "</h1>" +
      '<div class="pdp-price">' + money(p.price) + (p.compare ? " <s>" + money(p.compare) + "</s>" : "") + "</div>" +
      '<p class="muted" style="font-size:.84rem">Free worldwide shipping · 30-day returns</p>' +
      '<p class="pdp-desc">' + p.description + "</p>" +
      '<ul class="specs">' + p.specs.map(function (s) { return "<li>" + s + "</li>"; }).join("") + "</ul>" +
      '<div class="buy-row"><div class="qty"><button id="qty-down" aria-label="Fewer">−</button><span id="qty">1</span><button id="qty-up" aria-label="More">+</button></div>' +
      '<button class="btn" id="add-btn" style="flex:1">Add to bag</button></div>' +
      '<div class="ship-note">' + p.ships + ". Tracked delivery, dispatched from our partner warehouse. Duties for non-US orders are the buyer's responsibility.</div>" +
      "</div>";

    var qty = 1;
    var qtyEl = document.getElementById("qty");
    document.getElementById("qty-up").addEventListener("click", function () { qty++; qtyEl.textContent = qty; });
    document.getElementById("qty-down").addEventListener("click", function () { qty = Math.max(1, qty - 1); qtyEl.textContent = qty; });
    document.getElementById("add-btn").addEventListener("click", function () { addToCart(p.id, qty); });
    host.querySelectorAll(".pdp-thumbs button").forEach(function (b) {
      b.addEventListener("click", function () { document.getElementById("pdp-main").src = b.getAttribute("data-src"); });
    });

    var related = products.filter(function (x) { return x.category === p.category && x.id !== p.id; }).slice(0, 4);
    renderGrid("#related", related);
  }

  /* ---------- boot ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    ensureDrawer();
    renderDrawer();
    paintCartCount();
    document.querySelectorAll("[data-open-cart]").forEach(function (b) {
      b.addEventListener("click", function (e) { e.preventDefault(); renderDrawer(); openDrawer(); });
    });

    var featured = document.querySelector("[data-featured]");
    if (featured) {
      var picks = ["atelier-01", "screen-01", "atelier-02", "audio-01"];
      renderGrid("[data-featured]", picks.map(byId).filter(Boolean));
    }
    var all = document.querySelector("[data-shop]");
    if (all) {
      var cat = new URLSearchParams(location.search).get("c");
      var list = cat ? products.filter(function (p) { return p.category === cat; }) : products;
      renderGrid("[data-shop]", list);
      document.querySelectorAll(".filters a").forEach(function (a) {
        var want = a.getAttribute("data-cat") || "";
        if (want === (cat || "")) a.setAttribute("aria-current", "page");
      });
    }
    renderProduct();
  });

  window.AURELIS = { addToCart: addToCart, getCart: getCart, cartTotal: cartTotal, money: money };
})();

/* Support chat: pulls in the assistant widget (assets/js/support-chat.js).
   The widget talks to a serverless function, so no key ships with the site. */
(function () {
  function loadChat() {
    if (document.getElementById("aurelis-support-chat-src")) return;
    var s = document.createElement("script");
    s.id = "aurelis-support-chat-src";
    s.src = "assets/js/support-chat.js";
    s.defer = true;
    document.body.appendChild(s);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", loadChat);
  else loadChat();
})();
