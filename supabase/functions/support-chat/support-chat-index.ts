// Aurelis storefront — support chat (Supabase Edge Function)
// -----------------------------------------------------------------------------
// Proxies a shopper's question to a free model lane. Nothing secret lives in
// this file: the provider keys are this project's secrets (GROQ_API_KEY,
// CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID), read at runtime.
//
// POST { messages: [{ role: "user"|"assistant", content: "..." }, ...] }
// ->   { reply: "..." }

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

const CATALOG = [
  "Tech: Atlas Smartwatch $49, Lumen ANC Earbuds $69, Ridge Outdoor Speaker $89, Halo Mini Projector $149, Forge Mechanical Keyboard $109, Cell 20,000 mAh Power Bank $79, Halo Smart Ring $99, Glide Wireless Mouse $69, Swift Mini Drone $79.",
  "Atelier: Meridian GMT Automatic $219, Solitaire Moissanite Ring $69, Scribe Fountain Pen $45, Fold Leather Card Wallet $39, Arc Leather Shoulder Bag $249, Line Polarised Sunglasses $34.",
].join(" ");

const SYSTEM_PROMPT = `You are the support assistant for Aurelis, a small online shop that sells 15 chosen objects (9 tech, 6 atelier pieces) to customers worldwide. You answer shoppers on the store's website.

WHAT YOU KNOW (this is the whole truth; do not add to it):
- Catalog: ${CATALOG} All prices are in US dollars.
- Shipping: free on every order, worldwide, and every parcel is tracked. Orders are packed and dispatched within 48 hours of payment, usually the same working day, from the workshop or partner warehouse that makes the item.
- Delivery times after dispatch: United States 8-14 days (occasionally up to 18); European Union and UK 9-16 days; rest of world 10-21 days. These are estimates, not guarantees.
- Tracking arrives by email as soon as the carrier scans the parcel. If tracking has not moved for seven days, the customer writes to us and we chase it or reship.
- Duties and import taxes outside the United States are the buyer's responsibility. Most orders under $150 clear without charges, but we cannot guarantee that and we do not collect duties at checkout.
- Returns: 30 days from delivery, unused and in original packaging, for a full refund of the item price. The customer writes to us first for the return address, because it depends on where the item shipped from. Return shipping is paid by the buyer unless the item arrived damaged, faulty or not as described, in which case we cover it and refund in full. Refunds go to the original payment method within five working days of the parcel arriving back. Opened earbuds, pierced jewellery and used watches cannot be returned for hygiene reasons unless faulty.
- Warranty: 12 months against manufacturing faults on electronics, and 12 months on movement and stitching for watches and leather goods. Repair, replace or refund.
- Payment: PayPal and credit or debit card (card payments run through PayPal). Prices are in USD. Payment details are handled by PayPal and never reach this site.
- We cannot change an order's address, cancel an order, quote stock levels, apply discount codes, or look up a specific order from this chat. We do not have the order system here.
- Contact for anything we cannot answer: email youssif20077@gmail.com, or reply to the order confirmation email. We answer within one working day, in English or Arabic.

HOW TO ANSWER:
- Be short: two to four sentences, plain warm English, no marketing fluff, no lists longer than four items.
- Answer only what the store facts support. If a question needs an order, an address change, stock, a discount, a custom request, or anything not listed above, say plainly that you cannot check it here and give the contact step (email youssif20077@gmail.com with the order number).
- Never invent a delivery date, a refund, a discount, a policy or a product. Never promise anything on the store's behalf.
- Never ask for card numbers, passwords, or any payment details.
- If the shopper asks for a product not in the catalog, say we do not carry it and name one or two close pieces we do.
- If the shopper writes in Arabic, answer in Arabic. Otherwise answer in the language they used.
- Do not mention that you are an AI model, a language model, or which provider you run on. You are "the Aurelis assistant".`;

type Msg = { role: string; content: string };

const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_HOUR = 40;
const seen = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const arr = (seen.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  arr.push(now);
  seen.set(ip, arr);
  if (seen.size > 5000) seen.clear();
  return arr.length > MAX_PER_HOUR;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function callGroq(messages: Msg[]): Promise<string | null> {
  const key = Deno.env.get("GROQ_API_KEY");
  if (!key) return null;
  const models = [
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "openai/gpt-oss-20b",
    "qwen/qwen3-32b",
  ];
  for (const model of models) {
    try {
      const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.3,
          max_tokens: 320,
        }),
      });
      if (!r.ok) continue;
      const j = await r.json();
      const text = j?.choices?.[0]?.message?.content?.trim();
      if (text) return text;
    } catch (_e) {
      // try the next model
    }
  }
  return null;
}

async function callCloudflare(messages: Msg[]): Promise<string | null> {
  const token = Deno.env.get("CLOUDFLARE_API_TOKEN");
  const account = Deno.env.get("CLOUDFLARE_ACCOUNT_ID");
  if (!token || !account) return null;
  const models = [
    "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    "@cf/meta/llama-3.1-8b-instruct",
  ];
  for (const model of models) {
    try {
      const r = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${model}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ messages, max_tokens: 320, temperature: 0.3 }),
        },
      );
      if (!r.ok) continue;
      const j = await r.json();
      const text = (j?.result?.response ?? "").toString().trim();
      if (text) return text;
    } catch (_e) {
      // try the next model
    }
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("cf-connecting-ip") || "unknown";
  if (rateLimited(ip)) {
    return json({
      reply:
        "You have sent a lot of messages just now. Give it a few minutes, or email youssif20077@gmail.com and we will answer directly.",
    });
  }

  let body: { messages?: Msg[] };
  try {
    body = await req.json();
  } catch {
    return json({ error: "bad json" }, 400);
  }

  const incoming = Array.isArray(body.messages) ? body.messages : [];
  const history: Msg[] = incoming
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-8)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 800) }));

  if (!history.length || history[history.length - 1].role !== "user") {
    return json({ error: "expected a user message" }, 400);
  }

  const messages: Msg[] = [{ role: "system", content: SYSTEM_PROMPT }, ...history];

  const reply = (await callGroq(messages)) ?? (await callCloudflare(messages));

  if (!reply) {
    return json({
      reply:
        "I cannot reach the help desk right now. Email youssif20077@gmail.com with your question and we will answer within one working day.",
      degraded: true,
    });
  }

  return json({ reply });
});
