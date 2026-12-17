const http = require("node:http");
const zlib = require("node:zlib");

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.GEMINI_API_KEY;
const ALLOWED_MODELS = new Set(["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
const DEFAULT_MODEL = "gemini-3.5-flash-lite";

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function createPngBuffer(width, height, bgRgb, fgRgb) {
  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height);
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.26;
  const borderPad = Math.max(4, Math.floor(Math.min(width, height) * 0.08));

  for (let y = 0; y < height; y++) {
    const rowStart = y * rowSize;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 3;
      const inInnerBorder =
        x >= borderPad &&
        x < width - borderPad &&
        y >= borderPad &&
        y < height - borderPad &&
        (x < borderPad + 4 || x >= width - borderPad - 4 || y < borderPad + 4 || y >= height - borderPad - 4);
      const dx = Math.abs(x - cx) / radius;
      const dy = Math.abs(y - cy) / radius;
      const inDiamond = dx + dy <= 1.0;

      if (inDiamond || inInnerBorder) {
        raw[idx] = fgRgb[0];
        raw[idx + 1] = fgRgb[1];
        raw[idx + 2] = fgRgb[2];
      } else {
        raw[idx] = bgRgb[0];
        raw[idx + 1] = bgRgb[1];
        raw[idx + 2] = bgRgb[2];
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0))
  ]);
}

const PNG_192 = createPngBuffer(192, 192, [23, 26, 32], [56, 189, 248]);
const PNG_512 = createPngBuffer(512, 512, [23, 26, 32], [56, 189, 248]);

