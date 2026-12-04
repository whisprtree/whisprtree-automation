// Builds the print-ready artwork for one order: family name + QR code,
// laid out on the HCORVN canvas (2640x1532px, measured from Merchize's own
// design tool for this product — see README for how that was found).
const QRCode = require("qrcode");
const sharp = require("sharp");

const CANVAS_W = 2640;
const CANVAS_H = 1532;

function escapeXml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function buildDesignPng({ familyName, listenUrl }) {
  const qrPngBuffer = await QRCode.toBuffer(listenUrl, {
    errorCorrectionLevel: "H",
    margin: 1,
    width: 560,
    color: { dark: "#2b2420", light: "#00000000" },
  });

  const safeName = escapeXml(familyName || "Our Family");
  const qrSize = 560;
  const qrX = CANVAS_W - qrSize - 160;
  const qrY = (CANVAS_H - qrSize) / 2 - 40;

  const svg = `
  <svg width="${CANVAS_W}" height="${CANVAS_H}" viewBox="0 0 ${CANVAS_W} ${CANVAS_H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fbf3e7"/>
        <stop offset="100%" stop-color="#f3e4cc"/>
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="${CANVAS_W}" height="${CANVAS_H}" fill="url(#bg)"/>
    <rect x="36" y="36" width="${CANVAS_W - 72}" height="${CANVAS_H - 72}" fill="none"
          stroke="#8a6d3b" stroke-width="6" rx="28"/>
    <rect x="58" y="58" width="${CANVAS_W - 116}" height="${CANVAS_H - 116}" fill="none"
          stroke="#8a6d3b" stroke-width="2" rx="20"/>

    <text x="120" y="480" font-family="Georgia, 'Times New Roman', serif" font-size="64"
          fill="#6b4f27" letter-spacing="6">MERRY CHRISTMAS</text>

    <text x="120" y="680" font-family="Georgia, 'Times New Roman', serif" font-size="150"
          font-weight="bold" fill="#3a2a14">${safeName}</text>

    <text x="120" y="860" font-family="Georgia, 'Times New Roman', serif" font-size="46"
          fill="#7a5c30" font-style="italic">Scan the code to hear our voices</text>

    <rect x="${qrX - 40}" y="${qrY - 40}" width="${qrSize + 80}" height="${qrSize + 80}"
          fill="#fffdf8" stroke="#8a6d3b" stroke-width="4" rx="24"/>
  </svg>`;

  const qrOverlay = { input: qrPngBuffer, left: Math.round(qrX), top: Math.round(qrY) };

  const png = await sharp(Buffer.from(svg))
    .composite([qrOverlay])
    .png()
    .toBuffer();

  return png;
}

module.exports = { buildDesignPng, CANVAS_W, CANVAS_H };
