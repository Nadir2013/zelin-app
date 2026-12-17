const http = require("node:http");

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.GEMINI_API_KEY;
const ALLOWED_MODELS = new Set(["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
const DEFAULT_MODEL = "gemini-3.5-flash-lite";

const HTML = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#171a20" />
  <link rel="manifest" href="/manifest.json" />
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
      animation: splashAutoHide 0.35s ease 1.2s forwards;
    }

    @keyframes splashAutoHide {
      to {
        opacity: 0;
        visibility: hidden;
        pointer-events: none;
      }
    }

    #splash.hide {
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      animation: none;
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

  <div class="scrim" id="scrim" onclick="closeAll()"></div>

  <aside class="side-drawer" id="drawer">
    <div class="drawer-top">
      <span class="drawer-title">Sohbetler</span>
      <button class="chip-btn" type="button" onclick="createThread()">+ Yeni</button>
    </div>
    <div class="thread-list" id="threadList"></div>
  </aside>

  <section class="settings-screen" id="settingsScreen">
    <header class="topbar">
      <button class="hdr-btn" title="Geri Dön" onclick="closeSettings()">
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

      <button class="chip-btn" onclick="showSplash()">Açılış</button>
    </header>

    <div class="settings-body">
      <div class="panel-card">
        <h2>Görünüm ve Çizgi Rengi</h2>

        <div class="opt-row">
          <span>Tema Modu</span>
          <button class="chip-btn" id="modeBtn" onclick="switchMode()">Beyaz Mod</button>
        </div>

        <div>
          <span class="field-label">Çizgi Rengi</span>
          <div class="palette">
            <button class="dot-btn picked" style="background:#38bdf8" onclick="pickColor('#38bdf8', this)"></button>
            <button class="dot-btn" style="background:#34d399" onclick="pickColor('#34d399', this)"></button>
            <button class="dot-btn" style="background:#fbbf24" onclick="pickColor('#fbbf24', this)"></button>
            <button class="dot-btn" style="background:#f472b6" onclick="pickColor('#f472b6', this)"></button>
            <button class="dot-btn" style="background:#a78bfa" onclick="pickColor('#a78bfa', this)"></button>
            <input type="color" class="custom-color" value="#38bdf8" title="Özel renk" onchange="pickColor(this.value)" />
          </div>
        </div>
      </div>

      <div class="panel-card">
        <h2>Yapay Zekayı Özelleştirme</h2>

        <div>
          <label class="field-label" for="aiModel">Model</label>
          <select class="ai-select" id="aiModel" onchange="updateAiSummary()">
            <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
            <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
          </select>
        </div>

        <div>
          <label class="field-label" for="aiTone">Yanıt Üslubu</label>
          <select class="ai-select" id="aiTone" onchange="updateAiSummary()">
            <option value="Kısa ve hızlı">Kısa ve hızlı</option>
            <option value="Dengeli ve net">Dengeli ve net</option>
            <option value="Samimi ve akıcı">Samimi ve akıcı</option>
            <option value="Detaylı ve öğretici">Detaylı ve öğretici</option>
          </select>
        </div>

        <div>
          <label class="field-label" for="aiPrompt">Zelin İçin Özel Talimat</label>
          <textarea class="ai-textarea" id="aiPrompt" placeholder="Örneğin: Cevapları sade ver, adım adım açıkla, örneklerle anlat..." oninput="updateAiSummary()"></textarea>
        </div>
      </div>
    </div>
  </section>

  <div class="shell">
    <header class="topbar">
      <button class="hdr-btn" title="Sohbetler" onclick="openDrawer()">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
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

      <button class="hdr-btn" title="Ayarlar" onclick="openSettings()">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
        </svg>
      </button>
    </header>

    <main class="messages" id="messages"></main>

    <input type="file" id="pickGallery" accept="image/*" hidden onchange="onFile(this, 'Fotoğraf')" />
    <input type="file" id="pickCamera" accept="image/*" capture="environment" hidden onchange="onFile(this, 'Kamera')" />

    <div class="composer">
      <div class="attachment-preview" id="attachmentBar">
        <span id="attachmentLabel">Dosya seçildi</span>
        <button class="chip-btn" onclick="clearAttachment()">Kaldır</button>
      </div>

      <div class="plus-drawer" id="plusDrawer">
        <button class="plus-item" onclick="document.getElementById('pickCamera').click()">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>
          </svg>
          <span>Kamera</span>
        </button>
          <button class="plus-item" onclick="document.getElementById('pickGallery').click()">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>
          </svg>
          <span>Fotoğraflar</span>
        </button>
      </div>

      <div class="bar">
        <button class="plus-btn" id="plusBtn" title="Kamera ve Fotoğraflar" onclick="togglePlus()">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round">
            <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
        </button>

        <input class="msg-field" id="msgField" type="text" placeholder="Bir mesaj yaz..." onkeydown="if(event.key==='Enter') sendMessage()" />

        <button class="mic-btn" title="Sesli Yaz" onclick="startVoice()">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><line x1="12" y1="19" x2="12" y2="22"/>
          </svg>
        </button>

        <button class="send-btn" id="sendBtn" onclick="sendMessage()">Gönder</button>
      </div>
    </div>
  </div>

  <script>
    function hideSplashNow() {
      try {
        const el = document.getElementById("splash");
        if (el) el.classList.add("hide");
      } catch (_) {}
    }

    function showSplash() {
      try {
        closeAll();
        closeSettings();
        const el = document.getElementById("splash");
        if (!el) return;
        el.classList.remove("hide");
        setTimeout(hideSplashNow, 1100);
      } catch (_) {}
    }

    setTimeout(hideSplashNow, 1100);

    try {
      if ("serviceWorker" in navigator) {
        window.addEventListener("load", () => {
          navigator.serviceWorker.register("/sw.js").catch(() => {});
        });
      }
    } catch (_) {}

    let pendingFile = null;
    let threadCounter = 1;
    let threads = [
      { id: "t-1", title: "Yeni Sohbet", topicSet: false, msgs: [] }
    ];
    let activeThreadId = "t-1";

    function byId(id) {
      return document.getElementById(id);
    }

    function getActiveThread() {
      return threads.find(t => t.id === activeThreadId) || threads[0];
    }

    function buildTopicTitle(rawText) {
      const cleaned = String(rawText || "").split(" ").filter(Boolean).join(" ").trim();
      if (!cleaned) return "Görsel Sohbet";
      return cleaned.length > 28 ? cleaned.slice(0, 28).trim() + "..." : cleaned;
    }

    function applyTopicIfNeeded(thread, rawText) {
      if (!thread || thread.topicSet) return;
      const nextTitle = buildTopicTitle(rawText);
      thread.title = nextTitle;
      thread.topicSet = true;
      const titleEl = byId("threadTitle");
      if (titleEl && thread.id === activeThreadId) {
        titleEl.textContent = nextTitle;
      }
      renderThreads();
    }

    function renderThreads() {
      try {
        const threadList = byId("threadList");
        if (!threadList) return;
        threadList.innerHTML = "";
        threads.forEach(t => {
          const el = document.createElement("div");
          el.className = "thread" + (t.id === activeThreadId ? " active" : "");
          el.textContent = t.title;
          el.onclick = () => selectThread(t.id);
          threadList.appendChild(el);
        });
      } catch (_) {}
    }

    function renderMessages() {
      try {
        const current = getActiveThread();
        const titleEl = byId("threadTitle");
        const messages = byId("messages");
        if (titleEl) titleEl.textContent = current.title;
        if (!messages) return;
        messages.innerHTML = "";

        if (current.msgs.length === 0) {
          const empty = document.createElement("div");
          empty.className = "empty-state";
          empty.textContent = "Bu sohbet için yeni sayfa açıldı. Yazdığın ilk konuya göre sohbet başlığı otomatik ayarlanır.";
          messages.appendChild(empty);
        } else {
          current.msgs.forEach(m => {
            const div = document.createElement("div");
            div.className = "bubble " + m.who;
            div.textContent = m.text;
            messages.appendChild(div);
          });
        }
        messages.scrollTop = messages.scrollHeight;
      } catch (_) {}
    }

    function selectThread(id) {
      activeThreadId = id;
      closeAll();
      renderThreads();
      renderMessages();
    }

    function createThread() {
      threadCounter += 1;
      const newThread = {
        id: "t-" + Date.now() + "-" + threadCounter,
        title: "Yeni Sohbet",
        topicSet: false,
        msgs: []
      };
      threads.unshift(newThread);
      activeThreadId = newThread.id;
      closeAll();
      renderThreads();
      renderMessages();
      const field = byId("msgField");
      if (field) field.focus();
    }

    function closeAll() {
      const scrim = byId("scrim");
      const drawer = byId("drawer");
      if (scrim) scrim.classList.remove("open");
      if (drawer) drawer.classList.remove("open");
    }

    function openDrawer() {
      closeAll();
      renderThreads();
      const scrim = byId("scrim");
      const drawer = byId("drawer");
      if (scrim) scrim.classList.add("open");
      if (drawer) drawer.classList.add("open");
    }

    function openSettings() {
      closeAll();
      const settingsScreen = byId("settingsScreen");
      if (settingsScreen) settingsScreen.classList.add("open");
    }

    function closeSettings() {
      const settingsScreen = byId("settingsScreen");
      if (settingsScreen) settingsScreen.classList.remove("open");
    }

    function togglePlus() {
      const plusDrawer = byId("plusDrawer");
      const plusBtn = byId("plusBtn");
      if (plusDrawer) plusDrawer.classList.toggle("open");
      if (plusBtn) plusBtn.classList.toggle("rotated");
    }

    function switchMode() {
      document.body.classList.toggle("light");
      const isLight = document.body.classList.contains("light");
      const modeBtn = byId("modeBtn");
      if (modeBtn) modeBtn.textContent = isLight ? "Koyu Mod" : "Beyaz Mod";
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", isLight ? "#f3f5f9" : "#171a20");
    }

    function pickColor(hex, el) {
      document.documentElement.style.setProperty("--accent", hex);
      const clean = String(hex || "").replace("#", "");
      const r = parseInt(clean.slice(0, 2), 16) || 56;
      const g = parseInt(clean.slice(2, 4), 16) || 189;
      const b = parseInt(clean.slice(4, 6), 16) || 248;
      document.documentElement.style.setProperty("--accent-rgb", r + ", " + g + ", " + b);
      if (el) {
        document.querySelectorAll(".dot-btn").forEach(d => d.classList.remove("picked"));
        el.classList.add("picked");
      }
    }

    function updateAiSummary() {
      const model = (byId("aiModel") && byId("aiModel").value) || "gemini-3.5-flash-lite";
      const tone = (byId("aiTone") && byId("aiTone").value) || "Kısa ve hızlı";
      const extra = ((byId("aiPrompt") && byId("aiPrompt").value) || "").trim();
      const label = byId("aiModeLabel");
      if (label) label.textContent = model + " • " + tone + (extra ? " • Özel" : "");
    }

    function pushBubble(text, who = "user", save = true, targetThreadId = activeThreadId) {
      const target = threads.find(t => t.id === targetThreadId) || getActiveThread();
      if (save) {
        target.msgs.push({ who, text });
        if (who === "user") {
          applyTopicIfNeeded(target, text);
        }
      }
      if (target.id === activeThreadId) {
        const messages = byId("messages");
        if (!messages) return null;
        const empty = messages.querySelector(".empty-state");
        if (empty) empty.remove();
        const div = document.createElement("div");
        div.className = "bubble " + who;
        div.textContent = text;
        messages.appendChild(div);
        messages.scrollTop = messages.scrollHeight;
        return div;
      }
      return null;
    }

    function clearAttachment() {
      pendingFile = null;
      const g = byId("pickGallery");
      const c = byId("pickCamera");
      const bar = byId("attachmentBar");
      if (g) g.value = "";
      if (c) c.value = "";
      if (bar) bar.classList.remove("open");
    }

    function onFile(input, tag) {
      const file = input && input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = String(reader.result || "").split(",")[1];
        if (!base64) return;
        pendingFile = {
          name: file.name,
          mimeType: file.type || "image/jpeg",
          data: base64,
          tag
        };
        const label = byId("attachmentLabel");
        const bar = byId("attachmentBar");
        const plusDrawer = byId("plusDrawer");
        const plusBtn = byId("plusBtn");
        if (label) label.textContent = tag + ": " + file.name;
        if (bar) bar.classList.add("open");
        if (plusDrawer) plusDrawer.classList.remove("open");
        if (plusBtn) plusBtn.classList.remove("rotated");
      };
      reader.readAsDataURL(file);
    }

    function startVoice() {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        pushBubble("Bu tarayıcıda sesli yazma desteklenmiyor; mesajını metin olarak yazabilirsin.", "ai", false);
        return;
      }
      const rec = new SpeechRec();
      rec.lang = "tr-TR";
      rec.onresult = (e) => {
        const transcript = (e && e.results && e.results[0] && e.results[0][0] && e.results[0][0].transcript) || "";
        const field = byId("msgField");
        if (field) {
          field.value = (field.value + " " + transcript).trim();
          field.focus();
        }
      };
      rec.start();
    }

    async function sendMessage() {
      const field = byId("msgField");
      const sendBtn = byId("sendBtn");
      const text = ((field && field.value) || "").trim();
      if (!text && !pendingFile) return;

      const targetThread = getActiveThread();
      const targetThreadId = targetThread.id;

      const userSummary = pendingFile
        ? (text ? text + " [" + pendingFile.tag + ": " + pendingFile.name + "]" : "[" + pendingFile.tag + ": " + pendingFile.name + "]")
        : text;
      pushBubble(userSummary, "user", true, targetThreadId);

      const payload = {
        message: text || "Bu görseli incele ve açıkla.",
        model: (byId("aiModel") && byId("aiModel").value) || "gemini-3.5-flash-lite",
        tone: (byId("aiTone") && byId("aiTone").value) || "Kısa ve hızlı",
        customInstruction: ((byId("aiPrompt") && byId("aiPrompt").value) || "").trim(),
        image: pendingFile ? { mimeType: pendingFile.mimeType, data: pendingFile.data } : null
      };

      if (field) field.value = "";
      clearAttachment();
      const plusDrawer = byId("plusDrawer");
      const plusBtn = byId("plusBtn");
      if (plusDrawer) plusDrawer.classList.remove("open");
      if (plusBtn) plusBtn.classList.remove("rotated");
      if (sendBtn) sendBtn.disabled = true;

      const thinkingBubble = pushBubble("Düşünüyor...", "ai", false, targetThreadId);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        const data = await res.json();
        const finalReply = !res.ok
          ? ("Hata: " + (data.error || "Yanıt alınamadı."))
          : (data.reply || "Boş yanıt döndü.");
        targetThread.msgs.push({ who: "ai", text: finalReply });
        if (thinkingBubble) {
          thinkingBubble.textContent = finalReply;
        } else if (targetThread.id === activeThreadId) {
          renderMessages();
        }
      } catch (err) {
        const errText = err && err.name === "AbortError"
          ? "Sunucu geç yanıt verdi (ilk açılışta uyanıyor olabilir), tekrar dene."
          : "Sunucuya bağlanılamadı. Bağlantını kontrol edip tekrar dene.";
        if (thinkingBubble) {
          thinkingBubble.textContent = errText;
        }
      } finally {
        clearTimeout(timer);
        if (sendBtn) sendBtn.disabled = false;
        const messages = byId("messages");
        if (messages) messages.scrollTop = messages.scrollHeight;
      }
    }

    renderThreads();
    renderMessages();
  </script>
