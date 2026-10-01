/**
 * ──────────────────────────────────────────────────────────────
 * KnowledgeBoat Exporter — Preview Studio Logic
 * Renders the exact Expert Classes examination paper template
 * and handles PDF & DOCX generation.
 * ──────────────────────────────────────────────────────────────
 */

document.addEventListener("DOMContentLoaded", initPreview);

let currentData = null;
let currentOptions = { ...DocumentGenerator.DEFAULT_OPTIONS };
let lastActiveEditableRange = null;

// ─── Undo / Redo Stack ───────────────────────────────────────
let undoStack = [];
let redoStack = [];
const MAX_UNDO = 50;

// ─── Document Library State ──────────────────────────────────
let currentDocId = null;
let autoSaveTimer = null;
let sidebarOpen = true;
const AUTOSAVE_DELAY = 2000; // ms

async function initPreview() {
  // 1. Initialize IndexedDB
  try {
    await DocStore.init();
  } catch (err) {
    console.error("DocStore init failed:", err);
  }

  // 2. Load exam options and storage from chrome.storage
  const stored = await chrome.storage.local.get(["lastExport", "questionBasket", "examOptions"]);
  if (stored.examOptions) {
    currentOptions = { ...currentOptions, ...stored.examOptions };
  }

  const params = new URLSearchParams(window.location.search);
  const autoDownloadType = params.get("autodownload");

  let loaded = false;

  // PRIORITY 1: When opened via "Compile to DOCX" or "Compile to PDF" (autodownload present),
  // we MUST use the fresh lastExport that was just compiled from the page!
  if (autoDownloadType && stored.lastExport && stored.lastExport.questions && stored.lastExport.questions.length > 0) {
    currentData = stored.lastExport;
    currentDocId = DocStore.generateId();
    const meta = currentData.metadata || {};
    const title = `${meta.subject || "Exam Paper"} — ${meta.exercise || meta.chapter || "Questions"}`;
    await DocStore.saveDocument({
      id: currentDocId,
      title: title,
      data: JSON.parse(JSON.stringify(currentData)),
      options: { ...currentOptions }
    }).catch(err => console.warn("DocStore save failed:", err));
    await DocStore.setMeta("lastActiveDocId", currentDocId).catch(() => {});
    loaded = true;
  }

  // PRIORITY 2: Check lastActiveDocId in IndexedDB (normal Studio visit)
  if (!loaded) {
    const lastDocId = await DocStore.getMeta("lastActiveDocId").catch(() => null);
    if (lastDocId) {
      const doc = await DocStore.getDocument(lastDocId).catch(() => null);
      if (doc && doc.data && doc.data.questions && doc.data.questions.length > 0) {
        currentData = doc.data;
        currentOptions = { ...currentOptions, ...(doc.options || {}) };
        currentDocId = doc.id;
        loaded = true;
      }
    }
  }

  // PRIORITY 3: Fallback to lastExport or questionBasket from chrome.storage
  if (!loaded) {
    if (stored.lastExport && stored.lastExport.questions && stored.lastExport.questions.length > 0) {
      currentData = stored.lastExport;
    } else if (stored.questionBasket && stored.questionBasket.length > 0) {
      currentData = {
        metadata: stored.questionBasket[0] || {},
        questions: stored.questionBasket
      };
    } else {
      currentData = {
        metadata: {},
        questions: []
      };
    }

    if (currentData.questions && currentData.questions.length > 0) {
      currentDocId = DocStore.generateId();
      await DocStore.saveDocument({
        id: currentDocId,
        data: JSON.parse(JSON.stringify(currentData)),
        options: { ...currentOptions }
      }).catch(err => console.warn("Initial doc save failed:", err));
      await DocStore.setMeta("lastActiveDocId", currentDocId).catch(() => {});
    }
  }

  // 5. Render paper
  renderPaper(currentData, currentOptions);

  // 6. Render sidebar
  await refreshSidebar();

  // 7. Bind action buttons
  document.getElementById("btn-download-docx").addEventListener("click", handleDownloadDOCX);
  document.getElementById("btn-download-pdf").addEventListener("click", handleDownloadPDF);
  document.getElementById("btn-print").addEventListener("click", () => window.print());
  document.getElementById("btn-settings").addEventListener("click", openSettingsModal);
  document.getElementById("modal-close").addEventListener("click", closeSettingsModal);
  document.getElementById("btn-save-settings").addEventListener("click", saveSettings);

  // Clear Studio Data modal
  document.getElementById("btn-clear-studio").addEventListener("click", openClearModal);
  document.getElementById("btn-close-clear-modal").addEventListener("click", closeClearModal);
  document.getElementById("btn-cancel-clear").addEventListener("click", closeClearModal);
  document.getElementById("btn-confirm-clear").addEventListener("click", handleClearStudioData);

  // Google Docs modal & OCR
  document.getElementById("btn-ocr-all-images")?.addEventListener("click", handleConvertAllImagesToText);
  document.getElementById("btn-open-gdocs").addEventListener("click", handleOpenInGoogleDocs);
  document.getElementById("btn-close-gdocs-modal").addEventListener("click", closeGdocsModal);
  document.getElementById("btn-dismiss-gdocs").addEventListener("click", closeGdocsModal);
  document.getElementById("btn-reopen-docs").addEventListener("click", () => window.open("https://docs.new", "_blank"));

  // Add Question buttons
  document.getElementById("tb-add-question-btn").addEventListener("click", handleAddQuestion);
  document.getElementById("btn-empty-add-q").addEventListener("click", handleAddQuestion);

  // Sidebar toggle
  document.getElementById("btn-toggle-sidebar").addEventListener("click", toggleSidebar);

  // New document button
  document.getElementById("btn-new-doc").addEventListener("click", handleNewDocument);

  // Bind formatting ribbon
  initFormattingToolbar();

  // Initialize PDF Extractor
  initPdfExtractor();

  // Initialize Direct Publish to Student App
  initPublishApp();

  // Initialize Flashcards Deck Publisher
  initPublishFlashcards();

  // Check for direct PDF URL loading
  const pdfUrlParam = params.get("pdfUrl");
  if (pdfUrlParam) {
    setTimeout(() => {
      openPdfExtractorModal();
      loadPdfFromUrl(decodeURIComponent(pdfUrlParam));
    }, 400);
  }

  // Keyboard shortcuts for undo/redo
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) {
      // Only intercept if no contenteditable is focused
      const active = document.activeElement;
      const isInEditable = active && active.closest && active.closest("[contenteditable='true']");
      if (!isInEditable && undoStack.length > 0) {
        e.preventDefault();
        handleUndo();
      }
    }
    if ((e.ctrlKey || e.metaKey) && (e.key === "y" || (e.key === "z" && e.shiftKey))) {
      const active = document.activeElement;
      const isInEditable = active && active.closest && active.closest("[contenteditable='true']");
      if (!isInEditable && redoStack.length > 0) {
        e.preventDefault();
        handleRedo();
      }
    }
  });

  // Auto-download check
  if (autoDownloadType === "docx" && currentData?.questions?.length > 0) {
    setTimeout(async () => {
      try {
        await handleDownloadDOCX();
        showToast("✓ DOCX compiled & downloaded!");
      } catch (err) {
        console.error("Auto DOCX download failed:", err);
        showToast("Error generating DOCX: " + err.message);
      }
    }, 400);
  } else if (autoDownloadType === "pdf" && currentData?.questions?.length > 0) {
    setTimeout(async () => {
      try {
        await handleDownloadPDF();
        showToast("✓ PDF compiled & downloaded!");
      } catch (err) {
        console.error("Auto PDF download failed:", err);
        showToast("Error generating PDF: " + err.message);
      }
    }, 400);
  }
}

/**
 * Filter and clean raw question data
 */
function cleanQuestionData(rawQuestions) {
  return rawQuestions.filter(q => {
    if (!q) return false;
    const body = (q.body || q.text || "").trim();
    if (body.length < 15) return false;
    if (/bookmarks|my bookmarks|profile|account|logout|dashboard/i.test(body)) return false;
    return true;
  }).map(q => {
    let body = (q.body || q.text || "").trim();
    // 1. Strip solution and explanation blocks
    if (DocumentGenerator.stripSolutionAndReason) {
      body = DocumentGenerator.stripSolutionAndReason(body);
    }
    // 2. Strip score counters (0/1, 0/) and leading pipes/bullets/dashes
    body = body.replace(/^(\d+\s*\/\s*\d+|\d+\s*\/|\|\s*|[•\s-])+/g, "").trim();
    // 3. Strip timer pills if leaked
    body = body.replace(/[•\s]*\d{1,2}:\d{2}(:\d{2})?[•\s]*/g, " ").trim();
    // 4. Strip marks if leaked into statement
    body = body.replace(/[•\s]*\d+\s*Marks?[•\s]*/gi, " ").trim();
    // 5. Clean LaTeX math & chemistry formulas
    if (DocumentGenerator.cleanMathAndText) {
      body = DocumentGenerator.cleanMathAndText(body);
    }

    // Deduplicate and clean options
    let rawOptions = (q.options && q.options.length > 0) ? q.options : [];
    if (rawOptions.length === 0) {
      const parsed = DocumentGenerator.parseQuestionComponents(body);
      body = parsed.body;
      rawOptions = parsed.options;
    }

    const cleanOptions = [];
    const seenTexts = new Set();
    const letters = ["a", "b", "c", "d", "e", "f"];

    rawOptions.forEach(opt => {
      let cleanOpt = String(opt).trim();
      cleanOpt = cleanOpt.replace(/^\([a-zA-Z0-9]{1,3}\)\s*/, "");
      cleanOpt = cleanOpt.replace(/^\([a-zA-Z0-9]{1,3}\)\s*/, "");
      cleanOpt = cleanOpt.replace(/^[a-zA-Z][).:]\s+/, "");
      cleanOpt = cleanOpt.replace(/^\d{1,2}[):]\s+/, "");
      cleanOpt = cleanOpt.replace(/^\d{1,2}\.\s+(?!\d)/, "");
      cleanOpt = cleanOpt.trim();
      if (DocumentGenerator.cleanMathAndText) {
        cleanOpt = DocumentGenerator.cleanMathAndText(cleanOpt);
      }

      const norm = cleanOpt.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (norm.length > 0 && !seenTexts.has(norm) && cleanOptions.length < 5) {
        seenTexts.add(norm);
        cleanOptions.push({
          marker: `(${letters[cleanOptions.length] || "a"})`,
          text: cleanOpt
        });
      }
    });

    return {
      ...q,
      body: body,
      text: body,
      formattedOptions: cleanOptions
    };
  });
}

/**
 * Categorize questions into sections (MCQ, VSA, SA, LA, Case-Based)
 */
function categorizeQuestions(questions) {
  const sectionBuckets = {
    note:{ key: "note",title: "CHAPTER STUDY NOTES & KEY CONCEPTS", label: "Study Notes & Key Concepts", defaultMarks: 0, questions: [] },
    mcq: { key: "mcq", title: "MULTIPLE CHOICE QUESTIONS", label: "Multiple Choice Questions (MCQs)", defaultMarks: 1, questions: [] },
    vsa: { key: "vsa", title: "VERY SHORT ANSWER TYPE QUESTIONS", label: "Very Short Answer Type Questions", defaultMarks: 1, questions: [] },
    sa:  { key: "sa",  title: "SHORT ANSWER TYPE QUESTIONS", label: "Short Answer Type Questions", defaultMarks: 2, questions: [] },
    la:  { key: "la",  title: "LONG ANSWER TYPE QUESTIONS", label: "Long Answer Type Questions", defaultMarks: 4, questions: [] },
    case:{ key: "case",title: "CASE STUDY / VALUE-BASED QUESTIONS", label: "Case Study / Value-Based Questions", defaultMarks: 4, questions: [] }
  };

  questions.forEach(q => {
    let cat = q.category;
    if (!cat) {
      if (q.formattedOptions && q.formattedOptions.length >= 2) {
        cat = "mcq";
      } else if (q.marks === 1) {
        cat = "vsa";
      } else if (q.marks === 2 || q.marks === 3) {
        cat = "sa";
      } else if (q.marks >= 4) {
        cat = "la";
      } else if (q.marks === 0 || q.title) {
        cat = "note";
      } else {
        cat = "sa";
      }
    }
    if (!sectionBuckets[cat]) cat = "sa";
    sectionBuckets[cat].questions.push(q);
  });

  const active = Object.values(sectionBuckets).filter(s => s.questions.length > 0);
  const letters = ["A", "B", "C", "D", "E", "F"];

  active.forEach((sec, idx) => {
    sec.letter = letters[idx] || String.fromCharCode(65 + idx);
    sec.fullTitle = `SECTION ${sec.letter}: ${sec.title}`;
    const count = sec.questions.length;
    const marksPerQ = sec.questions[0].marks !== undefined ? sec.questions[0].marks : sec.defaultMarks;
    sec.marksPerQ = marksPerQ;
    sec.totalSectionMarks = count * marksPerQ;
  });

  return active;
}

/**
 * Render the full examination paper sheet
 */
function renderPaper(data, options) {
  const paperEl = document.getElementById("paper");
  const emptyStateEl = document.getElementById("empty-state-view");
  const countBadge = document.getElementById("meta-badge");

  const meta = data.metadata || {};
  const rawQuestions = data.questions || [];
  const cleanedQuestions = cleanQuestionData(rawQuestions);

  // If basket is empty, show empty state
  if (cleanedQuestions.length === 0) {
    paperEl.classList.add("hidden");
    emptyStateEl.classList.remove("hidden");
    countBadge.textContent = "0 Questions Loaded";
    return;
  }

  paperEl.classList.remove("hidden");
  emptyStateEl.classList.add("hidden");

  // Top Bar Badge
  countBadge.textContent = `${cleanedQuestions.length} Questions • ${meta.subject || "Subject"} • ${meta.grade || "Class"}`;

  // 1. Header Details
  document.getElementById("view-institute-name").textContent = options.instituteName;
  document.getElementById("view-address").textContent = options.address;
  document.getElementById("view-contact").textContent = options.contact;
  document.getElementById("view-tagline").textContent = options.tagline;

  // 2. Banner
  const subjectName = (meta.subject || "GENERAL SCIENCE").toUpperCase();
  const chapterName = (meta.exercise || meta.chapter || "TEST PAPER").toUpperCase();
  document.getElementById("view-chapter-banner").textContent = meta.banner || `${subjectName} — ${chapterName}`;

  // Categorize questions into sections
  const activeSections = categorizeQuestions(cleanedQuestions);

  // 3. Metadata Table
  const totalCalculatedMarks = activeSections.reduce((acc, s) => acc + s.totalSectionMarks, 0);
  const marksDisplay = totalCalculatedMarks > 0 ? `${totalCalculatedMarks} Marks` : options.maxMarks;

  document.getElementById("view-subject").textContent = meta.subject || "General";
  document.getElementById("view-time").textContent = options.timeAllowed;
  document.getElementById("view-topic").textContent = meta.exercise || meta.chapter || "Chapter Test";
  document.getElementById("view-marks").textContent = marksDisplay;
  document.getElementById("view-class").textContent = meta.grade || "Class 9";
  document.getElementById("view-session").textContent = options.academicSession;

  // 4. Instructions
  const instrList = document.getElementById("view-instructions");
  instrList.innerHTML = "";

  const instructionItems = [];
  if (meta.customInstructions && meta.customInstructions.length > 0) {
    meta.customInstructions.forEach(item => instructionItems.push(item));
  } else {
    instructionItems.push("All questions are compulsory and must be answered in a clean hand.");
    activeSections.forEach(sec => {
      const qCount = sec.questions.length;
      const m = sec.marksPerQ;
      if (sec.key === "note") {
        instructionItems.push(`Section ${sec.letter} contains Study Notes and Key Concepts for reference.`);
      } else {
        instructionItems.push(`Section ${sec.letter} contains ${qCount} ${sec.label} of ${m} mark${m > 1 ? "s" : ""} each.`);
      }
    });
    instructionItems.push("Write the correct question number before attempting each answer.");
  }

  instructionItems.forEach((instr) => {
    const li = document.createElement("li");
    li.textContent = `•  ${instr}`;
    instrList.appendChild(li);
  });

  // Wire inline blur saves on header elements
  bindHeaderLiveEditing();

  // 5. Render Sections & Questions List
  const container = document.getElementById("questions-container");
  container.innerHTML = "";

  let globalQuestionIndex = 1;

  activeSections.forEach((section) => {
    // Section Header Block
    const sectionWrap = document.createElement("div");
    sectionWrap.className = "paper-section-block";

    const marksBadgeText = section.key === "note"
      ? "(Theory & Reference Notes)"
      : (section.marksPerQ > 0
        ? `(${section.marksPerQ} Mark${section.marksPerQ > 1 ? "s" : ""} × ${section.questions.length} = ${section.totalSectionMarks} Marks)`
        : `(${section.totalSectionMarks} Marks)`);

    const sectionDisplayTitle = section.questions[0]?.customSectionTitle || section.fullTitle;

    sectionWrap.innerHTML = `
      <div class="divider-dashed"></div>
      <div class="section-title-row">
        <span class="section-main-title" contenteditable="true" title="Click to edit section title">${escapeHtml(sectionDisplayTitle)}</span>
        <span class="section-marks-badge">${escapeHtml(marksBadgeText)}</span>
      </div>
    `;

    const titleSpan = sectionWrap.querySelector(".section-main-title");
    if (titleSpan) {
      titleSpan.addEventListener("blur", () => {
        const val = titleSpan.textContent.trim();
        section.questions.forEach(sq => {
          sq.customSectionTitle = val;
        });
        saveCurrentData();
      });
    }

    container.appendChild(sectionWrap);

    // Section Questions
    section.questions.forEach((q) => {
      const qNum = globalQuestionIndex++;
      const qBlock = document.createElement("div");
      qBlock.className = "question-block";
      qBlock.dataset.id = q.id;

      const qIndexInMain = currentData.questions.findIndex(item => item.id === q.id);
      const isFirst = qIndexInMain === 0;
      const isLast = qIndexInMain === currentData.questions.length - 1;
      const hasImg = (q.hasImage && (q.imageData || q.imageUrl)) ||
                     (q.body && (q.body.includes("[Diagram / Question cropped") || q.body.includes("[Full Question Page")));

      // Question-level interactive toolbar
      const itemToolbar = document.createElement("div");
      itemToolbar.className = "q-item-toolbar no-print";
      itemToolbar.innerHTML = `
        <select class="q-tool-select q-sel-cat" title="Change Section / Category">
          <option value="note" ${q.category === "note" ? "selected" : ""}>Study Note (0M)</option>
          <option value="mcq" ${q.category === "mcq" ? "selected" : ""}>MCQ</option>
          <option value="vsa" ${q.category === "vsa" ? "selected" : ""}>VSA (1M)</option>
          <option value="sa" ${q.category === "sa" ? "selected" : ""}>SA (2M)</option>
          <option value="la" ${q.category === "la" ? "selected" : ""}>LA (4M)</option>
          <option value="case" ${q.category === "case" ? "selected" : ""}>Case (4M)</option>
        </select>
        <select class="q-tool-select q-sel-marks" title="Change Marks">
          <option value="0" ${q.marks === 0 ? "selected" : ""}>0 Marks (Notes)</option>
          <option value="1" ${q.marks === 1 ? "selected" : ""}>1 Mark</option>
          <option value="2" ${q.marks === 2 ? "selected" : ""}>2 Marks</option>
          <option value="3" ${q.marks === 3 ? "selected" : ""}>3 Marks</option>
          <option value="4" ${q.marks === 4 ? "selected" : ""}>4 Marks</option>
          <option value="5" ${q.marks === 5 ? "selected" : ""}>5 Marks</option>
        </select>
        <button type="button" class="q-tool-btn q-btn-up" title="Move question up" ${isFirst ? "disabled" : ""}>▲</button>
        <button type="button" class="q-tool-btn q-btn-down" title="Move question down" ${isLast ? "disabled" : ""}>▼</button>
        <button type="button" class="q-tool-btn q-btn-add-opt" title="Add option">+ Option</button>
        ${hasImg ? `<button type="button" class="q-tool-btn q-ocr-btn" title="Convert this question's image into editable typed text (OCR)">🔍 OCR to Text</button>` : ""}
        <button type="button" class="q-tool-btn btn-del q-btn-del" title="Delete question">🗑 Delete</button>
      `;

      // Options HTML
      let optionsHtml = "";
      if (q.formattedOptions && q.formattedOptions.length > 0) {
        optionsHtml = `
          <div class="q-options-container">
            ${q.formattedOptions.map((opt, optIdx) => `
              <div class="q-option-row" data-opt-idx="${optIdx}">
                <span class="q-opt-marker">${opt.marker}</span>
                <span class="q-opt-text" contenteditable="true" title="Click to edit option">${escapeHtml(opt.text)}</span>
                <button type="button" class="q-opt-del-btn no-print" title="Remove option">&times;</button>
              </div>
            `).join("")}
          </div>
        `;
      }

      // Image / Figure HTML
      let imageHtml = "";
      const imgSrc = q.imageData || q.imageUrl;
      if (q.hasImage && imgSrc) {
        imageHtml = `
          <div class="q-image-box" style="margin: 8px 0 12px 28px;">
            <img src="${escapeHtml(imgSrc)}" alt="Figure" style="max-height: 240px; max-width: 90%; object-fit: contain; border-radius: 4px; border: 1px solid #cbd5e1; background: #fff; padding: 4px;" />
          </div>
        `;
      }

      const isNote = section.key === "note" || q.category === "note";
      const qPrefix = isNote
        ? `<span class="q-number" style="color: #059669; font-weight: 800;">📌 ${escapeHtml(q.title ? q.title + ":" : "Note:")}</span>`
        : `<span class="q-number">Q${qNum}.</span>`;

      qBlock.innerHTML = `
        <div class="q-header-line">
          ${qPrefix}
          <div class="q-body-text" contenteditable="true" title="Click to edit statement">${escapeHtml(q.body)}</div>
        </div>
        ${imageHtml}
        ${optionsHtml}
      `;

      qBlock.appendChild(itemToolbar);

      // ─── Wire Question Action Handlers ──────────────────────
      const bodyTextEl = qBlock.querySelector(".q-body-text");
      bodyTextEl.addEventListener("blur", () => {
        q.body = bodyTextEl.textContent.trim();
        q.text = q.body;
        saveCurrentData();
      });

      // Delete question
      itemToolbar.querySelector(".q-btn-del").addEventListener("click", () => {
        pushUndoSnapshot();
        currentData.questions = currentData.questions.filter(item => item.id !== q.id);
        saveCurrentData();
        renderPaper(currentData, currentOptions);
        showToast("✓ Question deleted");
      });

      // Move Up
      itemToolbar.querySelector(".q-btn-up").addEventListener("click", () => {
        const idx = currentData.questions.findIndex(item => item.id === q.id);
        if (idx > 0) {
          pushUndoSnapshot();
          const temp = currentData.questions[idx];
          currentData.questions[idx] = currentData.questions[idx - 1];
          currentData.questions[idx - 1] = temp;
          saveCurrentData();
          renderPaper(currentData, currentOptions);
        }
      });

      // Move Down
      itemToolbar.querySelector(".q-btn-down").addEventListener("click", () => {
        const idx = currentData.questions.findIndex(item => item.id === q.id);
        if (idx < currentData.questions.length - 1) {
          pushUndoSnapshot();
          const temp = currentData.questions[idx];
          currentData.questions[idx] = currentData.questions[idx + 1];
          currentData.questions[idx + 1] = temp;
          saveCurrentData();
          renderPaper(currentData, currentOptions);
        }
      });

      // Category Change
      itemToolbar.querySelector(".q-sel-cat").addEventListener("change", (e) => {
        pushUndoSnapshot();
        q.category = e.target.value;
        saveCurrentData();
        renderPaper(currentData, currentOptions);
      });

      // Marks Change
      itemToolbar.querySelector(".q-sel-marks").addEventListener("change", (e) => {
        pushUndoSnapshot();
        q.marks = parseInt(e.target.value, 10) || 1;
        saveCurrentData();
        renderPaper(currentData, currentOptions);
      });

      // Add Option button
      itemToolbar.querySelector(".q-btn-add-opt").addEventListener("click", () => {
        pushUndoSnapshot();
        if (!q.options) q.options = [];
        const letters = ["a", "b", "c", "d", "e", "f"];
        const nextLetter = letters[q.options.length] || "x";
        q.options.push(`(${nextLetter}) Option text`);
        q.category = "mcq";
        saveCurrentData();
        renderPaper(currentData, currentOptions);
      });

      // Question OCR button
      const cardOcrBtn = itemToolbar.querySelector(".q-ocr-btn");
      if (cardOcrBtn) {
        cardOcrBtn.addEventListener("click", async () => {
          const src = q.imageData || q.imageUrl;
          if (!src) {
            showToast("No image attached to this question.");
            return;
          }
          showOcrProgress("Converting Question to Typed Text", `Running OCR on Question ${qNum}...`, 30);
          try {
            const rawText = await performOcrOnImage(src);
            hideOcrProgress();
            if (rawText && rawText.trim().length > 6) {
              pushUndoSnapshot();
              const parsed = parseOcrToQuestion(rawText, q.number || qNum);
              if (parsed && parsed.body) {
                q.body = parsed.body;
                q.text = parsed.body;
                if (parsed.options && parsed.options.length > 0) {
                  q.options = parsed.options;
                  q.category = "mcq";
                }
                if (parsed.number) q.number = parsed.number;
                q.hasImage = false;
                q.imageData = null;
                q.imageUrl = null;
                saveCurrentData();
                renderPaper(currentData, currentOptions);
                showToast(`✓ Question Q${q.number} converted into typed text!`);
              }
            } else {
              showToast("No clear text detected in this image.");
            }
          } catch (ocrErr) {
            hideOcrProgress();
            console.error("Card OCR failed:", ocrErr);
            showToast("OCR Error: " + ocrErr.message);
          }
        });
      }

      // Option row handlers (edit & delete)
      qBlock.querySelectorAll(".q-option-row").forEach(row => {
        const optIdx = parseInt(row.dataset.optIdx, 10);
        const optTextEl = row.querySelector(".q-opt-text");
        const delBtn = row.querySelector(".q-opt-del-btn");

        optTextEl.addEventListener("blur", () => {
          if (q.formattedOptions && q.formattedOptions[optIdx]) {
            q.formattedOptions[optIdx].text = optTextEl.textContent.trim();
            q.options = q.formattedOptions.map(fo => `${fo.marker} ${fo.text}`);
            saveCurrentData();
          }
        });

        delBtn.addEventListener("click", () => {
          if (q.formattedOptions) {
            pushUndoSnapshot();
            q.formattedOptions.splice(optIdx, 1);
            q.options = q.formattedOptions.map(fo => `${fo.marker} ${fo.text}`);
            saveCurrentData();
            renderPaper(currentData, currentOptions);
          }
        });
      });

      container.appendChild(qBlock);
    });
  });

  // Update Undo/Redo toolbar button disabled states
  updateUndoRedoUI();
}

