const { JSDOM } = require("C:/Users/user/.gemini/antigravity/brain/99c49d13-d52a-4e13-8019-1ac2b9523b4b/scratch/node_modules/jsdom");
const assert = require("assert");

// Helper function to test note extraction logic
function extractStudyNotes(document, CURRENT_SITE = "general") {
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

  const contentArea = document.querySelector(".chapter-wise-study, #nav-study-notes, .entry-content, .post-content, main, article, #content") || document.body;

  // 1. Check for dedicated card/container elements
  const cardSelectors = [
    // SuperTutor (individual cards)
    '.chapter-summary .summary-card', '.summary-card', '.summary-wrap-card', '.misconception-buster .takeaways-box', '.misconception-buster .key-points-remember', '.revision-game-card .clue-box', '.flash-cards .card',
    // EduRev
    '.ed_doc', '.noteContent', '.chapterNotes', '.revisionNotes', '[class*="noteContent"]',
    // Notopedia & SelfStudys
    '.study-notes', '.theory-content', '.note-container', '.revision-notes', '#study-material',
    // Generic / KnowledgeBoat
    '[class*="concept-card"]', '[class*="note-card"]', '.alert-info', '.callout'
  ];

  const matchedCards = Array.from(contentArea.querySelectorAll(cardSelectors.join(", ")))
    .filter(el => !el.closest(".hidden, [style*='display: none'], [style*='display:none']"));

  // Keep top-level card elements only to avoid double extraction of nested cards
  const topCards = matchedCards.filter(c => !matchedCards.some(other => other !== c && other.contains(c)));

  topCards.forEach((card, idx) => {
    // Title
    const titleEl = card.querySelector("h1, h2, h3, h4, h5, h6, .takeaways-title, .clue-title, .card-title, strong, b");
    let title = titleEl ? cleanExtractedText(titleEl.textContent) : `Study Note ${notes.length + 1}`;

    // Clone card to extract text without button/timer/ignored noise
    const clone = card.cloneNode(true);
    clone.querySelectorAll("button, script, style, .btn, .icon, svg, [class*='badge']").forEach(e => e.remove());

    // Extract bullet points
    const points = [];
    clone.querySelectorAll("li").forEach(li => {
      const pt = cleanExtractedText(li.textContent);
      if (pt.length > 5) points.push(pt);
      li.remove(); // Remove from clone so they don't duplicate in body
    });

    let body = cleanExtractedText(clone.innerText || clone.textContent || "");
    // If title is repeated at the start of body, clean it
    if (title && body.startsWith(title)) {
      body = body.substring(title.length).trim();
    }

    // Check for images
    let hasImage = false;
    let imageUrl = null;
    const img = card.querySelector("img");
    if (img) {
      const src = img.getAttribute("src") || img.getAttribute("data-src") || "";
      if (src && !/icon|logo|avatar|badge|arrow/i.test(src)) {
        hasImage = true;
        imageUrl = src;
      }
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
        text: body || points.join("\n"),
        points: points,
        category: "note",
        marks: 0,
        options: [],
        hasImage,
        imageUrl,
        imageData: null
      });
    }
  });

  // 2. Heading-based Theory Section Scanner (SolutionGyan, LearnCBSE, Textbook blogs)
  if (notes.length === 0) {
    const headingCandidates = Array.from(
      contentArea.querySelectorAll("h1, h2, h3, h4, h5, h6, strong, b")
    ).filter(el => {
      const text = (el.textContent || "").trim();
      if (isExerciseHeading(text)) return false;
      return /^(?:points\s+to\s+remember|key\s+concepts?|important\s+definitions?|important\s+terms?|summary|what\s+you\s+have\s+learnt|mind\s+map|quick\s+revision|overview|important\s+formulae?|basic\s+concepts?|things\s+to\s+remember|formulas?|definitions?|keywords?|something\s+to\s+know|concept\s+map|chapter\s+at\s+a\s+glance|law\s+of\s+[a-z\s]+|principle\s+of\s+[a-z\s]+|notes?\b)/i.test(text);
    });

    headingCandidates.forEach((headingEl, idx) => {
      const headingText = cleanExtractedText(headingEl.textContent);
      const points = [];
      const bodyParts = [];
      let attachedImage = null;

      let curr = headingEl.parentElement === contentArea ? headingEl.nextElementSibling : headingEl.parentElement.nextElementSibling;
      let count = 0;

      while (curr && count < 25) {
        count++;
        const tag = curr.tagName.toLowerCase();
        const text = (curr.textContent || "").trim();

        // Stop if we hit an exercise heading or next major heading
        if (/^h[1-4]$/i.test(tag) || isExerciseHeading(text)) break;
        if (/^(?:points\s+to\s+remember|key\s+concepts?|summary|important\s+definitions?)/i.test(text) && curr !== headingEl) break;

        // Image check
        if (!attachedImage) {
          const img = curr.querySelector("img") || (curr.tagName === "IMG" ? curr : null);
          if (img) {
            const src = img.getAttribute("src") || img.getAttribute("data-src") || "";
            if (src && !/icon|logo|avatar/i.test(src)) attachedImage = src;
          }
        }

        // List items
        if (tag === "ul" || tag === "ol") {
          curr.querySelectorAll("li").forEach(li => {
            const pt = cleanExtractedText(li.textContent);
            if (pt.length > 5) points.push(pt);
          });
        } else if (tag === "p" || tag === "blockquote" || tag === "table" || tag === "div") {
          const cleaned = cleanExtractedText(curr.textContent);
          if (cleaned.length > 5) bodyParts.push(cleaned);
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
          title: headingText,
          body: fullBody,
          text: fullBody,
          points: points,
          category: "note",
          marks: 0,
          options: [],
          hasImage: !!attachedImage,
          imageUrl: attachedImage,
          imageData: null
        });
      }
    });
  }

  return notes;
}

