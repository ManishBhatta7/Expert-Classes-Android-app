const { JSDOM } = require("C:/Users/user/.gemini/antigravity/brain/99c49d13-d52a-4e13-8019-1ac2b9523b4b/scratch/node_modules/jsdom");
const assert = require("assert");
const fs = require("fs");
const path = require("path");

function runTestOnHtml(html, url, description) {
  console.log(`\n--- Running test: ${description} ---`);
  const dom = new JSDOM(html, { url, runScripts: "dangerously" });
  let messageListeners = [];
  dom.window.chrome = {
    runtime: {
      getURL: (p) => 'chrome-extension://mock-id/' + p,
      sendMessage: (msg, cb) => { if (cb) cb({ success: true }); },
      onMessage: { addListener: (fn) => messageListeners.push(fn) }
    },
    storage: { local: { get: (k, cb) => cb && cb({}), set: (o, cb) => cb && cb() } }
  };
  dom.window.HTMLElement.prototype.offsetWidth = 600;
  dom.window.HTMLElement.prototype.offsetHeight = 250;
  dom.window.HTMLElement.prototype.getClientRects = () => [{ width: 600, height: 250 }];
  dom.window.HTMLElement.prototype.getBoundingClientRect = () => ({ top: 50, bottom: 300, left: 20, right: 620, width: 600, height: 250 });

  const contentJsCode = fs.readFileSync(path.join(__dirname, '../chrome-extension/content.js'), 'utf8');
  dom.window.eval(contentJsCode);

  const handler = messageListeners.find(fn => typeof fn === 'function');
  assert(handler, 'Message handler must be present');
  let result = null;
  handler({ action: 'scrapeNow' }, {}, (resp) => { result = resp; });
  return result;
}

// -------------------------------------------------------------------------
// Scenario A: Embibe CBT Single Question with Sub-Component Test IDs
// -------------------------------------------------------------------------
const htmlA = `
<div class="test-container testSession">
  <div class="cbt-container">
    <div class="question-view questionContainer" data-testid="question-card">
      <div class="question-header" data-testid="question-header">
        <span class="question-number" data-testid="question-number">Question 1</span>
        <span class="marksBadge">+4, -1</span>
      </div>
      <div class="question-content" data-testid="question-text">
        <p>A car accelerates uniformly from rest to a speed of 20 m/s in 5 seconds. What is its acceleration?</p>
      </div>
      <div class="options-container" data-testid="question-options">
        <div class="option-row" data-testid="question-option-0">
          <span class="option-label">A</span>
          <div class="option-text">4 m/s²</div>
        </div>
        <div class="option-row" data-testid="question-option-1">
          <span class="option-label">B</span>
          <div class="option-text">2 m/s²</div>
        </div>
        <div class="option-row" data-testid="question-option-2">
          <span class="option-label">C</span>
          <div class="option-text">5 m/s²</div>
        </div>
        <div class="option-row" data-testid="question-option-3">
          <span class="option-label">D</span>
          <div class="option-text">10 m/s²</div>
        </div>
      </div>
    </div>
  </div>
</div>
`;
const resA = runTestOnHtml(htmlA, "https://www.embibe.com/mock-test/session", "Scenario A: CBT with sub-testids");
console.log('Result A question count:', resA.questionCount);
assert.strictEqual(resA.questionCount, 1, 'Must extract 1 question');
assert.strictEqual(resA.questions[0].marks, 4, 'Marks must be 4');
assert.strictEqual(resA.questions[0].options.length, 4, 'Must have 4 options');

// -------------------------------------------------------------------------
// Scenario B: Embibe Practice / Test Review with MULTIPLE questions on the page
// -------------------------------------------------------------------------
const htmlB = `
<div class="main-content">
  <div class="test-summary-container">
    <div class="question-card questionContainer" data-testid="question-item-1">
      <div class="question-header"><span class="q-no">Q 1</span><span class="marks">+4</span></div>
      <div class="question-text"><p>What is the SI unit of magnetic flux density?</p></div>
      <div class="option-box"><div class="optionItem">(a) Tesla</div><div class="optionItem">(b) Weber</div><div class="optionItem">(c) Henry</div><div class="optionItem">(d) Gauss</div></div>
    </div>
    <div class="question-card questionContainer" data-testid="question-item-2">
      <div class="question-header"><span class="q-no">Q 2</span><span class="marks">+4</span></div>
      <div class="question-text"><p>Two point charges +q and -q are separated by a distance 2a. The electric potential at the midpoint is:</p></div>
      <div class="option-box"><div class="optionItem">(a) Zero</div><div class="optionItem">(b) 2kq/a</div><div class="optionItem">(c) kq/2a</div><div class="optionItem">(d) kq/a²</div></div>
    </div>
  </div>
</div>
`;
const resB = runTestOnHtml(htmlB, "https://www.embibe.com/test-series/jee-main/review", "Scenario B: Multi-question review list");
console.log('Result B question count:', resB.questionCount);
assert.strictEqual(resB.questionCount, 2, 'Must extract both questions in review mode');

