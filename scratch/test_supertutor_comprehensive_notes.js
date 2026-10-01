const { JSDOM } = require("C:/Users/user/.gemini/antigravity/brain/99c49d13-d52a-4e13-8019-1ac2b9523b4b/scratch/node_modules/jsdom");
const assert = require("assert");

console.log("================================================================");
console.log("TEST: COMPREHENSIVE SUPERTUTOR NOTES EXTRACTION");
console.log("================================================================\n");

// Implementation of enhanced study notes extractor
function extractStudyNotes(window, CURRENT_SITE = "supertutor") {
  const document = window.document;
  const notes = [];
  const seenKeys = new Set();

  function getNormalizedKey(str) {
    return (str || "").toLowerCase().replace(/[^a-z0-9]/g, "").substring(0, 80);
  }

  function cleanExtractedText(str) {
    if (!str) return "";
    return str.replace(/[ \t]+/g, " ").replace(/\n\s*\n/g, "\n").trim();
  }

  function isExerciseHeading(text) {
    return /^(?:exercise|practice problems?|questions|oral questions|review questions|check your progress|test yourself|assignment|worksheet|in-text questions|ncert exercise|multiple choice|mcq|q\s*\d+|question\s*\d+)\b/i.test(text.trim());
  }

  function isIgnoredElement(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    const match = el.closest ? el.closest('header:not(.entry-header):not(.post-header), footer, nav, [class*="ad-"], .advertisement, #kb-collector-dock, #kb-basket-drawer') : null;
    return !!match;
  }

  function extractFormattedText(element) {
    if (!element) return "";
    const clone = element.cloneNode(true);
    clone.querySelectorAll("button, script, style, .btn, .icon, svg, [class*='badge'], [class*='timer'], [class*='arrow'], .accordion-header, .accordion-button").forEach(e => e.remove());

    clone.querySelectorAll("br").forEach(br => br.replaceWith(document.createTextNode("\n")));
    clone.querySelectorAll("p, div, li, tr, blockquote, h1, h2, h3, h4, h5, h6").forEach(block => {
      block.prepend(document.createTextNode("\n"));
      block.append(document.createTextNode("\n"));
    });

    return cleanExtractedText(clone.textContent || clone.innerText || "");
  }

  const isSuperTutor = CURRENT_SITE === "supertutor";

  function getSuperTutorActiveTab() {
    const urlParams = new URLSearchParams(window.location.search);
    const tabParam = urlParams.get("tab_name") || urlParams.get("tab") || "";
    if (tabParam) return tabParam.toLowerCase();

    const activeNavLink = document.querySelector(".nav-tabs .nav-link.active, .nav-pills .nav-link.active, [role='tab'][aria-selected='true'], .nav-item.active a");
    if (activeNavLink) {
      const text = (activeNavLink.textContent || "").trim().toLowerCase();
      if (text.includes("study") || text.includes("note")) return "study_notes";
      if (text.includes("summary")) return "summary";
      if (text.includes("flash")) return "flashcards";
      if (text.includes("practice") || text.includes("quiz")) return "practice";
    }
    return "";
  }

  const activeTab = isSuperTutor ? getSuperTutorActiveTab() : "";
  const isExplicitNotesContext = 
    isSuperTutor ||
    window.location.href.includes("tab_name=study_notes") ||
    window.location.href.includes("study_notes") ||
    window.location.href.includes("tab_name=notes") ||
    window.location.href.includes("chapter_notes") ||
    activeTab === "study_notes" ||
    activeTab === "summary" ||
    activeTab === "flashcards" ||
    !!document.querySelector("#study_notes, #study-notes, [data-tab='study_notes'], .study-notes, .study-notes-container");

  // Determine active notes container
  let contentArea = document.querySelector(
    '#study_notes, #study-notes, [data-tab="study_notes"], [id*="study_notes"], [id*="study-notes"], .tab-pane.active, .tab-pane.show, [role="tabpanel"]:not([hidden]), .study-notes-container, .study-notes, .notes-container'
  );
  if (!contentArea || contentArea.textContent.trim().length < 30) {
    contentArea = document.querySelector(
      '.syllabus-content, .syllabus-details, .syllabus-container, #__next main, main article, article, [role="main"], main, #content'
    );
  }
  if (!contentArea || contentArea.textContent.trim().length < 30) {
    contentArea = document.body;
  }

  // 1. Layer 1: Dedicated Cards, Accordions, & Flashcards
  const cardSelectors = [
    // SuperTutor & Bootstrap Accordion items (including collapsed ones)
    '.accordion-item', '.accordion .card',
    // SuperTutor study notes & topic containers
    '.study-note-box', '.study-note-card', '.study-note', '.study_note',
    '.notes-box', '.notes-card', '.note-card', '.note-box', '.notes-item', '.note-item',
    '.topic-box', '.topic-card', '.subtopic-card', '.topic-item', '.subtopic-item', '.topic-section',
    // Bootstrap cards inside notes tab / container
    '#study_notes .card', '#study-notes .card', '.study-notes .card', '.tab-pane.active .card',
    // SuperTutor summary cards, takeaways, key points, clue boxes
    '.chapter-summary .summary-card', '.summary-card', '.summary-wrap-card',
    '.misconception-buster .takeaways-box', '.takeaways-box', '.key-points-remember', '.key-points', '.keypoints',
    '.revision-game-card .clue-box', '.flash-cards .card', '.flash-card', '.flashcard',
    // EduRev
    '.ed_doc', '.noteContent', '.chapterNotes', '.revisionNotes', '[class*="noteContent"]', '[class*="doc-content"]',
    // Notopedia & SelfStudys
    '.study-notes', '.theory-content', '.note-container', '.revision-notes', '#study-material',
    // Generic
    '[class*="concept-card"]', '[class*="note-card"]', '.alert-info', '.callout'
  ];

  let matchedCards = Array.from(contentArea.querySelectorAll(cardSelectors.join(", ")))
    .filter(el => !isIgnoredElement(el) && !el.classList.contains("hidden"));

  // If 0 cards in contentArea, search document.body
  if (matchedCards.length === 0 && contentArea !== document.body) {
    matchedCards = Array.from(document.body.querySelectorAll(cardSelectors.join(", ")))
      .filter(el => !isIgnoredElement(el) && !el.classList.contains("hidden"));
  }

  const topCards = matchedCards.filter(c => !matchedCards.some(other => other !== c && other.contains(c)));

  topCards.forEach((card) => {
    // Check if card is a flashcard with front/back
    const frontEl = card.querySelector(".front, .card-front, [class*='front']");
    const backEl = card.querySelector(".back, .card-back, [class*='back']");

    let title = "";
    let body = "";
    const points = [];

    if (frontEl && backEl) {
      title = cleanExtractedText(frontEl.textContent);
      body = extractFormattedText(backEl);
      backEl.querySelectorAll("li").forEach(li => {
        const pt = cleanExtractedText(li.textContent);
        if (pt.length > 5) points.push(pt);
      });
    } else {
      const titleEl = card.querySelector(
        ".accordion-button, .accordion-header, h1, h2, h3, h4, h5, h6, .topic-title, .topic-name, .card-title, .card-header, .takeaways-title, .clue-title, .fw-bold, strong, b"
      );
      title = titleEl ? cleanExtractedText(titleEl.textContent) : `Topic ${notes.length + 1}`;

      const bodyContainer = card.querySelector(".accordion-body, .card-body, .note-details, .notes-text, .topic-content, .subtopic-content") || card;
      body = extractFormattedText(bodyContainer);

      bodyContainer.querySelectorAll("li").forEach(li => {
        const pt = cleanExtractedText(li.textContent);
        if (pt.length > 5) points.push(pt);
      });
    }

    if (title && body.startsWith(title)) {
      body = body.substring(title.length).trim();
    }

    const fullNoteText = (title + "\n" + body + "\n" + points.join("\n")).trim();
    const key = getNormalizedKey(fullNoteText);

    if (fullNoteText.length >= 20 && !seenKeys.has(key)) {
      seenKeys.add(key);
      notes.push({
        id: `note_${Date.now()}_${notes.length + 1}`,
        number: String(notes.length + 1),
        title: title.replace(/^Key Takeaway:\s*/i, "").replace(/^📌\s*/, "").trim(),
        body: body || points.join("\n"),
        points: points,
        category: "note",
        marks: 0
      });
    }
  });

  // 2. Layer 2: Heading-Based Topic Scanner inside Active Container
  if (notes.length === 0 || CURRENT_SITE === "solutiongyan" || CURRENT_SITE === "learncbse") {
    const theoryKeywords = /^(?:points\s+to\s+remember|key\s+concepts?|important\s+definitions?|important\s+terms?|summary|what\s+you\s+have\s+learnt|mind\s+map|quick\s+revision|overview|important\s+formulae?|basic\s+concepts?|things\s+to\s+remember|formulas?|definitions?|keywords?|something\s+to\s+know|concept\s+map|chapter\s+at\s+a\s+glance|law\s+of\s+[a-z\s]+|principle\s+of\s+[a-z\s]+|notes?\b)/i;

    let scanRoot = contentArea;
    const headingQuery = "h1, h2, h3, h4, h5, h6, .topic-title, .topic-name, .topic-head, .accordion-header, .card-title, .fw-bold, strong, b";

    let headingCandidates = Array.from(
      scanRoot.querySelectorAll(headingQuery)
    ).filter(el => {
      if (isIgnoredElement(el)) return false;
      const text = cleanExtractedText(el.textContent);
      if (text.length < 3 || text.length > 150) return false;
      if (isExerciseHeading(text)) return false;
      if (/^(?:overview|flashcards?|practice|tests?|quiz|videos?|mind\s*maps?|syllabus|study\s*notes)$/i.test(text)) return false;

      if (isExplicitNotesContext) return true;
      return theoryKeywords.test(text);
    });

    if (headingCandidates.length === 0 && scanRoot !== document.body) {
      scanRoot = document.body;
      headingCandidates = Array.from(
        scanRoot.querySelectorAll(headingQuery)
      ).filter(el => {
        if (isIgnoredElement(el)) return false;
        const text = cleanExtractedText(el.textContent);
        if (text.length < 3 || text.length > 150) return false;
        if (isExerciseHeading(text)) return false;
        if (/^(?:overview|flashcards?|practice|tests?|quiz|videos?|mind\s*maps?|syllabus|study\s*notes)$/i.test(text)) return false;
        if (isExplicitNotesContext) return true;
        return theoryKeywords.test(text);
      });
    }

    headingCandidates.forEach((headingEl) => {
      const headingText = cleanExtractedText(headingEl.textContent);
      const points = [];
      const bodyParts = [];

      let curr = null;
      if (/^H[1-6]$/i.test(headingEl.tagName)) {
        curr = headingEl.nextElementSibling;
        if (!curr && headingEl.parentElement && headingEl.parentElement !== scanRoot && headingEl.parentElement !== document.body) {
          curr = headingEl.parentElement.nextElementSibling;
        }
      } else if (headingEl.parentElement && (headingEl.parentElement.tagName === "P" || headingEl.parentElement.classList.contains("title")) && headingEl.parentElement.textContent.trim() === headingEl.textContent.trim()) {
        curr = headingEl.parentElement.nextElementSibling;
      } else {
        curr = headingEl.nextElementSibling || headingEl.parentElement?.nextElementSibling;
      }

      let count = 0;
      while (curr && count < 25) {
        count++;
        const tag = curr.tagName ? curr.tagName.toLowerCase() : "";
        const text = (curr.textContent || "").trim();

        if (/^h[1-4]$/i.test(tag) || isExerciseHeading(text) || curr.querySelector("h1, h2, h3, h4")) break;
        if (!isExplicitNotesContext && theoryKeywords.test(text) && curr !== headingEl) break;

        if (curr.querySelectorAll("li").length > 0) {
          curr.querySelectorAll("li").forEach(li => {
            const pt = cleanExtractedText(li.textContent);
            if (pt.length > 5 && !isExerciseHeading(pt)) points.push(pt);
          });
        }

        const cleaned = extractFormattedText(curr);
        if (cleaned.length > 5 && !isExerciseHeading(cleaned)) {
          bodyParts.push(cleaned);
        }

        curr = curr.nextElementSibling;
      }

      const fullBody = bodyParts.join("\n").trim() || points.join("\n").trim();
      const key = getNormalizedKey(headingText + fullBody);

      if (fullBody.length >= 20 && !seenKeys.has(key)) {
        seenKeys.add(key);
        notes.push({
          id: `note_${Date.now()}_${notes.length + 1}`,
          number: String(notes.length + 1),
          title: headingText.replace(/^📌\s*/, "").trim(),
          body: fullBody,
          points: points,
          category: "note",
          marks: 0
        });
      }
    });
  }

  // 3. Layer 3: Continuous Article / Markdown tab fallback
  if (notes.length === 0 && isExplicitNotesContext) {
    const notesContainer = document.querySelector(
      '#study_notes, #study-notes, [data-tab="study_notes"], .tab-pane.active, .tab-pane.show, [role="tabpanel"]:not([hidden]), .note-content, .notes-content, .chapter-notes, .syllabus-content'
    );
    if (notesContainer) {
      const text = extractFormattedText(notesContainer);
      if (text.length >= 30) {
        notes.push({
          id: `note_${Date.now()}_1`,
          number: "1",
          title: "Chapter Study Notes",
          body: text,
          points: [],
          category: "note",
          marks: 0
        });
      }
    }
  }

  // 4. Layer 4: Embedded PDF Detection
  if (notes.length === 0) {
    const pdfEl = document.querySelector('iframe[src*=".pdf"], embed[src*=".pdf"], object[data*=".pdf"], a[href*=".pdf"]');
    if (pdfEl) {
      const src = pdfEl.getAttribute("src") || pdfEl.getAttribute("data") || pdfEl.getAttribute("href");
      if (src) {
        notes.push({
          id: `note_pdf_${Date.now()}`,
          number: "1",
          title: "Chapter Study Notes (PDF Document)",
          body: `Study notes document detected: ${src}`,
          points: [`PDF Source: ${src}`],
          category: "note",
          marks: 0,
          pdfUrl: src
        });
      }
    }
  }

  return notes;
}

