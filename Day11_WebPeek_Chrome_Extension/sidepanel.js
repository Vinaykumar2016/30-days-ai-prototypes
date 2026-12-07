// WebPeek Side Panel Controller (Manifest V3 — async/await, zero bloat)

const analyzeBtn = document.getElementById("analyzeBtn");
const domainChip = document.getElementById("domainChip");
const errorBox = document.getElementById("errorBox");
const summaryStrip = document.getElementById("summaryStrip");
const dotsRow = document.getElementById("dotsRow");
const metaText = document.getElementById("metaText");
const themeTag = document.getElementById("themeTag");
const promptOutput = document.getElementById("promptOutput");
const copyBtn = document.getElementById("copyBtn");
const toast = document.getElementById("toast");

let toastTimer = null;

function showToast(msg) {
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 1600);
}

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.hidden = false;
}

function clearError() {
  errorBox.hidden = true;
  errorBox.textContent = "";
}

function renderResult(data) {
  domainChip.textContent = data.hostname || "Analyzed";
  themeTag.textContent = `${data.themeMode} UI`;
  themeTag.hidden = false;

  summaryStrip.hidden = false;
  dotsRow.textContent = "";
  for (const hex of (data.palette || []).slice(0, 5)) {
    const dot = document.createElement("span");
    dot.className = "color-dot";
    dot.style.backgroundColor = hex;
    dot.title = `Click to copy ${hex}`;
    dot.addEventListener("click", async () => {
      await navigator.clipboard.writeText(hex);
      showToast(`Copied ${hex}`);
    });
    dotsRow.appendChild(dot);
  }

  const fontLabel = (data.fonts && data.fonts[0]) ? data.fonts[0] : "system";
  metaText.textContent = `${fontLabel} • ${data.sectionsCount || 0} sections`;

  promptOutput.value = data.prompt || "";
  copyBtn.disabled = !data.prompt;
}

analyzeBtn.addEventListener("click", async () => {
  clearError();
  analyzeBtn.disabled = true;
  analyzeBtn.textContent = "Analyzing Page...";

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) {
      throw new Error("No active tab found.");
    }
    const url = tab.url || "";
    if (!url.startsWith("http://") && !url.startsWith("https://")) {
      throw new Error("Open any http/https website first (Chrome internal pages cannot be scanned).");
    }

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content-inspector.js"]
    });

    const res = await chrome.tabs.sendMessage(tab.id, { type: "ANALYZE_FULL_PAGE" });
    if (!res || !res.ok || !res.data) {
      throw new Error(res?.error || "Could not analyze this page.");
    }

    renderResult(res.data);
    await chrome.storage.local.set({ lastAnalysis: res.data });
  } catch (err) {
    showError(err.message);
  } finally {
    analyzeBtn.disabled = false;
    analyzeBtn.textContent = "⚡ Analyze Page & Generate Prompt";
  }
});

copyBtn.addEventListener("click", async () => {
  if (!promptOutput.value) return;
  await navigator.clipboard.writeText(promptOutput.value);
  showToast("Complete prompt copied!");
});

// Restore last generated prompt cleanly
(async () => {
  const stored = await chrome.storage.local.get("lastAnalysis");
  if (stored?.lastAnalysis) {
    renderResult(stored.lastAnalysis);
  }
})();
