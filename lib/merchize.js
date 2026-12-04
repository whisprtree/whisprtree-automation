// Thin wrapper around the Merchize "import order from catalog" API.
// Docs: https://seller.merchize.com/a/api-documents (Orders > Import external
// order from Merchize catalog). This is what actually triggers production +
// shipping — Merchize's own Shopify auto-sync is NOT used, because it can
// only push one fixed design per SKU, not a unique one per order.
const BASE = process.env.MERCHIZE_API_BASE;
const TOKEN = process.env.MERCHIZE_API_TOKEN;

// Default variant: 6in, 1-side printed (no jump-ring charms — see README for
// how to switch to a size/charm variant later).
const DEFAULT_MERCHIZE_SKU = process.env.MERCHIZE_DEFAULT_SKU || "HCORVN1SP000EA47";

async function submitOrder({ orderId, shippingInfo, designImageUrl, previewImageUrl, price, currency, quantity }) {
  const body = {
    order_id: String(orderId),
    identifier: "whisprtree",
    shipping_info: shippingInfo,
    tags: ["whisprtree-auto"],
    items: [
      {
        product_id: 1,
        sku: DEFAULT_MERCHIZE_SKU,
        merchize_sku: DEFAULT_MERCHIZE_SKU,
        quantity: quantity || 1,
        price: price,
        currency: currency || "USD",
        image: previewImageUrl,
        design_front: designImageUrl,
      },
    ],
  };

  const res = await fetch(`${BASE}/order/external/orders/catalog`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${TOKEN}`,
    },
    body: JSON.stringify(body),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new Error(`Merchize API error (${res.status}): ${JSON.stringify(json)}`);
  }
  return json;
}

module.exports = { submitOrder, DEFAULT_MERCHIZE_SKU };