</body>
</html>`;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://" + (req.headers.host || "localhost"));

  if (req.method === "GET" && url.pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(HTML);
  }

  if (req.method === "GET" && url.pathname === "/manifest.json") {
    res.writeHead(200, { "Content-Type": "application/manifest+json; charset=utf-8" });
    return res.end(JSON.stringify({
      name: "Zelin",
      short_name: "Zelin",
      description: "Hızlı ve sade yapay zeka sohbet asistanı",
      start_url: "/",
      display: "standalone",
      background_color: "#171a20",
      theme_color: "#171a20"
    }));
  }

  if (req.method === "GET" && url.pathname === "/sw.js") {
    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
    return res.end(
      'self.addEventListener("install", () => self.skipWaiting());' +
      'self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));'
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
        encodeURIComponent(model) +
        ":generateContent?key=" +
        encodeURIComponent(API_KEY);

      const requestBody = {
        systemInstruction: {
          parts: [{ text: systemParts.join(" ") }]
        },
        contents: [
          {
            role: "user",
            parts: userParts
          }
        ]
      };

      if (isShortGreeting) {
        requestBody.generationConfig = { maxOutputTokens: 120 };
      }

      const apiRes = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify(requestBody)
      });

      const data = await apiRes.json();
      if (!apiRes.ok) {
        const errMsg = data?.error?.message || "Gemini API hatası.";
        res.writeHead(apiRes.status, { "Content-Type": "application/json; charset=utf-8" });
        return res.end(JSON.stringify({ error: errMsg }));
      }

      const reply =
        data?.candidates?.[0]?.content?.parts
          ?.map(p => p.text)
          .filter(Boolean)
          .join("\n") || "Yanıt üretilemedi.";

      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify({ reply }));
    } catch {
      res.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify({ error: "Gemini servisine ulaşılamadı veya zaman aşımına uğradı." }));
    } finally {
      clearTimeout(apiTimer);
    }
  }

  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Bulunamadı");
});

server.listen(PORT, () => {
  console.log("Zelin sunucusu çalışıyor: port " + PORT);
});
