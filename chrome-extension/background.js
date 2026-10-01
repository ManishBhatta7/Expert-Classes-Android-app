/* ──────────────────────────────────────────────────────────────
   KnowledgeBoat Exporter — Background Service Worker
   Handles message routing, badge counts, and preview tabs.
   ────────────────────────────────────────────────────────────── */

let latestExport = null;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "questionsScraped") {
    latestExport = message.data;
    const count = message.data.questionCount || 0;

    // Update extension badge
    if (sender.tab?.id) {
      chrome.action.setBadgeText({
        text: String(count),
        tabId: sender.tab.id,
      });
      chrome.action.setBadgeBackgroundColor({
        color: "#1A3C6E",
        tabId: sender.tab.id,
      });
    }

    sendResponse({ success: true });
    return true;
  }

  if (message.action === "getLatestExport") {
    sendResponse({ data: latestExport });
    return true;
  }

  if (message.action === "openPreview") {
    const autoParam = message.autodownload ? `?autodownload=${message.autodownload}` : "";
    const pdfParam = message.pdfUrl ? (autoParam ? `&pdfUrl=${encodeURIComponent(message.pdfUrl)}` : `?pdfUrl=${encodeURIComponent(message.pdfUrl)}`) : "";
    const url = chrome.runtime.getURL(`preview.html${autoParam}${pdfParam}`);

    chrome.tabs.create({ url });
    sendResponse({ success: true });
    return true;
  }

  if (message.action === "fetchPdf") {
    const headers = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    };
    if (message.url && message.url.includes("selfstudys.com")) {
      headers["Referer"] = "https://www.selfstudys.com/";
    }
    fetch(message.url, { headers })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
        const buffer = await res.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = "";
        const len = bytes.byteLength;
        const chunkSize = 8192;
        for (let i = 0; i < len; i += chunkSize) {
          binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + chunkSize, len)));
        }
        const base64 = btoa(binary);
        sendResponse({ success: true, base64 });
      })
      .catch((err) => {
        sendResponse({ success: false, error: err.message });
      });
    return true; // Keep message channel open for async response
  }

  if (message.action === "captureScreen") {
    chrome.tabs.captureVisibleTab(null, { format: "png" }, (dataUrl) => {
      if (chrome.runtime.lastError) {
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
      } else {
        sendResponse({ success: true, dataUrl });
      }
    });
    return true;
  }

  return true;
});

// Clear badge when navigating to a new URL
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "loading") {
    chrome.action.setBadgeText({ text: "", tabId });
  }
});
