"use strict";

const $ = (id) => document.getElementById(id);

const KEY = "procode_api";
const CHATS = "procode_chats";
const COUNT = "procode_count";
const PLAN = "procode_plan";
const MODEL = "gemini-3.5-flash-lite";
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const SYSTEM =
  "You are ProCode AI, a friendly expert coding assistant created by ProCode. Help users build websites, apps, fix bugs, and explain code simply with examples.";

let chats = [];
let current = null;
let busy = false;
let toastTimer = null;

function readJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

chats = readJSON(CHATS, []);
if (!Array.isArray(chats)) chats = [];

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error("Storage error:", error);
    toast("Unable to save data in browser storage.");
  }
}

function toast(message) {
  const element = $("toast");
  if (!element) return;
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove("show"), 2500);
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function count() {
  return Number(localStorage.getItem(COUNT) || 0);
}

function activePlan() {
  const plan = readJSON(PLAN, null);
  if (!plan || !plan.expires || Number(plan.expires) <= Date.now()) {
    localStorage.removeItem(PLAN);
    return null;
  }
  return plan;
}

function updateUsage() {
  const n = count();
  const paid = activePlan();

  if ($("usage")) $("usage").textContent = paid ? `${paid.name} active` : `${n} / 20 messages`;
  if ($("currentPlan")) $("currentPlan").textContent = paid ? paid.name : "Free Trial";
  if ($("usageDetail")) {
    $("usageDetail").textContent = paid
      ? "Subscription active until " + new Date(paid.expires).toLocaleDateString()
      : `${Math.max(0, 20 - n)} free messages remaining`;
  }
  if ($("progress")) {
    $("progress").value = Math.min(n, 20);
    $("progress").max = 20;
  }
}

function showPayment(message = "Choose a plan to continue chatting.") {
  if (!$("paymentModal")) return;
  $("paymentMessage").textContent = message;
  $("paymentModal").hidden = false;
}

function newChat() {
  current = { id: Date.now(), title: "New Chat", messages: [] };
  chats.unshift(current);
  save(CHATS, chats);
  if ($("messages")) $("messages").innerHTML = "";
  if ($("welcome")) $("welcome").hidden = true;
  if ($("chatBox")) $("chatBox").hidden = false;
  navigate("chat");
  renderHistory();
  $("userInput")?.focus();
}

function renderHistory() {
  const history = $("history");
  if (!history) return;
  history.innerHTML = "";
  chats.forEach((chat) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "history-item";
    button.textContent = chat.title || "New Chat";
    button.addEventListener("click", () => openChat(chat.id));
    history.appendChild(button);
  });
}

function openChat(id) {
  current = chats.find((chat) => chat.id === id);
  if (!current) return;
  $("welcome").hidden = true;
  $("chatBox").hidden = false;
  $("messages").innerHTML = "";
  (current.messages || []).forEach((message) => addMessage(message.role, message.text, false));
  navigate("chat");
}

function renderText(text) {
  // Escape all ordinary text first, then safely format fenced code blocks.
  const source = String(text);
  const parts = source.split(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g);
  let output = "";

  for (let i = 0; i < parts.length; ) {
    if (i === 0 || i % 3 === 0) {
      output += escapeHTML(parts[i]).replace(/\n/g, "<br>");
      i += 1;
    } else {
      const language = (parts[i] || "none").toLowerCase();
      const code = parts[i + 1] || "";
      const allowed = ["html", "css", "javascript", "js", "python", "json", "markup"];
      const lang = allowed.includes(language) ? language : "none";
      output += `<pre><code class="language-${lang}">${escapeHTML(code.trim())}</code></pre><button class="copy-code" type="button">Copy Code</button>`;
      i += 2;
    }
  }
  return output;
}

function addMessage(role, text, store = true) {
  const row = document.createElement("div");
  row.className = "message " + (role === "user" ? "user" : "ai");

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = role === "user" ? "You" : "</>";

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.innerHTML = renderText(text);

  row.append(avatar, bubble);
  $("messages").appendChild(row);

  if (window.Prism) {
    bubble.querySelectorAll("code").forEach((code) => window.Prism.highlightElement(code));
  }
  $("messages").scrollTop = $("messages").scrollHeight;

  if (store && current) {
    current.messages.push({ role, text });
    save(CHATS, chats);
    renderHistory();
  }
}