// ================================================================
// TEST SUITE
// ================================================================

// Case A: SuperTutor Flashcards
const flashcardsHtml = `
<!DOCTYPE html>
<html>
<body>
  <div class="syllabus-page">
    <div class="nav-tabs">
      <div class="nav-item active"><a class="nav-link active">Flashcards</a></div>
    </div>
    <div class="tab-content">
      <div class="tab-pane active" id="flashcards-pane">
        <div class="flash-cards">
          <div class="card flashcard">
            <div class="front">What is an exothermic reaction?</div>
            <div class="back">A chemical reaction in which heat is released along with the formation of products (e.g. burning of natural gas).</div>
          </div>
          <div class="card flashcard">
            <div class="front">What is an endothermic reaction?</div>
            <div class="back">A reaction in which energy is absorbed from the surroundings (e.g. decomposition of calcium carbonate).</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>
`;

console.log("--- TEST A: SuperTutor Flashcards ---");
const domA = new JSDOM(flashcardsHtml, { url: "https://app.supertutor.in/syllabus?chapter_id=8895" });
const notesA = extractStudyNotes(domA.window);
console.log(`Extracted ${notesA.length} flashcard notes:`);
notesA.forEach((n, i) => console.log(`  ${i + 1}. [${n.title}] -> ${n.body}`));
assert.strictEqual(notesA.length, 2, "Must extract 2 flashcard notes");
assert.strictEqual(notesA[0].title, "What is an exothermic reaction?");
assert(notesA[0].body.includes("heat is released"));
console.log("✓ TEST A PASSED!\n");

