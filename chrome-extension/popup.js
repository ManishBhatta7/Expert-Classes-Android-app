/**
 * ──────────────────────────────────────────────────────────────
 * KnowledgeBoat Exporter — Popup Script
 * Manages Question Basket, Screen Captures, and Universal DOCX Compilation.
 * ──────────────────────────────────────────────────────────────
 */

document.addEventListener("DOMContentLoaded", init);

let basket = [];
let pageMeta = null;

async function init() {
  await loadBasket();

  // Query active tab for page info
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const isSupportedSite = tab?.url && (
    tab.url.includes("knowledgeboat.com") ||
    tab.url.includes("learncbse.in") ||
    tab.url.includes("edurev.in") ||
    tab.url.includes("solutiongyan.com") ||
    tab.url.includes("notopedia.com") ||
    tab.url.includes("selfstudys.com") ||
    tab.url.includes("scribd.com") ||
    tab.url.includes("supertutor.in") ||
    tab.url.includes("embibe.com") ||
    tab.url.includes("miro.com") ||
    tab.url.includes("icseonline.com") ||
    tab.url.includes("pyqonline.com") ||
    tab.url.includes("cbseonline.com") ||
    tab.url.includes("cbseboardonline.com") ||
    tab.url.includes("cbse.online") ||
    tab.url.includes("boardonline.com") ||
    tab.url.includes("study.com") ||
    tab.url.includes("board.com") ||
    tab.url.includes("bsebstudy.com") ||
    tab.url.includes("niosstudy.com") ||
    tab.url.includes("jkboseonline.com") ||
    tab.url.includes("rbseonline.com") ||
    tab.url.includes("wbbseonline.com") ||
    tab.url.includes("jacstudy.com") ||
    tab.url.includes("gsebstudy.com")
  );

  const isPdf = tab?.url && (tab.url.toLowerCase().endsWith(".pdf") || tab.url.toLowerCase().includes(".pdf"));
  if (isPdf) {
    const pdfSection = document.getElementById("pdf-detected-section");
    if (pdfSection) {
      pdfSection.style.display = "block";
      const fileName = tab.url.split("/").pop().split("?")[0] || "QuestionPaper.pdf";
      document.getElementById("pdf-tab-name").textContent = decodeURIComponent(fileName);
      document.getElementById("btn-extract-pdf-popup").addEventListener("click", () => {
        chrome.tabs.create({ url: chrome.runtime.getURL(`preview.html?pdfUrl=${encodeURIComponent(tab.url)}`) });
      });
    }
  }

  if (isSupportedSite) {
    try {
      const resp = await sendToTab(tab.id, { action: "getPageInfo" });
      if (resp?.metadata) {
        pageMeta = resp.metadata;
        document.getElementById("basket-meta").textContent = 
          `${pageMeta.subject || "Subject"} • ${pageMeta.grade || "Grade"} • ${pageMeta.chapter || "Chapter"}`;

        // Embedded PDF detection (e.g. SelfStudys embedded flipbook PDF)
        if (pageMeta.pdfUrl) {
          const pdfSection = document.getElementById("pdf-detected-section");
          if (pdfSection) {
            pdfSection.style.display = "block";
            const fileName = pageMeta.pdfUrl.split("/").pop().split("?")[0] || "EmbeddedPaper.pdf";
            document.getElementById("pdf-tab-name").textContent = decodeURIComponent(fileName);
            document.getElementById("btn-extract-pdf-popup").onclick = () => {
              chrome.tabs.create({ url: chrome.runtime.getURL(`preview.html?pdfUrl=${encodeURIComponent(pageMeta.pdfUrl)}`) });
            };
          }
        }
      }
    } catch {}
  }

  // Bind Buttons
  document.getElementById("btn-compile-docx").addEventListener("click", handleCompileDOCX);
  document.getElementById("btn-add-current").addEventListener("click", () => handleAddCurrent(tab?.id));
  document.getElementById("btn-add-all-page").addEventListener("click", () => handleAddAllPage(tab?.id));
  document.getElementById("btn-extract-notes")?.addEventListener("click", () => handleExtractNotes(tab?.id));
  document.getElementById("btn-clear-basket-top").addEventListener("click", handleClearBasket);
  document.getElementById("btn-open-preview").addEventListener("click", openStudio);
  document.getElementById("btn-open-studio-header").addEventListener("click", openStudio);

  // Listen for storage changes
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.questionBasket) {
      basket = changes.questionBasket.newValue || [];
      renderBasketUI();
    }
  });
}

