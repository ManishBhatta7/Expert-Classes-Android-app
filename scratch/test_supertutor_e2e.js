/**
 * End-to-End Simulation and Verification Test for SuperTutor (app.supertutor.in)
 */
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("C:/Users/user/.gemini/antigravity/brain/99c49d13-d52a-4e13-8019-1ac2b9523b4b/scratch/node_modules/jsdom");

console.log("==================================================");
console.log("  Running SuperTutor End-to-End Verification Test ");
console.log("==================================================");

const mockHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <title>Chemical Reactions and Equations Quiz | Super Tutor</title>
</head>
<body>
  <!-- SuperTutor Test Details Header -->
  <div class="test-details">
    <div class="left">
      <p>CBSE Class 10 • Science</p>
      <h3>Chemical Reactions and Equations - Practice Quiz</h3>
    </div>
    <div class="question-section">Chemistry</div>
    <div class="right">
      <div class="min">
        <h5>15 Min</h5>
        <span>Time</span>
      </div>
    </div>
  </div>

  <!-- SuperTutor Quiz Main Container -->
  <div class="quiz-three-screen">
    <div class="question-area">
      <div class="que-num">Question 1 of 10</div>
      <div class="que">
        <p>When aqueous solutions of sodium sulfate (Na2SO4) and barium chloride (BaCl2) are mixed, an insoluble white solid of barium sulfate is formed.</p>
        <h4>What type of chemical reaction is represented here?</h4>
        <div class="multi-correct">Select the single best answer</div>
        <img src="https://app.supertutor.in/images/diagrams/precipitation_reaction.png" class="diagram-img" alt="Reaction Diagram">
      </div>

      <!-- Options -->
      <div class="card-radio-group">
        <label class="card-radio-btn">
          <input type="radio" name="option" class="card-input-element" value="1">
          <div class="card card-body">
            <div class="content_head">Combination reaction</div>
          </div>
        </label>
        <label class="card-radio-btn">
          <input type="radio" name="option" class="card-input-element" value="2">
          <div class="card card-body">
            <div class="content_head">Decomposition reaction</div>
          </div>
        </label>
        <label class="card-radio-btn">
          <input type="radio" name="option" class="card-input-element" value="3">
          <div class="card card-body">
            <div class="content_head">Displacement reaction</div>
          </div>
        </label>
        <label class="card-radio-btn">
          <input type="radio" name="option" class="card-input-element" value="4">
          <div class="card card-body">
            <div class="content_head">Double displacement and precipitation reaction</div>
          </div>
        </label>
      </div>

      <!-- Navigation / Buttons -->
      <div class="btn-box">
        <button type="button" class="btn prev-btn">Previous</button>
        <button type="button" class="yellow-btn-arrow btn next">
          Next Question <span><img src="arrow.svg" alt="arrow"></span>
        </button>
      </div>
    </div>
  </div>
</body>
</html>
`;

const dom = new JSDOM(mockHtml, {
  url: "https://app.supertutor.in/quiz/chemical-reactions-10"
});

const window = dom.window;
const document = dom.window.document;

// Mock viewport & sizing
window.Element.prototype.getClientRects = function() {
  return [{ width: 500, height: 200, top: 10, bottom: 210, left: 10, right: 510 }];
};
Object.defineProperty(window.HTMLElement.prototype, "offsetWidth", { get: () => 500 });
Object.defineProperty(window.HTMLElement.prototype, "offsetHeight", { get: () => 200 });
Object.defineProperty(document, "readyState", { value: "complete", configurable: true });

let messageHandler = null;

const sandbox = {
  window: window,
  document: document,
  Node: window.Node,
  HTMLElement: window.HTMLElement,
  MutationObserver: class {
    observe() {}
    disconnect() {}
  },
  chrome: {
    runtime: {
      getURL: (p) => `chrome-extension://dummy/${p}`,
      sendMessage: () => {},
      onMessage: {
        addListener: (fn) => { messageHandler = fn; }
      }
    },
    storage: {
      local: {
        get: (keys) => Promise.resolve({ questionBasket: [] }),
        set: (obj) => Promise.resolve(),
        remove: (keys) => Promise.resolve()
      },
      onChanged: { addListener: () => {} }
    }
  },
  navigator: window.navigator,
  location: window.location,
  setTimeout: (fn) => fn(),
  clearTimeout: () => {},
  setInterval: () => {},
  clearInterval: () => {}
};