/**
 * Bind live editing blur listeners on paper headers and metadata
 */
function bindHeaderLiveEditing() {
  const fields = [
    { id: "view-institute-name", key: "instituteName" },
    { id: "view-address", key: "address" },
    { id: "view-contact", key: "contact" },
    { id: "view-tagline", key: "tagline" },
    { id: "view-time", key: "timeAllowed" },
    { id: "view-marks", key: "maxMarks" },
    { id: "view-session", key: "academicSession" }
  ];

  fields.forEach(({ id, key }) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("blur", () => {
      currentOptions[key] = el.textContent.trim();
      chrome.storage.local.set({ examOptions: currentOptions });
      saveCurrentData();
    });
  });

  // Metadata Subject & Topic
  const subjEl = document.getElementById("view-subject");
  if (subjEl) {
    subjEl.addEventListener("blur", () => {
      if (currentData.metadata) {
        currentData.metadata.subject = subjEl.textContent.trim();
        saveCurrentData();
      }
    });
  }

  const topicEl = document.getElementById("view-topic");
  if (topicEl) {
    topicEl.addEventListener("blur", () => {
      if (currentData.metadata) {
        currentData.metadata.exercise = topicEl.textContent.trim();
        currentData.metadata.chapter = topicEl.textContent.trim();
        saveCurrentData();
      }
    });
  }

  // Class / Grade
  const classEl = document.getElementById("view-class");
  if (classEl) {
    classEl.addEventListener("blur", () => {
      if (currentData.metadata) {
        currentData.metadata.grade = classEl.textContent.trim();
        saveCurrentData();
      }
    });
  }

  // Chapter Banner
  const bannerEl = document.getElementById("view-chapter-banner");
  if (bannerEl) {
    bannerEl.addEventListener("blur", () => {
      if (currentData.metadata) {
        currentData.metadata.banner = bannerEl.textContent.trim();
        saveCurrentData();
      }
    });
  }

  // Instructions
  const instrList = document.getElementById("view-instructions");
  if (instrList) {
    instrList.addEventListener("blur", () => {
      if (!currentData.metadata) currentData.metadata = {};
      const lis = instrList.querySelectorAll("li");
      currentData.metadata.customInstructions = Array.from(lis).map(li =>
        li.textContent.replace(/^[•\s-]+/, "").trim()
      );
      saveCurrentData();
    });
  }
}

/**
 * Save currentData to chrome.storage + debounced auto-save to IndexedDB
 */
function saveCurrentData() {
  if (currentData) {
    chrome.storage.local.set({
      lastExport: currentData,
      questionBasket: currentData.questions || []
    });

    // Debounced auto-save to IndexedDB
    clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(() => autoSaveToIndexedDB(), AUTOSAVE_DELAY);
  }
}

/**
 * Persist document to IndexedDB
 */
async function autoSaveToIndexedDB() {
  if (!currentData || !currentDocId) return;

  try {
    await DocStore.saveDocument({
      id: currentDocId,
      data: JSON.parse(JSON.stringify(currentData)),
      options: { ...currentOptions }
    });
    await DocStore.setMeta("lastActiveDocId", currentDocId);

    // Flash the autosave indicator
    const indicator = document.getElementById("autosave-indicator");
    if (indicator) {
      indicator.textContent = "✓ Saved";
      indicator.classList.remove("hidden");
      setTimeout(() => indicator.classList.add("hidden"), 2500);
    }

    // Refresh sidebar entry counts/titles
    refreshSidebar();
  } catch (err) {
    console.warn("Auto-save failed:", err);
  }
}

/**
 * Rich Formatting Ribbon Initialization (Google Docs Style)
 */
function initFormattingToolbar() {
  // Track selection inside editable regions
  document.addEventListener("selectionchange", () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const node = sel.anchorNode;
      if (node && (node.nodeType === 3 ? node.parentElement : node).closest("[contenteditable='true']")) {
        lastActiveEditableRange = sel.getRangeAt(0).cloneRange();
      }
    }
  });

  // Standard execCommand buttons (text formatting only)
  const cmds = [
    { id: "tb-bold", cmd: "bold" },
    { id: "tb-italic", cmd: "italic" },
    { id: "tb-underline", cmd: "underline" },
    { id: "tb-strike", cmd: "strikeThrough" },
    { id: "tb-sup", cmd: "superscript" },
    { id: "tb-sub", cmd: "subscript" },
    { id: "tb-remove-format", cmd: "removeFormat" },
    { id: "tb-bullet", cmd: "insertUnorderedList" },
    { id: "tb-number", cmd: "insertOrderedList" }
  ];

  cmds.forEach(({ id, cmd }) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      restoreLastRange();
      document.execCommand(cmd, false, null);
      saveCurrentData();
    });
  });

  // Undo / Redo buttons → structural stack
  const undoBtn = document.getElementById("tb-undo");
  const redoBtn = document.getElementById("tb-redo");
  if (undoBtn) {
    undoBtn.addEventListener("click", (e) => {
      e.preventDefault();
      handleUndo();
    });
  }
  if (redoBtn) {
    redoBtn.addEventListener("click", (e) => {
      e.preventDefault();
      handleRedo();
    });
  }

  // Symbol Dropdown toggle
  const symBtn = document.getElementById("tb-symbols-btn");
  const symDropdown = document.getElementById("symbols-dropdown");

  symBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    symDropdown.classList.toggle("hidden");
  });

  document.addEventListener("click", (e) => {
    if (!symDropdown.contains(e.target) && e.target !== symBtn) {
      symDropdown.classList.add("hidden");
    }
  });

  // Symbol item click
  document.querySelectorAll(".sym-item").forEach(item => {
    item.addEventListener("click", (e) => {
      e.stopPropagation();
      const sym = item.getAttribute("data-sym");
      if (sym) {
        insertTextAtCursor(sym);
        symDropdown.classList.add("hidden");
      }
    });
  });
}

/**
 * Restore last active text selection
 */
function restoreLastRange() {
  if (lastActiveEditableRange) {
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(lastActiveEditableRange);
  }
}

/**
 * Insert text / symbol at cursor
 */
function insertTextAtCursor(text) {
  restoreLastRange();
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0) {
    const range = sel.getRangeAt(0);
    range.deleteContents();
    const node = document.createTextNode(text);
    range.insertNode(node);
    range.setStartAfter(node);
    range.setEndAfter(node);
    sel.removeAllRanges();
    sel.addRange(range);
    saveCurrentData();
  } else {
    // If no selection, append to first editable question body
    const firstQ = document.querySelector(".q-body-text");
    if (firstQ) {
      firstQ.focus();
      document.execCommand("insertText", false, text);
      saveCurrentData();
    }
  }
}

/**
 * Add a new custom question to the paper
 */
function handleAddQuestion() {
  pushUndoSnapshot();
  if (!currentData) {
    currentData = { metadata: {}, questions: [] };
  }
  if (!currentData.questions) {
    currentData.questions = [];
  }

  const newNum = currentData.questions.length + 1;
  const newQ = {
    id: "custom_" + Date.now() + "_" + Math.random().toString(36).substring(2, 6),
    number: String(newNum),
    marks: 2,
    category: "sa",
    body: "New question statement. Click to edit this text.",
    text: "New question statement. Click to edit this text.",
    options: [],
    hasImage: false
  };

  currentData.questions.push(newQ);
  saveCurrentData();
  renderPaper(currentData, currentOptions);

  // Focus on the newly added question
  setTimeout(() => {
    const allQBlocks = document.querySelectorAll(".question-block");
    const lastBlock = allQBlocks[allQBlocks.length - 1];
    if (lastBlock) {
      const textEl = lastBlock.querySelector(".q-body-text");
      if (textEl) {
        textEl.scrollIntoView({ behavior: "smooth", block: "center" });
        textEl.focus();
      }
    }
  }, 100);

  showToast("✓ Added new question to paper");
}

// ─── Offline OCR Engine (Tesseract.js) ──────────────────────
let ocrWorker = null;
let ocrWorkerJobCount = 0;
let ocrAbortRequested = false;

function timeoutPromise(ms, promise, errMsg = "Operation timed out") {
  let timer;
  const timeoutP = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(errMsg)), ms);
  });
  return Promise.race([
    promise.then((res) => {
      clearTimeout(timer);
      return res;
    }),
    timeoutP
  ]);
}

async function resetOcrWorker() {
  if (ocrWorker) {
    try {
      await ocrWorker.terminate();
    } catch (e) {
      console.warn("Error terminating OCR worker:", e);
    }
    ocrWorker = null;
    ocrWorkerJobCount = 0;
  }
}

async function getOcrWorker() {
  // Proactively recycle worker after 8 pages to completely avoid WASM memory leaks
  if (ocrWorker && ocrWorkerJobCount >= 8) {
    await resetOcrWorker();
  }

  if (ocrWorker) return ocrWorker;
  if (!window.Tesseract) {
    throw new Error("Tesseract OCR library is not available.");
  }

  ocrWorker = await window.Tesseract.createWorker("eng", 1, {
    workerPath: chrome.runtime.getURL("libs/tesseract-worker.min.js"),
    corePath: chrome.runtime.getURL("libs/tesseract-core.wasm.js"),
    langPath: chrome.runtime.getURL("libs"),
    workerBlobURL: false,
    gzip: true
  });
  ocrWorkerJobCount = 0;
  return ocrWorker;
}

function showOcrProgress(title, desc, percent = 0) {
  const overlay = document.getElementById("ocr-progress-overlay");
  const titleEl = document.getElementById("ocr-progress-title");
  const descEl = document.getElementById("ocr-progress-desc");
  const barEl = document.getElementById("ocr-progress-bar");
  const pctEl = document.getElementById("ocr-progress-percent");

  if (overlay) overlay.classList.remove("hidden");
  if (titleEl && title) titleEl.textContent = title;
  if (descEl && desc) descEl.textContent = desc;
  const clamped = Math.min(100, Math.max(0, percent));
  if (barEl) barEl.style.width = `${clamped}%`;
  if (pctEl) pctEl.textContent = `${clamped}%`;
}

function hideOcrProgress() {
  const overlay = document.getElementById("ocr-progress-overlay");
  if (overlay) overlay.classList.add("hidden");
}

/**
 * Auto-trim whitespace/blank margins around a cropped diagram canvas
 */
function trimCanvasWhitespace(canvas) {
  if (!canvas || canvas.width === 0 || canvas.height === 0) return null;
  try {
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    let minX = w, minY = h, maxX = 0, maxY = 0;
    let hasContent = false;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const a = data[idx + 3];

        if (a > 30 && (r < 235 || g < 235 || b < 235)) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          hasContent = true;
        }
      }
    }

    if (!hasContent || maxX <= minX || maxY <= minY) {
      return canvas.toDataURL("image/png");
    }

    const pad = 12;
    const cropX = Math.max(0, minX - pad);
    const cropY = Math.max(0, minY - pad);
    const cropW = Math.min(w - cropX, (maxX - minX) + pad * 2);
    const cropH = Math.min(h - cropY, (maxY - minY) + pad * 2);

    if (cropW < 20 || cropH < 20) return canvas.toDataURL("image/png");

    const trimmed = document.createElement("canvas");
    trimmed.width = cropW;
    trimmed.height = cropH;
    const trimmedCtx = trimmed.getContext("2d");
    trimmedCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

    return trimmed.toDataURL("image/png");
  } catch (e) {
    console.warn("trimCanvasWhitespace error:", e);
    return canvas.toDataURL("image/png");
  }
}

/**
 * Crop a rectangular vertical region from a canvas and trim blank margins
 */
function cropCanvasRegion(sourceCanvas, top, bottom, padding = 6) {
  if (!sourceCanvas || bottom <= top) return null;
  const y = Math.max(0, Math.floor(top - padding));
  const h = Math.min(sourceCanvas.height - y, Math.ceil((bottom - top) + (padding * 2)));
  if (h < 25) return null;

  try {
    const cropCanvas = document.createElement("canvas");
    cropCanvas.width = sourceCanvas.width;
    cropCanvas.height = h;
    const ctx = cropCanvas.getContext("2d");
    ctx.drawImage(
      sourceCanvas,
      0, y, sourceCanvas.width, h,
      0, 0, sourceCanvas.width, h
    );

    return trimCanvasWhitespace(cropCanvas);
  } catch (e) {
    console.warn("cropCanvasRegion error:", e);
    return null;
  }
}

async function performDetailedOcr(imageSource, timeoutMs = 22000) {
  try {
    const worker = await getOcrWorker();
    ocrWorkerJobCount++;
    const ret = await timeoutPromise(timeoutMs, worker.recognize(imageSource), "Page OCR timed out after 22s");
    return {
      text: ret?.data?.text || "",
      lines: ret?.data?.lines || []
    };
  } catch (err) {
    console.warn("performDetailedOcr error or timeout on page:", err);
    // Recycle hung/failed worker so subsequent pages can continue without freezing
    await resetOcrWorker();
    return {
      text: "",
      lines: []
    };
  }
}

async function performOcrOnImage(imageSource) {
  const res = await performDetailedOcr(imageSource);
  return res.text;
}

/**
 * Segment a page canvas into questions and their respective diagrams.
 * Eliminates drawing/diagram OCR noise from question text and crops the exact diagrams!
 */
function extractQuestionsAndDiagramsFromCanvas(canvas, lines, pageNum = 1) {
  if (!lines || lines.length === 0) return [];

  const qStartRegex = /(?:^|\s*)(?:(?:Question|Ques|Q\.?)\s*(\d+(?:\([a-zA-Z0-9]+\))?)|(\d+)[.)]\s+(?=[A-Z]))/i;
  const figureMentionRegex = /(?:\b(?:fig(?:ure)?\.?|diagram|circuit diagram|graph|chart|angle|vertex|arms|points|shown below|given below|refer to|observe the (?:figure|diagram)?|as shown in|picture|image|sketch)\b|\bsee (?:fig|figure|diagram)\b)/i;
  const optLineRegex = /^(?:\(([A-Ea-e1-5])\)|([A-Ea-e1-5])\)|([A-Ea-e1-5])\.)\s*(.+)$/;

  const qStarts = [];
  lines.forEach((l, idx) => {
    const text = l.text.trim();
    const m = text.match(qStartRegex);
    if (m) {
      qStarts.push({ idx, qNum: m[1] || m[2], line: l });
    }
  });

  if (qStarts.length === 0) return [];

  const questions = [];

  for (let i = 0; i < qStarts.length; i++) {
    const cur = qStarts[i];
    const next = qStarts[i + 1];
    const slice = lines.slice(cur.idx, next ? next.idx : lines.length);

    const statementLines = [];
    const options = [];
    let lastStatementY = null;
    let diagramStartY = null;
    let diagramEndY = next ? next.line.bbox.y0 - 6 : (canvas ? canvas.height - 10 : 1000);

    for (let j = 0; j < slice.length; j++) {
      const l = slice[j];
      let t = l.text.trim();
      if (!t) continue;

      // Ignore page header/footer markers
      if (/^(?:---|===)\s*(?:Page|PAGE)\s*\d+\s*(?:---|===)$/i.test(t)) continue;

      const isSubpart = /^(?:\([a-z0-9]+\)|[a-z0-9]+\))\s+/i.test(t);
      const isOption = optLineRegex.test(t);
      const isShortNoise = t.length <= 5 && !isSubpart && !isOption && (!l.confidence || l.confidence < 60);
      const hasNoiseSymbols = /[\/\\*^~_|<>]/.test(t) && t.length < 8;

      if (statementLines.length === 0) {
        statementLines.push(t);
        lastStatementY = l.bbox.y1;
      } else if (diagramStartY === null) {
        if (isOption) {
          const om = t.match(optLineRegex);
          options.push(`(${om[1] || om[2] || om[3]}) ${om[4]}`);
          lastStatementY = l.bbox.y1;
        } else if (isSubpart || (!isShortNoise && !hasNoiseSymbols && (l.bbox.y0 - lastStatementY < 55))) {
          statementLines.push(t);
          lastStatementY = l.bbox.y1;
        } else {
          // Detected diagram noise lines! Diagram region begins!
          diagramStartY = lastStatementY + 6;
        }
      }
    }

    if (diagramStartY === null && lastStatementY !== null) {
      if (diagramEndY - lastStatementY >= 45) {
        diagramStartY = lastStatementY + 6;
      }
    }

    let rawBody = statementLines.join("\n");
    // Strip leading question number
    rawBody = rawBody.replace(/^(?:(?:Question|Ques|Q\.?)\s*\d+(?:\([a-zA-Z0-9]+\))?|\d+[.)])\s*/i, "").trim();

    // Clean any math / symbols
    if (window.DocumentGenerator && window.DocumentGenerator.cleanMathAndText) {
      rawBody = window.DocumentGenerator.cleanMathAndText(rawBody);
    }

    const hasFig = figureMentionRegex.test(rawBody) || (diagramStartY !== null && (diagramEndY - diagramStartY >= 45));
    let diagramDataUrl = null;

    if (hasFig && diagramStartY !== null && canvas) {
      diagramDataUrl = cropCanvasRegion(canvas, diagramStartY, diagramEndY);
    }

    questions.push({
      id: "ocr_cvs_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7),
      number: cur.qNum,
      marks: options.length >= 2 ? 1 : 2,
      category: options.length >= 2 ? "mcq" : "sa",
      body: rawBody,
      text: rawBody,
      options: options,
      hasImage: !!diagramDataUrl,
      imageData: diagramDataUrl
    });
  }

  return questions;
}