// Case B: Switched to Study Notes via JS without tab_name in URL
const jsSwitchedHtml = `
<!DOCTYPE html>
<html>
<body>
  <div class="syllabus-container">
    <ul class="nav nav-tabs">
      <li class="nav-item"><button class="nav-link">Summary</button></li>
      <li class="nav-item"><button class="nav-link active">Study Notes</button></li>
    </ul>
    <div class="tab-content">
      <div class="tab-pane active" id="study-tab">
        <div class="card mb-3">
          <div class="card-header fw-bold">1. Balancing Chemical Equations</div>
          <div class="card-body">
            <p>A balanced chemical equation has an equal number of atoms of each element on both sides of the equation.</p>
            <ul>
              <li>Law of conservation of mass</li>
              <li>Hit and trial method</li>
            </ul>
          </div>
        </div>
        <div class="card mb-3">
          <div class="card-header fw-bold">2. Types of Chemical Reactions</div>
          <div class="card-body">
            <p>Reactions are categorized based on reactant and product rearrangements.</p>
            <ul>
              <li>Combination</li>
              <li>Decomposition</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>
`;

console.log("--- TEST B: SuperTutor Switched Tab (No URL Query) ---");
const domB = new JSDOM(jsSwitchedHtml, { url: "https://app.supertutor.in/syllabus?chapter_id=8895&subject_id=1605" });
const notesB = extractStudyNotes(domB.window);
console.log(`Extracted ${notesB.length} notes:`);
notesB.forEach((n, i) => console.log(`  ${i + 1}. [${n.title}] (Points: ${n.points.length})`));
assert.strictEqual(notesB.length, 2, "Must extract 2 notes even when URL does not have tab_name parameter");
assert.strictEqual(notesB[0].title, "1. Balancing Chemical Equations");
assert.strictEqual(notesB[1].title, "2. Types of Chemical Reactions");
console.log("✓ TEST B PASSED!\n");

// Case C: Embedded PDF Study Notes
const pdfHtml = `
<!DOCTYPE html>
<html>
<body>
  <div class="syllabus-content">
    <div id="study_notes" class="tab-pane active">
      <iframe src="https://app.supertutor.in/files/notes/chapter_8895_notes.pdf" width="100%" height="600px"></iframe>
    </div>
  </div>
</body>
</html>
`;

console.log("--- TEST C: SuperTutor Embedded PDF Notes ---");
const domC = new JSDOM(pdfHtml, { url: "https://app.supertutor.in/syllabus?chapter_id=8895&tab_name=study_notes" });
const notesC = extractStudyNotes(domC.window);
console.log(`Extracted ${notesC.length} notes:`);
notesC.forEach((n, i) => console.log(`  ${i + 1}. [${n.title}] -> PDF: ${n.pdfUrl}`));
assert.strictEqual(notesC.length, 1, "Must extract 1 PDF study note");
assert(notesC[0].pdfUrl.includes("chapter_8895_notes.pdf"));
console.log("✓ TEST C PASSED!\n");

console.log("================================================================");
console.log("ALL COMPREHENSIVE SUPERTUTOR NOTES TESTS PASSED!");
console.log("================================================================");
