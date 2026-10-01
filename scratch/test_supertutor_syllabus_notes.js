const { JSDOM } = require("C:/Users/user/.gemini/antigravity/brain/99c49d13-d52a-4e13-8019-1ac2b9523b4b/scratch/node_modules/jsdom");
const assert = require("assert");

console.log("==================================================");
console.log("TEST: SUPERTUTOR SYLLABUS STUDY NOTES EXTRACTION");
console.log("==================================================\n");

const mockSyllabusAccordionHtml = `
<!DOCTYPE html>
<html>
<head>
  <title>Chemical Reactions and Equations | Super Tutor Syllabus</title>
</head>
<body>
  <div class="breadcrumb">
    <a href="/dashboard">Dashboard</a> &gt; <span>Class 10</span> &gt; <span>Science - Chemistry</span> &gt; <span>Chemical Reactions and Equations</span>
  </div>

  <div class="syllabus-header">
    <h1 class="chapter-title">Chemical Reactions and Equations</h1>
    <p class="subject-info">CBSE Class 10 • Chemistry</p>
  </div>

  <div class="tab-content" id="myTabContent">
    <div class="tab-pane fade show active" id="study_notes" role="tabpanel">
      <div class="accordion" id="notesAccordion">
        
        <div class="accordion-item">
          <h2 class="accordion-header" id="headingOne">
            <button class="accordion-button" type="button" data-bs-toggle="collapse" data-bs-target="#collapseOne">
              1. Chemical Reactions & Characteristics
            </button>
          </h2>
          <div id="collapseOne" class="accordion-collapse collapse show">
            <div class="accordion-body">
              <p>A chemical reaction is a process where the original substance loses its nature and identity, forming new substances with different properties.</p>
              <ul>
                <li>Change in state (e.g. formation of solid precipitate)</li>
                <li>Change in color (e.g. rust on iron, lead nitrate + potassium iodide)</li>
                <li>Evolution of a gas (e.g. Zn + H2SO4 -> ZnSO4 + H2)</li>
                <li>Change in temperature (exothermic or endothermic)</li>
              </ul>
            </div>
          </div>
        </div>

        <div class="accordion-item">
          <h2 class="accordion-header" id="headingTwo">
            <button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#collapseTwo">
              2. Chemical Equations and Balancing
            </button>
          </h2>
          <div id="collapseTwo" class="accordion-collapse collapse">
            <div class="accordion-body">
              <p>The representation of a chemical reaction using symbols and chemical formulae is called a chemical equation.</p>
              <p>According to the Law of Conservation of Mass, total mass of elements present in products must be equal to total mass of elements present in reactants.</p>
              <ul>
                <li>Count number of atoms of each element on LHS and RHS</li>
                <li>Balance elements with maximum number of atoms first</li>
                <li>Write physical states: (s), (l), (g), (aq)</li>
              </ul>
            </div>
          </div>
        </div>

        <div class="accordion-item">
          <h2 class="accordion-header" id="headingThree">
            <button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#collapseThree">
              3. Types of Chemical Reactions
            </button>
          </h2>
          <div id="collapseThree" class="accordion-collapse collapse">
            <div class="accordion-body">
              <p>Chemical reactions involve breaking and making of bonds between atoms to produce new substances.</p>
              <ul>
                <li>Combination Reaction: Two or more reactants combine to form a single product.</li>
                <li>Decomposition Reaction: A single reactant breaks down to give simpler products.</li>
                <li>Displacement Reaction: More reactive element displaces a less reactive element.</li>
                <li>Double Displacement Reaction: Exchange of ions between reactants.</li>
                <li>Redox Reaction: Both oxidation and reduction take place simultaneously.</li>
              </ul>
            </div>
          </div>
        </div>

        <div class="accordion-item">
          <h2 class="accordion-header" id="headingFour">
            <button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#collapseFour">
              4. Oxidation, Reduction, Corrosion & Rancidity
            </button>
          </h2>
          <div id="collapseFour" class="accordion-collapse collapse">
            <div class="accordion-body">
              <p>Oxidation is gain of oxygen or loss of hydrogen. Reduction is loss of oxygen or gain of hydrogen.</p>
              <p>Corrosion occurs when metal is attacked by substances like moisture, acids, etc. (e.g. rusting of iron).</p>
              <p>Rancidity occurs when fats and oils are oxidized, resulting in bad smell and taste.</p>
            </div>
          </div>
        </div>

      </div>
    </div>
  </div>
</body>
</html>
`;