function parseOcrToQuestion(rawText, fallbackNum = "1") {
  if (!rawText) return null;
  let text = rawText.replace(/\r/g, "\n").trim();

  // 1. Math and symbol cleanup
  if (window.DocumentGenerator && window.DocumentGenerator.cleanMathAndText) {
    text = window.DocumentGenerator.cleanMathAndText(text);
  }
  text = text.replace(/\^\{?([0-9nxi]+)\}?/g, (_, p) => {
    const map = { '0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','n':'ⁿ','x':'ˣ','i':'ⁱ' };
    return p.split('').map(c => map[c] || c).join('');
  });
  text = text.replace(/([A-Za-z])2\b/g, '$1²');
  text = text.replace(/([A-Za-z])3\b/g, '$1³');
  text = text.replace(/\bH2O\b/g, 'H₂O').replace(/\bCO2\b/g, 'CO₂');

  // 2. Extract question number
  let qNum = String(fallbackNum);
  const numMatch = text.match(/^(?:(?:Q\.?\s*|Question\s*|Section\s*)|\b)(\d+(?:\([a-zA-Z0-9]+\))?)[.:•)\s]+/i);
  if (numMatch) {
    qNum = numMatch[1];
    text = text.substring(numMatch[0].length).trim();
  }

  // 3. Extract options
  let options = [];
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  const letters = ["a", "b", "c", "d", "e"];
  const bodyParts = [];

  const optLineRegex = /^(?:\(([A-Ea-e1-5])\)|([A-Ea-e1-5])\)|([A-Ea-e1-5])\.)\s*(.+)$/;

  lines.forEach(line => {
    const m = line.match(optLineRegex);
    if (m) {
      const optVal = (m[4] || m[3] || m[2] || "").trim();
      options.push(`(${letters[options.length] || "a"}) ${optVal}`);
    } else if (options.length === 0) {
      bodyParts.push(line);
    } else {
      options[options.length - 1] += " " + line;
    }
  });

  // Fallback: Inline options (a) ... (b) ... (c) ... (d)
  if (options.length === 0) {
    const inlineMatches = [...text.matchAll(/(?:\(|^|\s)([A-Da-d1-4])\)\s*([^(]+)/g)];
    if (inlineMatches.length >= 2) {
      const firstIdx = text.search(/(?:\(|^|\s)[A-Da-d1-4]\)/);
      if (firstIdx > 0) {
        bodyParts.length = 0;
        bodyParts.push(text.substring(0, firstIdx).trim());
        inlineMatches.forEach(m => {
          let optText = m[2].trim().replace(/^[A-Da-d1-4][.:•\s]+/, "").trim();
          options.push(`(${letters[options.length] || "a"}) ${optText}`);
        });
      }
    }
  }

  const cleanBody = (bodyParts.length > 0 ? bodyParts.join("\n") : text).trim();

  return {
    number: qNum,
    body: cleanBody,
    options: options,
    category: options.length >= 2 ? "mcq" : "sa",
    marks: options.length >= 2 ? 1 : 2
  };
}

/**
 * Converts all images in the exam paper into typed editable text
 */
async function convertAllImagesToTypedText() {
  if (!currentData || !currentData.questions || currentData.questions.length === 0) {
    return 0;
  }

  const imageQuestions = currentData.questions.filter(q => 
    (q.hasImage && (q.imageData || q.imageUrl)) ||
    (q.body && (q.body.includes("[Diagram / Question cropped") || q.body.includes("[Full Question Page")))
  );

  if (imageQuestions.length === 0) return 0;

  showOcrProgress(
    "Converting Images to Typed Text",
    `Converting ${imageQuestions.length} image-based question(s) to editable typed text...`,
    10
  );

  let convertedCount = 0;
  for (let i = 0; i < imageQuestions.length; i++) {
    const q = imageQuestions[i];
    const pct = Math.round(((i + 1) / imageQuestions.length) * 90);
    showOcrProgress(
      "Converting Images to Typed Text",
      `Converting Question ${q.number || (i + 1)} (${i + 1} of ${imageQuestions.length})...`,
      pct
    );

    try {
      const src = q.imageData || q.imageUrl;
      if (src) {
        const rawText = await performOcrOnImage(src);
        if (rawText && rawText.trim().length > 8) {
          const parsed = parseOcrToQuestion(rawText, q.number);
          if (parsed && parsed.body) {
            q.body = parsed.body;
            q.text = parsed.body;
            if (parsed.options && parsed.options.length > 0) {
              q.options = parsed.options;
              q.category = "mcq";
            }
            if (parsed.number) q.number = parsed.number;
            q.hasImage = false;
            q.imageData = null;
            q.imageUrl = null;
            convertedCount++;
          }
        }
      }
    } catch (err) {
      console.warn("OCR conversion failed for Q" + q.number, err);
    }
  }

  hideOcrProgress();

  if (convertedCount > 0) {
    renderPaper(currentData, currentOptions);
    debouncedSave();
  }

  return convertedCount;
}

/**
 * Action bar handler: Convert all images to text
 */
async function handleConvertAllImagesToText() {
  if (!currentData || !currentData.questions || currentData.questions.length === 0) {
    showToast("No questions in paper to convert.");
    return;
  }

  pushUndoSnapshot();
  const count = await convertAllImagesToTypedText();
  if (count > 0) {
    showToast(`✓ Converted ${count} question image(s) to typed text!`);
  } else {
    showToast("No image questions found or already converted to typed text.");
  }
}

/**
 * Open in Google Docs
 * Automatically converts all images and PDF scans into typed text via OCR,
 * copies the formatted snapshot to clipboard, and opens docs.new
 */