// -------------------------------------------------------------------------
// Scenario C: Embibe Textbook / NCERT Solution Chapter with Headings
// -------------------------------------------------------------------------
const htmlC = `
<div class="study-article entry-content">
  <h1>NCERT Solutions for Class 12 Physics: Wave Optics</h1>
  <div class="contentArea">
    <h3>Question 1: Monochromatic light of wavelength 589 nm is incident from air on a water surface. What are the wavelength, frequency and speed of refracted light?</h3>
    <p>Given: Wavelength in air = 589 nm. Refractive index of water = 1.33.</p>
    <div class="solution-block">
      <p><strong>Solution:</strong></p>
      <p>Speed of light in water v = c / n = 2.25 x 10^8 m/s.</p>
    </div>

    <h3>Question 2: What is the shape of the wavefront in each of the following cases: (a) Light diverging from a point source?</h3>
    <p>Explain the wavefront geometry according to Huygens' Principle.</p>
    <div class="solution-block">
      <p><strong>Solution:</strong></p>
      <p>(a) Spherical wavefront.</p>
    </div>
  </div>
</div>
`;
const resC = runTestOnHtml(htmlC, "https://www.embibe.com/exams/ncert-solutions-class-12-physics-wave-optics/", "Scenario C: Textbook/NCERT Solutions with Headings");
console.log('Result C question count:', resC.questionCount);
assert.strictEqual(resC.questionCount, 2, 'Must extract both textbook questions on Embibe');
assert(!resC.questions[0].body.includes('Speed of light in water'), 'Must strip solution');

// -------------------------------------------------------------------------
// Scenario D: Embibe Question with Lazy Diagram and Data-src
// -------------------------------------------------------------------------
const htmlD = `
<div class="test-container">
  <div class="question-view questionContainer" data-testid="question-1">
    <div class="question-header"><span class="question-number">Question 1</span></div>
    <div class="question-content">
      <p>In the circuit diagram shown below, find the equivalent resistance between terminals A and B.</p>
      <img class="circuit-diagram" data-src="https://assets.embibe.com/content/physics/wheatstone_bridge.png" alt="Wheatstone Bridge Circuit" />
    </div>
    <div class="options-container">
      <div class="option-row"><span class="label">A</span><div class="text">10 Ω</div></div>
      <div class="option-row"><span class="label">B</span><div class="text">20 Ω</div></div>
      <div class="option-row"><span class="label">C</span><div class="text">5 Ω</div></div>
      <div class="option-row"><span class="label">D</span><div class="text">15 Ω</div></div>
    </div>
  </div>
</div>
`;
const resD = runTestOnHtml(htmlD, "https://www.embibe.com/practice/physics", "Scenario D: Lazy loaded diagram with data-src");
console.log('Result D image details:', resD.questions[0].hasImage, resD.questions[0].imageUrl);
assert.strictEqual(resD.questions[0].hasImage, true, 'Diagram must be captured');
assert(resD.questions[0].imageUrl.includes('wheatstone_bridge.png'), 'Must extract data-src image URL');

// -------------------------------------------------------------------------
// Scenario E: Embibe Question with question-title containing question type
// -------------------------------------------------------------------------
const htmlE = `
<div class="cbt-container">
  <div class="question-view questionContainer" data-testid="question-1">
    <div class="question-header">
      <span class="question-number">Q1.</span>
      <div class="question-title">Subjective Answer</div>
    </div>
    <div class="question-content questionText">
      <p>State Newton's Second Law of Motion and derive the formula F = ma.</p>
    </div>
  </div>
</div>
`;
const resE = runTestOnHtml(htmlE, "https://www.embibe.com/mock-test/session", "Scenario E: Question title with Subjective Answer");
console.log('Result E question body:', resE.questions[0].body);
assert(!resE.questions[0].body.includes("Subjective Answer"), "Body must not be just 'Subjective Answer'");
assert(resE.questions[0].body.includes("State Newton's Second Law of Motion"), "Body must be actual question statement");

// -------------------------------------------------------------------------
// Scenario F: Embibe Test Feedback / Solutions page with solution-question-text
// -------------------------------------------------------------------------
const htmlF = `
<div class="test-analysis-container main-content">
  <div class="solution-card questionContainer" data-testid="question-item-1">
    <div class="question-header">
      <span class="q-no">Q1</span>
      <span class="question-type">Subjective Answer</span>
      <span class="status-badge">Correct</span>
    </div>
    <div class="solution-question-text questionText">
      <p>Describe the structure and functioning of human nephron with diagram.</p>
    </div>
    <div class="solution-answer-block">
      <p>Solution: Nephrons are the functional units of kidney...</p>
    </div>
  </div>
  <div class="solution-card questionContainer" data-testid="question-item-2">
    <div class="question-header">
      <span class="q-no">Q2</span>
      <span class="question-type">Fill in The Blanks</span>
      <span class="status-badge">Incorrect</span>
    </div>
    <div class="solution-question-text questionText">
      <p>The SI unit of electric potential is _______ and it is measured using a _______.</p>
    </div>
    <div class="solution-answer-block">
      <p>Solution: Volt, Voltmeter.</p>
    </div>
  </div>
</div>
`;
const resF = runTestOnHtml(htmlF, "https://www.embibe.com/test-feedback/session/solutions", "Scenario F: Embibe Test Feedback Page");
console.log('Result F question 1 body:', resF.questions[0].body);
console.log('Result F question 2 body:', resF.questions[1].body);
assert(!resF.questions[0].body.includes("Subjective Answer"), "Q1 Body must not be just 'Subjective Answer'");
assert(resF.questions[0].body.includes("Describe the structure and functioning of human nephron"), "Q1 Body must be actual question statement");
assert(!resF.questions[1].body.includes("Fill in The Blanks"), "Q2 Body must not be just 'Fill in The Blanks'");
assert(resF.questions[1].body.includes("The SI unit of electric potential is"), "Q2 Body must be actual question statement");

console.log('\n================================================================');
console.log('  ALL EMBIBE SCENARIOS (A, B, C, D, E, F) PASSED 100%!          ');
console.log('================================================================');