$("messages")?.addEventListener("click", async (event) => {
  if (!event.target.classList.contains("copy-code")) return;
  const code = event.target.previousElementSibling?.querySelector("code");
  if (!code) return;
  try {
    await navigator.clipboard.writeText(code.textContent);
    toast("Code copied!");
  } catch {
    toast("Copy failed. Select the code manually.");
  }
});

function navigate(page) {
  const target = $(page);
  if (!target) return;

  document.querySelectorAll(".page").forEach((section) => section.classList.remove("active"));
  target.classList.add("active");

  document.querySelectorAll(".nav").forEach((button) => {
    button.classList.toggle("active", button.dataset.page === page);
  });

  if ($("pageTitle")) {
    $("pageTitle").textContent = page === "chat"
      ? "AI Chat"
      : page.charAt(0).toUpperCase() + page.slice(1);
  }
  $("sidebar")?.classList.remove("open");
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-page]");
  if (button) {
    event.preventDefault();
    navigate(button.dataset.page);
  }
});

$("newChat")?.addEventListener("click", newChat);

$("start")?.addEventListener("click", () => {
  if (!current) newChat();
  else {
    $("welcome").hidden = true;
    $("chatBox").hidden = false;
    $("userInput")?.focus();
  }
});

$("menu")?.addEventListener("click", () => $("sidebar")?.classList.toggle("open"));

function toggleTheme() {
  document.body.classList.toggle("light");
  const light = document.body.classList.contains("light");
  localStorage.setItem("procode_theme", light ? "light" : "dark");
  if ($("theme")) $("theme").textContent = light ? "☾ Dark Mode" : "☀ Light Mode";
}

$("theme")?.addEventListener("click", toggleTheme);
$("settingsTheme")?.addEventListener("click", toggleTheme);

if (localStorage.getItem("procode_theme") === "light") {
  document.body.classList.add("light");
  if ($("theme")) $("theme").textContent = "☾ Dark Mode";
}

$("showKey")?.addEventListener("click", () => {
  const input = $("apiKey");
  if (!input) return;
  input.type = input.type === "password" ? "text" : "password";
  $("showKey").textContent = input.type === "password" ? "Show" : "Hide";
});

if ($("apiKey")) $("apiKey").value = localStorage.getItem(KEY) || "";

function apiStatus() {
  if ($("apiStatus")) {
    $("apiStatus").textContent = localStorage.getItem(KEY)
      ? "🟢 API key saved"
      : "🔴 No API key configured";
  }
}

$("saveKey")?.addEventListener("click", () => {
  const key = $("apiKey")?.value.trim();
  if (!key) {
    toast("Please enter your API key.");
    return;
  }
  localStorage.setItem(KEY, key);
  apiStatus();
  toast("API key saved!");
});

$("removeKey")?.addEventListener("click", () => {
  localStorage.removeItem(KEY);
  if ($("apiKey")) $("apiKey").value = "";
  apiStatus();
  toast("API key removed.");
});

function getErrorMessage(status, message) {
  const lower = String(message || "").toLowerCase();
  if (status === 400) return "Invalid request. Please try a shorter or different message.";
  if (status === 401 || status === 403) return "Your API key is invalid, restricted, or does not have permission. Check your Gemini API key.";
  if (status === 404) return "The Gemini model was not found or is unavailable for your API key.";
  if (status === 429) return "Gemini API quota or rate limit reached. Check your Google AI Studio quota.";
  if (status >= 500) return "Google Gemini servers are temporarily unavailable. Please try again.";
  if (lower.includes("failed to fetch")) return "Network error. Check your internet connection and try again.";
  return message || `API request failed (${status}).`;
}