async function handleOpenInGoogleDocs() {
  if (!currentData || !currentData.questions || currentData.questions.length === 0) {
    showToast("No questions to open. Add questions first!");
    return;
  }

  // 1. Automatically convert any image-based questions or PDF scans into typed text
  const converted = await convertAllImagesToTypedText();
  if (converted > 0) {
    showToast(`✓ Converted ${converted} question image(s) into typed text for Google Docs!`);
  }

  const paperEl = document.getElementById("paper");
  if (!paperEl) return;

  const clone = paperEl.cloneNode(true);
  clone.querySelectorAll(".no-print, .q-item-toolbar, .q-opt-del-btn, .q-ocr-btn").forEach(el => el.remove());
  clone.querySelectorAll("[contenteditable]").forEach(el => el.removeAttribute("contenteditable"));

  // Self-contained, fully styled HTML for Google Docs pasting
  const formattedHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: Calibri, 'Segoe UI', Arial, sans-serif; font-size: 11pt; color: #000000; line-height: 1.45; }
        h1 { font-size: 17pt; color: #1F497D; text-align: center; margin: 0 0 4px 0; font-weight: bold; }
        p { margin: 2px 0; }
        .center { text-align: center; }
        .divider { border-bottom: 2px solid #1F497D; margin: 8px 0 12px 0; }
        .banner { background-color: #f1f5f9; border: 1px solid #cbd5e1; padding: 6px 12px; text-align: center; font-weight: bold; color: #1F497D; margin: 8px 0; font-size: 11pt; }
        table { width: 100%; border-collapse: collapse; margin: 10px 0; }
        td { border: 1px solid #333333; padding: 6px 10px; font-size: 10pt; }
        .section-header { font-weight: bold; color: #1F497D; font-size: 11pt; margin-top: 14px; border-bottom: 1px dashed #64748b; padding-bottom: 4px; }
        .q-block { margin: 12px 0 6px 0; }
        .q-num { font-weight: bold; }
        .options-list { margin-left: 20px; margin-top: 4px; }
        .opt-item { margin: 2px 0; font-size: 10pt; }
        .opt-marker { font-weight: bold; }
      </style>
    </head>
    <body>
      ${clone.innerHTML}
    </body>
    </html>
  `;

  const plainText = clone.innerText;

  try {
    if (navigator.clipboard && window.ClipboardItem) {
      const blobHtml = new Blob([formattedHtml], { type: "text/html" });
      const blobText = new Blob([plainText], { type: "text/plain" });
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": blobHtml,
          "text/plain": blobText
        })
      ]);
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(plainText);
    }
  } catch (err) {
    console.warn("Clipboard copy notice:", err);
  }

  // Open Google Docs in new tab
  window.open("https://docs.new", "_blank");

  // Show helpful guide modal
  document.getElementById("modal-gdocs-guide").classList.remove("hidden");
}

function closeGdocsModal() {
  document.getElementById("modal-gdocs-guide").classList.add("hidden");
}

/**
 * Clear Studio Data Actions
 */
function openClearModal() {
  document.getElementById("modal-clear-confirm").classList.remove("hidden");
}

function closeClearModal() {
  document.getElementById("modal-clear-confirm").classList.add("hidden");
}

async function handleClearStudioData() {
  pushUndoSnapshot();
  currentData = {
    metadata: {},
    questions: []
  };

  await chrome.storage.local.remove(["lastExport", "questionBasket"]);
  if (currentDocId) {
    await DocStore.saveDocument({
      id: currentDocId,
      data: currentData,
      options: currentOptions
    }).catch(() => {});
  }
  closeClearModal();
  renderPaper(currentData, currentOptions);
  await refreshSidebar();
  showToast("✓ Studio data and questions cleared!");
}

/**
 * Download DOCX
 */
async function handleDownloadDOCX() {
  if (!currentData || !currentData.questions || currentData.questions.length === 0) {
    showToast("No questions to download. Add questions first!");
    return;
  }
  const btn = document.getElementById("btn-download-docx");
  const oldText = btn ? btn.innerHTML : "";
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<span>Building DOCX...</span>`;
  }

  try {
    await DocumentGenerator.generateDOCX(currentData, currentOptions);
    showToast("Template-matched DOCX downloaded!");
  } catch (err) {
    console.error("DOCX generation error:", err);
    showToast("Error creating DOCX: " + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = oldText;
    }
  }
}

/**
 * Download PDF
 */
async function handleDownloadPDF() {
  if (!currentData || !currentData.questions || currentData.questions.length === 0) {
    showToast("No questions to download. Add questions first!");
    return;
  }
  const btn = document.getElementById("btn-download-pdf");
  const oldText = btn ? btn.innerHTML : "";
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<span>Generating PDF...</span>`;
  }

  try {
    await DocumentGenerator.generatePDF(currentData, currentOptions);
    showToast("PDF downloaded!");
  } catch (err) {
    console.error("PDF generation error:", err);
    showToast("Error creating PDF: " + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = oldText;
    }
  }
}

/**
 * Settings Modal
 */
function openSettingsModal() {
  document.getElementById("inp-institute").value = currentOptions.instituteName;
  document.getElementById("inp-address").value = currentOptions.address;
  document.getElementById("inp-contact").value = currentOptions.contact;
  document.getElementById("inp-tagline").value = currentOptions.tagline;
  document.getElementById("inp-time").value = currentOptions.timeAllowed;
  document.getElementById("inp-marks").value = currentOptions.maxMarks;
  document.getElementById("inp-session").value = currentOptions.academicSession;
  document.getElementById("settings-modal").classList.remove("hidden");
}

function closeSettingsModal() {
  document.getElementById("settings-modal").classList.add("hidden");
}

function saveSettings() {
  currentOptions.instituteName = document.getElementById("inp-institute").value.trim() || currentOptions.instituteName;
  currentOptions.address = document.getElementById("inp-address").value.trim() || currentOptions.address;
  currentOptions.contact = document.getElementById("inp-contact").value.trim() || currentOptions.contact;
  currentOptions.tagline = document.getElementById("inp-tagline").value.trim() || currentOptions.tagline;
  currentOptions.timeAllowed = document.getElementById("inp-time").value.trim() || currentOptions.timeAllowed;
  currentOptions.maxMarks = document.getElementById("inp-marks").value.trim() || currentOptions.maxMarks;
  currentOptions.academicSession = document.getElementById("inp-session").value.trim() || currentOptions.academicSession;

  chrome.storage.local.set({ examOptions: currentOptions });
  closeSettingsModal();
  renderPaper(currentData, currentOptions);
  showToast("Exam template settings updated!");
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.remove("hidden");
  setTimeout(() => toast.classList.add("hidden"), 3000);
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

/**
 * ─── Structural Undo / Redo System ───────────────────────────
 */
function pushUndoSnapshot() {
  if (!currentData) return;
  // Deep clone current data & options
  const snapshot = {
    data: JSON.parse(JSON.stringify(currentData)),
    options: JSON.parse(JSON.stringify(currentOptions))
  };
  undoStack.push(snapshot);
  if (undoStack.length > MAX_UNDO) {
    undoStack.shift();
  }
  // Clear redo stack on new structural mutation
  redoStack = [];
  updateUndoRedoUI();
}

function handleUndo() {
  if (undoStack.length === 0) return;
  // Push current state to redoStack
  const currentSnapshot = {
    data: JSON.parse(JSON.stringify(currentData)),
    options: JSON.parse(JSON.stringify(currentOptions))
  };
  redoStack.push(currentSnapshot);

  // Pop from undoStack
  const prevSnapshot = undoStack.pop();
  currentData = prevSnapshot.data;
  currentOptions = prevSnapshot.options;

  saveCurrentData();
  renderPaper(currentData, currentOptions);
  updateUndoRedoUI();
  showToast("↶ Undo");
}

function handleRedo() {
  if (redoStack.length === 0) return;
  // Push current state to undoStack
  const currentSnapshot = {
    data: JSON.parse(JSON.stringify(currentData)),
    options: JSON.parse(JSON.stringify(currentOptions))
  };
  undoStack.push(currentSnapshot);

  // Pop from redoStack
  const nextSnapshot = redoStack.pop();
  currentData = nextSnapshot.data;
  currentOptions = nextSnapshot.options;

  saveCurrentData();
  renderPaper(currentData, currentOptions);
  updateUndoRedoUI();
  showToast("↷ Redo");
}

function updateUndoRedoUI() {
  const undoBtn = document.getElementById("tb-undo");
  const redoBtn = document.getElementById("tb-redo");
  if (undoBtn) {
    undoBtn.disabled = undoStack.length === 0;
    undoBtn.style.opacity = undoStack.length === 0 ? "0.35" : "1";
    undoBtn.style.cursor = undoStack.length === 0 ? "not-allowed" : "pointer";
  }
  if (redoBtn) {
    redoBtn.disabled = redoStack.length === 0;
    redoBtn.style.opacity = redoStack.length === 0 ? "0.35" : "1";
    redoBtn.style.cursor = redoStack.length === 0 ? "not-allowed" : "pointer";
  }
}

/**
 * ─── Document Library & Sidebar Management ───────────────────
 */
function toggleSidebar() {
  const sidebar = document.getElementById("doc-sidebar");
  if (!sidebar) return;
  sidebarOpen = !sidebarOpen;
  sidebar.classList.toggle("collapsed", !sidebarOpen);
}

async function refreshSidebar() {
  const docListEl = document.getElementById("doc-list");
  const countEl = document.getElementById("sidebar-doc-count");
  if (!docListEl) return;

  try {
    const docs = await DocStore.getAllDocuments();
    docListEl.innerHTML = "";

    if (countEl) {
      countEl.textContent = `${docs.length} document${docs.length === 1 ? "" : "s"}`;
    }

    if (docs.length === 0) {
      docListEl.innerHTML = `
        <div class="sidebar-empty-state">
          <span>No saved papers yet</span>
        </div>
      `;
      return;
    }

    docs.forEach(doc => {
      const item = document.createElement("div");
      item.className = `doc-item ${doc.id === currentDocId ? "active" : ""}`;
      item.dataset.id = doc.id;

      const dateStr = doc.updatedAt ? new Date(doc.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "Recently";
      const qCount = doc.questionCount || (doc.data?.questions?.length || 0);

      item.innerHTML = `
        <div class="doc-item-main">
          <div class="doc-item-title" title="${escapeHtml(doc.title || "Untitled Paper")}">${escapeHtml(doc.title || "Untitled Paper")}</div>
          <div class="doc-item-meta">
            <span class="doc-q-count">${qCount} Qs</span>
            <span class="doc-date">${dateStr}</span>
          </div>
        </div>
        <div class="doc-item-actions">
          <button class="doc-item-btn btn-doc-dup" title="Duplicate paper">📋</button>
          <button class="doc-item-btn btn-doc-del" title="Delete paper">🗑</button>
        </div>
      `;

      // Click to load document
      item.querySelector(".doc-item-main").addEventListener("click", () => {
        if (doc.id !== currentDocId) {
          loadDocument(doc.id);
        }
      });

      // Duplicate
      item.querySelector(".btn-doc-dup").addEventListener("click", (e) => {
        e.stopPropagation();
        handleDuplicateDocument(doc.id);
      });

      // Delete
      item.querySelector(".btn-doc-del").addEventListener("click", (e) => {
        e.stopPropagation();
        handleDeleteDocument(doc.id);
      });

      docListEl.appendChild(item);
    });
  } catch (err) {
    console.warn("Failed to load document list in sidebar:", err);
  }
}

async function loadDocument(id) {
  try {
    // Save current document before switching
    if (currentDocId && currentData) {
      await DocStore.saveDocument({
        id: currentDocId,
        data: JSON.parse(JSON.stringify(currentData)),
        options: { ...currentOptions }
      });
    }

    const doc = await DocStore.getDocument(id);
    if (!doc) {
      showToast("Document not found");
      return;
    }

    currentDocId = doc.id;
    currentData = doc.data || { metadata: {}, questions: [] };
    currentOptions = { ...DocumentGenerator.DEFAULT_OPTIONS, ...(doc.options || {}) };

    // Reset undo/redo on doc switch
    undoStack = [];
    redoStack = [];
    updateUndoRedoUI();

    await DocStore.setMeta("lastActiveDocId", currentDocId);
    saveCurrentData();
    renderPaper(currentData, currentOptions);
    await refreshSidebar();
    showToast(`Loaded "${doc.title || "Paper"}"`);
  } catch (err) {
    console.error("Failed to load document:", err);
    showToast("Error loading document");
  }
}

async function handleNewDocument() {
  // Save current document first
  if (currentDocId && currentData) {
    await DocStore.saveDocument({
      id: currentDocId,
      data: JSON.parse(JSON.stringify(currentData)),
      options: { ...currentOptions }
    }).catch(() => {});
  }

  currentDocId = DocStore.generateId();
  currentData = {
    metadata: {
      subject: "General Science",
      exercise: "Practice Test",
      chapter: "Practice Test",
      grade: "Class 9"
    },
    questions: []
  };
  currentOptions = { ...DocumentGenerator.DEFAULT_OPTIONS };

  undoStack = [];
  redoStack = [];
  updateUndoRedoUI();

  await DocStore.saveDocument({
    id: currentDocId,
    title: "New Examination Paper",
    data: JSON.parse(JSON.stringify(currentData)),
    options: { ...currentOptions }
  });
  await DocStore.setMeta("lastActiveDocId", currentDocId);

  saveCurrentData();
  renderPaper(currentData, currentOptions);
  await refreshSidebar();
  showToast("✓ Created new document");
}

async function handleDuplicateDocument(id) {
  try {
    const newId = await DocStore.duplicateDocument(id);
    await refreshSidebar();
    showToast("✓ Paper duplicated");
  } catch (err) {
    console.error("Duplicate failed:", err);
    showToast("Error duplicating paper");
  }
}

async function handleDeleteDocument(id) {
  if (!confirm("Are you sure you want to delete this paper from your library?")) return;

  try {
    await DocStore.deleteDocument(id);
    if (currentDocId === id) {
      const remaining = await DocStore.getAllDocuments();
      if (remaining.length > 0) {
        await loadDocument(remaining[0].id);
      } else {
        await handleNewDocument();
      }
    } else {
      await refreshSidebar();
    }
    showToast("✓ Paper deleted from library");
  } catch (err) {
    console.error("Delete document failed:", err);
    showToast("Error deleting paper");
  }
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    toast.classList.add("hidden");
  }, 2500);
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text || "";
  return div.innerHTML;
}

// ─── PDF Question Extractor Engine ───────────────────────────
if (window.pdfjsLib) {
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("libs/pdf.worker.min.js");
}

let currentPdfDoc = null;
let currentPdfPage = 1;
let autoExtractedQuestions = [];
let autoExtractedNotes = [];
let pdfPageImages = {};
let cropBox = null;
let isCropping = false;
let cropStart = { x: 0, y: 0 };

function initPdfExtractor() {
  const openBtn = document.getElementById("tb-import-pdf-btn");
  const closeBtn = document.getElementById("btn-close-pdf-modal");
  const closeBottomBtn = document.getElementById("btn-close-pdf-bottom");
  const chooseBtn = document.getElementById("btn-choose-pdf");
  const fileInput = document.getElementById("pdf-file-input");
  const dropZone = document.getElementById("pdf-upload-zone");
  const loadUrlBtn = document.getElementById("btn-load-pdf-url");
  const urlInput = document.getElementById("inp-pdf-url");

  if (!openBtn) return;

  openBtn.addEventListener("click", openPdfExtractorModal);
  if (closeBtn) closeBtn.addEventListener("click", closePdfExtractorModal);
  if (closeBottomBtn) closeBottomBtn.addEventListener("click", closePdfExtractorModal);

  if (chooseBtn && fileInput) {
    chooseBtn.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (file) loadPdfFromFile(file);
    });
  }

  // Drag & Drop
  if (dropZone) {
    dropZone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropZone.classList.add("dragover");
    });
    dropZone.addEventListener("dragleave", () => {
      dropZone.classList.remove("dragover");
    });
    dropZone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropZone.classList.remove("dragover");
      const file = e.dataTransfer.files[0];
      if (file && (file.type === "application/pdf" || file.name.endsWith(".pdf"))) {
        loadPdfFromFile(file);
      } else if (file) {
        showPdfStatus("Please drop a valid .pdf file", true);
      }
    });
  }

  // URL loading
  if (loadUrlBtn && urlInput) {
    loadUrlBtn.addEventListener("click", () => {
      const url = urlInput.value.trim();
      if (url) loadPdfFromUrl(url);
    });
    urlInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const url = urlInput.value.trim();
        if (url) loadPdfFromUrl(url);
      }
    });
  }

  // Tab switching
  const tabAuto = document.getElementById("tab-pdf-auto");
  const tabNotes = document.getElementById("tab-pdf-notes");
  const tabVisual = document.getElementById("tab-pdf-visual");
  const viewAuto = document.getElementById("pdf-view-auto");
  const viewNotes = document.getElementById("pdf-view-notes");
  const viewVisual = document.getElementById("pdf-view-visual");
  const importBtn = document.getElementById("btn-pdf-import-selected");
  const importNotesBtn = document.getElementById("btn-pdf-import-notes");

  function switchPdfTab(activeTab) {
    [tabAuto, tabNotes, tabVisual].forEach(t => t?.classList.remove("active"));
    [viewAuto, viewNotes, viewVisual].forEach(v => { if (v) v.style.display = "none"; });
    if (importBtn) importBtn.style.display = "none";
    if (importNotesBtn) importNotesBtn.style.display = "none";

    if (activeTab === "auto") {
      tabAuto?.classList.add("active");
      if (viewAuto) viewAuto.style.display = "flex";
      if (importBtn) importBtn.style.display = autoExtractedQuestions.length > 0 ? "inline-block" : "none";
    } else if (activeTab === "notes") {
      tabNotes?.classList.add("active");
      if (viewNotes) viewNotes.style.display = "flex";
      if (importNotesBtn) importNotesBtn.style.display = autoExtractedNotes.length > 0 ? "inline-block" : "none";
    } else if (activeTab === "visual") {
      tabVisual?.classList.add("active");
      if (viewVisual) viewVisual.style.display = "flex";
      renderPdfPageToCanvas(currentPdfPage);
    }
  }

  tabAuto?.addEventListener("click", () => switchPdfTab("auto"));
  tabNotes?.addEventListener("click", () => switchPdfTab("notes"));
  tabVisual?.addEventListener("click", () => switchPdfTab("visual"));

  // Visual Toolbar
  document.getElementById("btn-pdf-prev-page")?.addEventListener("click", () => {
    if (currentPdfDoc && currentPdfPage > 1) {
      currentPdfPage--;
      renderPdfPageToCanvas(currentPdfPage);
    }
  });

  document.getElementById("btn-pdf-next-page")?.addEventListener("click", () => {
    if (currentPdfDoc && currentPdfPage < currentPdfDoc.numPages) {
      currentPdfPage++;
      renderPdfPageToCanvas(currentPdfPage);
    }
  });

  document.getElementById("btn-pdf-snip-ocr")?.addEventListener("click", handleSnipCropSelectionWithOcr);
  document.getElementById("btn-pdf-snip-selection")?.addEventListener("click", handleSnipCropSelection);
  document.getElementById("btn-pdf-ocr-current-page")?.addEventListener("click", handleOcrCurrentPage);
  document.getElementById("btn-pdf-add-full-page")?.addEventListener("click", handleAddFullPageAsQuestion);

  // Auto Selection & OCR All Pages
  document.getElementById("btn-pdf-ocr-all-pages")?.addEventListener("click", handleOcrAllPdfPages);
  document.getElementById("btn-pdf-select-all")?.addEventListener("click", () => {
    document.querySelectorAll(".pdf-q-item input[type='checkbox']").forEach(cb => cb.checked = true);
  });
  document.getElementById("btn-pdf-deselect-all")?.addEventListener("click", () => {
    document.querySelectorAll(".pdf-q-item input[type='checkbox']").forEach(cb => cb.checked = false);
  });
  document.getElementById("btn-pdf-import-selected")?.addEventListener("click", handleImportSelectedQuestions);

  // Page Range Scope Controls
  document.getElementById("btn-scope-all")?.addEventListener("click", () => {
    const inp = document.getElementById("inp-pdf-scan-range");
    if (inp) inp.value = "All";
    showToast("Scan range set to All pages.");
  });

  document.getElementById("btn-scope-current")?.addEventListener("click", () => {
    const inp = document.getElementById("inp-pdf-scan-range");
    const p = (currentPdfDoc && typeof currentPdfPage === "number") ? currentPdfPage : 1;
    if (inp) inp.value = String(p);
    showToast(`Scan range set to current page (${p}).`);
  });

  document.getElementById("btn-scope-first5")?.addEventListener("click", () => {
    const inp = document.getElementById("inp-pdf-scan-range");
    const maxP = currentPdfDoc ? Math.min(5, currentPdfDoc.numPages) : 5;
    if (inp) inp.value = `1-${maxP}`;
    showToast(`Scan range set to Pages 1-${maxP}.`);
  });

  document.getElementById("btn-pdf-ocr-scan")?.addEventListener("click", () => {
    const isNotes = document.getElementById("tab-pdf-notes")?.classList.contains("active");
    handleOcrAllPdfPages(isNotes);
  });

  // Notes Selection & OCR
  document.getElementById("btn-pdf-ocr-notes")?.addEventListener("click", handleOcrAllPdfPagesForNotes);
  document.getElementById("btn-notes-select-all")?.addEventListener("click", () => {
    document.querySelectorAll("#pdf-notes-list input[type='checkbox']").forEach(cb => cb.checked = true);
  });
  document.getElementById("btn-notes-deselect-all")?.addEventListener("click", () => {
    document.querySelectorAll("#pdf-notes-list input[type='checkbox']").forEach(cb => cb.checked = false);
  });
  document.getElementById("btn-pdf-import-notes")?.addEventListener("click", handleImportSelectedNotes);

  // Cancel OCR Button
  document.getElementById("btn-cancel-ocr")?.addEventListener("click", () => {
    ocrAbortRequested = true;
    hideOcrProgress();
    showToast("Stopping scan... Saving all pages recognized so far.");
  });

  // Canvas Cropper Drag Events
  initCanvasCropper();
}

function openPdfExtractorModal() {
  document.getElementById("pdf-extractor-modal")?.classList.remove("hidden");
}

function closePdfExtractorModal() {
  document.getElementById("pdf-extractor-modal")?.classList.add("hidden");
}

function showPdfStatus(msg, isError = false) {
  const statusEl = document.getElementById("pdf-file-status");
  if (!statusEl) return;
  statusEl.style.display = "block";
  statusEl.style.color = isError ? "#f87171" : "#38bdf8";
  statusEl.textContent = msg;
}

async function loadPdfFromFile(file) {
  showPdfStatus(`Loading ${file.name}...`);
  try {
    const arrayBuffer = await file.arrayBuffer();
    await processPdfArrayBuffer(arrayBuffer, file.name);
  } catch (err) {
    console.error("Failed to load PDF file:", err);
    showPdfStatus("Error reading PDF: " + err.message, true);
  }
}

async function loadPdfFromUrl(url) {
  showPdfStatus("Fetching PDF from URL...");
  try {
    const arrayBuffer = await fetchPdfBuffer(url);
    const fileName = url.split("/").pop().split("?")[0] || "OnlinePaper.pdf";
    await processPdfArrayBuffer(arrayBuffer, decodeURIComponent(fileName));
  } catch (err) {
    console.error("Failed to fetch PDF:", err);
    showPdfStatus("Error fetching PDF: " + err.message, true);
  }
}

async function fetchPdfBuffer(url) {
  try {
    const res = await fetch(url);
    if (res.ok) return await res.arrayBuffer();
  } catch (e) {
    console.warn("Direct fetch failed, falling back to background worker:", e);
  }

  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ action: "fetchPdf", url }, (resp) => {
      if (chrome.runtime.lastError || !resp || !resp.success) {
        reject(new Error(resp?.error || chrome.runtime.lastError?.message || "Failed to load PDF"));
      } else {
        const binary = atob(resp.base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        resolve(bytes.buffer);
      }
    });
  });
}

/**
 * Convert PDF.js image object (ImageBitmap, HTMLImageElement, HTMLCanvasElement, or raw pixel buffer)
 * to a PNG data URL.
 */
function imageObjToDataUrl(img) {
  if (!img) return null;
  try {
    const canvas = document.createElement("canvas");
    if (typeof ImageBitmap !== "undefined" && img instanceof ImageBitmap) {
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      return canvas.toDataURL("image/png");
    }
    if (img.bitmap && typeof ImageBitmap !== "undefined" && img.bitmap instanceof ImageBitmap) {
      canvas.width = img.bitmap.width;
      canvas.height = img.bitmap.height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img.bitmap, 0, 0);
      return canvas.toDataURL("image/png");
    }
    if (img instanceof HTMLImageElement || img instanceof HTMLCanvasElement) {
      canvas.width = img.width || img.naturalWidth;
      canvas.height = img.height || img.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      return canvas.toDataURL("image/png");
    }
    if (img.data && img.width && img.height) {
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      const imgData = ctx.createImageData(img.width, img.height);
      const src = img.data;
      const dst = imgData.data;
      if (img.kind === 1) { // Grayscale
        for (let i = 0, j = 0; i < src.length; i++, j += 4) {
          dst[j] = src[i]; dst[j+1] = src[i]; dst[j+2] = src[i]; dst[j+3] = 255;
        }
      } else if (img.kind === 2) { // RGB
        for (let i = 0, j = 0; i < src.length; i += 3, j += 4) {
          dst[j] = src[i]; dst[j+1] = src[i]; dst[j+2] = src[i]; dst[j+3] = 255;
        }
      } else { // RGBA or raw 4/3 byte
        if (src.length === img.width * img.height * 4) {
          dst.set(src);
        } else if (src.length === img.width * img.height * 3) {
          for (let i = 0, j = 0; i < src.length; i += 3, j += 4) {
            dst[j] = src[i]; dst[j+1] = src[i]; dst[j+2] = src[i]; dst[j+3] = 255;
          }
        } else {
          return null;
        }
      }
      ctx.putImageData(imgData, 0, 0);
      return canvas.toDataURL("image/png");
    }
  } catch (e) {
    console.warn("Failed to convert image obj to dataUrl:", e);
  }
  return null;
}

/**
 * Extract embedded diagram & figure images from a PDF.js page.
 */
async function extractImagesFromPdfPage(page) {
  const images = [];
  if (!page) return images;
  try {
    const ops = await page.getOperatorList();
    if (!ops || !ops.fnArray || !window.pdfjsLib) return images;

    let currentTransform = null;
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i];
      if (fn === window.pdfjsLib.OPS.transform) {
        currentTransform = ops.argsArray[i];
      } else if (fn === window.pdfjsLib.OPS.paintImageXObject) {
        const objId = ops.argsArray[i][0];
        const tf = currentTransform;
        await new Promise((resolve) => {
          page.objs.get(objId, (img) => {
            if (img && img.width > 28 && img.height > 28) {
              const ratio = img.width / img.height;
              // Ignore thin dividers or rules
              if (ratio < 25 && ratio > 0.04) {
                const dataUrl = imageObjToDataUrl(img);
                if (dataUrl) {
                  images.push({
                    id: objId,
                    width: img.width,
                    height: img.height,
                    transform: tf,
                    dataUrl: dataUrl
                  });
                }
              }
            }
            resolve();
          });
        });
      }
    }
  } catch (e) {
    console.warn("extractImagesFromPdfPage failed:", e);
  }
  return images;
}

async function processPdfArrayBuffer(arrayBuffer, docTitle = "") {
  if (!window.pdfjsLib) {
    showPdfStatus("PDF.js library is not available", true);
    return;
  }

  showPdfStatus("Analyzing PDF structure & extracting pages...");
  const loadingTask = window.pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  currentPdfDoc = await loadingTask.promise;
  currentPdfPage = 1;
  pdfPageImages = {};

  showPdfStatus(`✓ Loaded ${docTitle || "PDF"} (${currentPdfDoc.numPages} pages)`);

  const modeTabs = document.getElementById("pdf-mode-tabs");
  if (modeTabs) modeTabs.style.display = "flex";

  const scopeBar = document.getElementById("pdf-page-scope-bar");
  if (scopeBar) scopeBar.style.display = "flex";
  const hint = document.getElementById("pdf-total-pages-hint");
  if (hint) hint.textContent = `(1–${currentPdfDoc.numPages} pages)`;
  const rangeInp = document.getElementById("inp-pdf-scan-range");
  if (rangeInp) {
    rangeInp.value = "All";
    rangeInp.placeholder = `e.g. 1-${Math.min(5, currentPdfDoc.numPages)} or All`;
  }

  // 1. Structured Text Parsing & Embedded Image Extraction across all pages
  let fullText = "";
  for (let i = 1; i <= currentPdfDoc.numPages; i++) {
    const page = await currentPdfDoc.getPage(i);

    // Extract any embedded diagrams/images for this page
    const pageImgs = await extractImagesFromPdfPage(page);
    pdfPageImages[i] = pageImgs;

    const textContent = await page.getTextContent();
    if (textContent && textContent.items && textContent.items.length > 0) {
      // Sort items by Y (descending) then X (ascending) to preserve visual line reading order
      const items = textContent.items.map(item => ({
        str: item.str,
        x: item.transform ? item.transform[4] : 0,
        y: item.transform ? item.transform[5] : 0
      })).sort((a, b) => {
        const yDiff = b.y - a.y;
        if (Math.abs(yDiff) > 3) return yDiff;
        return a.x - b.x;
      });

      let pageLines = [];
      let curLine = [];
      let lastY = null;

      items.forEach(it => {
        if (!it.str.trim()) return;
        if (lastY === null || Math.abs(it.y - lastY) > 4) {
          if (curLine.length > 0) pageLines.push(curLine.join(" "));
          curLine = [it.str.trim()];
          lastY = it.y;
        } else {
          curLine.push(it.str.trim());
        }
      });
      if (curLine.length > 0) pageLines.push(curLine.join(" "));
      fullText += `\n\n=== [PAGE ${i}] ===\n` + pageLines.join("\n");
    }
  }

  autoExtractedQuestions = splitTextIntoQuestions(fullText, pdfPageImages);
  autoExtractedNotes = extractNotesFromPdfText(fullText, pdfPageImages);

  const countBadge = document.getElementById("pdf-detected-count");
  if (countBadge) countBadge.textContent = String(autoExtractedQuestions.length);

  const notesBadge = document.getElementById("pdf-notes-count");
  if (notesBadge) notesBadge.textContent = String(autoExtractedNotes.length);

  renderAutoQuestionsList(autoExtractedQuestions);
  renderNotesList(autoExtractedNotes);

  const viewAuto = document.getElementById("pdf-view-auto");
  const viewNotes = document.getElementById("pdf-view-notes");
  const viewVisual = document.getElementById("pdf-view-visual");
  const tabAuto = document.getElementById("tab-pdf-auto");
  const tabNotes = document.getElementById("tab-pdf-notes");
  const tabVisual = document.getElementById("tab-pdf-visual");
  const importBtn = document.getElementById("btn-pdf-import-selected");
  const importNotesBtn = document.getElementById("btn-pdf-import-notes");

  [tabAuto, tabNotes, tabVisual].forEach(t => t?.classList.remove("active"));
  [viewAuto, viewNotes, viewVisual].forEach(v => { if (v) v.style.display = "none"; });
  if (importBtn) importBtn.style.display = "none";
  if (importNotesBtn) importNotesBtn.style.display = "none";

  if (autoExtractedQuestions.length > 0) {
    if (tabAuto) tabAuto.classList.add("active");
    if (viewAuto) viewAuto.style.display = "flex";
    if (importBtn) importBtn.style.display = "inline-block";
  } else if (autoExtractedNotes.length > 0) {
    if (tabNotes) tabNotes.classList.add("active");
    if (viewNotes) viewNotes.style.display = "flex";
    if (importNotesBtn) importNotesBtn.style.display = "inline-block";
  } else {
    // If scanned/raster PDF, switch to Visual Snipping mode and prompt OCR
    if (tabVisual) tabVisual.classList.add("active");
    if (viewVisual) viewVisual.style.display = "flex";
    await renderPdfPageToCanvas(1);
    showToast("Scanned PDF detected — Visual Snipping & OCR activated!");
  }
}

function splitTextIntoQuestions(fullText, pageImagesMap = {}) {
  let clean = fullText.replace(/\r/g, "\n");

  // Track page markers: === [PAGE (\d+)] ===
  const pageMarkerRegex = /(?:^|\n)\s*===\s*\[PAGE\s+(\d+)\]\s*===\s*/gi;
  const pageMarkers = [...clean.matchAll(pageMarkerRegex)].map(m => ({
    pageNum: parseInt(m[1]),
    index: m.index
  }));

  function getPageNumForIndex(idx) {
    if (pageMarkers.length === 0) return 1;
    let page = pageMarkers[0].pageNum;
    for (let p of pageMarkers) {
      if (idx >= p.index) page = p.pageNum;
      else break;
    }
    return page;
  }

  // Tier 1: Explicit Question markers
  // - "Question 1:", "Question 1", "Q. 1", "Q1:"
  // - "1 A. Question", "1 B. Question", "1. Question", "2. Question" (RD Sharma)
  const explicitRegex = /(?:^|\n|[.?!;]\s*)\s*(?:(?:Question|Ques|Q\.?)\s*(\d+(?:\([a-zA-Z0-9]+\))?)|(\d+\s*[A-Za-z]?)\s*[.)]\s*Question)\s*[:.—-]?\s*/gi;
  let matches = [...clean.matchAll(explicitRegex)];

  // Tier 2: Numbered items if no explicit "Question" markers found
  if (matches.length < 2) {
    const numberedRegex = /(?:^|\n)\s*(\d+)[.)]\s+(?=[A-Z][^=\n><×÷+]{8,})/g;
    const numMatches = [...clean.matchAll(numberedRegex)];
    const filtered = numMatches.filter(m => {
      const nextNl = clean.indexOf('\n', m.index + 1);
      const line = clean.substring(m.index, nextNl !== -1 ? nextNl : clean.length);
      if (/=\s*\d+|[><×÷+]|\b(?:since|hence|therefore|we obtain|we get|apply|let)\b/i.test(line)) return false;
      if (/^(?:Answer|Ans|Solution|Sol)\b/i.test(line.trim())) return false;
      return true;
    });
    if (filtered.length >= 2) {
      matches = filtered;
    }
  }

  if (matches.length === 0) return [];

  const list = [];
  const seenBodies = new Set();
  const figureRegex = /(?:\b(?:fig(?:ure)?\.?|diagram|circuit diagram|graph|chart|shown below|given below|observe the (?:figure|diagram)|as shown in|picture|image|sketch)\b|\bsee (?:fig|figure|diagram)\b)/i;
  const usedImagesPerPage = {};

  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const qNum = (m[1] || m[2] || String(i + 1)).replace(/\s+/g, "");
    const startIdx = m.index + m[0].length;
    const endIdx = (i + 1 < matches.length) ? matches[i + 1].index : clean.length;
    let block = clean.substring(startIdx, endIdx).trim();

    // Strip Answer / Solution block
    const solRegex = /(?:^|\n|[.?!;]\s*)\s*(?:Answer|Ans|Solution|Sol)\s*(?:\d+[A-Za-z]?)?\s*[:.—-]?\s*/i;
    const solMatch = block.match(solRegex);
    let questionBody = block;
    let solutionBody = "";

    if (solMatch && solMatch.index !== undefined) {
      questionBody = block.substring(0, solMatch.index).trim();
      solutionBody = block.substring(solMatch.index + solMatch[0].length).trim();
    }

    // Clean leading/trailing artifacts
    questionBody = questionBody.replace(/^(?:Ex|Exercise)\s*[\d.]+\s*/i, "").trim();
    questionBody = questionBody.replace(/(?:^|\n)\s*(?:---|===)\s*(?:Page|PAGE)\s*\d+\s*(?:---|===)\s*/gi, "\n").trim();
    questionBody = questionBody.replace(/\n{3,}/g, "\n\n").trim();

    if (questionBody.length < 5) continue;

    // Filter duplicates
    const norm = questionBody.toLowerCase().replace(/[^a-z0-9]/g, "").substring(0, 40);
    if (!norm || seenBodies.has(norm)) continue;
    seenBodies.add(norm);

    // Extract options if MCQ
    const parsed = parsePdfBlockOptions(questionBody);
    let body = (parsed.body || questionBody).trim();
    let options = parsed.options || [];

    // Image / Figure Detection
    const qPage = getPageNumForIndex(m.index);
    const hasFigMention = figureRegex.test(body) || figureRegex.test(solutionBody);
    let attachedImageData = null;

    const pageImgs = pageImagesMap[qPage] || [];
    if (pageImgs.length > 0) {
      const usedCount = usedImagesPerPage[qPage] || 0;
      if (hasFigMention || pageImgs.length === 1 || usedCount < pageImgs.length) {
        const imgIndex = Math.min(usedCount, pageImgs.length - 1);
        attachedImageData = pageImgs[imgIndex].dataUrl;
        usedImagesPerPage[qPage] = usedCount + 1;
      }
    }

    list.push({
      id: "pdf_q_" + (list.length + 1) + "_" + Date.now(),
      number: qNum || String(list.length + 1),
      marks: options.length >= 2 ? 1 : 2,
      category: options.length >= 2 ? "mcq" : "sa",
      body: body,
      text: body,
      options: options,
      modelAnswer: solutionBody,
      hasImage: !!attachedImageData,
      imageData: attachedImageData
    });
  }

  return list;
}

function parsePdfBlockOptions(text) {
  let body = text;
  let options = [];
  const letters = ["a", "b", "c", "d", "e"];
  const seen = new Set();

  const optRegex = /(?:\(|^|\s)([A-Da-d1-4])\)\s*([^(]+)/g;
  const matches = [...text.matchAll(optRegex)];

  if (matches.length >= 2) {
    const firstIdx = text.search(/(?:\(|^|\s)[A-Da-d1-4]\)/);
    if (firstIdx > 0) {
      body = text.substring(0, firstIdx).trim();
      matches.forEach(m => {
        let optText = m[2].trim();
        optText = optText.replace(/^[A-Da-d1-4][.:•\s]+/, "").trim();
        const norm = optText.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (norm && !seen.has(norm) && options.length < 5) {
          seen.add(norm);
          options.push(`(${letters[options.length] || "a"}) ${optText}`);
        }
      });
    }
  }

  return { body, options };
}

function renderAutoQuestionsList(questions) {
  const container = document.getElementById("pdf-auto-questions-list");
  const importBtn = document.getElementById("btn-pdf-import-selected");
  if (importBtn) {
    importBtn.style.display = (questions && questions.length > 0) ? "inline-block" : "none";
  }
  if (!container) return;
  container.innerHTML = "";

  if (!questions || questions.length === 0) {
    container.innerHTML = '<div style="padding: 24px; text-align: center; color: #94a3b8; font-size: 13px;">No questions detected yet. Switch to Visual Snipping tab or run OCR.</div>';
    return;
  }

  questions.forEach((q, idx) => {
    const item = document.createElement("div");
    item.className = "pdf-q-item";

    let optHtml = "";
    if (q.options && q.options.length > 0) {
      optHtml = `<div style="margin-top: 4px; font-size: 11.5px; color: #a5f3fc;">${q.options.join(" &nbsp;•&nbsp; ")}</div>`;
    }

    let imgHtml = "";
    if (q.hasImage && q.imageData) {
      imgHtml = `
        <div style="margin-top: 6px; display: flex; align-items: center; gap: 8px;">
          <span style="background: rgba(56, 189, 248, 0.15); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.3); font-size: 11px; padding: 2px 6px; border-radius: 4px; font-weight: 600;">📷 Figure Attached</span>
          <img src="${q.imageData}" style="max-height: 48px; max-width: 140px; border-radius: 4px; border: 1px solid #334155; object-fit: contain; background: white; padding: 2px;" alt="Question diagram">
        </div>
      `;
    }

    item.innerHTML = `
      <input type="checkbox" id="pdf-q-cb-${idx}" data-idx="${idx}" checked>
      <div class="pdf-q-item-body">
        <label for="pdf-q-cb-${idx}" style="cursor: pointer;">
          <strong>Q${q.number}.</strong> ${escapeHtml(q.body || q.text)}
          ${optHtml}
          ${imgHtml}
        </label>
        <div class="pdf-q-item-meta">
          <span>${q.options?.length > 0 ? "MCQ" : "Short Answer"}</span>
          <span>•</span>
          <span>${q.marks} Mark${q.marks !== 1 ? "s" : ""}</span>
          ${q.hasImage ? '<span style="color: #38bdf8;">• With Diagram</span>' : ''}
        </div>
      </div>
    `;

    container.appendChild(item);
  });
}

function handleImportSelectedQuestions() {
  const checkboxes = document.querySelectorAll(".pdf-q-item input[type='checkbox']:checked");
  if (checkboxes.length === 0) {
    showToast("No questions selected to import");
    return;
  }

  pushUndoSnapshot();

  // Defensively ensure currentData is initialized
  if (!currentData) {
    currentData = {
      metadata: {
        title: "Imported Question Paper",
        subject: "General",
        grade: "Class 10",
        chapter: "Imported Paper",
        instituteName: "EXPERT CLASSES, ROURKELA",
        examDate: new Date().toISOString().split("T")[0],
        timeAllowed: "1 Hour",
        maxMarks: "50"
      },
      questions: []
    };
  }
  if (!Array.isArray(currentData.questions)) {
    currentData.questions = [];
  }

  let importedCount = 0;
  checkboxes.forEach(cb => {
    const idx = parseInt(cb.getAttribute("data-idx"));
    if (autoExtractedQuestions[idx]) {
      const q = { ...autoExtractedQuestions[idx] };
      q.id = "pdf_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7);
      q.number = String(currentData.questions.length + 1);
      currentData.questions.push(q);
      importedCount++;
    }
  });

  renderPaper(currentData, currentOptions);
  debouncedSave();
  closePdfExtractorModal();
  showToast(`✓ Imported ${importedCount} questions into exam paper!`);
}

/**
 * Extracts structured study notes, definitions, points to remember, and formulas from PDF text,
 * completely excluding exercise questions, problems, MCQs, and answer solutions.
 */
function extractNotesFromPdfText(fullText, pdfPageImages = {}) {
  if (!fullText) return [];

  const clean = fullText.replace(/\r/g, "\n");

  // Track page markers: === [PAGE (\d+)] ===
  const pageMarkerRegex = /(?:^|\n)\s*===\s*\[PAGE\s+(\d+)\]\s*===\s*/gi;
  const pageMarkers = [...clean.matchAll(pageMarkerRegex)].map(m => ({
    pageNum: parseInt(m[1]),
    index: m.index
  }));

  function getPageNumForIndex(idx) {
    if (pageMarkers.length === 0) return 1;
    let page = pageMarkers[0].pageNum;
    for (let p of pageMarkers) {
      if (idx >= p.index) page = p.pageNum;
      else break;
    }
    return page;
  }

  const questionWords = /^(?:what|why|how|explain|state|define|differentiate|distinguish|calculate|find|prove|show|solve|describe|name|write|which|give|an|a|the|if|in the|from the|draw|classify|compare|fill in|match the|choose the|tick the)\b/i;

  function isQuestionLine(line) {
    const t = line.trim();
    if (/^(?:Question|Ques|Q\.?)\s*\d+[:.]?/i.test(t)) return true;
    if (/^\d+\s*[A-Za-z]?\s*[.)]\s*Question\b/i.test(t)) return true;

    const numMatch = t.match(/^(\d+)[.)]\s+(.*)$/);
    if (numMatch) {
      const rest = numMatch[2].trim();
      if (rest.endsWith("?")) return true;
      if (questionWords.test(rest)) return true;
      if (/\[\s*\d+\s*(?:marks?|m)\s*\]|\(\s*\d+\s*(?:marks?|m)\s*\)/i.test(rest)) return true;
      return false;
    }
    return false;
  }

  // Regex patterns to identify exercises / questions to exclude
  const exerciseHeaderRegex = /^(?:EXERCISE|PRACTICE PROBLEMS?|PRACTICE SHEET|QUESTIONS|ORAL QUESTIONS|REVIEW QUESTIONS|SELF ASSESSMENT|CHECK YOUR PROGRESS|TEST YOURSELF|ASSIGNMENT|WORKSHEET|IN-TEXT QUESTIONS|NCERT EXERCISES?)\b/i;
  const solutionMarkerRegex = /^(?:Answer|Ans|Solution|Sol|Explanation|Answer Key)\b/i;
  const mcqOptionLineRegex = /^(?:\(([A-Ea-e1-5])\)|[A-Ea-e]\))\s+/;

  // Regex patterns to identify theory headings
  const theoryHeadingRegex = /^(?:(?:CHAPTER\s+\d+|UNIT\s+\d+|TOPIC\s+\d+|PART\s+[A-Z])[:\s—-]+.*|(?:\d+\.|\d+\.\d+|\b[A-Z]\.)\s+[A-Z][A-Za-z0-9\s,–\/'"-]{2,60}|POINTS TO REMEMBER[:]?|KEY CONCEPTS[:]?|IMPORTANT DEFINITIONS[:]?|IMPORTANT TERMS[:]?|SUMMARY[:]?|WHAT YOU HAVE LEARNT[:]?|MIND MAP[:]?|QUICK REVISION[:]?|OVERVIEW[:]?|IMPORTANT FORMULAE?[:]?|BASIC CONCEPTS[:]?|THINGS TO REMEMBER[:]?|LAW OF [A-Z\s]+|PRINCIPLE OF [A-Z\s]+)/i;

  const rawLines = clean.split("\n");
  const notes = [];
  let currentNote = null;
  let inExerciseMode = false;
  let textIndex = 0;

  function finalizeCurrentNote() {
    if (!currentNote) return;
    const bodyText = currentNote.lines.join("\n").trim();
    if (bodyText.length >= 25) {
      // Find diagrams on this note's pages
      let attachedImage = null;
      const pages = Array.from(currentNote.pages);
      for (const p of pages) {
        const imgs = pdfPageImages[p] || [];
        if (imgs.length > 0) {
          attachedImage = imgs[0].dataUrl;
          break;
        }
      }

      // Format bullet points if any
      const points = [];
      const lines = bodyText.split("\n");
      lines.forEach(l => {
        const tr = l.trim();
        if (/^[•\-\*]\s+/.test(tr) || /^\d+\.\s+/.test(tr)) {
          points.push(tr.replace(/^[•\-\*]\s+|\d+\.\s+/, ""));
        }
      });

      let cleanedBody = bodyText;
      if (window.DocumentGenerator && window.DocumentGenerator.cleanMathAndText) {
        cleanedBody = window.DocumentGenerator.cleanMathAndText(cleanedBody);
      }

      notes.push({
        id: "note_" + (notes.length + 1) + "_" + Date.now(),
        number: String(notes.length + 1),
        title: currentNote.title || `Concept Note ${notes.length + 1}`,
        body: cleanedBody,
        text: cleanedBody,
        points: points,
        category: "note",
        marks: 0,
        options: [],
        page: pages[0] || 1,
        hasImage: !!attachedImage,
        imageData: attachedImage
      });
    }
    currentNote = null;
  }

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i].trim();
    const curIdx = textIndex;
    textIndex += rawLines[i].length + 1;

    if (!line) continue;

    // Ignore page markers in body text
    const pageMarkerMatch = line.match(/^===\s*\[PAGE\s+(\d+)\]\s*===$/i);
    if (pageMarkerMatch) {
      if (currentNote) {
        currentNote.pages.add(parseInt(pageMarkerMatch[1]));
      }
      continue;
    }

    // Ignore header / footer noise
    if (/^(?:page\s*\d+|\d+\s*\|\s*page|www\.[a-z0-9.-]+\.[a-z]{2,}|copyright|all rights reserved)/i.test(line)) {
      continue;
    }

    const curPage = getPageNumForIndex(curIdx);

    // 1. Check if an Exercise Section begins
    if (exerciseHeaderRegex.test(line)) {
      finalizeCurrentNote();
      inExerciseMode = true;
      continue;
    }

    // 2. Check if Theory / Concept Heading appears (Checked BEFORE Question line)
    const isTheoryHeading = theoryHeadingRegex.test(line) && line.length < 90 && !isQuestionLine(line);
    if (isTheoryHeading) {
      finalizeCurrentNote();
      inExerciseMode = false;

      // Clean heading title
      let cleanTitle = line.replace(/^(?:CHAPTER\s+\d+|UNIT\s+\d+|TOPIC\s+\d+|PART\s+[A-Z])[:\s—-]+/i, "");
      cleanTitle = cleanTitle.replace(/^(?:\d+\.|\d+\.\d+|\b[A-Z]\.)\s*/, "");
      cleanTitle = cleanTitle.replace(/[:]+$/, "").trim();

      currentNote = {
        title: cleanTitle,
        lines: [],
        pages: new Set([curPage])
      };
      continue;
    }

    // 3. Check if questions appear (which means we are in an exercise block)
    if (isQuestionLine(line) || solutionMarkerRegex.test(line) || mcqOptionLineRegex.test(line)) {
      if (currentNote && currentNote.lines.length > 0) {
        finalizeCurrentNote();
      }
      inExerciseMode = true;
      continue;
    }

    // If still in exercise mode, skip exercise text
    if (inExerciseMode) {
      // Check if a prominent theory block starts
      if (/^(?:Note|Important|Definition|Theorem|Law|Principle)[:]/i.test(line)) {
        inExerciseMode = false;
        finalizeCurrentNote();
        currentNote = {
          title: line.split(":")[0].trim(),
          lines: [line.split(":").slice(1).join(":").trim()],
          pages: new Set([curPage])
        };
      }
      continue;
    }

    // 4. In theory mode: collect content lines
    if (!currentNote) {
      const isDef = /^[A-Z][A-Za-z\s]{2,40}\s+(?:is defined as|is known as|refers to|means|states that)\b/i.test(line);
      const isShortHeading = line.length <= 50 && /^[A-Z0-9\s,–\/'"-]+$/.test(line) && !line.endsWith(".");

      if (isDef || isShortHeading) {
        currentNote = {
          title: isShortHeading ? line : line.split(/\s+(?:is defined as|is known as|refers to|means|states that)\b/i)[0].trim(),
          lines: [line],
          pages: new Set([curPage])
        };
      } else if (line.length > 20) {
        currentNote = {
          title: "Key Concepts",
          lines: [line],
          pages: new Set([curPage])
        };
      }
    } else {
      currentNote.lines.push(line);
      currentNote.pages.add(curPage);
    }
  }

  finalizeCurrentNote();

  return notes;
}

function renderNotesList(notes) {
  const container = document.getElementById("pdf-notes-list");
  const importBtn = document.getElementById("btn-pdf-import-notes");
  if (importBtn) {
    const tabNotes = document.getElementById("tab-pdf-notes");
    const isNotesTabActive = tabNotes && tabNotes.classList.contains("active");
    importBtn.style.display = (isNotesTabActive && notes && notes.length > 0) ? "inline-block" : "none";
  }
  if (!container) return;
  container.innerHTML = "";

  if (!notes || notes.length === 0) {
    container.innerHTML = '<div style="padding: 24px; text-align: center; color: #94a3b8; font-size: 13px;">No theory notes extracted yet. Click <strong>⚡ Scan All Pages for Notes (OCR)</strong> or load a textbook/notes PDF.</div>';
    return;
  }

  notes.forEach((note, idx) => {
    const item = document.createElement("div");
    item.className = "pdf-q-item";

    let imgHtml = "";
    if (note.hasImage && note.imageData) {
      imgHtml = `
        <div style="margin-top: 6px; display: flex; align-items: center; gap: 8px;">
          <span style="background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); font-size: 11px; padding: 2px 6px; border-radius: 4px; font-weight: 600;">📷 Conceptual Diagram Attached</span>
          <img src="${note.imageData}" style="max-height: 52px; max-width: 150px; border-radius: 4px; border: 1px solid #334155; object-fit: contain; background: white; padding: 2px;" alt="Concept diagram">
        </div>
      `;
    }

    item.innerHTML = `
      <input type="checkbox" id="pdf-note-cb-${idx}" data-idx="${idx}" checked>
      <div class="pdf-q-item-body">
        <label for="pdf-note-cb-${idx}" style="cursor: pointer;">
          <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 4px;">
            <span style="background: rgba(16, 185, 129, 0.2); color: #34d399; font-size: 11px; font-weight: 700; padding: 1px 6px; border-radius: 3px;">📌 ${escapeHtml(note.title)}</span>
            <span style="font-size: 10.5px; color: #64748b;">Page ${note.page || 1}</span>
          </div>
          <div style="color: #cbd5e1; font-size: 12px; white-space: pre-line; line-height: 1.45;">${escapeHtml(note.body || note.text)}</div>
          ${imgHtml}
        </label>
        <div class="pdf-q-item-meta" style="margin-top: 6px;">
          <span style="color: #34d399;">Study Note</span>
          <span>•</span>
          <span>${note.points?.length ? `${note.points.length} Bullet Points` : 'Theory Section'}</span>
          ${note.hasImage ? '<span style="color: #38bdf8;">• With Diagram</span>' : ''}
        </div>
      </div>
    `;

    container.appendChild(item);
  });
}

function handleImportSelectedNotes() {
  const checkboxes = document.querySelectorAll("#pdf-notes-list input[type='checkbox']:checked");
  if (checkboxes.length === 0) {
    showToast("No notes selected to import");
    return;
  }

  pushUndoSnapshot();

  if (!currentData) {
    currentData = {
      metadata: {
        title: "Study Material & Notes",
        subject: "General",
        grade: "Class 10",
        chapter: "Chapter Notes",
        instituteName: "EXPERT CLASSES, ROURKELA",
        examDate: new Date().toISOString().split("T")[0],
        timeAllowed: "Self Study",
        maxMarks: "0"
      },
      questions: []
    };
  }
  if (!Array.isArray(currentData.questions)) {
    currentData.questions = [];
  }

  let importedCount = 0;
  checkboxes.forEach(cb => {
    const idx = parseInt(cb.getAttribute("data-idx"));
    if (autoExtractedNotes[idx]) {
      const n = autoExtractedNotes[idx];
      const newNote = {
        id: "note_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7),
        number: String(currentData.questions.length + 1),
        title: n.title,
        category: "note",
        marks: 0,
        body: n.body,
        text: n.body,
        options: [],
        hasImage: !!n.hasImage,
        imageData: n.imageData || null
      };
      currentData.questions.push(newNote);
      importedCount++;
    }
  });

  renderPaper(currentData, currentOptions);
  debouncedSave();
  closePdfExtractorModal();
  showToast(`✓ Imported ${importedCount} study note(s) into document!`);
}

async function renderPdfPageToCanvas(pageNum) {
  if (!currentPdfDoc) return;
  currentPdfPage = pageNum;
  const page = await currentPdfDoc.getPage(pageNum);
  const canvas = document.getElementById("pdf-render-canvas");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const viewport = page.getViewport({ scale: 1.4 });
  canvas.width = viewport.width;
  canvas.height = viewport.height;

  await page.render({ canvasContext: ctx, viewport }).promise;

  const indicator = document.getElementById("pdf-page-num-indicator");
  if (indicator) indicator.textContent = `Page ${pageNum} / ${currentPdfDoc.numPages}`;
  clearCropSelection();
}

function clearCropSelection() {
  cropBox = null;
  const overlay = document.getElementById("pdf-crop-overlay");
  if (overlay) overlay.classList.add("hidden");
  const snipBtn = document.getElementById("btn-pdf-snip-selection");
  if (snipBtn) snipBtn.disabled = true;
  const snipOcrBtn = document.getElementById("btn-pdf-snip-ocr");
  if (snipOcrBtn) snipOcrBtn.disabled = true;
}

function initCanvasCropper() {
  const wrapper = document.getElementById("pdf-canvas-wrapper");
  const canvas = document.getElementById("pdf-render-canvas");
  const overlay = document.getElementById("pdf-crop-overlay");
  const snipBtn = document.getElementById("btn-pdf-snip-selection");
  const snipOcrBtn = document.getElementById("btn-pdf-snip-ocr");
  if (!wrapper || !canvas || !overlay) return;

  wrapper.addEventListener("mousedown", (e) => {
    if (e.target !== canvas && e.target !== overlay) return;
    const rect = canvas.getBoundingClientRect();

    cropStart.x = e.clientX - rect.left;
    cropStart.y = e.clientY - rect.top;
    isCropping = true;

    overlay.classList.remove("hidden");
    overlay.style.left = cropStart.x + "px";
    overlay.style.top = cropStart.y + "px";
    overlay.style.width = "0px";
    overlay.style.height = "0px";
    if (snipBtn) snipBtn.disabled = true;
    if (snipOcrBtn) snipOcrBtn.disabled = true;

    function onMouseMove(moveEv) {
      if (!isCropping) return;
      const currentX = Math.max(0, Math.min(canvas.width, moveEv.clientX - rect.left));
      const currentY = Math.max(0, Math.min(canvas.height, moveEv.clientY - rect.top));

      const left = Math.min(cropStart.x, currentX);
      const top = Math.min(cropStart.y, currentY);
      const width = Math.abs(currentX - cropStart.x);
      const height = Math.abs(currentY - cropStart.y);

      cropBox = { left, top, width, height };
      overlay.style.left = left + "px";
      overlay.style.top = top + "px";
      overlay.style.width = width + "px";
      overlay.style.height = height + "px";

      const isValid = width > 20 && height > 20;
      if (snipBtn) snipBtn.disabled = !isValid;
      if (snipOcrBtn) snipOcrBtn.disabled = !isValid;
    }

    function onMouseUp() {
      isCropping = false;
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    }

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  });
}

/**
 * Extract typed vector text directly from PDF page text layer within crop rectangle.
 * Also returns vertical bounds of text to identify diagrams below text.
 */
async function getTextInsideCropBox(cropBox, pageNum) {
  if (!currentPdfDoc || !cropBox) return { text: "", minTextY: 0, maxTextY: 0 };
  try {
    const page = await currentPdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.4 });
    const textContent = await page.getTextContent();
    if (!textContent || !textContent.items) return { text: "", minTextY: 0, maxTextY: 0 };

    const insideItems = [];
    let maxTextY = 0;
    let minTextY = Infinity;

    textContent.items.forEach(item => {
      if (!item.str || !item.str.trim()) return;
      const [vx, vy] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
      if (
        vx >= (cropBox.left - 15) &&
        vx <= (cropBox.left + cropBox.width + 15) &&
        vy >= (cropBox.top - 15) &&
        vy <= (cropBox.top + cropBox.height + 15)
      ) {
        insideItems.push({ str: item.str, x: vx, y: vy });
        if (vy > maxTextY) maxTextY = vy;
        if (vy < minTextY) minTextY = vy;
      }
    });

    if (insideItems.length === 0) return { text: "", minTextY: 0, maxTextY: 0 };

    insideItems.sort((a, b) => {
      const yDiff = a.y - b.y;
      if (Math.abs(yDiff) > 5) return yDiff;
      return a.x - b.x;
    });

    let lines = [];
    let cur = [];
    let lastY = null;
    insideItems.forEach(it => {
      if (lastY === null || Math.abs(it.y - lastY) > 5) {
        if (cur.length > 0) lines.push(cur.join(" "));
        cur = [it.str.trim()];
        lastY = it.y;
      } else {
        cur.push(it.str.trim());
      }
    });
    if (cur.length > 0) lines.push(cur.join(" "));
    return {
      text: lines.join("\n").trim(),
      minTextY: minTextY === Infinity ? 0 : minTextY,
      maxTextY: maxTextY
    };
  } catch (e) {
    console.warn("getTextInsideCropBox error:", e);
    return { text: "", minTextY: 0, maxTextY: 0 };
  }
}

/**
 * Snip selected area on PDF and convert directly to typed text with attached diagram detection
 */
async function handleSnipCropSelectionWithOcr() {
  if (!cropBox || cropBox.width < 15 || cropBox.height < 15) return;

  showOcrProgress("Reading Snipped Question", "Analyzing question text layer & diagram...", 30);
  try {
    const canvas = document.getElementById("pdf-render-canvas");
    const cropCanvas = document.createElement("canvas");
    cropCanvas.width = cropBox.width;
    cropCanvas.height = cropBox.height;
    const ctx = cropCanvas.getContext("2d");
    ctx.drawImage(
      canvas,
      cropBox.left, cropBox.top, cropBox.width, cropBox.height,
      0, 0, cropBox.width, cropBox.height
    );

    // 1. Try vector text layer extraction first (instant, 100% accurate)
    const textRes = await getTextInsideCropBox(cropBox, currentPdfPage);
    let rawText = textRes.text;
    let ocrLines = [];

    // 2. If no vector text or very short, run offline Tesseract OCR with detailed line boxes
    if (!rawText || rawText.length < 10) {
      showOcrProgress("Reading Snipped Question", "Running offline OCR engine...", 60);
      const ocrDetail = await performDetailedOcr(cropCanvas);
      rawText = ocrDetail.text;
      ocrLines = ocrDetail.lines;
    }

    hideOcrProgress();

    // Defensively ensure currentData
    if (!currentData) {
      currentData = {
        metadata: {
          title: "Imported Question Paper",
          subject: "General",
          grade: "Class 10",
          chapter: "Imported Paper",
          instituteName: "EXPERT CLASSES, ROURKELA",
          examDate: new Date().toISOString().split("T")[0],
          timeAllowed: "1 Hour",
          maxMarks: "50"
        },
        questions: []
      };
    }
    if (!Array.isArray(currentData.questions)) currentData.questions = [];

    const fallbackNum = String(currentData.questions.length + 1);

    // 3. Diagram / Image Detection within Crop Box
    const figureRegex = /(?:\b(?:fig(?:ure)?\.?|diagram|circuit diagram|graph|chart|angle|vertex|arms|points|shown below|given below|observe the (?:figure|diagram)?|as shown in|picture|image|sketch)\b|\bsee (?:fig|figure|diagram)\b)/i;
    let cleanBody = "";
    let detectedImgData = null;
    let parsedOptions = [];

    // If we have detailed OCR lines from the crop:
    if (ocrLines && ocrLines.length > 0) {
      const statementLines = [];
      let lastTextY = 0;

      for (let l of ocrLines) {
        const t = l.text.trim();
        if (!t) continue;
        const isSubpart = /^(?:\([a-z0-9]+\)|[a-z0-9]+\))\s+/i.test(t);
        const isOption = /^(?:\([A-Ea-e1-5]\)|[A-Ea-e1-5]\))\s+/.test(t);
        const isShortNoise = t.length <= 5 && !isSubpart && !isOption && (!l.confidence || l.confidence < 60);
        const hasNoiseSymbols = /[\/\\*^~_|<>]/.test(t) && t.length < 8;

        if (statementLines.length === 0) {
          statementLines.push(t);
          lastTextY = l.bbox.y1;
        } else if (isOption) {
          parsedOptions.push(t);
          lastTextY = l.bbox.y1;
        } else if (isSubpart || (!isShortNoise && !hasNoiseSymbols && (l.bbox.y0 - lastTextY < 45))) {
          statementLines.push(t);
          lastTextY = l.bbox.y1;
        } else {
          // Lines below represent the diagram!
          break;
        }
      }

      cleanBody = statementLines.join("\n");
      const hasFig = figureRegex.test(cleanBody) || (cropCanvas.height - lastTextY >= 35);

      if (hasFig && lastTextY > 0 && (cropCanvas.height - lastTextY >= 30)) {
        detectedImgData = cropCanvasRegion(cropCanvas, lastTextY + 5, cropCanvas.height);
      }
    }

    // If cleanBody wasn't populated from line analysis, parse from rawText
    if (!cleanBody) {
      const parsed = parseOcrToQuestion(rawText, fallbackNum);
      cleanBody = parsed?.body || rawText;
      parsedOptions = parsed?.options || [];
    }

    // Strip question number from cleanBody
    const qNumMatch = cleanBody.match(/^(?:(?:Question|Ques|Q\.?)\s*(\d+(?:\([a-zA-Z0-9]+\))?)|(\d+)[.)])\s*/i);
    const finalNum = qNumMatch ? (qNumMatch[1] || qNumMatch[2]) : fallbackNum;
    cleanBody = cleanBody.replace(/^(?:(?:Question|Ques|Q\.?)\s*\d+(?:\([a-zA-Z0-9]+\))?|\d+[.)])\s*/i, "").trim();

    // If diagram not yet cropped, check page embedded images or vector text bounds
    if (!detectedImgData) {
      if (!pdfPageImages[currentPdfPage] && currentPdfDoc) {
        const page = await currentPdfDoc.getPage(currentPdfPage);
        pdfPageImages[currentPdfPage] = await extractImagesFromPdfPage(page);
      }
      const pageImgs = pdfPageImages[currentPdfPage] || [];

      if (pageImgs.length > 0 && figureRegex.test(rawText)) {
        detectedImgData = pageImgs[0].dataUrl;
      } else if (textRes.maxTextY > 0 && (cropBox.top + cropBox.height - textRes.maxTextY) >= 35) {
        const diagTop = Math.max(0, textRes.maxTextY + 5);
        const diagHeight = Math.min(canvas.height - diagTop, (cropBox.top + cropBox.height) - diagTop);
        if (diagHeight >= 30) {
          detectedImgData = cropCanvasRegion(canvas, diagTop, diagTop + diagHeight);
        }
      } else if (figureRegex.test(cleanBody) || cropBox.height >= 120) {
        detectedImgData = trimCanvasWhitespace(cropCanvas);
      }
    }

    pushUndoSnapshot();

    const newQ = {
      id: "ocr_snip_" + Date.now(),
      number: finalNum,
      marks: parsedOptions.length >= 2 ? 1 : 2,
      category: parsedOptions.length >= 2 ? "mcq" : "sa",
      body: cleanBody || `[Question from PDF Page ${currentPdfPage}]`,
      text: cleanBody || `[Question from PDF Page ${currentPdfPage}]`,
      options: parsedOptions,
      hasImage: !!detectedImgData,
      imageData: detectedImgData || null
    };

    currentData.questions.push(newQ);

    renderPaper(currentData, currentOptions);
    debouncedSave();
    showToast(newQ.hasImage 
      ? `✓ Question Q${newQ.number} typed out with diagram attached!` 
      : `✓ Question Q${newQ.number} converted into typed text!`
    );
    clearCropSelection();
  } catch (err) {
    hideOcrProgress();
    console.error("OCR Snip failed:", err);
    showToast("OCR Error: " + err.message + ", saved as figure instead.");
    handleSnipCropSelection();
  }
}

/**
 * Snip selected area on PDF as diagram image
 */
function handleSnipCropSelection() {
  if (!cropBox || cropBox.width < 15 || cropBox.height < 15) return;
  const canvas = document.getElementById("pdf-render-canvas");
  const cropCanvas = document.createElement("canvas");
  cropCanvas.width = cropBox.width;
  cropCanvas.height = cropBox.height;

  const ctx = cropCanvas.getContext("2d");
  ctx.drawImage(
    canvas,
    cropBox.left, cropBox.top, cropBox.width, cropBox.height,
    0, 0, cropBox.width, cropBox.height
  );

  const dataUrl = cropCanvas.toDataURL("image/png");
  pushUndoSnapshot();

  if (!currentData) {
    currentData = {
      metadata: {
        title: "Imported Question Paper",
        subject: "General",
        grade: "Class 10",
        chapter: "Imported Paper",
        instituteName: "EXPERT CLASSES, ROURKELA",
        examDate: new Date().toISOString().split("T")[0],
        timeAllowed: "1 Hour",
        maxMarks: "50"
      },
      questions: []
    };
  }
  if (!Array.isArray(currentData.questions)) currentData.questions = [];

  const newQ = {
    id: "snip_" + Date.now(),
    number: String(currentData.questions.length + 1),
    marks: 2,
    category: "sa",
    body: `[Diagram / Question cropped from PDF Page ${currentPdfPage}]`,
    text: `[Diagram / Question cropped from PDF Page ${currentPdfPage}]`,
    options: [],
    hasImage: true,
    imageData: dataUrl
  };

  currentData.questions.push(newQ);

  renderPaper(currentData, currentOptions);
  debouncedSave();
  showToast("✓ Diagram / Figure snipped and added to paper!");
  clearCropSelection();
}

/**
 * Parse human page range strings, e.g. "1-5, 8, 11-14", "All", "curr", "Page 2, 4"
 */
function parsePageRange(rangeStr, totalPages) {
  if (!totalPages || totalPages < 1) return [];
  if (!rangeStr || !rangeStr.trim() || rangeStr.trim().toLowerCase() === "all" || rangeStr.trim() === "*") {
    const all = [];
    for (let i = 1; i <= totalPages; i++) all.push(i);
    return all;
  }

  const clean = rangeStr.trim().toLowerCase();
  if (clean === "current" || clean === "curr") {
    const curr = (typeof currentPdfPage === "number" && currentPdfPage >= 1 && currentPdfPage <= totalPages)
      ? currentPdfPage
      : 1;
    return [curr];
  }

  const collected = [];
  const segments = clean.split(/[,;]+/);

  for (let seg of segments) {
    seg = seg.trim().replace(/\bp(?:age)?\s*/gi, "");
    if (!seg) continue;
    if (seg.includes("-")) {
      const sub = seg.split("-").map(s => s.trim());
      const p1 = parseInt(sub[0]);
      const p2 = parseInt(sub[1]);
      if (!isNaN(p1) && !isNaN(p2)) {
        const start = Math.max(1, Math.min(p1, p2));
        const end = Math.min(totalPages, Math.max(p1, p2));
        for (let i = start; i <= end; i++) {
          collected.push(i);
        }
      } else if (!isNaN(p1) && sub[1] === "") {
        for (let i = Math.max(1, Math.min(totalPages, p1)); i <= totalPages; i++) {
          collected.push(i);
        }
      }
    } else {
      const num = parseInt(seg);
      if (!isNaN(num) && num >= 1 && num <= totalPages) {
        collected.push(num);
      }
    }
  }

  return Array.from(new Set(collected)).sort((a, b) => a - b);
}

/**
 * OCR selected or all pages of the loaded PDF and extract structured typed questions with diagrams
 */
async function handleOcrAllPdfPages(isNotesMode = false, targetPages = null) {
  if (!currentPdfDoc) return;

  const rangeInput = document.getElementById("inp-pdf-scan-range");
  const rawRange = targetPages ? null : (rangeInput ? rangeInput.value : "All");
  const pagesToScan = targetPages || parsePageRange(rawRange, currentPdfDoc.numPages);

  if (!pagesToScan || pagesToScan.length === 0) {
    showToast(`No valid pages found in "${rawRange || ''}". Specify e.g. 1-5, 8 or All.`);
    return;
  }

  ocrAbortRequested = false;
  const isAllPages = pagesToScan.length === currentPdfDoc.numPages;
  const rangeLabel = isAllPages ? `all ${currentPdfDoc.numPages} pages` : `page(s) ${pagesToScan.join(", ")}`;
  const modeTitle = isNotesMode ? "Scanning Notes with OCR" : "Scanning PDF with OCR";

  showToast(`Running OCR across ${rangeLabel}...`);
  showOcrProgress(modeTitle, "Starting offline text recognition...", 5);

  let allExtractedQuestions = [];
  let fullOcrText = "";

  const totalScan = pagesToScan.length;
  for (let idx = 0; idx < totalScan; idx++) {
    const pageNum = pagesToScan[idx];
    if (ocrAbortRequested) {
      showToast("Scan stopped. Processing scanned pages...");
      break;
    }

    const pct = Math.round(((idx + 1) / totalScan) * 90);
    showOcrProgress(modeTitle, `Recognizing text & diagrams on Page ${pageNum} (${idx + 1} of ${totalScan})...`, pct);

    try {
      const page = await currentPdfDoc.getPage(pageNum);

      // Extract any embedded diagrams/figures
      const pageImgs = await extractImagesFromPdfPage(page);
      pdfPageImages[pageNum] = pageImgs;

      // Check if the page already has clean digital vector text
      let pageText = "";
      let pageLines = [];
      try {
        const textContent = await page.getTextContent();
        const digitalStr = (textContent?.items || []).map(it => it.str).join(" ").trim();
        // If the page has significant digital text (> 40 chars), we can use digital text fast-path
        if (digitalStr.length > 40) {
          pageText = digitalStr;
        }
      } catch (texErr) {
        console.warn("Digital text check error on page " + pageNum, texErr);
      }

      // Clamped scale: Keep canvas width around 1100px so high-res PDFs don't consume 200MB+ memory per page
      const baseVp = page.getViewport({ scale: 1.0 });
      const targetWidth = 1100;
      const ocrScale = Math.min(1.35, Math.max(0.75, targetWidth / (baseVp.width || 800)));
      const viewport = page.getViewport({ scale: ocrScale });

      const offCanvas = document.createElement("canvas");
      offCanvas.width = viewport.width;
      offCanvas.height = viewport.height;
      const ctx = offCanvas.getContext("2d");
      await page.render({ canvasContext: ctx, viewport }).promise;

      // If we don't have digital text, run OCR with timeout and recycling protection
      if (!pageText) {
        const ocrRes = await performDetailedOcr(offCanvas);
        pageText = ocrRes.text || "";
        pageLines = ocrRes.lines || [];
      }

      if (pageText && pageText.trim()) {
        fullOcrText += `\n\n=== [PAGE ${pageNum}] ===\n` + pageText;
      }

      // Extract structured questions and their cropped diagrams directly from offCanvas if pageLines available
      if (pageLines.length > 0) {
        const pageQuestions = extractQuestionsAndDiagramsFromCanvas(offCanvas, pageLines, pageNum);
        if (pageQuestions.length > 0) {
          // If a preceding question had no diagram but this page starts with a diagram at the top
          if (allExtractedQuestions.length > 0) {
            const lastQ = allExtractedQuestions[allExtractedQuestions.length - 1];
            if (!lastQ.hasImage && pageQuestions[0].diagramBox) {
              const firstQStart = pageLines.find(l => /^(?:(?:Question|Ques|Q\.?)\s*\d+|\d+[.)]\s+[A-Z])/i.test(l.text.trim()));
              if (firstQStart && firstQStart.bbox.y0 > 80) {
                const topDiagram = cropCanvasRegion(offCanvas, 10, firstQStart.bbox.y0 - 6);
                if (topDiagram) {
                  lastQ.hasImage = true;
                  lastQ.imageData = topDiagram;
                }
              }
            }
          }
          allExtractedQuestions.push(...pageQuestions);
        }
      }
    } catch (e) {
      console.warn("Failed to process page " + pageNum, e);
    }
  }

  hideOcrProgress();

  // If canvas segmentation found questions, use them!
  let ocrQuestions = [];
  if (allExtractedQuestions.length > 0) {
    ocrQuestions = allExtractedQuestions;
  } else if (fullOcrText.trim()) {
    // Fallback: parse raw OCR text string
    ocrQuestions = splitTextIntoQuestions(fullOcrText, pdfPageImages);
  }

  // Also extract notes from fullOcrText!
  let newlyExtractedNotes = [];
  if (fullOcrText.trim()) {
    newlyExtractedNotes = extractNotesFromPdfText(fullOcrText, pdfPageImages);
  }

  // Merge with existing questions if partial page scan
  if (!isAllPages && autoExtractedQuestions && autoExtractedQuestions.length > 0) {
    const seenBodies = new Set(autoExtractedQuestions.map(q => (q.body || q.text || "").trim().toLowerCase().substring(0, 45)));
    ocrQuestions.forEach(q => {
      const norm = (q.body || q.text || "").trim().toLowerCase().substring(0, 45);
      if (norm && !seenBodies.has(norm)) {
        seenBodies.add(norm);
        autoExtractedQuestions.push(q);
      }
    });
  } else {
    autoExtractedQuestions = ocrQuestions;
  }

  // Merge with existing notes if partial page scan
  if (!isAllPages && autoExtractedNotes && autoExtractedNotes.length > 0) {
    const seenNotes = new Set(autoExtractedNotes.map(n => ((n.title || "") + (n.body || "")).trim().toLowerCase().substring(0, 45)));
    newlyExtractedNotes.forEach(n => {
      const norm = ((n.title || "") + (n.body || "")).trim().toLowerCase().substring(0, 45);
      if (norm && !seenNotes.has(norm)) {
        seenNotes.add(norm);
        autoExtractedNotes.push(n);
      }
    });
  } else {
    autoExtractedNotes = newlyExtractedNotes;
  }

  const countBadge = document.getElementById("pdf-detected-count");
  if (countBadge) countBadge.textContent = String(autoExtractedQuestions.length);
  renderAutoQuestionsList(autoExtractedQuestions);

  const notesBadge = document.getElementById("pdf-notes-count");
  if (notesBadge) notesBadge.textContent = String(autoExtractedNotes.length);
  renderNotesList(autoExtractedNotes);

  if (autoExtractedQuestions.length === 0 && autoExtractedNotes.length === 0) {
    showToast(`No readable questions or notes recognized on ${rangeLabel}.`);
    return;
  }

  if (isNotesMode) {
    const tabNotes = document.getElementById("tab-pdf-notes");
    if (tabNotes) tabNotes.click();
    showToast(`✓ Scanned ${rangeLabel}: ${autoExtractedNotes.length} note(s) ready!`);
  } else {
    // Switch to Auto view and guarantee button is visible
    const tabAuto = document.getElementById("tab-pdf-auto");
    const tabVisual = document.getElementById("tab-pdf-visual");
    const viewAuto = document.getElementById("pdf-view-auto");
    const viewVisual = document.getElementById("pdf-view-visual");
    const importBtn = document.getElementById("btn-pdf-import-selected");

    if (autoExtractedQuestions.length > 0) {
      if (tabAuto) tabAuto.classList.add("active");
      if (tabVisual) tabVisual.classList.remove("active");
      if (viewAuto) viewAuto.style.display = "flex";
      if (viewVisual) viewVisual.style.display = "none";
      if (importBtn) importBtn.style.display = "inline-block";
    }

    showToast(`✓ Scanned ${rangeLabel}: ${autoExtractedQuestions.length} question(s) ready!`);
  }
}

/**
 * Scan selected or all pages for notes specifically and navigate to Notes tab
 */
async function handleOcrAllPdfPagesForNotes() {
  await handleOcrAllPdfPages(true);
}

/**
 * OCR the currently viewed PDF page canvas into typed questions with diagrams
 */
async function handleOcrCurrentPage() {
  const canvas = document.getElementById("pdf-render-canvas");
  if (!canvas || canvas.width === 0) return;

  showOcrProgress("Recognizing Page Text", `Running OCR on Page ${currentPdfPage}...`, 40);
  try {
    if (!pdfPageImages[currentPdfPage] && currentPdfDoc) {
      const page = await currentPdfDoc.getPage(currentPdfPage);
      pdfPageImages[currentPdfPage] = await extractImagesFromPdfPage(page);
    }
    const pageImgs = pdfPageImages[currentPdfPage] || [];

    const ocrRes = await performDetailedOcr(canvas);
    hideOcrProgress();

    if (!ocrRes.text || ocrRes.text.trim().length < 10) {
      showToast("No clear text recognized on current page.");
      return;
    }

    // 1. Try canvas segmentation with diagram cropping
    let pageQuestions = extractQuestionsAndDiagramsFromCanvas(canvas, ocrRes.lines, currentPdfPage);

    // 2. Fallback if not detected
    if (pageQuestions.length === 0) {
      pageQuestions = splitTextIntoQuestions(
        `=== [PAGE ${currentPdfPage}] ===\n` + ocrRes.text,
        { [currentPdfPage]: pageImgs }
      );
    }

    if (!currentData) {
      currentData = {
        metadata: {
          title: "Imported Question Paper",
          subject: "General",
          grade: "Class 10",
          chapter: "Imported Paper",
          instituteName: "EXPERT CLASSES, ROURKELA",
          examDate: new Date().toISOString().split("T")[0],
          timeAllowed: "1 Hour",
          maxMarks: "50"
        },
        questions: []
      };
    }
    if (!Array.isArray(currentData.questions)) currentData.questions = [];

    if (pageQuestions.length > 0) {
      pushUndoSnapshot();
      pageQuestions.forEach(q => {
        q.id = "ocr_page_" + Date.now() + "_" + Math.random().toString(36).substring(2, 6);
        q.number = String(currentData.questions.length + 1);
        currentData.questions.push(q);
      });
      renderPaper(currentData, currentOptions);
      debouncedSave();
      showToast(`✓ Extracted ${pageQuestions.length} typed question(s) with diagrams from Page ${currentPdfPage}!`);
    } else {
      const parsed = parseOcrToQuestion(ocrRes.text, String(currentData.questions.length + 1));
      pushUndoSnapshot();
      const figureRegex = /(?:\b(?:fig(?:ure)?\.?|diagram|circuit diagram|graph|chart|angle|vertex|arms|points|shown below|given below|observe the (?:figure|diagram)?|as shown in|picture|image|sketch)\b|\bsee (?:fig|figure|diagram)\b)/i;
      const hasFig = figureRegex.test(ocrRes.text);
      const attachedImg = (hasFig && pageImgs.length > 0) ? pageImgs[0].dataUrl : null;

      const newQ = {
        id: "ocr_page_" + Date.now(),
        number: parsed?.number || String(currentData.questions.length + 1),
        marks: parsed?.marks || 4,
        category: parsed?.category || "la",
        body: parsed?.body || ocrRes.text.trim(),
        text: parsed?.body || ocrRes.text.trim(),
        options: parsed?.options || [],
        hasImage: !!attachedImg,
        imageData: attachedImg
      };
      currentData.questions.push(newQ);
      renderPaper(currentData, currentOptions);
      debouncedSave();
      showToast(`✓ Added Page ${currentPdfPage} as typed question!`);
    }
  } catch (err) {
    hideOcrProgress();
    console.error("Page OCR failed:", err);
    showToast("OCR Error: " + err.message);
  }
}

function handleAddFullPageAsQuestion() {
  const canvas = document.getElementById("pdf-render-canvas");
  if (!canvas || canvas.width === 0) return;

  const dataUrl = canvas.toDataURL("image/png");
  pushUndoSnapshot();

  if (!currentData) {
    currentData = {
      metadata: {
        title: "Imported Question Paper",
        subject: "General",
        grade: "Class 10",
        chapter: "Imported Paper",
        instituteName: "EXPERT CLASSES, ROURKELA",
        examDate: new Date().toISOString().split("T")[0],
        timeAllowed: "1 Hour",
        maxMarks: "50"
      },
      questions: []
    };
  }
  if (!Array.isArray(currentData.questions)) currentData.questions = [];

  const newQ = {
    id: "page_" + Date.now(),
    number: String(currentData.questions.length + 1),
    marks: 4,
    category: "la",
    body: `[Full Question Page ${currentPdfPage} from PDF]`,
    text: `[Full Question Page ${currentPdfPage} from PDF]`,
    options: [],
    hasImage: true,
    imageData: dataUrl
  };

  currentData.questions.push(newQ);

  renderPaper(currentData, currentOptions);
  debouncedSave();
  showToast(`✓ Page ${currentPdfPage} added as full question figure!`);
}

// ============================================================================
// Direct Test Publishing to Live Student App (Firestore REST API)
// ============================================================================

const FIREBASE_API_KEY = "AIzaSyBeeCxP9gSCegdcXdju5bcVD7ASa82Dnd0";
const FIREBASE_PROJECT_ID = "expert-classes-rourkela";
const FIRESTORE_BASE_URL = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;

let publishAnswerKeys = {}; // questionIndex -> 0, 1, 2, 3
let publishQuestionMarks = {}; // questionIndex -> marks (number)
let publishBatchesCache = [];

/**
 * Initialize Direct Publish UI listeners and state
 */
function initPublishApp() {
  const btnPublish = document.getElementById("btn-publish-app");
  if (btnPublish) {
    btnPublish.addEventListener("click", openPublishModal);
  }

  // Close modal buttons
  document.getElementById("btn-close-publish-modal")?.addEventListener("click", closePublishModal);
  document.getElementById("btn-close-publish-bottom")?.addEventListener("click", closePublishModal);

  // Auth buttons
  document.getElementById("btn-publish-login")?.addEventListener("click", handlePublishLogin);
  document.getElementById("btn-publish-logout")?.addEventListener("click", handlePublishLogout);

  // Enter key in password input submits login
  document.getElementById("inp-publish-password")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") handlePublishLogin();
  });

  // Action buttons
  document.getElementById("btn-confirm-publish")?.addEventListener("click", handleConfirmPublish);
  document.getElementById("btn-copy-test-json")?.addEventListener("click", handleCopyTestJson);
  document.getElementById("btn-download-test-json")?.addEventListener("click", handleDownloadTestJson);
}

/**
 * Read auth tokens from storage
 */
async function getPublishAuth() {
  try {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      const res = await new Promise((resolve) => chrome.storage.local.get(["paperStudioAdminAuth"], resolve));
      if (res && res.paperStudioAdminAuth) return res.paperStudioAdminAuth;
    }
  } catch (e) {
    // fallback
  }
  const raw = localStorage.getItem("paperStudioAdminAuth");
  return raw ? JSON.parse(raw) : null;
}

/**
 * Save auth tokens to storage
 */
async function setPublishAuth(authData) {
  try {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      await new Promise((resolve) => chrome.storage.local.set({ paperStudioAdminAuth: authData }, resolve));
    }
  } catch (e) {}
  localStorage.setItem("paperStudioAdminAuth", JSON.stringify(authData));
}

/**
 * Clear auth tokens
 */
async function clearPublishAuth() {
  try {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      await new Promise((resolve) => chrome.storage.local.remove(["paperStudioAdminAuth"], resolve));
    }
  } catch (e) {}
  localStorage.removeItem("paperStudioAdminAuth");
}

/**
 * Get valid ID Token, auto-refreshing if expired or within 2 minutes of expiry
 */
async function getValidAuthToken() {
  const auth = await getPublishAuth();
  if (!auth || !auth.idToken) return null;

  const now = Date.now();
  // Check if token expires within 2 minutes
  if (auth.expiresAt && now > auth.expiresAt - 120000) {
    if (!auth.refreshToken) return null;
    try {
      const refreshUrl = `https://securetoken.googleapis.com/v1/token?key=${FIREBASE_API_KEY}`;
      const resp = await fetch(refreshUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(auth.refreshToken)}`
      });
      const data = await resp.json();
      if (data.id_token) {
        auth.idToken = data.id_token;
        auth.refreshToken = data.refresh_token || auth.refreshToken;
        auth.expiresAt = Date.now() + (parseInt(data.expires_in, 10) || 3600) * 1000;
        await setPublishAuth(auth);
        return auth.idToken;
      }
    } catch (e) {
      console.warn("Token refresh failed:", e);
      return null;
    }
  }
  return auth.idToken;
}

/**
 * Update the auth banner state in the modal
 */
function updatePublishAuthUI(auth) {
  const loggedInDiv = document.getElementById("publish-auth-logged-in");
  const loggedOutDiv = document.getElementById("publish-auth-logged-out");
  const emailSpan = document.getElementById("publish-admin-email");
  const errorDiv = document.getElementById("publish-auth-error");

  if (errorDiv) {
    errorDiv.style.display = "none";
    errorDiv.textContent = "";
  }

  if (auth && auth.email) {
    loggedInDiv.style.display = "flex";
    loggedOutDiv.style.display = "none";
    emailSpan.textContent = `Connected as ${auth.email}`;
  } else {
    loggedInDiv.style.display = "none";
    loggedOutDiv.style.display = "flex";
  }
}

/**
 * Handle admin login inside the publish modal
 */
async function handlePublishLogin() {
  const emailInput = document.getElementById("inp-publish-email");
  const passInput = document.getElementById("inp-publish-password");
  const errorDiv = document.getElementById("publish-auth-error");
  const btn = document.getElementById("btn-publish-login");

  const email = emailInput?.value.trim();
  const password = passInput?.value.trim();

  if (!email || !password) {
    if (errorDiv) {
      errorDiv.textContent = "Please enter both admin email and password.";
      errorDiv.style.display = "block";
    }
    return;
  }

  btn.disabled = true;
  btn.textContent = "Signing In...";
  if (errorDiv) errorDiv.style.display = "none";

  try {
    const url = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FIREBASE_API_KEY}`;
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password,
        returnSecureToken: true
      })
    });

    const data = await resp.json();
    if (!resp.ok || data.error) {
      throw new Error(data.error?.message || "Authentication failed");
    }

    const authData = {
      email: data.email,
      idToken: data.idToken,
      refreshToken: data.refreshToken,
      localId: data.localId,
      expiresAt: Date.now() + (parseInt(data.expiresIn, 10) || 3600) * 1000
    };

    await setPublishAuth(authData);
    updatePublishAuthUI(authData);
    showToast("✓ Admin authenticated successfully!");
    // Fetch live batches for the selector
    loadPublishBatches(authData.idToken);
  } catch (err) {
    console.error("Publish sign-in error:", err);
    if (errorDiv) {
      errorDiv.textContent = `Login failed: ${err.message}`;
      errorDiv.style.display = "block";
    }
  } finally {
    btn.disabled = false;
    btn.textContent = "Sign In";
  }
}