const HTML = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#171a20" />
  <meta name="mobile-web-app-capable" content="yes" />
  <link rel="manifest" href="/manifest.json" />
  <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
  <link rel="apple-touch-icon" href="/icon-192.png" />
  <title>Zelin</title>
  <style>
    :root {
      --accent: #38bdf8;
      --accent-rgb: 56, 189, 248;
      --accent-soft: rgba(var(--accent-rgb), 0.14);
      --accent-glow: rgba(var(--accent-rgb), 0.28);

      --bg: #171a20;
      --surface: #222630;
      --surface-2: #2a2f3b;
      --border: #383f4f;
      --text: #f3f5f8;
      --text-sub: #a6b0c2;
      --ai-bubble: #232833;
      --shadow: 0 16px 40px rgba(0, 0, 0, 0.34);
    }

    body.light {
      --bg: #f3f5f9;
      --surface: #ffffff;
      --surface-2: #eef2f7;
      --border: #d5dce7;
      --text: #151922;
      --text-sub: #5c6678;
      --ai-bubble: #f1f4f9;
      --shadow: 0 12px 30px rgba(15, 23, 42, 0.07);
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
      background:
        radial-gradient(circle at 50% -10%, var(--accent-soft), transparent 55%),
        var(--bg);
      color: var(--text);
      min-height: 100dvh;
      display: flex;
      justify-content: center;
      transition: background 0.25s ease, color 0.25s ease;
    }

    button, input, select, textarea {
      font-family: inherit;
    }

    #splash {
      position: fixed;
      inset: 0;
      z-index: 100;
      background:
        radial-gradient(circle at 50% 35%, var(--accent-soft), transparent 60%),
        var(--bg);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 14px;
      transition: opacity 0.35s ease, visibility 0.35s ease;
    }

    #splash.hide {
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
    }

    .splash-mark {
      width: 82px;
      height: 82px;
      border-radius: 26px;
      background: var(--surface);
      border: 2px solid var(--accent);
      box-shadow: 0 0 0 8px var(--accent-soft), 0 18px 40px var(--accent-glow);
      display: grid;
      place-items: center;
      color: var(--accent);
      animation: breathe 1.8s ease-in-out infinite;
    }

    @keyframes breathe {
      0%, 100% { transform: translateY(0) scale(1); }
      50% { transform: translateY(-3px) scale(1.03); }
    }

    .splash-name {
      font-size: 26px;
      font-weight: 700;
      letter-spacing: -0.02em;
    }

    .splash-tag {
      font-size: 13px;
      color: var(--text-sub);
    }

    .splash-track {
      width: 148px;
      height: 3px;
      border-radius: 999px;
      background: var(--surface-2);
      overflow: hidden;
      margin-top: 4px;
    }

    .splash-fill {
      width: 48%;
      height: 100%;
      border-radius: 999px;
      background: var(--accent);
      animation: sweep 1.35s ease-in-out infinite;
    }

    @keyframes sweep {
      0% { transform: translateX(-110%); }
      100% { transform: translateX(260%); }
    }

    .shell {
      width: 100%;
      max-width: 540px;
      min-height: 100dvh;
      display: flex;
      flex-direction: column;
      position: relative;
    }

    .topbar {
      position: sticky;
      top: 0;
      z-index: 20;
      height: 62px;
      padding: 0 14px;
      background: color-mix(in srgb, var(--surface) 88%, transparent);
      backdrop-filter: blur(14px);
      border-bottom: 1.5px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .hdr-btn {
      width: 40px;
      height: 40px;
      border-radius: 13px;
      border: 1.5px solid var(--border);
      background: var(--surface-2);
      color: var(--text);
      display: grid;
      place-items: center;
      cursor: pointer;
      transition: border-color 0.2s, background 0.2s, transform 0.12s;
    }

    .hdr-btn:hover {
      border-color: var(--accent);
      background: var(--accent-soft);
    }

    .hdr-btn:active {
      transform: scale(0.96);
    }

    .brand-center {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      max-width: 68%;
    }

    .brand-row {
      display: flex;
      align-items: center;
      gap: 7px;
      font-weight: 700;
      font-size: 16px;
      letter-spacing: -0.01em;
      width: 100%;
      justify-content: center;
    }

    #threadTitle {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--accent);
      box-shadow: 0 0 0 3px var(--accent-soft);
      flex-shrink: 0;
    }

    .brand-sub {
      font-size: 11.5px;
      color: var(--text-sub);
    }

    .messages {
      flex: 1;
      padding: 18px 14px 24px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      overflow-y: auto;
    }

    .empty-state {
      margin: auto 0;
      text-align: center;
      padding: 24px 16px;
      color: var(--text-sub);
      font-size: 13.5px;
      line-height: 1.5;
    }

    .bubble {
      max-width: 84%;
      padding: 12px 15px;
      border-radius: 18px;
      font-size: 14px;
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: break-word;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08);
    }

    .bubble.ai {
      align-self: flex-start;
      background: var(--ai-bubble);
      border: 1.5px solid var(--border);
      border-bottom-left-radius: 6px;
    }

    .bubble.user {
      align-self: flex-end;
      background: var(--accent);
      color: #0b111a;
      font-weight: 500;
      border-bottom-right-radius: 6px;
    }

    .attachment-preview {
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 10px;
      padding: 8px 12px;
      border-radius: 14px;
      background: var(--surface-2);
      border: 1.5px solid var(--accent);
      font-size: 12.5px;
    }

    .attachment-preview.open {
      display: flex;
    }

    .composer {
      position: sticky;
      bottom: 0;
      z-index: 20;
      padding: 10px 14px 16px;
      background: color-mix(in srgb, var(--surface) 92%, transparent);
      backdrop-filter: blur(14px);
      border-top: 1.5px solid var(--border);
    }

    .plus-drawer {
      display: none;
      gap: 10px;
      margin-bottom: 10px;
      padding: 10px;
      border-radius: 16px;
      background: var(--surface-2);
      border: 1.5px solid var(--accent);
      box-shadow: var(--shadow);
    }

    .plus-drawer.open {
      display: flex;
    }

    .plus-item {
      flex: 1;
      padding: 11px 12px;
      border-radius: 12px;
      border: 1.5px solid var(--border);
      background: var(--surface);
      color: var(--text);
      font-size: 13px;
      font-weight: 600;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      cursor: pointer;
      transition: border-color 0.2s, transform 0.12s;
    }

    .plus-item:hover {
      border-color: var(--accent);
    }

    .plus-item:active {
      transform: scale(0.98);
    }

    .bar {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 8px 6px 6px;
      border-radius: 22px;
      background: var(--surface-2);
      border: 1.5px solid var(--border);
      transition: border-color 0.2s, box-shadow 0.2s;
    }

    .bar:focus-within {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px var(--accent-soft);
    }

    .plus-btn {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      border: 1.5px solid var(--accent);
      background: var(--accent-soft);
      color: var(--accent);
      display: grid;
      place-items: center;
      cursor: pointer;
      flex-shrink: 0;
      transition: transform 0.2s;
    }

    .plus-btn.rotated {
      transform: rotate(45deg);
    }

    .msg-field {
      flex: 1;
      min-width: 0;
      border: none;
      outline: none;
      background: transparent;
      color: var(--text);
      font-size: 14px;
      padding: 6px 4px;
    }

    .msg-field::placeholder {
      color: var(--text-sub);
    }

    .mic-btn {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      border: 1.5px solid var(--border);
      background: var(--surface);
      color: var(--text-sub);
      display: grid;
      place-items: center;
      cursor: pointer;
      flex-shrink: 0;
      transition: color 0.2s, border-color 0.2s, background 0.2s;
    }

    .mic-btn:hover {
      color: var(--text);
      border-color: var(--accent);
      background: var(--accent-soft);
    }

    .send-btn {
      height: 36px;
      padding: 0 15px;
      border-radius: 18px;
      border: none;
      background: var(--accent);
      color: #0b111a;
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
      flex-shrink: 0;
      transition: transform 0.12s;
    }

    .send-btn:active {
      transform: scale(0.96);
    }

    .scrim {
      position: fixed;
      inset: 0;
      z-index: 40;
      background: rgba(9, 12, 18, 0.55);
      backdrop-filter: blur(2px);
      display: none;
    }

    .scrim.open {
      display: block;
    }

    .side-drawer {
      position: fixed;
      top: 0;
      left: 0;
      bottom: 0;
      width: 280px;
      max-width: 82vw;
      z-index: 50;
      background: var(--surface);
      border-right: 1.5px solid var(--accent);
      padding: 18px 14px;
      transform: translateX(-100%);
      transition: transform 0.25s ease;
      display: flex;
      flex-direction: column;
      gap: 12px;
      box-shadow: var(--shadow);
    }

    .side-drawer.open {
      transform: translateX(0);
    }

    .drawer-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--border);
    }

    .drawer-title {
      font-size: 15px;
      font-weight: 700;
    }

    .thread-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      overflow-y: auto;
    }

    .thread {
      padding: 11px 12px;
      border-radius: 13px;
      border: 1.5px solid var(--border);
      background: var(--surface-2);
      font-size: 13.5px;
      cursor: pointer;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      transition: border-color 0.2s, background 0.2s;
    }

    .thread.active {
      border-color: var(--accent);
      background: var(--accent-soft);
      font-weight: 600;
    }

    .settings-screen {
      position: fixed;
      inset: 0;
      z-index: 60;
      background: var(--bg);
      display: none;
      flex-direction: column;
      overflow-y: auto;
    }

    .settings-screen.open {
      display: flex;
    }

    .settings-body {
      width: 100%;
      max-width: 540px;
      margin: 0 auto;
      padding: 18px 14px 36px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .panel-card {
      background: var(--surface);
      border: 1.5px solid var(--border);
      border-radius: 18px;
      padding: 15px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      box-shadow: var(--shadow);
    }

    .panel-card h2 {
      font-size: 14px;
      font-weight: 700;
      color: var(--accent);
    }

    .chip-btn {
      padding: 7px 12px;
      border-radius: 10px;
      border: 1.5px solid var(--accent);
      background: var(--accent-soft);
      color: var(--text);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }

    .opt-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 13.5px;
    }

    .palette {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .dot-btn {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      border: 2px solid transparent;
      cursor: pointer;
      transition: transform 0.15s;
    }

    .dot-btn.picked {
      border-color: var(--text);
      transform: scale(1.12);
    }

    .custom-color {
      width: 34px;
      height: 30px;
      border: none;
      background: transparent;
      cursor: pointer;
    }

    .field-label {
      font-size: 12.5px;
      color: var(--text-sub);
      margin-bottom: 6px;
      display: block;
    }

    .ai-select, .ai-textarea {
      width: 100%;
      border-radius: 12px;
      border: 1.5px solid var(--border);
      background: var(--surface-2);
      color: var(--text);
      font-size: 13.5px;
      padding: 10px 12px;
      outline: none;
    }

    .ai-select:focus, .ai-textarea:focus {
      border-color: var(--accent);
    }

    .ai-textarea {
      min-height: 88px;
      resize: vertical;
      line-height: 1.45;
    }
  </style>
</head>
<body>
  <div id="splash">
    <div class="splash-mark">
      <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4L12 3z"/>
      </svg>
    </div>
    <div class="splash-name">Zelin</div>
    <div class="splash-tag">Hızlı ve sade asistan</div>
    <div class="splash-track"><div class="splash-fill"></div></div>
  </div>

  <div class="scrim" id="scrim"></div>

  <aside class="side-drawer" id="drawer">
    <div class="drawer-top">
      <span class="drawer-title">Sohbetler</span>
      <button class="chip-btn" id="newThreadBtn" type="button">+ Yeni</button>
    </div>
    <div class="thread-list" id="threadList"></div>
  </aside>

  <section class="settings-screen" id="settingsScreen">
    <header class="topbar">
      <button class="hdr-btn" id="backBtn" type="button" title="Geri Dön">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="15 18 9 12 15 6"/>
        </svg>
      </button>

      <div class="brand-center">
        <div class="brand-row">
          <span class="status-dot"></span>
          <span>Ayarlar</span>
        </div>
        <div class="brand-sub">Tema, model ve Zelin özelleştirme</div>
      </div>

      <button class="chip-btn" id="replaySplashBtn" type="button">Açılış</button>
    </header>

    <div class="settings-body">
      <div class="panel-card">
        <h2>Görünüm ve Çizgi Rengi</h2>

        <div class="opt-row">
          <span>Tema Modu</span>
          <button class="chip-btn" id="modeBtn" type="button">Beyaz Mod</button>
        </div>

        <div>
          <span class="field-label">Çizgi Rengi</span>
          <div class="palette" id="paletteBox">
            <button class="dot-btn picked" type="button" data-color="#38bdf8" style="background:#38bdf8"></button>
            <button class="dot-btn" type="button" data-color="#34d399" style="background:#34d399"></button>
            <button class="dot-btn" type="button" data-color="#fbbf24" style="background:#fbbf24"></button>
            <button class="dot-btn" type="button" data-color="#f472b6" style="background:#f472b6"></button>
            <button class="dot-btn" type="button" data-color="#a78bfa" style="background:#a78bfa"></button>
            <input type="color" class="custom-color" id="customColorInput" value="#38bdf8" title="Özel renk" />
          </div>
        </div>
      </div>

      <div class="panel-card">
        <h2>Yapay Zekayı Özelleştirme</h2>

        <div>
          <label class="field-label" for="aiModel">Model</label>
          <select class="ai-select" id="aiModel">
            <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
            <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
          </select>
        </div>

        <div>
          <label class="field-label" for="aiTone">Yanıt Üslubu</label>
          <select class="ai-select" id="aiTone">
            <option value="Kısa ve hızlı">Kısa ve hızlı</option>
            <option value="Dengeli ve net">Dengeli ve net</option>
            <option value="Samimi ve akıcı">Samimi ve akıcı</option>
            <option value="Detaylı ve öğretici">Detaylı ve öğretici</option>
          </select>
        </div>

        <div>
          <label class="field-label" for="aiPrompt">Zelin İçin Özel Talimat</label>
          <textarea class="ai-textarea" id="aiPrompt" placeholder="Örneğin: Cevapları sade ver, adım adım açıkla, örneklerle anlat..."></textarea>
        </div>
      </div>
    </div>
  </section>

  <div class="shell">
    <header class="topbar">
      <button class="hdr-btn" id="openDrawerBtn" type="button" title="Sohbetler">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" str
        oke-width="2" stroke-linecap="round">
          <line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>
        </svg>
      </button>

      <div class="brand-center">
        <div class="brand-row">
          <span class="status-dot"></span>
          <span id="threadTitle">Yeni Sohbet</span>
        </div>
        <div class="brand-sub" id="aiModeLabel">gemini-3.5-flash-lite • Kısa ve hızlı</div>
      </div>

      <button class="hdr-btn" id="openSettingsBtn" type="button" title="Ayarlar">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
        </svg>
      </button>
    </header>

    <main class="messages" id="messages"></main>

    <input type="file" id="pickGallery" accept="image/*" hidden />
    <input type="file" id="pickCamera" accept="image/*" capture="environment" hidden />

    <div class="composer">
      <div class="attachment-preview" id="attachmentBar">
        <span id="attachmentLabel">Dosya seçildi</span>
        <button class="chip-btn" id="clearAttachBtn" type="button">Kaldır</button>
      </div>

      <div class="plus-drawer" id="plusDrawer">
        <button class="plus-item" id="cameraBtn" type="button">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>
          </svg>
          <span>Kamera</span>
        </button>
        <button class="plus-item" id="galleryBtn" type="button">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>
          </svg>
          <span>Fotoğraflar</span>
        </button>
      </div>

      <div class="bar">
        <button class="plus-btn" id="plusBtn" type="button" title="Kamera ve Fotoğraflar">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round">
            <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
        </button>

        <input class="msg-field" id="msgField" type="text" placeholder="Bir mesaj yaz..." />

        <button class="mic-btn" id="micBtn" type="button" title="Sesli Yaz">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><line x1="12" y1="19" x2="12" y2="22"/>
          </svg>
        </button>

        <button class="send-btn" id="sendBtn" type="button">Gönder</button>
      </div>
    </div>
  </div>

  <script>
    (function () {
      function $(id) {
        return document.getElementById(id);
      }

      function hideSplash() {
        var sp = $("splash");
        if (sp) sp.classList.add("hide");
      }

      function triggerSplash() {
        closeDrawer();
        closeSettings();
        var sp = $("splash");
        if (!sp) return;
        sp.classList.remove("hide");
        setTimeout(hideSplash, 1000);
      }

      setTimeout(hideSplash, 1000);

      if ("serviceWorker" in navigator) {
        window.addEventListener("load", function () {
          navigator.serviceWorker.register("/sw.js").catch(function () {});
        });
      }

      var pendingFile = null;
      var threadCounter = 1;
      var threads = [{ id: "t-1", title: "Yeni Sohbet", topicSet: false, msgs: [] }];
      var activeId = "t-1";

      function getCurrentThread() {
        for (var i = 0; i < threads.length; i++) {
          if (threads[i].id === activeId) return threads[i];
        }
        return threads[0];
      }

      function makeTitle(raw) {
        var clean = String(raw || "").split(" ").filter(Boolean).join(" ").trim();
        if (!clean) return "Görsel Sohbet";
        return clean.length > 28 ? clean.slice(0, 28).trim() + "..." : clean;
      }

      function renderThreads() {
        var list = $("threadList");
        if (!list) return;
        list.innerHTML = "";
        for (var i = 0; i < threads.length; i++) {
          (function (t) {
            var item = document.createElement("div");
            item.className = "thread" + (t.id === activeId ? " active" : "");
            item.textContent = t.title;
            item.addEventListener("click", function () {
              activeId = t.id;
              closeDrawer();
              renderThreads();
              renderMessages();
            });
            list.appendChild(item);
          })(threads[i]);
        }
      }

      function renderMessages() {
        var current = getCurrentThread();
        var titleEl = $("threadTitle");
        var box = $("messages");
        if (titleEl) titleEl.textContent = current.title;
        if (!box) return;
        box.innerHTML = "";

        if (!current.msgs.length) {
          var empty = document.createElement("div");
          empty.className = "empty-state";
          empty.textContent = "Bu sohbet için yeni sayfa açıldı. Yazdığın ilk konuya göre sohbet başlığı otomatik ayarlanır.";
          box.appendChild(empty);
        } else {
          for (var i = 0; i < current.msgs.length; i++) {
            var b = document.createElement("div");
            b.className = "bubble " + current.msgs[i].who;
            b.textContent = current.msgs[i].text;
            box.appendChild(b);
          }
        }
        box.scrollTop = box.scrollHeight;
      }

      function openDrawer() {
        var sc = $("scrim");
        var dr = $("drawer");
        if (sc) sc.classList.add("open");
        if (dr) dr.classList.add("open");
        renderThreads();
      }

      function closeDrawer() {
        var sc = $("scrim");
        var dr = $("drawer");
        if (sc) sc.classList.remove("open");
        if (dr) dr.classList.remove("open");
      }

      function openSettings() {
        closeDrawer();
        var ss = $("settingsScreen");
        if (ss) ss.classList.add("open");
      }

      function closeSettings() {
        var ss = $("settingsScreen");
        if (ss) ss.classList.remove("open");
      }

      function createNewThread() {
        threadCounter += 1;
        var nt = { id: "t-" + Date.now() + "-" + threadCounter, title: "Yeni Sohbet", topicSet: false, msgs: [] };
        threads.unshift(nt);
        activeId = nt.id;
        closeDrawer();
        renderThreads();
        renderMessages();
        var inp = $("msgField");
        if (inp) inp.focus();
      }

      function togglePlus() {
        var pd = $("plusDrawer");
        var pb = $("plusBtn");
        if (pd) pd.classList.toggle("open");
        if (pb) pb.classList.toggle("rotated");
      }

      function toggleTheme() {
        document.body.classList.toggle("light");
        var isLight = document.body.classList.contains("light");
        var btn = $("modeBtn");
        if (btn) btn.textContent = isLight ? "Koyu Mod" : "Beyaz Mod";
        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute("content", isLight ? "#f3f5f9" : "#171a20");
      }

      function setAccent(hex, btnEl) {
        if (!hex) return;
        document.documentElement.style.setProperty("--accent", hex);
        var clean = String(hex).replace("#", "");
        var r = parseInt(clean.slice(0, 2), 16) || 56;
        var g = parseInt(clean.slice(2, 4), 16) || 189;
        var b = parseInt(clean.slice(4, 6), 16) || 248;
        document.documentElement.style.setProperty("--accent-rgb", r + ", " + g + ", " + b);
        var dots = document.querySelectorAll(".dot-btn");
        for (var i = 0; i < dots.length; i++) dots[i].classList.remove("picked");
        if (btnEl) btnEl.classList.add("picked");
      }

      function updateSummary() {
        var m = $("aiModel") ? $("aiModel").value : "gemini-3.5-flash-lite";
        var t = $("aiTone") ? $("aiTone").value : "Kısa ve hızlı";
        var p = $("aiPrompt") ? $("aiPrompt").value.trim() : "";
        var lbl = $("aiModeLabel");
        if (lbl) lbl.textContent = m + " • " + t + (p ? " • Özel" : "");
      }

      function clearFile() {
        pendingFile = null;
        if ($("pickGallery")) $("pickGallery").value = "";
        if ($("pickCamera")) $("pickCamera").value = "";
        if ($("attachmentBar")) $("attachmentBar").classList.remove("open");
      }

      function handleFileChange(input, tag) {
        var file = input && input.files && input.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          var base64 = String(reader.result || "").split(",")[1];
          if (!base64) return;
          pendingFile = { name: file.name, mimeType: file.type || "image/jpeg", data: base64, tag: tag };
          if ($("attachmentLabel")) $("attachmentLabel").textContent = tag + ": " + file.name;
          if ($("attachmentBar")) $("attachmentBar").classList.add("open");
          if ($("plusDrawer")) $("plusDrawer").classList.remove("open");
          if ($("plusBtn")) $("plusBtn").classList.remove("rotated");
        };
        reader.readAsDataURL(file);
      }

      function startVoiceInput() {
        var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        var t = getCurrentThread();
        if (!SR) {
          t.msgs.push({ who: "ai", text: "Bu tarayıcıda sesli yazma desteklenmiyor; mesajını metin olarak yazabilirsin." });
          renderMessages();
          return;
        }
        var rec = new SR();
        rec.lang = "tr-TR";
        rec.onresult = function (ev) {
          var text = (ev && ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript) || "";
          var inp = $("msgField");
          if (inp) {
            inp.value = (inp.value + " " + text).trim();
            inp.focus();
          }
        };
        rec.start();
      }

      function sendChat() {
        var inp = $("msgField");
        var sendBtn = $("sendBtn");
        var rawText = inp ? inp.value.trim() : "";
        if (!rawText && !pendingFile) return;

        var thread = getCurrentThread();
        var displayUser = pendingFile
          ? (rawText ? rawText + " [" + pendingFile.tag + ": " + pendingFile.name + "]" : "[" + pendingFile.tag + ": " + pendingFile.name + "]")
          : rawText;

        if (!thread.topicSet) {
          thread.title = makeTitle(displayUser);
          thread.topicSet = true;
          renderThreads();
        }

        thread.msgs.push({ who: "user", text: displayUser });
        var payload = {
          message: rawText || "Bu görseli incele ve açıkla.",
          model: $("aiModel") ? $("aiModel").value : "gemini-3.5-flash-lite",
          tone: $("aiTone") ? $("aiTone").value : "Kısa ve hızlı",
          customInstruction: $("aiPrompt") ? $("aiPrompt").value.trim() : "",
          image: pendingFile ? { mimeType: pendingFile.mimeType, data: pendingFile.data } : null
        };

        if (inp) inp.value = "";
        clearFile();
        if ($("plusDrawer")) $("plusDrawer").classList.remove("open");
        if ($("plusBtn")) $("plusBtn").classList.remove("rotated");
        if (sendBtn) sendBtn.disabled = true;

        var waitingIndex = thread.msgs.push({ who: "ai", text: "Düşünüyor..." }) - 1;
        renderMessages();

        fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            thread.msgs[waitingIndex].text = d.reply || d.error || "Yanıt alınamadı.";
            renderMessages();
          })
          .catch(function () {
            thread.msgs[waitingIndex].text = "Sunucuya bağlanılamadı. Bağlantını kontrol edip tekrar dene.";
            renderMessages();
          })
          .finally(function () {
            if (sendBtn) sendBtn.disabled = false;
          });
      }

      if ($("openDrawerBtn")) $("openDrawerBtn").addEventListener("click", openDrawer);
      if ($("scrim")) $("scrim").addEventListener("click", closeDrawer);
      if ($("newThreadBtn")) $("newThreadBtn").addEventListener("click", createNewThread);
      if ($("openSettingsBtn")) $("openSettingsBtn").addEventListener("click", openSettings);
      if ($("backBtn")) $("backBtn").addEventListener("click", closeSettings);
      if ($("replaySplashBtn")) $("replaySplashBtn").addEventListener("click", triggerSplash);
      if ($("modeBtn")) $("modeBtn").addEventListener("click", toggleTheme);
      if ($("plusBtn")) $("plusBtn").addEventListener("click", togglePlus);
      if ($("sendBtn")) $("sendBtn").addEventListener("click", sendChat);
      if ($("micBtn")) $("micBtn").addEventListener("click", startVoiceInput);
      if ($("clearAttachBtn")) $("clearAttachBtn").addEventListener("click", clearFile);

      if ($("cameraBtn")) {
        $("cameraBtn").addEventListener("click", function () {
          if ($("pickCamera")) $("pickCamera").click();
        });
      }
      if ($("galleryBtn")) {
        $("galleryBtn").addEventListener("click", function () {
          if ($("pickGallery")) $("pickGallery").click();
        });
      }
      if ($("pickCamera")) {
        $("pickCamera").addEventListener("change", function () {
          handleFileChange(this, "Kamera");
        });
      }
      if ($("pickGallery")) {
        $("pickGallery").addEventListener("change", function () {
          handleFileChange(this, "Fotoğraf");
        });
      }
      if ($("customColorInput")) {
        $("customColorInput").addEventListener("change", function () {
          setAccent(this.value, null);
        });
      }

      var paletteBox = $("paletteBox");
      if (paletteBox) {
        paletteBox.addEventListener("click", function (ev) {
          var btn = ev.target && ev.target.closest ? ev.target.closest(".dot-btn") : null;
          if (btn) setAccent(btn.getAttribute("data-color"), btn);
        });
      }

      if ($("aiModel")) $("aiModel").addEventListener("change", updateSummary);
      if ($("aiTone")) $("aiTone").addEventListener("change", updateSummary);
      if ($("aiPrompt")) $("aiPrompt").addEventListener("input", updateSummary);

      if ($("msgField")) {
        $("msgField").addEventListener("keydown", function (ev) {
          if (ev.key === "Enter") sendChat();
        });
      }

      renderThreads();
      renderMessages();
    })();
  </script>