async function loadBasket() {
  const stored = await chrome.storage.local.get(["questionBasket", "lastExport"]);
  basket = stored.questionBasket || [];
  if (stored.lastExport?.metadata) {
    pageMeta = stored.lastExport.metadata;
  }
  renderBasketUI();
}

function renderBasketUI() {
  const countEl = document.getElementById("basket-title");
  const qCount = basket.filter(b => b.category !== "note").length;
  const noteCount = basket.filter(b => b.category === "note").length;
  if (noteCount > 0 && qCount > 0) {
    countEl.textContent = `${qCount} Qs + ${noteCount} Notes in Basket`;
  } else if (noteCount > 0) {
    countEl.textContent = `${noteCount} Note${noteCount !== 1 ? "s" : ""} in Basket`;
  } else {
    countEl.textContent = `${qCount} Question${qCount !== 1 ? "s" : ""} in Basket`;
  }

  const list = document.getElementById("questions-list");
  list.innerHTML = "";

  if (basket.length === 0) {
    list.innerHTML = `
      <div style="text-align: center; padding: 24px 12px; color: #64748b; font-size: 12px;">
        Your basket is empty.<br>Browse questions on KnowledgeBoat, LearnCBSE, EduRev, SolutionGyan, SuperTutor, Embibe, or ICSE Online to add them.
      </div>
    `;
    return;
  }

  basket.forEach((q, idx) => {
    const item = document.createElement("div");
    item.className = "question-item";
    const isNote = q.category === "note";
    const badgeHtml = isNote
      ? `<span class="question-badge" style="background:#059669; color:#fff;">📌 Study Note</span>`
      : `<span class="question-badge badge-mcq">${(q.options && q.options.length > 0) ? "MCQ" : (q.type || "Question")}</span>`;
    const displayText = isNote && q.title
      ? `<strong style="color: #0284c7; display: block; margin-bottom: 2px;">${escapeHtml(q.title)}</strong>${escapeHtml(q.body || q.text || "")}`
      : escapeHtml(q.body || q.text || "");

    item.innerHTML = `
      <div class="question-num">${idx + 1}</div>
      <div class="question-body">
        <div class="question-text">${displayText}</div>
        <div class="question-meta">
          ${badgeHtml}
          ${q.hasImage ? `<span style="font-size: 10px; color: #38bdf8; background: rgba(56,189,248,0.15); padding: 1px 4px; border-radius: 3px;">Image</span>` : ""}
          ${q.chapter ? `<span style="font-size: 10px; color: #94a3b8;">${escapeHtml(q.chapter)}</span>` : ""}
        </div>
      </div>
      <button class="btn-del-item" title="Remove item">&times;</button>
    `;

    item.querySelector(".btn-del-item").addEventListener("click", async () => {
      basket = basket.filter(item => item.id !== q.id);
      await chrome.storage.local.set({ questionBasket: basket });
      renderBasketUI();
      showToast(isNote ? "Note removed" : "Question removed");
    });

    list.appendChild(item);
  });
}