/**
 * Handle admin logout
 */
async function handlePublishLogout() {
  await clearPublishAuth();
  updatePublishAuthUI(null);
  showToast("Admin disconnected.");
}

/**
 * Fetch available student batches from Firestore
 */
async function loadPublishBatches(token) {
  const batchSelect = document.getElementById("sel-pub-batch");
  if (!batchSelect) return;

  try {
    const idToken = token || (await getValidAuthToken());
    if (!idToken) return;

    const url = `${FIRESTORE_BASE_URL}/batches`;
    const resp = await fetch(url, {
      headers: {
        Authorization: `Bearer ${idToken}`
      }
    });

    if (!resp.ok) return;

    const data = await resp.json();
    const docs = data.documents || [];
    publishBatchesCache = docs;

    batchSelect.innerHTML = '<option value="">All Batches (Public to Enrolled Students)</option>';
    docs.forEach((doc) => {
      const docId = doc.name.split("/").pop();
      const fields = doc.fields || {};
      const name = fields.name?.stringValue || "Batch";
      const cls = fields.className?.stringValue || "";
      const board = fields.board?.stringValue || "";
      batchSelect.innerHTML += `<option value="${docId}">${name} (${cls} - ${board})</option>`;
    });
  } catch (e) {
    console.warn("Could not load batches:", e);
  }
}