const mockSyllabusCardsHtml = `
<!DOCTYPE html>
<html>
<head>
  <title>Life Processes Notes | Super Tutor</title>
</head>
<body>
  <div class="syllabus-details">
    <div class="chapter-info">
      <h3>Class 10 Biology — Life Processes</h3>
    </div>
    
    <div class="study-notes-container">
      <div class="study-note-box">
        <h3 class="topic-title">Autotrophic Nutrition & Photosynthesis</h3>
        <div class="note-details">
          <p>Autotrophs synthesize organic food from inorganic raw materials using light energy.</p>
          <ul>
            <li>Absorption of light energy by chlorophyll.</li>
            <li>Conversion of light energy to chemical energy and splitting of water.</li>
            <li>Reduction of carbon dioxide to carbohydrates.</li>
          </ul>
        </div>
      </div>

      <div class="study-note-box">
        <h3 class="topic-title">Human Digestive System</h3>
        <div class="note-details">
          <p>The alimentary canal is a long tube extending from the mouth to the anus.</p>
          <ul>
            <li>Mouth: Salivary amylase breaks starch into simple sugars.</li>
            <li>Stomach: Gastric glands release HCl, pepsin, and mucus.</li>
            <li>Small Intestine: Complete digestion of carbohydrates, proteins, and fats with bile and pancreatic juice.</li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</body>
</html>
`;