</body>
</html>`;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://" + (req.headers.host || "localhost"));

  if (req.method === "GET" && url.pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(HTML);
  }

  if (req.method === "GET" && url.pathname === "/icon-192.png") {
    res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" });
    return res.end(PNG_192);
  }

  if (req.method === "GET" && url.pathname === "/icon-512.png") {
    res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" });
    return res.end(PNG_512);
  }

  if (req.method === "GET" && url.pathname === "/manifest.json") {
    res.writeHead(200, { "Content-Type": "application/manifest+json; charset=utf-8" });
    return res.end(JSON.stringify({
      name: "Zelin",
      short_name: "Zelin",
      description: "Hızlı ve sade yapay zeka sohbet asistanı",
      start_url: "/",
      scope: "/",
      display: "standalone",
      orientation: "portrait",
      background_color: "#171a20",
      theme_color: "#171a20",
      icons: [
        {
          src: "/icon-192.png",
          sizes: "192x192",
          type: "image/png",
          purpose: "any"
        },
        {
          src: "/icon-512.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "any maskable"
        }
      ]
    }));
  }

  if (req.method === "GET" && url.pathname === "/sw.js") {
    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
    return res.end(
      'self.addEventListener("install", () => self.skipWaiting());' +
      'self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));' +
      'self.addEventListener("fetch", () => {});'
    );
  }

  if (req.method === "POST" && url.pathname === "/api/chat") {
    if (!API_KEY) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify({ error: "Sunucuda GEMINI_API_KEY tanımlı değil." }));
    }

    let bodyRaw = "";
    for await (const chunk of req) {
      bodyRaw += chunk;
      if (bodyRaw.length > 10 * 1024 * 1024) {
        res.writeHead(413, { "Content-Type": "application/json; charset=utf-8" });
        return res.end(JSON.stringify({ error: "İstek boyutu çok büyük." }));
      }
    }

    let body;
    try {
      body = JSON.parse(bodyRaw || "{}");
    } catch {
      res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify({ error: "Geçersiz JSON isteği." }));
    }

    const model = ALLOWED_MODELS.has(body.model) ? body.model : DEFAULT_MODEL;
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const tone = typeof body.tone === "string" ? body.tone.trim() : "";
    const customInstruction = typeof body.customInstruction === "string" ? body.customInstruction.trim() : "";
    const isShortGreeting = /^(selam|merhaba|slm|mrb|hey|hi|sa|selamlar)[!.?]*$/i.test(message);

    const systemParts = [
      "Senin adın Zelin. Yardımcı, net ve doğal bir yapay zeka asistanısın.",
      isShortGreeting
        ? "Kullanıcı kısa bir selam verdi; sen de kısa, sıcak ve doğrudan bir selamla yanıt ver, uzun giriş yazma."
        : "Yanıtları gereksiz uzatmadan net ve anlaşılır ver."
    ];
    if (tone) systemParts.push("Yanıt üslubun: " + tone + ".");
    if (customInstruction) systemParts.push("Kullanıcının özel talimatı: " + customInstruction);

    const userParts = [];
    if (body.image && typeof body.image.data === "string" && typeof body.image.mimeType === "string") {
      userParts.push({
        inlineData: {
          mimeType: body.image.mimeType,
          data: body.image.data
        }
      });
    }
    if (message) {
      userParts.push({ text: message });
    }

    if (userParts.length === 0) {
      res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify({ error: "Mesaj boş olamaz." }));
    }

    const controller = new AbortController();
    const apiTimer = setTimeout(() => controller.abort(), 18000);

    try {
      const endpoint =
        "https://generativelanguage.googleapis.com/v1beta/models/" +
        e