/**
 * Open the Publish Modal and populate data
 */
async function openPublishModal() {
  const questions = cleanQuestionData(currentData?.questions || []);
  if (questions.length === 0) {
    alert("Please add or import some questions to your paper before publishing!");
    return;
  }

  const meta = currentData.metadata || {};
  const options = currentOptions || {};

  // 1. Populate metadata inputs
  document.getElementById("inp-pub-title").value = meta.chapter || meta.title || "Practice Homework Test";
  if (meta.subject) {
    const subjSel = document.getElementById("sel-pub-subject");
    for (let opt of subjSel.options) {
      if (opt.value.toLowerCase() === meta.subject.toLowerCase()) {
        subjSel.value = opt.value;
        break;
      }
    }
  }
  document.getElementById("inp-pub-class").value = meta.grade || "Class 10";

  // Parse duration if available e.g. "1 Hour" -> 60, "30 Mins" -> 30
  let durMins = 30;
  const timeStr = String(options.timeAllowed || "").toLowerCase();
  if (timeStr.includes("hour")) {
    const h = parseFloat(timeStr) || 1;
    durMins = Math.round(h * 60);
  } else if (timeStr.includes("min")) {
    durMins = parseInt(timeStr, 10) || 30;
  }
  document.getElementById("inp-pub-duration").value = durMins;

  // Set default due date to 7 days in future (YYYY-MM-DD)
  const defaultDueDate = new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0];
  document.getElementById("inp-pub-due-date").value = defaultDueDate;

  // 2. Auth State
  const auth = await getPublishAuth();
  updatePublishAuthUI(auth);
  if (auth && auth.idToken) {
    loadPublishBatches(auth.idToken);
  }

  // 3. Render questions list with option selectors
  renderPublishQuestionsList(questions);

  // 4. Reset status box
  const statusBox = document.getElementById("publish-status-box");
  if (statusBox) statusBox.style.display = "none";

  // Show modal
  document.getElementById("publish-app-modal")?.classList.remove("hidden");
}

