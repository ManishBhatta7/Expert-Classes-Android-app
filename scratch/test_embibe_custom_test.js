const { JSDOM } = require("C:/Users/user/.gemini/antigravity/brain/99c49d13-d52a-4e13-8019-1ac2b9523b4b/scratch/node_modules/jsdom");
const assert = require("assert");
const fs = require("fs");
const path = require("path");

console.log("================================================================");
console.log("TEST SUITE: EMBIBE CUSTOM TEST (CYOT) INTEGRATION");
console.log("================================================================\n");

// 1. Verify manifest.json has all_frames: true
const manifestPath = path.join(__dirname, "../chrome-extension/manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
assert(manifest.host_permissions.includes("*://*.embibe.com/*"), "manifest host_permissions must contain embibe.com");
assert(manifest.content_scripts[0].matches.includes("*://*.embibe.com/*"), "manifest content_scripts matches must contain embibe.com");
assert(manifest.content_scripts[0].all_frames === true, "manifest content_scripts[0] must have all_frames: true");
console.log("✓ manifest.json permissions, matches, and all_frames verified");

// 2. HTML representing Embibe Custom Test / CYOT
// Contains:
// - A modal/drawer container with submit buttons (which previously triggered false positive in isIgnoredElement)
// - Custom question cards with customTest classes
// - MCQ with custom option-card elements and KaTeX math
// - Numerical / Integer type question (short math prompt, no options)
// - Multi-correct question with diagram image
const customTestHtml = `
<!DOCTYPE html>
<html>
<head>
  <title>Physics Mechanics Custom Test | Embibe</title>
</head>
<body>
  <div id="root">
    <!-- Embibe Custom Test Runner inside a drawer/modal wrapper -->
    <div class="test-drawer-wrapper custom-test modal-dialog">
      <!-- Header -->
      <div class="test-header customTestHeader">
        <h1 class="test-title">Physics Mechanics Custom Test</h1>
        <div class="section-tabs">
          <button class="section-tab active" role="tab" aria-selected="true">Section A - MCQs</button>
          <button class="section-tab" role="tab" aria-selected="false">Section B - Numerical</button>
        </div>
      </div>

      <!-- Test Container / Engine -->
      <div class="custom-test-container testEngine">
        <!-- Active Question: MCQ with LaTeX/KaTeX -->
        <div class="custom-question test-question active" data-testid="question-card-1">
          <div class="question-header">
            <span class="question-number">Question 1</span>
            <span class="marks-badge">+4, -1</span>
          </div>

          <div class="question-body question_title">
            <p>An ideal gas expands isothermally from volume <span class="katex"><annotation>V_1</annotation></span> to <span class="katex"><annotation>V_2</annotation></span> at temperature <span class="katex"><annotation>T</annotation></span>. The work done <span class="katex"><annotation>W</annotation></span> by the gas is given by:</p>
          </div>

          <div class="options-grid">
            <div class="option-card optionItem" data-testid="test-option-0">
              <span class="option-index">A</span>
              <div class="option-text"><span class="katex"><annotation>nRT \\ln\\left(\\frac{V_2}{V_1}\\right)</annotation></span></div>
            </div>
            <div class="option-card optionItem" data-testid="test-option-1">
              <span class="option-index">B</span>
              <div class="option-text"><span class="katex"><annotation>nRT \\ln\\left(\\frac{V_1}{V_2}\\right)</annotation></span></div>
            </div>
            <div class="option-card optionItem" data-testid="test-option-2">
              <span class="option-index">C</span>
              <div class="option-text"><span class="katex"><annotation>\\frac{nRT}{V_2 - V_1}</annotation></span></div>
            </div>
            <div class="option-card optionItem" data-testid="test-option-3">
              <span class="option-index">D</span>
              <div class="option-text"><span class="katex"><annotation>nR(V_2 - V_1)</annotation></span></div>
            </div>
          </div>
        </div>

        <!-- Question 2: Numerical Value Question (Short prompt, no options) -->
        <div class="custom-question test-question" data-testid="question-card-2">
          <div class="question-header">
            <span class="q-no">Q. 2</span>
            <span class="marks-value">+4, 0</span>
          </div>
          <div class="question-details question-text">
            <p>Solve for x: <span class="katex"><annotation>x^2 - 5x + 6 = 0</annotation></span> where x &gt; 2.</p>
          </div>
          <div class="numerical-keypad-box">
            <input type="text" class="numerical-input" placeholder="Enter numerical value" />
          </div>
        </div>

        <!-- Question 3: Multi-correct with diagram -->
        <div class="custom-question test-question" data-testid="question-card-3">
          <div class="question-header">
            <span class="question-number">Question 3</span>
            <span class="marks">+4, -2</span>
          </div>
          <div class="question-content">
            <p>For the projectile shown below, select the correct statements:</p>
            <div class="diagram-box">
              <img src="https://assets.embibe.com/content/physics/projectile_path.png" alt="Projectile trajectory" />
            </div>
          </div>
          <div class="options-container">
            <div class="choice-item option-row" data-testid="option-0">
              <span class="option_label">(A)</span>
              <div class="choice-text">Maximum height is achieved when vertical velocity is zero.</div>
            </div>
            <div class="choice-item option-row" data-testid="option-1">
              <span class="option_label">(B)</span>
              <div class="choice-text">Horizontal velocity remains constant throughout flight.</div>
            </div>
            <div class="choice-item option-row" data-testid="option-2">
              <span class="option_label">(C)</span>
              <div class="choice-text">Acceleration at highest point is zero.</div>
            </div>
          </div>
        </div>
      </div>

      <!-- Action Footer with Submit and Save & Next -->
      <div class="test-footer-actions modal-footer">
        <button class="btn btn-danger submitTest submit-btn">Submit Test</button>
        <button class="btn btn-primary next-btn btn-save-next" data-testid="save-next-button">Save &amp; Next</button>
      </div>
    </div>
  </div>
</body>
</html>
`;

const customTestUrl = "https://www.embibe.com/custom-test/physics-mechanics/session";
const dom = new JSDOM(customTestHtml, {
  url: customTestUrl,
  runScripts: "dangerously"
});

// Setup mock chrome API
let messageListeners = [];
dom.window.chrome = {
  runtime: {
    getURL: (p) => `chrome-extension://mock-id/${p}`,
    sendMessage: (msg, cb) => {
      if (cb) cb({ success: true });
    },
    onMessage: {
      addListener: (fn) => messageListeners.push(fn)
    },
    lastError: null
  },
  storage: {
    local: {
      get: (keys, cb) => {
        if (typeof cb === "function") cb({});
        else if (typeof keys === "function") keys({});
      },
      set: (obj, cb) => {
        if (typeof cb === "function") cb();
      }
    }
  }
};

// Mock visual layout
dom.window.HTMLElement.prototype.offsetWidth = 500;
dom.window.HTMLElement.prototype.offsetHeight = 300;
dom.window.HTMLElement.prototype.getClientRects = function () {
  return [{ width: 500, height: 300 }];
};
dom.window.HTMLElement.prototype.getBoundingClientRect = function () {
  return {
    top: 50,
    bottom: 350,
    left: 20,
    right: 520,
    width: 500,
    height: 300
  };
};

// Execute content.js in DOM context
const contentJsPath = path.join(__dirname, "../chrome-extension/content.js");
const contentJsCode = fs.readFileSync(contentJsPath, "utf8");
dom.window.eval(contentJsCode);

// Verify message handlers
const scrapeMsgHandler = messageListeners.find((fn) => typeof fn === "function");
assert(scrapeMsgHandler, "content.js must register chrome.runtime.onMessage listener");

// Test 1: getPageMetadata on Custom Test
let pageInfo = null;
scrapeMsgHandler({ action: "getPageInfo" }, {}, (resp) => {
  pageInfo = resp;
});
assert(pageInfo && pageInfo.metadata, "getPageInfo must return metadata");
console.log("Metadata:", pageInfo.metadata);
assert.strictEqual(pageInfo.metadata.subject, "Physics", "Subject should be detected as Physics");
assert.strictEqual(pageInfo.metadata.chapter, "Physics Mechanics Custom Test", "Chapter title should match custom test title");
console.log("✓ Metadata correctly parsed for Embibe Custom Test");

// Test 2: Scrape All Questions on Page
let scrapeResult = null;
scrapeMsgHandler({ action: "scrapeNow" }, {}, (resp) => {
  scrapeResult = resp;
});
assert(scrapeResult, "scrapeNow must return result");
console.log(`Scraped Question Count: ${scrapeResult.questionCount}`);
assert.strictEqual(scrapeResult.questionCount, 3, "All 3 custom test questions must be detected");

// Verify Question 1 (MCQ with KaTeX)
const q1 = scrapeResult.questions[0];
console.log("Question 1:", {
  number: q1.number,
  marks: q1.marks,
  category: q1.category,
  options: q1.options,
  bodyPreview: q1.body.substring(0, 80) + "..."
});
assert.strictEqual(q1.number, "1", "Question 1 number must be 1");
assert.strictEqual(q1.category, "mcq", "Question 1 category must be mcq");
assert.strictEqual(q1.options.length, 4, "Question 1 must have 4 options");
assert(q1.options[0].includes("nRT"), "Question 1 option A must contain nRT");
assert(q1.body.includes("V₁") || q1.body.includes("V_1") || q1.body.includes("gas expands"), "Question 1 body must contain gas expansion statement");
console.log("✓ Question 1 (MCQ with KaTeX & custom options) detected successfully");

// Verify Question 2 (Numerical / Integer type question)
const q2 = scrapeResult.questions[1];
console.log("Question 2 (Numerical):", {
  number: q2.number,
  marks: q2.marks,
  category: q2.category,
  optionsCount: q2.options ? q2.options.length : 0,
  body: q2.body
});
assert.strictEqual(q2.number, "2", "Question 2 number must be 2");
assert.strictEqual(q2.options.length, 0, "Question 2 numerical question must have 0 options");
assert(q2.body.includes("Solve for x") || q2.body.includes("5x"), "Question 2 body must contain numerical equation");
assert(q2.marks === 4, "Question 2 marks must be parsed as 4");
console.log("✓ Question 2 (Numerical / Integer type with short math stem) detected successfully");

// Verify Question 3 (Multi-correct with diagram)
const q3 = scrapeResult.questions[2];
console.log("Question 3 (With diagram):", {
  number: q3.number,
  marks: q3.marks,
  category: q3.category,
  optionsCount: q3.options.length,
  hasImage: q3.hasImage,
  imageUrl: q3.imageUrl
});
assert.strictEqual(q3.number, "3", "Question 3 number must be 3");
assert.strictEqual(q3.hasImage, true, "Question 3 must have diagram image");
assert.strictEqual(q3.imageUrl, "https://assets.embibe.com/content/physics/projectile_path.png", "Diagram URL must match");
assert.strictEqual(q3.options.length, 3, "Question 3 must have 3 options");
console.log("✓ Question 3 (Multi-correct with diagram image) detected successfully");

// Test 3: extractCurrentScreenQuestion (active card)
let currentQ = null;
scrapeMsgHandler({ action: "addCurrentQuestion" }, {}, (resp) => {
  currentQ = resp;
});
assert(currentQ && currentQ.success, "addCurrentQuestion must successfully capture current question");
assert.strictEqual(currentQ.question.number, "1", "Current active question must be Question 1");
console.log("✓ Current active question captured successfully");

// Test 4: Verify Next Button detection on custom test
const nextBtn = dom.window.document.querySelector('.next-btn, [data-testid="save-next-button"]');
assert(nextBtn, "Next / Save & Next button must exist on page");
console.log("✓ Save & Next button on custom test verified");

console.log("\n================================================================");
console.log("ALL EMBIBE CUSTOM TEST INTEGRATION TESTS PASSED!");
console.log("================================================================");
process.exit(0);
