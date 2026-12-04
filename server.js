console.log("[boot] node", process.version, "starting server.js");
process.on("uncaughtException", (err) => {
  console.error("[boot] uncaughtException:", err && err.stack || err);
  process.exit(1);
});
process.on("unhandledRejection", (err) => {
  console.error("[boot] unhandledRejection:", err && err.stack || err);
  process.exit(1);
});

require("dotenv").config();
console.log("[boot] dotenv loaded");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
console.log("[boot] core modules loaded");
const express = require("express");
console.log("[boot] express loaded");
const multer = require("multer");
console.log("[boot] multer loaded");

const db = require("./lib/db");
console.log("[boot] db loaded");
const shopify = require("./lib/shopify");
console.log("[boot] shopify loaded");
const { buildDesignPng } = require("./lib/design");
console.log("[boot] design (sharp/qrcode) loaded");
const merchize = require("./lib/merchize");
console.log("[boot] merchize loaded");
const { sendRecordingLinkEmail } = require("./lib/mailer");
console.log("[boot] mailer loaded");

const app = express();
const PORT = process.env.PORT || 3000;
const PUBLIC_BASE_URL = process.env.PUBLIC_BASE_URL;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const RECORDINGS_DIR = path.join(DATA_DIR, "recordings");
const DESIGNS_DIR = path.join(DATA_DIR, "designs");
const PRODUCT_THUMBNAIL_URL = process.env.PRODUCT_THUMBNAIL_URL ||
  "https://public-artworks.merchize.com/merchize-website/website-merchize-8078318.314680024-1792122179725.webp";

console.log("[boot] DATA_DIR =", DATA_DIR);
for (const dir of [DATA_DIR, RECORDINGS_DIR, DESIGNS_DIR]) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}
console.log("[boot] data dirs ready");

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

app.use("/static", express.static(path.join(__dirname, "public")));
app.use("/recordings", express.static(RECORDINGS_DIR));

app.post(
  "/webhooks/shopify/order-created",
  express.raw({ type: "application/json" }),
  (req, res) => {
    try {
      const hmac = req.get("X-Shopify-Hmac-Sha256");
      if (!shopify.verifyWebhook(req.body, hmac)) {
        return res.status(401).send("invalid signature");
      }
      const payload = JSON.parse(req.body.toString("utf8"));
      const info = shopify.extractOrderInfo(payload);

      const existing = db.findByShopifyOrderId(info.shopifyOrderId);
      if (existing) return res.status(200).send("already processed");

      const token = crypto.randomBytes(16).toString("hex");
      db.saveOrder(token, {
        shopify_order_id: info.shopifyOrderId,
        order_number: info.orderNumber,
        email: info.email,
        price: info.price,
        currency: info.currency,
        quantity: info.quantity,
        shipping_info: info.shippingInfo,
        status: "awaiting_recording",
      });

      const recordUrl = `${PUBLIC_BASE_URL}/r/${token}`;
      sendRecordingLinkEmail({ to: info.email, recordUrl }).catch((err) =>
        console.error("Failed to send recording email for order", info.shopifyOrderId, err)
      );

      res.status(200).send("ok");
    } catch (err) {
      console.error("Webhook error:", err);
      res.status(500).send("error");
    }
  }
);

app.use(express.json());

app.get("/r/:token", (req, res) => {
  const order = db.getOrder(req.params.token);
  if (!order) return res.status(404).send("Order link not found.");
  res.sendFile(path.join(__dirname, "public", "record.html"));
});

app.get("/api/orders/:token", (req, res) => {
  const order = db.getOrder(req.params.token);
  if (!order) return res.status(404).json({ error: "not_found" });
  res.json({
    order_number: order.order_number,
    status: order.status,
    family_name: order.family_name || "",
  });
});

app.post("/api/orders/:token/recording", upload.single("audio"), async (req, res) => {
  try {
    const token = req.params.token;
    const order = db.getOrder(token);
    if (!order) return res.status(404).json({ error: "not_found" });
    if (!req.file) return res.status(400).json({ error: "missing_audio" });

    const familyName = (req.body.family_name || "").trim().slice(0, 60) || "Our Family";

    const audioPath = path.join(RECORDINGS_DIR, `${token}.webm`);
    fs.writeFileSync(audioPath, req.file.buffer);

    const listenUrl = `${PUBLIC_BASE_URL}/l/${token}`;
    const designPng = await buildDesignPng({ familyName, listenUrl });
    const designPath = path.join(DESIGNS_DIR, `${token}.png`);
    fs.writeFileSync(designPath, designPng);
    const designImageUrl = `${PUBLIC_BASE_URL}/designs/${token}.png`;

    db.saveOrder(token, { family_name: familyName, status: "submitted_to_fulfillment" });

    const merchizeResponse = await merchize.submitOrder({
      orderId: order.order_number || order.shopify_order_id,
      shippingInfo: order.shipping_info,
      designImageUrl,
      previewImageUrl: PRODUCT_THUMBNAIL_URL,
      price: order.price,
      currency: order.currency,
      quantity: order.quantity,
    });

    db.saveOrder(token, { status: "fulfilled", merchize_order_id: merchizeResponse?.data?._id });

    res.json({ success: true });
  } catch (err) {
    console.error("Recording submission error:", err);
    res.status(500).json({ error: "server_error", message: err.message });
  }
});

app.use("/designs", express.static(DESIGNS_DIR));

app.get("/l/:token", (req, res) => {
  const order = db.getOrder(req.params.token);
  if (!order || order.status === "awaiting_recording") {
    return res.status(404).send("This message isn't ready yet.");
  }
  res.sendFile(path.join(__dirname, "public", "listen.html"));
});

app.get("/api/listen/:token", (req, res) => {
  const order = db.getOrder(req.params.token);
  if (!order) return res.status(404).json({ error: "not_found" });
  res.json({ family_name: order.family_name || "" });
});

app.get("/health", (req, res) => res.send("ok"));

console.log("[boot] about to call app.listen on port", PORT);
app.listen(PORT, () => console.log(`Whisprtree automation server listening on port ${PORT}`));