function closePublishModal() {
  document.getElementById("publish-app-modal")?.classList.add("hidden");
}

/**
 * Render questions inside modal for answer-key picking and marks editing
 */
function renderPublishQuestionsList(questions) {
  const listEl = document.getElementById("publish-questions-list");
  const badgeEl = document.getElementById("pub-q-count-badge");
  if (!listEl) return;

  listEl.innerHTML = "";
  badgeEl.textContent = `${questions.length} Question${questions.length === 1 ? "" : "s"}`;

  questions.forEach((q, idx) => {
    const isMcq = Array.isArray(q.options) && q.options.length >= 2;
    if (publishAnswerKeys[idx] === undefined && isMcq) {
      // Default to 0 (Option A) if not selected
      publishAnswerKeys[idx] = 0;
    }

    const marks = publishQuestionMarks[idx] !== undefined ? publishQuestionMarks[idx] : (q.marks || (isMcq ? 4 : 2));
    publishQuestionMarks[idx] = marks;

    const card = document.createElement("div");
    card.className = "publish-modal-card pub-q-card";
    card.style.cssText = "background: #0f172a; border: 1px solid #334155; border-radius: 8px; padding: 12px; display: flex; flex-direction: column; gap: 8px;";

    const qText = (q.body || q.text || "").trim();

    let optionsHtml = "";
    if (isMcq) {
      optionsHtml = `
        <div style="display: flex; flex-direction: column; gap: 6px; margin-top: 6px;">
          ${q.options.map((opt, optIdx) => {
            const letter = ["A", "B", "C", "D", "E", "F"][optIdx] || String(optIdx + 1);
            const isSelected = publishAnswerKeys[idx] === optIdx;
            return `
              <div class="pub-opt-btn ${isSelected ? 'correct' : ''}" data-qidx="${idx}" data-optidx="${optIdx}" style="display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 6px; border: 1px solid ${isSelected ? '#34d399' : '#334155'}; background: ${isSelected ? 'rgba(52, 211, 153, 0.15)' : '#1e293b'}; cursor: pointer; transition: all 0.15s ease;">
                <span style="font-weight: 700; font-size: 11px; width: 22px; height: 22px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: ${isSelected ? '#34d399' : '#334155'}; color: ${isSelected ? '#0f172a' : '#cbd5e1'};">${letter}</span>
                <span style="font-size: 12px; color: ${isSelected ? '#f0fdf4' : '#cbd5e1'}; flex: 1;">${escapeHtml(opt)}</span>
                ${isSelected ? '<span style="color: #34d399; font-size: 11px; font-weight: 700;">✓ Correct Key</span>' : ''}
              </div>
            `;
          }).join("")}
        </div>
      `;
    } else {
      optionsHtml = `
        <div style="font-size: 11.5px; color: #94a3b8; font-style: italic; background: #1e293b; padding: 6px 10px; border-radius: 6px; border: 1px dashed #475569;">
          ✍️ Subjective Question (students will write answer and submit photo/text)
        </div>
      `;
    }

    card.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
        <div style="display: flex; gap: 8px; flex: 1;">
          <span style="font-weight: 700; font-size: 12px; color: #38bdf8; background: #1e293b; padding: 2px 6px; border-radius: 4px; height: fit-content;">Q${idx + 1}</span>
          <div style="font-size: 12.5px; color: #f1f5f9; line-height: 1.4; flex: 1;">${escapeHtml(qText)}</div>
        </div>
        <div style="display: flex; align-items: center; gap: 6px; white-space: nowrap;">
          <label style="font-size: 11px; color: #94a3b8;">Marks:</label>
          <input type="number" class="pub-q-marks-inp" data-qidx="${idx}" value="${marks}" min="1" max="100" style="width: 50px; padding: 3px 6px; font-size: 12px; background: #1e293b; border: 1px solid #475569; border-radius: 4px; color: white; text-align: center;">
        </div>
      </div>
      ${optionsHtml}
    `;

    // Bind option click
    card.querySelectorAll(".pub-opt-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const qIndex = parseInt(btn.getAttribute("data-qidx"), 10);
        const optIndex = parseInt(btn.getAttribute("data-optidx"), 10);
        publishAnswerKeys[qIndex] = optIndex;
        // Re-render question card
        renderPublishQuestionsList(questions);
      });
    });

    // Bind marks change
    const marksInput = card.querySelector(".pub-q-marks-inp");
    marksInput?.addEventListener("change", (e) => {
      const qIndex = parseInt(e.target.getAttribute("data-qidx"), 10);
      const val = parseInt(e.target.value, 10) || 1;
      publishQuestionMarks[qIndex] = val;
    });

    listEl.appendChild(card);
  });
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Handle direct publishing of test + questions to Firestore
 */
async function handleConfirmPublish() {
  const token = await getValidAuthToken();
  if (!token) {
    alert("⚠️ Please sign in as an Admin in the banner above before publishing!");
    document.getElementById("inp-publish-email")?.focus();
    return;
  }

  const questions = cleanQuestionData(currentData?.questions || []);
  if (questions.length === 0) {
    alert("No questions found to publish.");
    return;
  }

  const title = document.getElementById("inp-pub-title").value.trim() || "Untitled Test";
  const subject = document.getElementById("sel-pub-subject").value || "General";
  const className = document.getElementById("inp-pub-class").value.trim() || "Class 10";
  const duration = parseInt(document.getElementById("inp-pub-duration").value, 10) || 30;
  const batchId = document.getElementById("sel-pub-batch").value || "";
  const dueDateStr = document.getElementById("inp-pub-due-date").value;
  const defaultNegMarks = parseFloat(document.getElementById("inp-pub-neg-marks").value) || 0.0;

  const dueDateMs = dueDateStr ? new Date(dueDateStr).getTime() : Date.now() + 7 * 86400000;

  const totalMarks = questions.reduce((sum, q, idx) => {
    const m = publishQuestionMarks[idx] !== undefined ? publishQuestionMarks[idx] : (q.marks || 4);
    return sum + m;
  }, 0);

  // Status & Progress UI
  const statusBox = document.getElementById("publish-status-box");
  const statusText = document.getElementById("publish-status-text");
  const progressBar = document.getElementById("publish-status-progress");
  const confirmBtn = document.getElementById("btn-confirm-publish");

  statusBox.style.display = "block";
  confirmBtn.disabled = true;
  progressBar.style.width = "5%";
  statusText.textContent = "Creating test header in Firestore...";

  try {
    // 1. Create Test Document
    const testPayload = {
      fields: {
        title: { stringValue: title },
        subject: { stringValue: subject },
        className: { stringValue: className },
        duration: { integerValue: String(duration) },
        totalMarks: { integerValue: String(totalMarks) },
        questionCount: { integerValue: String(questions.length) },
        status: { stringValue: "published" },
        dueDate: { integerValue: String(dueDateMs) },
        batchIds: {
          arrayValue: {
            values: batchId ? [{ stringValue: batchId }] : []
          }
        },
        createdAt: { integerValue: String(Date.now()) }
      }
    };

    const createTestUrl = `${FIRESTORE_BASE_URL}/tests`;
    const testResp = await fetch(createTestUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(testPayload)
    });

    const testDoc = await testResp.json();
    if (!testResp.ok || !testDoc.name) {
      throw new Error(testDoc.error?.message || "Failed to create test in database");
    }

    const testId = testDoc.name.split("/").pop();
    progressBar.style.width = "20%";

    // 2. Create questions in tests/{testId}/questions
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const isMcq = Array.isArray(q.options) && q.options.length >= 2;
      const correctIdx = isMcq ? (publishAnswerKeys[i] !== undefined ? publishAnswerKeys[i] : 0) : -1;
      const marks = publishQuestionMarks[i] !== undefined ? publishQuestionMarks[i] : (q.marks || (isMcq ? 4 : 2));
      const negMarks = isMcq ? (q.negativeMarks !== undefined ? parseFloat(q.negativeMarks) : defaultNegMarks) : 0.0;

      statusText.textContent = `Publishing question ${i + 1} of ${questions.length}...`;

      const qPayload = {
        fields: {
          text: { stringValue: (q.body || q.text || "").trim() },
          type: { stringValue: isMcq ? "mcq" : "subjective" },
          options: {
            arrayValue: {
              values: (q.options || []).map((opt) => ({ stringValue: String(opt) }))
            }
          },
          correctAnswer: { integerValue: String(correctIdx) },
          modelAnswer: { stringValue: q.modelAnswer || "" },
          marks: { integerValue: String(marks) },
          negativeMarks: { doubleValue: negMarks },
          order: { integerValue: String(i) }
        }
      };

      if (q.imageUrl || q.imageData) {
        if (q.imageUrl) {
          qPayload.fields.imageUrl = { stringValue: q.imageUrl };
        }
      }

      const qUrl = `${FIRESTORE_BASE_URL}/tests/${testId}/questions`;
      const qResp = await fetch(qUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(qPayload)
      });

      if (!qResp.ok) {
        const errData = await qResp.json();
        console.warn(`Failed to save question ${i + 1}:`, errData);
      }

      const pct = 20 + Math.round(((i + 1) / questions.length) * 80);
      progressBar.style.width = `${pct}%`;
    }

    progressBar.style.width = "100%";
    statusText.textContent = `🎉 Success! Test published live to student app!`;

    showToast(`🚀 Published "${title}" (${questions.length} Qs) to student app!`);

    setTimeout(() => {
      closePublishModal();
      confirmBtn.disabled = false;
      statusBox.style.display = "none";
    }, 1800);
  } catch (err) {
    console.error("Publish test error:", err);
    statusText.textContent = `❌ Error: ${err.message}`;
    confirmBtn.disabled = false;
  }
}

/**
 * Generate test export bundle object
 */
function buildTestExportBundle() {
  const questions = cleanQuestionData(currentData?.questions || []);
  const title = document.getElementById("inp-pub-title")?.value.trim() || currentData.metadata?.chapter || "Practice Test";
  const subject = document.getElementById("sel-pub-subject")?.value || currentData.metadata?.subject || "General";
  const className = document.getElementById("inp-pub-class")?.value.trim() || currentData.metadata?.grade || "Class 10";
  const duration = parseInt(document.getElementById("inp-pub-duration")?.value, 10) || 30;
  const batchId = document.getElementById("sel-pub-batch")?.value || "";
  const dueDateStr = document.getElementById("inp-pub-due-date")?.value;
  const defaultNegMarks = parseFloat(document.getElementById("inp-pub-neg-marks")?.value) || 0.0;
  const dueDateMs = dueDateStr ? new Date(dueDateStr).getTime() : Date.now() + 7 * 86400000;

  const totalMarks = questions.reduce((sum, q, idx) => {
    const m = publishQuestionMarks[idx] !== undefined ? publishQuestionMarks[idx] : (q.marks || 4);
    return sum + m;
  }, 0);

  return {
    test: {
      title,
      subject,
      className,
      duration,
      totalMarks,
      questionCount: questions.length,
      status: "published",
      dueDate: dueDateMs,
      batchIds: batchId ? [batchId] : []
    },
    questions: questions.map((q, idx) => {
      const isMcq = Array.isArray(q.options) && q.options.length >= 2;
      return {
        text: (q.body || q.text || "").trim(),
        type: isMcq ? "mcq" : "subjective",
        options: q.options || [],
        correctAnswer: isMcq ? (publishAnswerKeys[idx] !== undefined ? publishAnswerKeys[idx] : 0) : -1,
        modelAnswer: q.modelAnswer || "",
        marks: publishQuestionMarks[idx] !== undefined ? publishQuestionMarks[idx] : (q.marks || (isMcq ? 4 : 2)),
        negativeMarks: isMcq ? (q.negativeMarks !== undefined ? parseFloat(q.negativeMarks) : defaultNegMarks) : 0.0,
        order: idx,
        imageUrl: q.imageUrl || null
      };
    })
  };
}

/**
 * Copy JSON bundle to clipboard for Admin Panel import
 */
function handleCopyTestJson() {
  const bundle = buildTestExportBundle();
  const jsonStr = JSON.stringify(bundle, null, 2);
  navigator.clipboard.writeText(jsonStr).then(() => {
    showToast("📋 Test JSON copied to clipboard! Ready to paste into Admin Panel.");
  }).catch(() => {
    prompt("Copy Test JSON:", jsonStr);
  });
}

/**
 * Download JSON bundle as file
 */
function handleDownloadTestJson() {
  const bundle = buildTestExportBundle();
  const jsonStr = JSON.stringify(bundle, null, 2);
  const blob = new Blob([jsonStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const slug = (bundle.test.title || "test").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  a.href = url;
  a.download = `${slug}-app-test.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("📥 Test JSON file downloaded!");
}

// ─────────────────────────────────────────────────────────────────────────────
// Flashcard Deck Publisher (Auto-convert Notes/Questions to Revision Flashcards)
// ─────────────────────────────────────────────────────────────────────────────

let publishFlashcardDeck = [];

function initPublishFlashcards() {
  document.getElementById("btn-publish-flashcards")?.addEventListener("click", openPublishFlashcardModal);
  document.getElementById("btn-close-fc-modal")?.addEventListener("click", closePublishFlashcardModal);
  document.getElementById("btn-close-fc-bottom")?.addEventListener("click", closePublishFlashcardModal);
  document.getElementById("btn-fc-login")?.addEventListener("click", handleFlashcardLogin);
  document.getElementById("btn-fc-logout")?.addEventListener("click", handleFlashcardLogout);
  document.getElementById("btn-add-custom-fc")?.addEventListener("click", handleAddCustomFlashcard);
  document.getElementById("btn-confirm-fc-publish")?.addEventListener("click", handleConfirmPublishFlashcards);
  document.getElementById("btn-copy-fc-json")?.addEventListener("click", handleCopyFlashcardsJson);
  document.getElementById("btn-download-fc-json")?.addEventListener("click", handleDownloadFlashcardsJson);
}

function updateFlashcardAuthUI(auth) {
  const loggedInDiv = document.getElementById("fc-auth-logged-in");
  const loggedOutDiv = document.getElementById("fc-auth-logged-out");
  const emailSpan = document.getElementById("fc-admin-email");
  const errorDiv = document.getElementById("fc-auth-error");

  if (errorDiv) {
    errorDiv.style.display = "none";
    errorDiv.textContent = "";
  }

  if (auth && auth.email) {
    if (loggedInDiv) loggedInDiv.style.display = "flex";
    if (loggedOutDiv) loggedOutDiv.style.display = "none";
    if (emailSpan) emailSpan.textContent = `Connected as ${auth.email}`;
  } else {
    if (loggedInDiv) loggedInDiv.style.display = "none";
    if (loggedOutDiv) loggedOutDiv.style.display = "flex";
  }
}

async function handleFlashcardLogin() {
  const emailInput = document.getElementById("inp-fc-email");
  const passInput = document.getElementById("inp-fc-password");
  const errorDiv = document.getElementById("fc-auth-error");
  const btn = document.getElementById("btn-fc-login");

  const email = emailInput?.value.trim();
  const password = passInput?.value.trim();

  if (!email || !password) {
    if (errorDiv) {
      errorDiv.textContent = "Please enter both admin email and password.";
      errorDiv.style.display = "block";
    }
    return;
  }

  btn.disabled = true;
  btn.textContent = "Signing In...";
  if (errorDiv) errorDiv.style.display = "none";

  try {
    const url = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FIREBASE_API_KEY}`;
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    });

    const data = await resp.json();
    if (!resp.ok || data.error) {
      throw new Error(data.error?.message || "Authentication failed");
    }

    const authData = {
      email: data.email,
      idToken: data.idToken,
      refreshToken: data.refreshToken,
      localId: data.localId,
      expiresAt: Date.now() + (parseInt(data.expiresIn, 10) || 3600) * 1000
    };

    await setPublishAuth(authData);
    updateFlashcardAuthUI(authData);
    updatePublishAuthUI(authData);
    showToast("✓ Admin authenticated successfully!");
    loadFlashcardBatches(authData.idToken);
  } catch (err) {
    console.error("Flashcard sign-in error:", err);
    if (errorDiv) {
      errorDiv.textContent = `Login failed: ${err.message}`;
      errorDiv.style.display = "block";
    }
  } finally {
    btn.disabled = false;
    btn.textContent = "Sign In";
  }
}

async function handleFlashcardLogout() {
  await clearPublishAuth();
  updateFlashcardAuthUI(null);
  updatePublishAuthUI(null);
  showToast("Admin disconnected.");
}

async function loadFlashcardBatches(token) {
  const batchSelect = document.getElementById("sel-fc-batch");
  if (!batchSelect) return;

  try {
    const idToken = token || (await getValidAuthToken());
    if (!idToken) return;

    const url = `${FIRESTORE_BASE_URL}/batches`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` }
    });

    if (!resp.ok) return;

    const data = await resp.json();
    const docs = data.documents || [];
    batchSelect.innerHTML = '<option value="">All Batches (Public to Enrolled Students)</option>';
    docs.forEach((doc) => {
      const docId = doc.name.split("/").pop();
      const fields = doc.fields || {};
      const name = fields.name?.stringValue || "Batch";
      const cls = fields.className?.stringValue || "";
      const board = fields.board?.stringValue || "";
      batchSelect.innerHTML += `<option value="${docId}">${name} (${cls} - ${board})</option>`;
    });
  } catch (e) {
    console.warn("Could not load batches for flashcards:", e);
  }
}