const contentJs = fs.readFileSync(path.join(__dirname, "../chrome-extension/content.js"), "utf8");

const fn = new Function(...Object.keys(sandbox), contentJs);
fn(...Object.values(sandbox));
console.log("✓ Real content.js executed into SuperTutor JSDOM environment!");

// 1. Verify Dock Injection & Badge
const dock = document.getElementById("kb-collector-dock");
if (!dock) throw new Error("Floating dock should be injected!");
const badge = dock.querySelector(".kb-dock-logo")?.textContent;
const subtitle = dock.querySelector(".kb-dock-site-sub")?.textContent;
console.log(`✓ Dock Badge: "${badge}", Subtitle: "${subtitle}"`);
if (badge !== "ST") throw new Error(`Expected badge ST, got ${badge}`);
if (subtitle !== "SuperTutor mode") throw new Error(`Expected subtitle 'SuperTutor mode', got ${subtitle}`);

// 2. Verify getPageInfo metadata
messageHandler({ action: "getPageInfo" }, {}, (resp) => {
  console.log("\n=== 1. Test getPageInfo ===");
  console.log("Metadata:", resp.metadata);
  if (resp.metadata.grade !== "Class 10") throw new Error(`Expected Grade Class 10, got ${resp.metadata.grade}`);
  if (resp.metadata.subject !== "Chemistry" && resp.metadata.subject !== "Science") throw new Error(`Expected Subject Chemistry/Science, got ${resp.metadata.subject}`);
  if (!resp.metadata.chapter.includes("Chemical Reactions")) throw new Error(`Expected Chemical Reactions chapter, got ${resp.metadata.chapter}`);
  console.log("✓ SuperTutor metadata assertions passed!");
});

// 3. Verify scrapeNow
messageHandler({ action: "scrapeNow" }, {}, (resp) => {
  console.log("\n=== 2. Test scrapeNow ===");
  console.log(`Question count: ${resp.questionCount}`);
  resp.questions.forEach((q, i) => console.log(`[Q${i+1}] id=${q.id} num=${q.number} body=${q.body.substring(0, 50)}`));
  if (resp.questionCount !== 1) throw new Error(`Expected 1 question on screen, got ${resp.questionCount}`);
  
  const q = resp.questions[0];
  console.log(`  Question Number: ${q.number}`);
  console.log(`  Category: ${q.category}, Marks: ${q.marks}`);
  console.log(`  Has Image: ${q.hasImage}, ImageUrl: ${q.imageUrl}`);
  console.log(`  Body:\n    ${q.body.split("\n").join("\n    ")}`);
  console.log(`  Options (${q.options.length}):`);
  q.options.forEach(opt => console.log(`    ${opt}`));

  // Assertions
  if (q.number !== "1") throw new Error(`Expected question number 1, got ${q.number}`);
  if (q.category !== "mcq") throw new Error(`Expected category mcq, got ${q.category}`);
  if (!q.body.includes("sodium sulfate") || !q.body.includes("barium chloride")) {
    throw new Error("Question body missing chemical reaction statement");
  }
  if (q.body.includes("Select the single best answer")) {
    throw new Error("multi-correct tag leaked into question body");
  }
  if (!q.hasImage || !q.imageUrl.includes("precipitation_reaction.png")) {
    throw new Error("Diagram image not captured properly");
  }
  if (q.options.length !== 4) throw new Error(`Expected 4 options, got ${q.options.length}`);
  if (!q.options[0].includes("Combination reaction")) throw new Error(`Option (a) mismatch: ${q.options[0]}`);
  if (!q.options[3].includes("Double displacement")) throw new Error(`Option (d) mismatch: ${q.options[3]}`);
  console.log("✓ SuperTutor scrapeNow assertions passed!");
});

// 4. Verify Next Button selector
const nextBtn = document.querySelector(".yellow-btn-arrow.btn.next");
if (!nextBtn) throw new Error("Next button .yellow-btn-arrow.btn.next not found");
console.log("\n=== 3. Next Button ===");
console.log("✓ Found Next button:", nextBtn.className);

console.log("\n==================================================");
console.log("  ALL SUPERTUTOR E2E VERIFICATION TESTS PASSED!   ");
console.log("==================================================");
