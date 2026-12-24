# Aurelis — static storefront

A dependency-free static shop for GitHub Pages. No build step: every page is plain HTML, CSS and JavaScript.

## Pages

- `index.html` — home
- `shop.html` — catalog (`?c=tech` or `?c=atelier` filters it)
- `product.html?id=<product-id>` — product page
- `policies.html` — shipping, returns, terms, privacy

## Catalog

Products live in `assets/js/data.js`. Each entry needs: `id`, `slug`, `name`, `category` (`tech` | `atelier`), `price`, `compare` (optional strike-through), `image`, `image2`, `short`, `description`, `specs[]`, `ships`.

Supplier costs, AliExpress links and the margin math are **not** in this repo on purpose: this repository is public, and publishing them would show customers what each item costs us and where to buy it directly.

## Payments — the one place to wire a provider

`assets/js/checkout.js` holds the whole integration. `window.AURELIS_CHECKOUT.start(order)` receives `{ items: [{id, qty}], total }`. It currently logs the order and tells the shopper that checkout is not open. Set `CONFIG.provider` and `CONFIG.openForOrders = true`, and replace the body of `start()` with the provider's redirect or a call to a serverless endpoint. Never put a secret key in this file: it is public.

## Deploy

The site is served from the repository root on GitHub Pages (`main` branch, `/` folder). Push to `main` and Pages redeploys in under a minute. `.nojekyll` is included so folders starting with an underscore are served as-is.

## Local preview

    python3 -m http.server 8080

then open http://localhost:8080
