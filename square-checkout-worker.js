/**
 * Badabing Wings Zone — Square checkout worker (Cloudflare Workers)
 *
 * The website sends the customer's bag here. This worker:
 *   1. Re-reads the live menu (content.json) from your website, so prices can't be tampered with.
 *   2. Builds a Square order (items, sizes, notes, tax, delivery fee, pickup time).
 *   3. Asks Square for a hosted checkout link and sends the customer there to pay.
 *
 * Secrets / settings (Cloudflare dashboard → Worker → Settings → Variables):
 *   SQUARE_ACCESS_TOKEN  (Secret)  — from developer.squareup.com → your app → Credentials
 *   SQUARE_LOCATION_ID   (Text)    — from the same page → Locations
 *   SQUARE_ENV           (Text)    — "sandbox" while testing, "production" when live
 *   SITE_URL             (Text)    — e.g. https://badabingwingszone.com  (while testing: https://USER.github.io/REPO)
 */

const SQUARE_VERSION = "2024-12-18";

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const site = String(env.SITE_URL || "").replace(/\/$/, "");
    const siteOrigin = site ? new URL(site).origin : "";
    const allowed = [siteOrigin, siteOrigin && siteOrigin.replace("://", "://www.")].filter(Boolean);
    const cors = {
      "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0] || "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin",
    };
    const reply = (body, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors } });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return reply({ error: "Not found." }, 404);
    if (!allowed.includes(origin)) return reply({ error: "Orders can only be placed from our website." }, 403);

    let body;
    try { body = await request.json(); } catch { return reply({ error: "Bad request." }, 400); }

    // 1. Load the live menu from the website
    let content;
    try {
      const r = await fetch(`${site}/content.json?t=${Date.now()}`, { cf: { cacheTtl: 0 } });
      content = await r.json();
    } catch {
      return reply({ error: "Our menu couldn't be loaded." }, 502);
    }
    const s = content.settings || {};
    if (!s.orderingEnabled) return reply({ error: "Online ordering is paused right now." }, 400);

    const items = new Map();
    for (const c of content.menu || []) for (const i of c.items || []) items.set(i.id, i);

    // 2. Validate the bag and build Square line items using OUR prices
    const bag = Array.isArray(body.items) ? body.items.slice(0, 60) : [];
    if (!bag.length) return reply({ error: "Your bag is empty." }, 400);
    const cents = (n) => Math.round(Number(n) * 100);
    const lineItems = [];
    for (const l of bag) {
      const item = items.get(String(l.id));
      if (!item) return reply({ error: "An item in your bag is no longer on the menu. Please refresh." }, 400);
      if (item.soldOut) return reply({ error: `${item.name} is out of stock.` }, 400);
      let price = item.price, name = item.name;
      if (item.sizes && item.sizes.length) {
        const size = item.sizes.find((z) => z.label === l.size);
        if (!size) return reply({ error: `Please re-select a size for ${item.name}.` }, 400);
        price = size.price;
        name = `${item.name} (${size.label})`;
      }
      const qty = Math.max(1, Math.min(50, parseInt(l.qty, 10) || 1));
      if (!(cents(price) > 0)) return reply({ error: `${item.name} isn't available online.` }, 400);
      const li = {
        name: name.slice(0, 500),
        quantity: String(qty),
        base_price_money: { amount: cents(price), currency: s.currency || "USD" },
      };
      const note = String(l.note || "").slice(0, 200).trim();
      if (note) li.note = note;
      lineItems.push(li);
    }

    // 3. Customer + fulfillment
    const cust = body.customer || {};
    const name = String(cust.name || "").slice(0, 80).trim();
    const phone = String(cust.phone || "").replace(/[^\d+]/g, "");
    const email = String(cust.email || "").slice(0, 120).trim();
    if (!name || phone.replace(/\D/g, "").length < 10) return reply({ error: "Name and phone are required." }, 400);
    const e164 = phone.startsWith("+") ? phone : "+1" + phone.replace(/\D/g, "").slice(-10);

    const delivery = body.fulfillment === "delivery";
    if (delivery && !s.deliveryEnabled) return reply({ error: "Delivery isn't available right now." }, 400);
    if (!delivery && !s.pickupEnabled) return reply({ error: "Pickup isn't available right now." }, 400);

    let when = body.when ? new Date(body.when) : null;
    if (when && (isNaN(when) || when < new Date(Date.now() + 20 * 60000))) return reply({ error: "Please choose a later time." }, 400);
    if (!when && s.scheduledOnly) return reply({ error: "Please choose a time for your order." }, 400);

    const order = {
      location_id: env.SQUARE_LOCATION_ID,
      reference_id: ("WEB-" + Date.now().toString(36)).toUpperCase(),
      line_items: lineItems,
    };
    if (Number(s.taxRate) > 0) {
      order.taxes = [{ uid: "sales-tax", name: "Sales Tax", percentage: String(s.taxRate), scope: "ORDER" }];
    }
    if (delivery && Number(s.deliveryFee) > 0) {
      order.service_charges = [{
        name: "Delivery Fee",
        amount_money: { amount: cents(s.deliveryFee), currency: s.currency || "USD" },
        calculation_phase: "SUBTOTAL_PHASE",
      }];
    }
    if (!delivery) {
      order.fulfillments = [{
        type: "PICKUP",
        state: "PROPOSED",
        pickup_details: {
          recipient: { display_name: name, phone_number: e164, ...(email ? { email_address: email } : {}) },
          ...(when ? { schedule_type: "SCHEDULED", pickup_at: when.toISOString() } : { schedule_type: "ASAP" }),
          note: "Online order from website",
        },
      }];
    } else {
      // Square's hosted checkout collects the delivery address. Put the requested time on the ticket.
      lineItems[0].note = [lineItems[0].note, `DELIVERY for ${name} ${e164}` + (when ? ` at ${when.toLocaleString("en-US", { timeZone: "America/Chicago" })}` : " ASAP")]
        .filter(Boolean).join(" | ").slice(0, 2000);
    }

    // 4. Ask Square for a hosted checkout page
    const returnUrl = String(body.returnUrl || "");
    const redirect = allowed.some((o) => returnUrl.startsWith(o + "/")) ? returnUrl : `${site}/?order=success`;
    const base = env.SQUARE_ENV === "production" ? "https://connect.squareup.com" : "https://connect.squareupsandbox.com";
    const sq = await fetch(`${base}/v2/online-checkout/payment-links`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.SQUARE_ACCESS_TOKEN}`,
        "Square-Version": SQUARE_VERSION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        idempotency_key: crypto.randomUUID(),
        order,
        checkout_options: {
          redirect_url: redirect,
          ask_for_shipping_address: delivery,
        },
        pre_populated_data: { ...(email ? { buyer_email: email } : {}), buyer_phone_number: e164 },
      }),
    });
    const data = await sq.json().catch(() => ({}));
    if (!sq.ok || !data.payment_link) {
      console.log("Square error", JSON.stringify(data.errors || data));
      return reply({ error: "Square couldn't start checkout." }, 502);
    }
    return reply({ url: data.payment_link.url, orderId: data.payment_link.order_id });
  },
};
