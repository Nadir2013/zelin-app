const http = require("http");

const PORT = process.env.PORT || 10000;
const API_KEY = process.env.GEMINI_API_KEY || "";

const HTML = `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Zelin</title>
<style>
:root{--bg:#050507;--s:#0f0f14;--l:#1e1e28;--t:#f1f1f5;--a:#7c8cff}
*{box-sizing:border-box;margin:0}
html,body{height:100%;background:var(--bg);color:var(--t);font-family:system-ui,-apple-system,sans-serif;overflow:hidden}
button,textarea,select{font:inherit;color:inherit}
button{background:none;border:0;cursor:pointer}
#app{height:100%;max-width:780px;margin:0 auto;display:flex;flex-direction:column}
header{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid var(--l);background:var(--s)}
.brand{display:flex;align-items:center;gap:8px;font-weight:800;font-size:17px}
.dot{width:9px;height:9px;border-radius:50%;background:var(--a)}
main{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:12px}
.msg{max-width:88%;line-height:1.5;word-wrap:break-word}
.u{align-self:flex-end;background:var(--l);padding:10px 14px;border-radius:16px 16px 4px 16px}
.a{align-self:flex-start;width:100%}
.bubble{background:var(--s);border:1px solid var(--l);padding:12px 14px;border-radius:14px}
footer{padding:8px 12px 12px;border-top:1px solid var(--l);display:flex;gap:8px;align-items:flex-end;background:var(--bg)}
textarea#inp{flex:1;resize:none;max-height:110px;min-height:40px;background:var(--s);border:1px solid var(--l);border-radius:18px;padding:9px 14px;outline:none}
#send{width:40px;height:40px;border-radius:50%;background:var(--a);color:#050507;font-weight:800;font-size:18px;flex:none}
</style>
</head>
<body>
<div id="app">
  <header>
    <div class="brand"><span class="dot"></span><span>Zelin</span></div>
    <select id="model" style="background:var(--bg);border:1px solid var(--l);border-radius:8px;padding:4px 8px;font-size:12px">
      <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
      <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
    </select>
  </header>
  <main id="msgs"></main>
  <footer>
    <textarea id="inp" rows="1" placeholder="Zelin'e mesaj yaz..."></textarea>
    <button type="button" id="send">↑</button>
  </footer>
</div>
<script>
(function () {
  var msgs = [];
  var busy = false;
  function esc(s) {
    return String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/\\n/g,"<br>");
  }
  function draw() {
    var box = document.getElementById("msgs");
    if (!msgs.length) {
      box.innerHTML = '<div style="margin:auto;color:#8c8c9a;text-align:center">Zelin hazır.</div>';
      return;
    }
    var h = "";
    for (var i = 0; i < msgs.length; i++) {
      var m = msgs[i];
      if (m.r === "u") h += '<div class="msg u">' + esc(m.t) + '</div>';
      else h += '<div class="msg a"><div class="bubble">' + esc(m.t) + '</div></div>';
    }
    box.innerHTML = h;
    box.scrollTop = box.scrollHeight;
  }
  function send() {
    if (busy) return;
    var inp = document.getElementById("inp");
    var txt = (inp.value || "").trim();
    if (!txt) return;
    inp.value = "";
    msgs.push({ r: "u", t: txt });
    msgs.push({ r: "a", t: "Düşünüyor..." });
    var idx = msgs.length - 1;
    busy = true;
    draw();

    var xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/chat", true);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.onload = function () {
      busy = false;
      var d = {};
      try { d = JSON.parse(xhr.responseText || "{}"); } catch (e) {}
      msgs[idx].t = xhr.status >= 200 && xhr.status < 300 ? (d.text || "Yanıt alınamadı.") : (d.error || ("Hata: " + xhr.status));
      draw();
    };
    xhr.onerror = function () {
      busy = false;
      msgs[idx].t = "Bağlantı hatası.";
      draw();
    };
    xhr.send(JSON.stringify({
      model: document.getElementById("model").value,
      contents: [{ role: "user", parts: [{ text: txt }] }]
    }));
  }
  document.getElementById("send").onclick = send;
  document.getElementById("inp").onkeydown = function (e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  };
  draw();
})();
</script>
</body>
</html>`;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (req.method === "GET" && url.pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(HTML);
    return;
  }

  if (url.pathname === "/api/chat") {
    if (req.method !== "POST") {
      res.writeHead(405, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Yalnızca POST desteklenir." }));
      return;
    }
    if (!API_KEY) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "GEMINI_API_KEY tanımlı değil." }));
      return;
    }

    let raw = "";
    for await (const chunk of req) raw += chunk;

    try {
      const body = JSON.parse(raw || "{}");
      const allowed = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
      const model = allowed.includes(body.model) ? body.model : "gemini-3.5-flash-lite";
      const contents = Array.isArray(body.contents) && body.contents.length
        ? body.contents
        : [{ role: "user", parts: [{ text: String(body.prompt || "") }] }];

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(API_KEY)}`;
      const upstream = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents })
      });
      const data = await upstream.json();

      if (!upstream.ok) {
        res.writeHead(upstream.status, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: (data && data.error && data.error.message) || `Gemini hatası: ${upstream.status}` }));
        return;
      }

      const text = (data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text) || "Yanıt alınamadı.";
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ text }));
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: err && err.message ? err.message : "Sunucu hatası." }));
    }
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Bulunamadı");
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Zelin listening on ${PORT}`);
});
