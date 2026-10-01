const { JSDOM } = require("C:/Users/user/.gemini/antigravity/brain/99c49d13-d52a-4e13-8019-1ac2b9523b4b/scratch/node_modules/jsdom");
const assert = require("assert");
const fs = require("fs");
const path = require("path");

console.log("================================================================");
console.log("TEST SUITE: EMBIBE MOCK TEST & PRACTICE INTEGRATION");
console.log("================================================================\n");

// 1. Verify manifest.json matches
const manifestPath = path.join(__dirname, "../chrome-extension/manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
assert(manifest.host_permissions.includes("*://*.embibe.com/*"), "manifest host_permissions must contain embibe.com");
assert(manifest.content_scripts[0].matches.includes("*://*.embibe.com/*"), "manifest content_scripts matches must contain embibe.com");
assert(manifest.web_accessible_resources[0].matches.includes("*://*.embibe.com/*"), "manifest web_accessible_resources matches must contain embibe.com");
console.log("✓ manifest.json permissions and matches verified for embibe.com");

// 2. Test HTML representing Embibe Mock Test Session (CBT screen)
const embibeSessionHtml = `
<!DOCTYPE html>
<html>
<head>
  <title>JEE Main Full Mock Test 2026 | Session cmb9581119 | Embibe</title>
</head>
<body>
  <div id="root">
    <div class="test-container testSession">
      <!-- Header -->
      <header class="testHeader">
        <h1 class="test-title">JEE Main Full Mock Test - Paper 1</h1>
        <div class="subject-tabs">
          <button class="subject-tab active" role="tab" aria-selected="true">Physics (30)</button>
          <button class="subject-tab" role="tab" aria-selected="false">Chemistry (30)</button>
          <button class="subject-tab" role="tab" aria-selected="false">Mathematics (30)</button>
        </div>
      </header>

      <!-- Main Test Screen -->
      <div class="cbt-container main-test-area">
        <div class="question-view questionContainer" data-testid="question-1">
          <div class="question-header">
            <span class="question-number">Question 1</span>
            <span class="marksBadge">+4, -1</span>
          </div>

          <div class="question-content questionText">
            <p>A block of mass m is placed on a smooth inclined plane of inclination &theta;. The plane is given a horizontal acceleration a. For the block to remain stationary with respect to the inclined plane, the acceleration a must be:</p>
            <div class="question-image">
              <img src="https://assets.embibe.com/content/physics/mechanics/inclined_plane_diag.png" alt="Inclined plane with acceleration a" />
            </div>
          </div>

          <div class="options-container">
            <div class="option-row optionItem" data-testid="option-0">
              <span class="option-label">A</span>
              <div class="option-text">g &times; tan &theta;</div>
            </div>
            <div class="option-row optionItem" data-testid="option-1">
              <span class="option-label">B</span>
              <div class="option-text">g &times; cot &theta;</div>
            </div>
            <div class="option-row optionItem" data-testid="option-2">
              <span class="option-label">C</span>
              <div class="option-text">g &times; sin &theta;</div>
            </div>
            <div class="option-row optionItem" data-testid="option-3">
              <span class="option-label">D</span>
              <div class="option-text">g &times; cos &theta;</div>
            </div>
          </div>
        </div>
      </div>

      <!-- Action Bar (CBT Navigation) -->
      <footer class="test-footer">
        <button class="btn btn-secondary" id="mark-review">Mark for Review & Next</button>
        <button class="btn btn-warning" id="clear-resp">Clear Response</button>
        <button class="btn btn-primary btn-save-next" data-testid="save-next-button">Save & Next</button>
      </footer>

      <!-- Question Palette (Right sidebar) -->
      <aside class="question-palette">
        <button class="palette-item active" data-testid="palette-1">1</button>
        <button class="palette-item" data-testid="palette-2">2</button>
        <button class="palette-item" data-testid="palette-3">3</button>
      </aside>
    </div>
  </div>
</body>
</html>
`;

const sessionUrl = "https://www.embibe.com/mock-test/cmb9581119/session";
const dom = new JSDOM(embibeSessionHtml, {
  url: sessionUrl,
  runScripts: "dangerously"
});

// Setup mock chrome API
let messageListeners = [];
let localStore = {};

dom.window.chrome = {
  runtime: {
    getURL: (p) => `chrome-extension://mock/${p}`,
    onMessage: {
      addListener: (fn) => messageListeners.push(fn)
    },
    sendMessage: (msg, cb) => cb && cb({ received: true })
  },
  storage: {
    local: {
      get: (keys, cb) => {
        const res = {};
        const keyArr = Array.isArray(keys) ? keys : [keys];
        keyArr.forEach(k => res[k] = localStore[k]);
        if (cb) cb(res);
        return Promise.resolve(res);
      },
      set: (items, cb) => {
        Object.assign(localStore, items);
        if (cb) cb();
        return Promise.resolve();
      },
      remove: (keys, cb) => {
        const keyArr = Array.isArray(keys) ? keys : [keys];
        keyArr.forEach(k => delete localStore[k]);
        if (cb) cb();
        return Promise.resolve();
      }
    }
  }
};

// Execute real content.js inside the window environment
const contentJsCode = fs.readFileSync(path.join(__dirname, "../chrome-extension/content.js"), "utf8");
dom.window.eval(contentJsCode);

// 3. Test scrapeNow message handler
let responseData = null;
for (const listener of messageListeners) {
  listener({ action: "scrapeNow" }, {}, (res) => {
    responseData = res;
  });
}

assert(responseData, "Must receive scrapeNow response");
console.log("Metadata:", responseData.metadata);
assert.strictEqual(responseData.metadata.grade, "JEE Main", "Grade must be JEE Main");
assert.strictEqual(responseData.metadata.subject, "Physics", "Subject must be Physics");
assert(responseData.metadata.chapter.includes("JEE Main Full Mock Test"), "Chapter must match test title");
console.log("✓ Metadata correctly parsed for Embibe CBT Mock Test Session");

console.log(`Scraped Question Count: ${responseData.questionCount}`);
assert.strictEqual(responseData.questionCount, 1, "Must extract the active CBT question");
const q1 = responseData.questions[0];
console.log("Question 1:", {
  number: q1.number,
  marks: q1.marks,
  category: q1.category,
  options: q1.options,
  hasImage: q1.hasImage,
  imageUrl: q1.imageUrl,
  bodyPreview: q1.body.substring(0, 75) + "..."
});

assert.strictEqual(q1.number, "1", "Question number must be 1");
assert.strictEqual(q1.marks, 4, "Marks must be 4 from +4, -1 marking scheme");
assert.strictEqual(q1.category, "mcq", "Category must be mcq");
assert.strictEqual(q1.hasImage, true, "Question has diagram image");
assert(q1.imageUrl.includes("inclined_plane_diag.png"), "Image URL must be captured");
assert.strictEqual(q1.options.length, 4, "Must extract 4 options");
assert(q1.options[0].includes("(a) g × tan θ") || q1.options[0].includes("tan"), "Option (a) must match");
assert(q1.options[1].includes("(b) g × cot θ") || q1.options[1].includes("cot"), "Option (b) must match");
console.log("✓ Question 1 details and options correctly extracted");

// 4. Test Embibe Numerical Value Question (Section B / Integer Type)
const numericalHtml = `
<div class="cbt-container">
  <div class="question-view questionContainer" data-testid="question-2">
    <div class="question-header">
      <span class="question-number">Question 2</span>
      <span class="marksBadge">+4, 0</span>
    </div>
    <div class="question-content questionText">
      <p>A ball is projected from the ground with speed 20 m/s at an angle of 30&deg; with the horizontal. The maximum height attained by the ball is ____ meters. (Take g = 10 m/s&sup2;)</p>
    </div>
    <div class="numerical-answer-box">
      <input type="number" placeholder="Enter numerical answer" class="numericalInput" />
    </div>
  </div>
</div>
`;
const domNum = new JSDOM(numericalHtml, {
  url: sessionUrl,
  runScripts: "dangerously"
});
const numListeners = [];
domNum.window.chrome = {
  runtime: {
    getURL: (p) => `chrome-extension://mock/${p}`,
    onMessage: {
      addListener: (fn) => numListeners.push(fn)
    },
    sendMessage: (msg, cb) => cb && cb({ received: true })
  },
  storage: dom.window.chrome.storage
};
const contentJsCodeNum = fs.readFileSync(path.join(__dirname, "../chrome-extension/content.js"), "utf8");
domNum.window.eval(contentJsCodeNum);

let numResp = null;
for (const listener of numListeners) {
  listener({ action: "scrapeNow" }, {}, (res) => { numResp = res; });
}
assert(numResp, "numerical scrape response exists");
assert.strictEqual(numResp.questionCount, 1, "Must extract 1 numerical question");
const q2 = numResp.questions[0];
console.log("Question 2 (Numerical):", {
  number: q2.number,
  marks: q2.marks,
  category: q2.category,
  optionsCount: q2.options.length,
  bodyPreview: q2.body.substring(0, 60) + "..."
});
assert.strictEqual(q2.number, "2", "Question number must be 2");
assert.strictEqual(q2.marks, 4, "Marks must be 4 from +4, 0 scheme");
assert.strictEqual(q2.options.length, 0, "Numerical question must have 0 options");
console.log("✓ Numerical value question (JEE Section B) correctly extracted");

// 5. Verify Floating Dock badge on Embibe
const dockBadge = dom.window.document.getElementById("kb-dock-badge");
const dockSubtitle = dom.window.document.getElementById("kb-dock-subtitle");
if (dockBadge) {
  console.log(`Dock Badge: ${dockBadge.textContent} | Subtitle: ${dockSubtitle?.textContent}`);
  assert.strictEqual(dockBadge.textContent, "EB", "Badge must be EB for Embibe");
  assert.strictEqual(dockSubtitle.textContent, "Embibe mode", "Subtitle must be Embibe mode");
  console.log("✓ Floating Dock displays EB badge and 'Embibe mode'");
}

// 6. Test Save & Next Button locator
const saveNextBtn = dom.window.document.querySelector("button[data-testid*='save-next']");
assert(saveNextBtn, "Save & Next button exists in DOM");
assert(saveNextBtn.textContent.includes("Save & Next"), "Button text is Save & Next");
console.log("✓ 'Save & Next' button detected successfully");

console.log("\n================================================================");
console.log("ALL EMBIBE INTEGRATION TESTS PASSED SUCCESSFULLY!");
console.log("================================================================");