const mockSyllabusHeadingsHtml = `
<!DOCTYPE html>
<html>
<head>
  <title>Electricity Chapter Notes | Super Tutor</title>
</head>
<body>
  <div class="syllabus-content">
    <h1>Class 10 Science • Physics</h1>
    <h2>Electricity — Comprehensive Notes</h2>

    <div id="study_notes" class="tab-pane active">
      <div class="markdown-body">
        <h2>1. Electric Current and Circuit</h2>
        <p>Electric current is expressed by the amount of charge flowing through a particular area in unit time: I = Q / t.</p>
        <ul>
          <li>SI unit of electric charge is Coulomb (C).</li>
          <li>SI unit of electric current is Ampere (A).</li>
          <li>1 Ampere = 1 Coulomb / 1 second.</li>
        </ul>

        <h2>2. Electric Potential and Potential Difference</h2>
        <p>Potential difference between two points is the work done in moving a unit charge from one point to the other: V = W / Q.</p>
        <ul>
          <li>SI unit of potential difference is Volt (V).</li>
          <li>1 Volt = 1 Joule / 1 Coulomb.</li>
        </ul>

        <h2>3. Ohm's Law and Resistance</h2>
        <p>At constant temperature, current flowing through a conductor is directly proportional to potential difference: V = I * R.</p>
        <ul>
          <li>Resistance depends on length, cross-sectional area, and material resistivity.</li>
          <li>Series combination: Rs = R1 + R2 + R3.</li>
          <li>Parallel combination: 1/Rp = 1/R1 + 1/R2 + 1/R3.</li>
        </ul>

        <h2>Exercise Questions (MUST BE IGNORED)</h2>
        <p>1. Calculate the resistance of a 2 meter wire.</p>
      </div>
    </div>
  </div>
</body>
</html>
`;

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
    const match = el.closest ? el.closest('nav, footer, aside, .sidebar, .comments-area') : null;
    return !!match;
  }

  // 1. Determine best content area prioritizing dedicated tab / notes container
  let contentArea = document.querySelector(
    '#study_notes, #study-notes, [data-tab="study_notes"], [id*="study_notes"], [id*="study-notes"], .tab-pane.active, .tab-pane.show, .study-notes-container, .study-notes, .notes-container'
  );
  if (!contentArea || contentArea.textContent.trim().length < 30) {
    contentArea = document.querySelector(
      '.syllabus-content, .syllabus-details, .syllabus-container, #__next main, main article, article, [role="main"], main, #content'
    );
  }
  if (!contentArea || contentArea.textContent.trim().length < 30) {
    contentArea = document.body;
  }

  // Check if current context is explicitly a Study Notes tab or page
  const isExplicitNotesContext = 
    window.location.href.includes("tab_name=study_notes") ||
    window.location.href.includes("study_notes") ||
    window.location.href.includes("tab_name=notes") ||
    window.location.href.includes("chapter_notes") ||
    !!document.querySelector("#study_notes, #study-notes, [data-tab='study_notes'], .study-notes, .study-notes-container");

  // 2. Layer 1: Dedicated Cards, Accordions, and Topic Containers
  const cardSelectors = [
    '.accordion-item', '.accordion .card',
    '.study-note-box', '.study-note-card', '.study-note', '.study_note',
    '.notes-box', '.notes-card', '.note-card', '.note-box', '.notes-item', '.note-item',
    '.topic-box', '.topic-card', '.subtopic-card', '.topic-item', '.subtopic-item',
    '.chapter-summary .summary-card', '.summary-card', '.summary-wrap-card',
    '.misconception-buster .takeaways-box', '.misconception-buster .key-points-remember',
    '.revision-game-card .clue-box', '.flash-cards .card', '.flash-card', '.flashcard',
    '.ed_doc', '.noteContent', '.chapterNotes', '.revisionNotes', '[class*="noteContent"]', '[class*="doc-content"]',
    '.study-notes', '.theory-content', '.note-container', '.revision-notes', '#study-material',
    '[class*="concept-card"]', '[class*="note-card"]', '.alert-info', '.callout'
  ];

  let matchedCards = Array.from(contentArea.querySelectorAll(cardSelectors.join(", ")))
    .filter(el => !isIgnoredElement(el) && !el.closest(".hidden"));

  if (matchedCards.length === 0 && contentArea !== document.body) {
    matchedCards = Array.from(document.body.querySelectorAll(cardSelectors.join(", ")))
      .filter(el => !isIgnoredElement(el) && !el.closest(".hidden"));
  }

  const topCards = matchedCards.filter(c => !matchedCards.some(other => other !== c && other.contains(c)));

  topCards.forEach((card) => {
    const titleEl = card.querySelector(
      ".accordion-button, .accordion-header, h1, h2, h3, h4, h5, h6, .topic-title, .topic-name, .card-title, .card-header, .takeaways-title, .clue-title, strong, b"
    );
    let title = titleEl ? cleanExtractedText(titleEl.textContent) : `Topic ${notes.length + 1}`;

    const bodyContainer = card.querySelector(".accordion-body, .card-body, .note-details, .notes-text, .topic-content, .subtopic-content") || card;
    const clone = bodyContainer.cloneNode(true);
    clone.querySelectorAll("button, script, style, .btn, .icon, svg, [class*='badge'], [class*='timer'], .accordion-header, .accordion-button").forEach(e => e.remove());

    const points = [];
    clone.querySelectorAll("li").forEach(li => {
      const pt = cleanExtractedText(li.textContent);
      if (pt.length > 5) points.push(pt);
      li.remove();
    });

    let body = cleanExtractedText(clone.textContent || "");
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

  // 3. Layer 2: Heading-Based Topic Scanner
  if (notes.length === 0 || CURRENT_SITE === "solutiongyan" || CURRENT_SITE === "learncbse") {
    const theoryKeywords = /^(?:points\s+to\s+remember|key\s+concepts?|important\s+definitions?|important\s+terms?|summary|what\s+you\s+have\s+learnt|mind\s+map|quick\s+revision|overview|important\s+formulae?|basic\s+concepts?|things\s+to\s+remember|formulas?|definitions?|keywords?|something\s+to\s+know|concept\s+map|chapter\s+at\s+a\s+glance|law\s+of\s+[a-z\s]+|principle\s+of\s+[a-z\s]+|notes?\b)/i;

    let scanRoot = contentArea;
    let headingCandidates = Array.from(
      scanRoot.querySelectorAll("h1, h2, h3, h4, h5, h6, strong.heading, b.heading, .topic-title, .topic-name, .topic-head, .accordion-header")
    ).filter(el => {
      if (isIgnoredElement(el)) return false;
      const text = (el.textContent || "").trim();
      if (text.length < 3 || text.length > 150) return false;
      if (isExerciseHeading(text)) return false;
      if (/^(?:overview|flashcards?|practice|tests?|quiz|videos?|mind\s*maps?|syllabus|study\s*notes)$/i.test(text)) return false;

      if (isExplicitNotesContext) return true;
      return theoryKeywords.test(text);
    });

    if (headingCandidates.length === 0 && scanRoot !== document.body) {
      scanRoot = document.body;
      headingCandidates = Array.from(
        scanRoot.querySelectorAll("h1, h2, h3, h4, h5, h6, strong.heading, b.heading, .topic-title, .topic-name, .topic-head, .accordion-header")
      ).filter(el => {
        if (isIgnoredElement(el)) return false;
        const text = (el.textContent || "").trim();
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
      } else if (headingEl.parentElement && headingEl.parentElement.tagName === "P" && headingEl.parentElement.textContent.trim() === headingEl.textContent.trim()) {
        curr = headingEl.parentElement.nextElementSibling;
      } else {
        curr = headingEl.nextElementSibling || headingEl.parentElement?.nextElementSibling;
      }

      let count = 0;
      while (curr && count < 25) {
        count++;
        const tag = curr.tagName ? curr.tagName.toLowerCase() : "";
        const text = (curr.textContent || "").trim();

        // Stop if next heading, exercise, or container containing child headings
        if (/^h[1-4]$/i.test(tag) || isExerciseHeading(text) || curr.querySelector("h1, h2, h3, h4")) break;
        if (!isExplicitNotesContext && theoryKeywords.test(text) && curr !== headingEl) break;

        if (curr.querySelectorAll("li").length > 0) {
          curr.querySelectorAll("li").forEach(li => {
            const pt = cleanExtractedText(li.textContent);
            if (pt.length > 5 && !isExerciseHeading(pt)) points.push(pt);
          });
        }

        const clone = curr.cloneNode(true);
        clone.querySelectorAll("li, button, script, style, svg").forEach(e => e.remove());
        const cleaned = cleanExtractedText(clone.textContent || "");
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

  // 4. Layer 3: Continuous Article / Markdown fallback
  if (notes.length === 0 && isExplicitNotesContext) {
    const notesContainer = document.querySelector(
      '#study_notes, #study-notes, .study-notes, .syllabus-content, [data-tab="study_notes"], .tab-pane.active, .note-content, .notes-content, .chapter-notes'
    );
    if (notesContainer) {
      const clone = notesContainer.cloneNode(true);
      clone.querySelectorAll("nav, header, footer, button, script, style, .btn, .icon, svg, [class*='sidebar']").forEach(e => e.remove());
      const text = cleanExtractedText(clone.textContent || "");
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

  return notes;
}

// TEST 1: Accordion Topics on tab_name=study_notes
console.log("--- TEST 1: SuperTutor Accordion Notes ---");
const dom1 = new JSDOM(mockSyllabusAccordionHtml, { url: "https://app.supertutor.in/syllabus?chapter_id=8895&subject_id=1605&subscription_id=117711&tab_name=study_notes" });
const notes1 = extractStudyNotes(dom1.window);
console.log(`Extracted ${notes1.length} notes:`);
notes1.forEach((n, i) => console.log(`  ${i + 1}. [${n.title}] (Body: ${n.body.length} chars, Points: ${n.points.length})`));
assert.strictEqual(notes1.length, 4, "Must extract all 4 accordion topic notes");
assert(notes1[0].title.includes("Chemical Reactions"), "Topic 1 title must match");
assert(notes1[1].title.includes("Chemical Equations"), "Topic 2 title must match");
assert(notes1[2].title.includes("Types of Chemical Reactions"), "Topic 3 title must match");
assert(notes1[3].title.includes("Oxidation"), "Topic 4 title must match");
assert.strictEqual(notes1[0].points.length, 4, "Topic 1 must have 4 bullet points");
console.log("✓ TEST 1 PASSED!\n");

// TEST 2: Study Note Boxes / Topic Cards
console.log("--- TEST 2: SuperTutor Study Note Boxes ---");
const dom2 = new JSDOM(mockSyllabusCardsHtml, { url: "https://app.supertutor.in/syllabus?chapter_id=8895&subject_id=1605&subscription_id=117711&tab_name=study_notes" });
const notes2 = extractStudyNotes(dom2.window);
console.log(`Extracted ${notes2.length} notes:`);
notes2.forEach((n, i) => console.log(`  ${i + 1}. [${n.title}] (Body: ${n.body.length} chars, Points: ${n.points.length})`));
assert.strictEqual(notes2.length, 2, "Must extract both study note boxes");
assert(notes2[0].title.includes("Autotrophic Nutrition"), "Title 1 must match");
assert(notes2[1].title.includes("Human Digestive System"), "Title 2 must match");
assert.strictEqual(notes2[0].points.length, 3, "Must have 3 bullet points");
console.log("✓ TEST 2 PASSED!\n");

// TEST 3: Heading-based Markdown Notes with Exercise Exclusion
console.log("--- TEST 3: SuperTutor Headings Markdown in Tab ---");
const dom3 = new JSDOM(mockSyllabusHeadingsHtml, { url: "https://app.supertutor.in/syllabus?chapter_id=8895&subject_id=1605&subscription_id=117711&tab_name=study_notes" });
const notes3 = extractStudyNotes(dom3.window);
console.log(`Extracted ${notes3.length} notes:`);
notes3.forEach((n, i) => console.log(`  ${i + 1}. [${n.title}] (Body: ${n.body.length} chars, Points: ${n.points.length})`));
assert.strictEqual(notes3.length, 3, "Must extract 3 physics topics and ignore Exercise Questions");
assert(notes3[0].title.includes("Electric Current"), "Title 1 must match");
assert(notes3[1].title.includes("Electric Potential"), "Title 2 must match");
assert(notes3[2].title.includes("Ohm's Law"), "Title 3 must match");
assert(!notes3.some(n => n.title.includes("Exercise")), "Exercise Questions must be excluded");
console.log("✓ TEST 3 PASSED!\n");

console.log("==================================================");
console.log("ALL SUPERTUTOR SYLLABUS NOTES TESTS PASSED!");
console.log("==================================================");