function convertQuestionsToFlashcards(items, defaultSubject) {
  const cards = [];
  const rawList = Array.isArray(items) ? items : [];

  rawList.forEach((item, idx) => {
    const isNote = item.category === "note" || item.type === "note" || (!item.options && (item.title || item.note));
    const isMcq = Array.isArray(item.options) && item.options.length >= 2;
    const bodyText = (item.body || item.text || item.content || "").trim();

    if (isNote) {
      let front = (item.title || "").trim();
      let back = bodyText;

      if (!front && bodyText) {
        const lines = bodyText.split(/\n+/);
        if (lines.length > 1) {
          front = lines[0].replace(/^#+\s*/, "").trim();
          back = lines.slice(1).join("\n").trim();
        } else {
          front = `Key Concept #${idx + 1}`;
          back = bodyText;
        }
      }

      cards.push({
        id: "fc_" + Date.now() + "_" + idx,
        front: front || `Note #${idx + 1}`,
        back: back || "Key revision concept",
        subject: defaultSubject || "Physics",
        batchId: "",
        testId: "",
        questionId: item.id || `note_${idx + 1}`,
        imageUrl: item.imageUrl || null,
        isNote: true
      });
    } else {
      const qText = bodyText || `Question #${idx + 1}`;
      let back = "";

      if (isMcq) {
        const correctIdx = typeof item.correctAnswer === "number" ? item.correctAnswer : 0;
        const correctOpt = item.options[correctIdx] || item.options[0] || "";
        const letter = ["A", "B", "C", "D", "E", "F"][correctIdx] || String(correctIdx + 1);

        back = `✓ Correct Answer: (${letter}) ${correctOpt}`;
        if (item.modelAnswer || item.explanation) {
          back += `\n\nExplanation / Steps:\n${(item.modelAnswer || item.explanation).trim()}`;
        }
      } else {
        back = (item.modelAnswer || item.explanation || "Model solution steps and key points.").trim();
      }

      cards.push({
        id: "fc_" + Date.now() + "_" + idx,
        front: qText,
        back: back,
        subject: defaultSubject || "Physics",
        batchId: "",
        testId: "",
        questionId: item.id || `q_${idx + 1}`,
        imageUrl: item.imageUrl || null,
        isNote: false
      });
    }
  });

  return cards;
}

async function openPublishFlashcardModal() {
  const rawQuestions = currentData?.questions || [];
  if (rawQuestions.length === 0) {
    alert("Please add or import some questions/notes before generating a flashcard deck!");
    return;
  }

  const meta = currentData.metadata || {};
  const defaultSubj = meta.subject || "Physics";
  const chapterName = meta.chapter || meta.title || "";

  // Set subject selector
  const subjSel = document.getElementById("sel-fc-subject");
  if (subjSel) {
    for (let opt of subjSel.options) {
      if (opt.value.toLowerCase() === defaultSubj.toLowerCase()) {
        subjSel.value = opt.value;
        break;
      }
    }
  }

  const chInput = document.getElementById("inp-fc-chapter");
  if (chInput) chInput.value = chapterName;

  // Sync auth state
  const auth = await getPublishAuth();
  updateFlashcardAuthUI(auth);
  if (auth && auth.idToken) {
    loadFlashcardBatches(auth.idToken);
  }

  // Convert current questions/notes into flashcards
  publishFlashcardDeck = convertQuestionsToFlashcards(rawQuestions, defaultSubj);
  renderFlashcardCardsList();

  // Reset status box
  const statusBox = document.getElementById("fc-status-box");
  if (statusBox) statusBox.style.display = "none";

  // Show modal
  document.getElementById("publish-flashcard-modal")?.classList.remove("hidden");
}

function closePublishFlashcardModal() {
  document.getElementById("publish-flashcard-modal")?.classList.add("hidden");
}

function renderFlashcardCardsList() {
  const container = document.getElementById("flashcard-cards-list");
  const badge = document.getElementById("fc-count-badge");
  if (!container) return;

  container.innerHTML = "";
  badge.textContent = `${publishFlashcardDeck.length} Card${publishFlashcardDeck.length === 1 ? "" : "s"}`;

  if (publishFlashcardDeck.length === 0) {
    container.innerHTML = `<div style="text-align:center; padding: 24px; color: #94a3b8; font-size: 13px;">No flashcards yet. Click "+ Add Custom Card" to create one.</div>`;
    return;
  }

  publishFlashcardDeck.forEach((card, idx) => {
    const cardEl = document.createElement("div");
    cardEl.className = "publish-modal-card fc-editor-card";
    cardEl.style.cssText = "background: #0f172a; border: 1px solid #334155; border-radius: 8px; padding: 12px; display: flex; flex-direction: column; gap: 8px; position: relative;";

    const typeTag = card.isNote 
      ? `<span style="background: rgba(245, 158, 11, 0.15); color: #f59e0b; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700;">NOTE / CONCEPT</span>`
      : `<span style="background: rgba(56, 189, 248, 0.15); color: #38bdf8; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700;">QUESTION</span>`;

    let imgPreview = "";
    if (card.imageUrl) {
      imgPreview = `
        <div style="margin-top: 4px;">
          <img src="${card.imageUrl}" alt="Attachment" style="max-height: 80px; border-radius: 4px; border: 1px solid #334155;">
        </div>
      `;
    }

    cardEl.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="font-weight: 700; font-size: 12px; color: #f59e0b;">Card #${idx + 1}</span>
          ${typeTag}
        </div>
        <button type="button" class="btn-delete-fc" data-idx="${idx}" style="background: none; border: none; color: #f87171; cursor: pointer; font-size: 13px;" title="Remove this card">
          <i class="fa-solid fa-trash"></i> 🗑️
        </button>
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
        <div style="display: flex; flex-direction: column; gap: 4px;">
          <label style="font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase;">Front (Prompt / Formula / Concept):</label>
          <textarea class="fc-inp-front" data-idx="${idx}" rows="3" style="width: 100%; padding: 6px 8px; font-size: 12px; background: #1e293b; border: 1px solid #475569; border-radius: 6px; color: white; resize: vertical;">${escapeHtml(card.front)}</textarea>
        </div>
        <div style="display: flex; flex-direction: column; gap: 4px;">
          <label style="font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase;">Back (Explanation / Formula KaTeX / Answer):</label>
          <textarea class="fc-inp-back" data-idx="${idx}" rows="3" style="width: 100%; padding: 6px 8px; font-size: 12px; background: #1e293b; border: 1px solid #475569; border-radius: 6px; color: white; resize: vertical;">${escapeHtml(card.back)}</textarea>
        </div>
      </div>
      ${imgPreview}
    `;

    // Live update front & back
    cardEl.querySelector(".fc-inp-front").addEventListener("input", (e) => {
      publishFlashcardDeck[idx].front = e.target.value;
    });

    cardEl.querySelector(".fc-inp-back").addEventListener("input", (e) => {
      publishFlashcardDeck[idx].back = e.target.value;
    });

    // Delete card
    cardEl.querySelector(".btn-delete-fc").addEventListener("click", () => {
      publishFlashcardDeck.splice(idx, 1);
      renderFlashcardCardsList();
    });

    container.appendChild(cardEl);
  });
}

function handleAddCustomFlashcard() {
  const defaultSubj = document.getElementById("sel-fc-subject")?.value || "Physics";
  publishFlashcardDeck.push({
    id: "fc_custom_" + Date.now(),
    front: "",
    back: "",
    subject: defaultSubj,
    batchId: "",
    testId: "",
    questionId: "",
    imageUrl: null,
    isNote: true
  });
  renderFlashcardCardsList();

  // Scroll to bottom
  const container = document.getElementById("flashcard-cards-list");
  if (container) {
    container.scrollTop = container.scrollHeight;
    const inputs = container.querySelectorAll(".fc-inp-front");
    if (inputs.length > 0) inputs[inputs.length - 1].focus();
  }
}

async function handleConfirmPublishFlashcards() {
  const token = await getValidAuthToken();
  if (!token) {
    alert("⚠️ Please sign in as an Admin in the banner above before publishing!");
    document.getElementById("inp-fc-email")?.focus();
    return;
  }

  if (publishFlashcardDeck.length === 0) {
    alert("No flashcards in deck to publish. Click '+ Add Custom Card' or convert questions.");
    return;
  }

  const batchId = document.getElementById("sel-fc-batch")?.value || "";
  const subject = document.getElementById("sel-fc-subject")?.value || "Physics";
  const chapter = document.getElementById("inp-fc-chapter")?.value.trim() || "";

  const confirmBtn = document.getElementById("btn-confirm-fc-publish");
  const statusBox = document.getElementById("fc-status-box");
  const statusText = document.getElementById("fc-status-text");
  const progressBar = document.getElementById("fc-status-progress");

  confirmBtn.disabled = true;
  statusBox.style.display = "block";
  statusText.textContent = `Publishing ${publishFlashcardDeck.length} flashcards to Firestore...`;
  progressBar.style.width = "5%";

  try {
    for (let i = 0; i < publishFlashcardDeck.length; i++) {
      const card = publishFlashcardDeck[i];
      let frontText = card.front.trim();
      let backText = card.back.trim();

      if (!frontText) frontText = `Revision Card #${i + 1}`;
      if (!backText) backText = "Key concept / formula";

      statusText.textContent = `Publishing flashcard ${i + 1} of ${publishFlashcardDeck.length}...`;

      const payload = {
        fields: {
          front: { stringValue: frontText },
          back: { stringValue: backText },
          subject: { stringValue: subject },
          batchId: { stringValue: batchId },
          testId: { stringValue: "" },
          questionId: { stringValue: card.questionId || "" },
          createdBy: { stringValue: "admin" },
          createdAt: { integerValue: String(Date.now()) }
        }
      };

      const url = `${FIRESTORE_BASE_URL}/flashcards`;
      const resp = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      if (!resp.ok) {
        const errData = await resp.json();
        console.warn(`Failed to save card ${i + 1}:`, errData);
      }

      const pct = Math.round(((i + 1) / publishFlashcardDeck.length) * 95);
      progressBar.style.width = `${pct}%`;
    }

    progressBar.style.width = "100%";
    statusText.textContent = `🎉 Success! ${publishFlashcardDeck.length} flashcards published live to student app!`;
    showToast(`⚡ Published ${publishFlashcardDeck.length} flashcards to student revision!`);

    setTimeout(() => {
      closePublishFlashcardModal();
      confirmBtn.disabled = false;
      statusBox.style.display = "none";
    }, 1800);
  } catch (err) {
    console.error("Publish flashcards error:", err);
    statusText.textContent = `❌ Error: ${err.message}`;
    confirmBtn.disabled = false;
  }
}

function buildFlashcardsExportBundle() {
  const batchId = document.getElementById("sel-fc-batch")?.value || "";
  const subject = document.getElementById("sel-fc-subject")?.value || "Physics";
  const chapter = document.getElementById("inp-fc-chapter")?.value.trim() || "";

  return {
    type: "expert_classes_flashcard_deck",
    version: "1.0",
    createdAt: Date.now(),
    deck: {
      subject,
      batchId,
      chapter,
      cardCount: publishFlashcardDeck.length
    },
    cards: publishFlashcardDeck.map((c) => ({
      front: c.front.trim(),
      back: c.back.trim(),
      subject: subject,
      batchId: batchId,
      questionId: c.questionId || "",
      imageUrl: c.imageUrl || null
    }))
  };
}

function handleCopyFlashcardsJson() {
  const bundle = buildFlashcardsExportBundle();
  const jsonStr = JSON.stringify(bundle, null, 2);
  navigator.clipboard.writeText(jsonStr).then(() => {
    showToast("📋 Flashcard deck JSON copied to clipboard! Ready to paste into Admin Panel.");
  }).catch(() => {
    prompt("Copy Flashcard Deck JSON:", jsonStr);
  });
}

function handleDownloadFlashcardsJson() {
  const bundle = buildFlashcardsExportBundle();
  const jsonStr = JSON.stringify(bundle, null, 2);
  const blob = new Blob([jsonStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const subj = (bundle.deck.subject || "deck").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const ch = (bundle.deck.chapter || "revision").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  a.href = url;
  a.download = `${subj}-${ch}-flashcards.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("📥 Flashcard Deck JSON downloaded!");
}