// ── Test SuperTutor ──
console.log("\n=== 1. Testing SuperTutor Notes ===");
const superTutorHtml = `
<div class="chapter-wise-study">
  <div id="nav-study-notes">
    <div class="chapter-summary">
      <div class="summary-card">
        <h3>Chemical Reactions & Equations - Key Summary</h3>
        <p>A chemical reaction is a process that leads to the chemical transformation of one set of chemical substances to another.</p>
        <ul>
          <li>Law of Conservation of Mass: Mass can neither be created nor destroyed in a chemical reaction.</li>
          <li>Precipitation Reaction: Any reaction that produces an insoluble substance (precipitate).</li>
          <li>Exothermic Reaction: Reactions in which heat is released along with the formation of products.</li>
          <li>Endothermic Reaction: Reactions in which energy is absorbed.</li>
        </ul>
        <img src="https://app.supertutor.in/images/summary/reaction_types.png" alt="Reaction Types Overview">
      </div>
      <div class="summary-card">
        <h3>Important Chemical Formulas</h3>
        <p>Common chemical formulas in this chapter:</p>
        <ul>
          <li>Calcium oxide (Quicklime): CaO</li>
          <li>Calcium hydroxide (Slaked lime): Ca(OH)2</li>
          <li>Barium sulfate: BaSO4</li>
        </ul>
      </div>
    </div>
  </div>
  <div class="misconception-buster">
    <div class="takeaways-box">
      <div class="takeaways-title">Key Takeaway: Rusting vs Corrosion</div>
      <div class="takeaways-content">
        Corrosion is the gradual destruction of materials by chemical reaction with their environment. Rusting specifically refers to the corrosion of iron in the presence of water and oxygen.
      </div>
    </div>
  </div>
</div>
`;
const domST = new JSDOM(superTutorHtml);
const notesST = extractStudyNotes(domST.window.document, "supertutor");
console.log(`Extracted ${notesST.length} notes from SuperTutor:`);
notesST.forEach((n, i) => {
  console.log(`  [${i+1}] ${n.title} (points: ${n.points.length}, hasImage: ${n.hasImage})`);
  console.log(`      Body: ${n.body.substring(0, 70)}...`);
});
assert.strictEqual(notesST.length, 3, "Expected 3 notes from SuperTutor");
assert.strictEqual(notesST[0].points.length, 4, "Expected 4 bullet points in note 1");
assert.strictEqual(notesST[0].hasImage, true, "Expected diagram image in note 1");
assert.strictEqual(notesST[2].title, "Rusting vs Corrosion", "Expected Takeaway title");
console.log("✓ SuperTutor notes assertions passed!");

// ── Test SolutionGyan ──
console.log("\n=== 2. Testing SolutionGyan / Textbook Notes ===");
const sgHtml = `
<div class="entry-content">
  <h2>Points to Remember</h2>
  <p>Chemical substances can be elements, compounds, or mixtures.</p>
  <ul>
    <li>An atom is the smallest particle of an element.</li>
    <li>A molecule is the smallest unit of a chemical compound.</li>
    <li>Valency is the combining capacity of an element.</li>
  </ul>
  <h2>Important Definitions</h2>
  <p><strong>Ion:</strong> An electrically charged atom or group of atoms.</p>
  <p><strong>Radical:</strong> An atom or group of atoms that behaves as a single unit in a chemical reaction.</p>
  <h2>Exercise Questions</h2>
  <p>1. What are elements?</p>
  <p>Answer: Pure substances made of one type of atom.</p>
</div>
`;
const domSG = new JSDOM(sgHtml);
const notesSG = extractStudyNotes(domSG.window.document, "solutiongyan");
console.log(`Extracted ${notesSG.length} notes from SolutionGyan:`);
notesSG.forEach((n, i) => {
  console.log(`  [${i+1}] ${n.title} (points: ${n.points.length})`);
  console.log(`      Body: ${n.body.substring(0, 70)}...`);
});
assert.strictEqual(notesSG.length, 2, "Expected 2 theory notes (Points to Remember, Important Definitions)");
assert.ok(!notesSG.some(n => n.body.includes("What are elements")), "Exercise questions must NOT be in notes");
console.log("✓ SolutionGyan / Textbook notes assertions passed!");

// ── Test EduRev ──
console.log("\n=== 3. Testing EduRev Notes ===");
const erHtml = `
<div class="ed_container">
  <div class="ed_doc">
    <h3>Chapter Notes: Life Processes - Nutrition</h3>
    <p>Nutrition is the mode of taking food by an organism and its utilization by the body.</p>
    <ul>
      <li>Autotrophic nutrition: Organisms make food from simple inorganic substances.</li>
      <li>Heterotrophic nutrition: Organisms depend on other organisms for food.</li>
    </ul>
  </div>
  <div class="noteContent">
    <h3>Photosynthesis Mechanism</h3>
    <p>6CO2 + 12H2O --[Chlorophyll, Sunlight]--> C6H12O6 + 6O2 + 6H2O</p>
  </div>
</div>
`;
const domER = new JSDOM(erHtml);
const notesER = extractStudyNotes(domER.window.document, "edurev");
console.log(`Extracted ${notesER.length} notes from EduRev:`);
notesER.forEach((n, i) => {
  console.log(`  [${i+1}] ${n.title}`);
});
assert.strictEqual(notesER.length, 2, "Expected 2 notes from EduRev");
console.log("✓ EduRev notes assertions passed!");

console.log("\n==========================================");
console.log("  ALL MULTI-SITE NOTES TESTS PASSED!      ");
console.log("==========================================");