async function handleCompileDOCX() {
  if (basket.length === 0) {
    showToast("Basket is empty! Add questions first.");
    return;
  }

  const btn = document.getElementById("btn-compile-docx");
  const oldText = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span>Compiling DOCX...</span>`;

  try {
    const meta = pageMeta || {
      subject: "Mathematics",
      grade: "Class 10",
      chapter: "Question Paper",
      exercise: "Selected Questions"
    };

    const stored = await chrome.storage.local.get("examOptions");
    const options = stored.examOptions || {};

    const exportData = {
      metadata: meta,
      questions: basket,
      scrapedAt: new Date().toISOString(),
      questionCount: basket.length
    };

    // Store as lastExport
    await chrome.storage.local.set({ lastExport: exportData });

    // Generate Universal DOCX
    await DocumentGenerator.generateDOCX(exportData, options);
    showToast("Universal DOCX compiled & downloaded!");
  } catch (err) {
    console.error("DOCX compilation error:", err);
    showToast("Error creating DOCX: " + err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = oldText;
  }
}

async function handleAddCurrent(tabId) {
  if (!tabId) return;
  try {
    const resp = await sendToTab(tabId, { action: "addCurrentQuestion" });
    if (resp?.added) {
      showToast("✓ Added current question!");
      await loadBasket();
    } else if (resp?.success && !resp.added) {
      showToast("Question is already in basket");
    } else {
      showToast(resp?.error || "Could not find question on screen");
    }
  } catch (err) {
    showToast("Make sure you are on KnowledgeBoat, LearnCBSE, EduRev, SolutionGyan, or ICSE Online");
  }
}

async function handleAddAllPage(tabId) {
  if (!tabId) return;
  try {
    const resp = await sendToTab(tabId, { action: "scrapeNow" });
    if (resp?.questions && resp.questions.length > 0) {
      let addedCount = 0;
      resp.questions.forEach(q => {
        const exists = basket.some(b => b.id === q.id || b.text === q.text);
        if (!exists) {
          q.subject = resp.metadata?.subject || "Subject";
          q.grade = resp.metadata?.grade || "Class 10";
          q.chapter = resp.metadata?.chapter || resp.metadata?.exercise;
          basket.push(q);
          addedCount++;
        }
      });
      await chrome.storage.local.set({ questionBasket: basket });
      renderBasketUI();
      showToast(`Added ${addedCount} questions from page!`);
    } else {
      showToast("No questions found on this page");
    }
  } catch (err) {
    showToast("Error scraping page questions");
  }
}

async function handleExtractNotes(tabId) {
  if (!tabId) return;
  try {
    const resp = await sendToTab(tabId, { action: "scrapeNotes" });
    if (resp?.notes && resp.notes.length > 0) {
      let addedCount = 0;
      resp.notes.forEach(note => {
        const exists = basket.some(b => b.id === note.id || (b.body === note.body && b.title === note.title));
        if (!exists) {
          note.subject = resp.metadata?.subject || "Subject";
          note.grade = resp.metadata?.grade || "Class 10";
          note.chapter = resp.metadata?.chapter || resp.metadata?.exercise || "Study Notes";
          basket.push(note);
          addedCount++;
        }
      });
      await chrome.storage.local.set({ questionBasket: basket });
      renderBasketUI();
      if (addedCount === 0 && resp.notes.length > 0) {
        showToast(`All ${resp.notes.length} notes are already in basket`);
      } else {
        showToast(`Added ${addedCount} study notes!`);
      }
    } else {
      showToast("No study notes or theory found on this page");
    }
  } catch (err) {
    showToast("Error extracting study notes from page");
  }
}

async function handleClearBasket() {
  if (basket.length === 0) return;
  basket = [];
  await chrome.storage.local.set({ questionBasket: [] });
  await chrome.storage.local.remove(["lastExport"]);
  renderBasketUI();
  showToast("Basket cleared");
}

function openStudio() {
  chrome.tabs.create({ url: chrome.runtime.getURL("preview.html") });
}

function sendToTab(tabId, msg) {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, msg, (resp) => {
      if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
      else resolve(resp);
    });
  });
}

function showToast(message) {
  const existing = document.querySelector(".toast");
  if (existing) existing.remove();

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2500);
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}
