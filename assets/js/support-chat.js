/* Aurelis — support chat widget.
   Talks to a Supabase Edge Function that holds the model key; nothing secret
   is in this file or anywhere else on the page. */
(function () {
  "use strict";

  var ENDPOINT = "https://fdgdpntrusmownweofpo.supabase.co/functions/v1/support-chat";
  var SUPPORT_EMAIL = "youssif20077@gmail.com";
  var MAX_TURNS = 8;

  if (window.__aurelisChatLoaded) return;
  window.__aurelisChatLoaded = true;

  var OPENERS = [
    "Where is my order?",
    "How long does shipping take?",
    "Can I return something?"
  ];

  var history = [];
  var busy = false;
  var built = false;
  var root, panel, list, input, sendBtn, badge;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function injectStyles() {
    if (document.getElementById("aurelis-chat-css")) return;
    var css = document.createElement("style");
    css.id = "aurelis-chat-css";
    css.textContent = [
      "#aurelis-chat{position:fixed;right:18px;bottom:18px;z-index:9998;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif}",
      "#aurelis-chat *{box-sizing:border-box}",
      "#aurelis-chat-launch{display:flex;align-items:center;gap:8px;border:0;cursor:pointer;background:#17140f;color:#fbf9f6;padding:13px 17px;border-radius:999px;font-size:14px;letter-spacing:.01em;box-shadow:0 6px 24px rgba(23,20,15,.24)}",
      "#aurelis-chat-launch:hover{background:#3d372f}",
      "#aurelis-chat-launch svg{display:block}",
      "#aurelis-chat-panel{position:fixed;right:18px;bottom:82px;width:min(360px,calc(100vw - 36px));max-height:min(560px,calc(100vh - 120px));display:none;flex-direction:column;background:#fbf9f6;border:1px solid #ddd5c8;border-radius:6px;box-shadow:0 18px 48px rgba(23,20,15,.22);overflow:hidden}",
      "#aurelis-chat-panel.open{display:flex}",
      ".aurelis-chat-head{display:flex;align-items:center;justify-content:space-between;padding:13px 15px;border-bottom:1px solid #ddd5c8;background:#fff}",
      ".aurelis-chat-head strong{font-family:'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif;font-weight:400;font-size:17px;letter-spacing:-.01em}",
      ".aurelis-chat-head span{display:block;font-size:11px;color:#6f6862;letter-spacing:.04em;text-transform:uppercase}",
      "#aurelis-chat-close{border:0;background:transparent;font-size:22px;line-height:1;color:#6f6862;cursor:pointer;padding:2px 6px}",
      ".aurelis-chat-log{flex:1;overflow-y:auto;padding:14px 14px 6px;display:flex;flex-direction:column;gap:9px;min-height:120px}",
      ".aurelis-msg{max-width:88%;padding:9px 12px;border-radius:4px;font-size:14px;line-height:1.45;white-space:pre-wrap;word-wrap:break-word}",
      ".aurelis-msg.bot{background:#ece5da;color:#17140f;align-self:flex-start}",
      ".aurelis-msg.me{background:#17140f;color:#fbf9f6;align-self:flex-end}",
      ".aurelis-msg.pending{color:#6f6862;font-style:italic}",
      ".aurelis-chips{display:flex;flex-wrap:wrap;gap:6px;padding:2px 14px 8px}",
      ".aurelis-chip{border:1px solid #ddd5c8;background:#fff;color:#3d372f;border-radius:999px;padding:6px 11px;font-size:12.5px;cursor:pointer}",
      ".aurelis-chip:hover{border-color:#9a7b4f;color:#17140f}",
      ".aurelis-chat-form{display:flex;gap:8px;padding:10px 12px;border-top:1px solid #ddd5c8;background:#fff}",
      "#aurelis-chat-input{flex:1;border:1px solid #ddd5c8;border-radius:3px;padding:9px 10px;font-size:14px;font-family:inherit;color:#17140f;background:#fbf9f6;min-width:0}",
      "#aurelis-chat-input:focus{outline:2px solid #9a7b4f;outline-offset:-1px}",
      "#aurelis-chat-send{border:0;background:#9a7b4f;color:#fff;border-radius:3px;padding:0 15px;font-size:14px;cursor:pointer}",
      "#aurelis-chat-send:disabled{opacity:.5;cursor:default}",
      ".aurelis-chat-foot{padding:0 14px 11px;font-size:11px;color:#6f6862;background:#fff;line-height:1.4}",
      ".aurelis-chat-foot a{color:#9a7b4f;text-decoration:underline}",
      "@media(max-width:480px){#aurelis-chat-panel{right:10px;left:10px;width:auto;bottom:76px}#aurelis-chat{right:12px;bottom:12px}}"
    ].join("\n");
    document.head.appendChild(css);
  }

  function scrollDown() {
    list.scrollTop = list.scrollHeight;
  }

  function bubble(role, text, extraClass) {
    var n = el("div", "aurelis-msg " + role + (extraClass ? " " + extraClass : ""), text);
    list.appendChild(n);
    scrollDown();
    return n;
  }

  function showChips() {
    var chips = el("div", "aurelis-chips");
    OPENERS.forEach(function (q) {
      var b = el("button", "aurelis-chip", q);
      b.type = "button";
      b.addEventListener("click", function () {
        chips.remove();
        ask(q);
      });
      chips.appendChild(b);
    });
    list.appendChild(chips);
  }

  function build() {
    if (built) return;
    built = true;
    injectStyles();

    root = el("div");
    root.id = "aurelis-chat";

    var launch = el("button");
    launch.id = "aurelis-chat-launch";
    launch.type = "button";
    launch.setAttribute("aria-label", "Open the Aurelis help chat");
    launch.innerHTML =
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.5 9.5 0 0 1-3.4-.6L3 21l1.7-5a8.2 8.2 0 0 1-.7-3.5 8.4 8.4 0 0 1 8.5-8.4 8.4 8.4 0 0 1 8.5 8.4z"/></svg><span>Ask us</span>';
    launch.addEventListener("click", toggle);

    panel = el("div");
    panel.id = "aurelis-chat-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Aurelis help chat");

    var head = el("div", "aurelis-chat-head");
    var titles = el("div");
    titles.appendChild(el("strong", null, "Aurelis help"));
    titles.appendChild(el("span", null, "Shipping, returns, orders"));
    var close = el("button", null, "\u00d7");
    close.id = "aurelis-chat-close";
    close.type = "button";
    close.setAttribute("aria-label", "Close chat");
    close.addEventListener("click", toggle);
    head.appendChild(titles);
    head.appendChild(close);

    list = el("div", "aurelis-chat-log");
    list.setAttribute("aria-live", "polite");

    var form = el("form", "aurelis-chat-form");
    input = el("input");
    input.id = "aurelis-chat-input";
    input.type = "text";
    input.autocomplete = "off";
    input.placeholder = "Ask about an order, shipping, a return";
    input.setAttribute("aria-label", "Your question");
    sendBtn = el("button", null, "Send");
    sendBtn.id = "aurelis-chat-send";
    sendBtn.type = "submit";
    form.appendChild(input);
    form.appendChild(sendBtn);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var q = input.value.trim();
      if (q) ask(q);
    });

    var foot = el("div", "aurelis-chat-foot");
    foot.innerHTML =
      'Answers are automatic. For an order, email <a href="mailto:' +
      SUPPORT_EMAIL +
      '">' +
      SUPPORT_EMAIL +
      "</a> with your order number.";

    panel.appendChild(head);
    panel.appendChild(list);
    panel.appendChild(form);
    panel.appendChild(foot);
    root.appendChild(panel);
    root.appendChild(launch);
    document.body.appendChild(root);

    bubble(
      "bot",
      "Hello. Ask me about shipping, returns, payment, or what a piece is made of."
    );
    showChips();
  }

  function toggle() {
    build();
    var open = panel.classList.toggle("open");
    if (open) {
      input.focus();
      scrollDown();
    }
  }

  function ask(text) {
    if (busy) return;
    busy = true;
    sendBtn.disabled = true;
    input.value = "";
    bubble("me", text);
    history.push({ role: "user", content: text });
    if (history.length > MAX_TURNS) history = history.slice(-MAX_TURNS);
    var thinking = bubble("bot", "One moment\u2026", "pending");

    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 25000);

    fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: history }),
      signal: ctrl ? ctrl.signal : undefined
    })
      .then(function (r) {
        if (!r.ok) throw new Error("http " + r.status);
        return r.json();
      })
      .then(function (data) {
        var reply = (data && data.reply ? String(data.reply) : "").trim();
        if (!reply) throw new Error("empty");
        thinking.className = "aurelis-msg bot";
        thinking.textContent = reply;
        history.push({ role: "assistant", content: reply });
        scrollDown();
      })
      .catch(function () {
        thinking.className = "aurelis-msg bot";
        thinking.innerHTML =
          "I cannot reach the help desk right now. Email <a href=\"mailto:" +
          SUPPORT_EMAIL +
          "\">" +
          SUPPORT_EMAIL +
          "</a> and we will answer within one working day.";
        scrollDown();
      })
      .then(function () {
        clearTimeout(timer);
        busy = false;
        sendBtn.disabled = false;
      });
  }

  function boot() {
    build();
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && panel.classList.contains("open")) toggle();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