async function sendMessage(text) {
  text = String(text || "").trim();
  if (!text || busy) return;

  const key = localStorage.getItem(KEY);
  if (!key) {
    navigate("settings");
    toast("Please save your Gemini API key first.");
    return;
  }

  const paid = activePlan();
  if (!paid && count() >= 20) {
    showPayment("You've used all 20 free messages. Subscribe to continue.");
    return;
  }

  if (!current) newChat();

  busy = true;
  if ($("send")) $("send").disabled = true;
  if ($("typing")) $("typing").hidden = false;

  const previousCount = count();
  addMessage("user", text);
  if ($("userInput")) $("userInput").value = "";

  if (current.messages.length === 1) {
    current.title = text.slice(0, 35);
    save(CHATS, chats);
    renderHistory();
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);

  try {
    const history = current.messages
      .slice(0, -1)
      .filter((message) => message.role === "user" || message.role === "ai")
      .map((message) => ({
        role: message.role === "ai" ? "model" : "user",
        parts: [{ text: message.text }]
      }));

    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": key
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [...history, { role: "user", parts: [{ text }] }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 8192 }
      }),
      signal: controller.signal
    });

    const responseText = await response.text();
    let data;
    try {
      data = JSON.parse(responseText);
    } catch {
      throw new Error(responseText ? `Unexpected API response: ${responseText.slice(0, 250)}` : "The API returned an empty response.");
    }

    if (!response.ok) {
      throw new Error(getErrorMessage(response.status, data.error?.message));
    }

    const answer = data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || "")
      .filter(Boolean)
      .join("\n");

    if (!answer) {
      const reason = data.promptFeedback?.blockReason || data.candidates?.[0]?.finishReason;
      throw new Error(reason ? `Gemini could not generate a response: ${reason}` : "The AI returned an empty response. Please try again.");
    }

    addMessage("ai", answer);
    if (!paid) localStorage.setItem(COUNT, String(previousCount + 1));
  } catch (error) {
    const message = error.name === "AbortError"
      ? "Request timed out after 60 seconds. Check your internet connection or try again."
      : (error.message || "An unexpected error occurred.");
    addMessage("ai", "Sorry, I couldn't complete that request.\n\nError: " + message);
    if (!paid) localStorage.setItem(COUNT, String(previousCount));
    console.error("ProCode AI API error:", error);
  } finally {
    clearTimeout(timeout);
    busy = false;
    if ($("typing")) $("typing").hidden = true;
    if ($("send")) $("send").disabled = false;
    updateUsage();
    $("userInput")?.focus();
  }
}

$("chatForm")?.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage($("userInput")?.value || "");
});

$("userInput")?.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    $("chatForm")?.requestSubmit();
  }
});

document.querySelectorAll("[data-prompt]").forEach((button) => {
  button.addEventListener("click", () => {
    $("welcome").hidden = true;
    $("chatBox").hidden = false;
    sendMessage(button.dataset.prompt);
  });
});

document.querySelectorAll("[data-plan]").forEach((button) => {
  button.addEventListener("click", () => {
    if ($("paymentPlan")) $("paymentPlan").value = button.dataset.plan;
    showPayment("Send payment for your selected plan, then contact ProCode for activation.");
  });
});

$("paymentPlan")?.addEventListener("change", () => {
  $("paymentMessage").textContent = "Selected: " + $("paymentPlan").value + ". Send payment and screenshot to activate.";
});

$("closeModal")?.addEventListener("click", () => {
  $("paymentModal").hidden = true;
});

$("paymentModal")?.addEventListener("click", (event) => {
  if (event.target === $("paymentModal")) $("paymentModal").hidden = true;
});

$("copyNumber")?.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText("263781728008");
    toast("EcoCash number copied!");
  } catch {
    toast("EcoCash number: 263781728008");
  }
});

$("clearHistory")?.addEventListener("click", () => {
  if (!confirm("Delete all saved conversations?")) return;
  chats = [];
  current = null;
  save(CHATS, chats);
  $("messages").innerHTML = "";
  $("chatBox").hidden = true;
  $("welcome").hidden = false;
  renderHistory();
  toast("Chat history cleared.");
});

function init() {
  renderHistory();
  updateUsage();
  apiStatus();
  if ($("currentYear")) $("currentYear").textContent = new Date().getFullYear();
}

init();
