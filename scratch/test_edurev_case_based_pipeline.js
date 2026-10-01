const { JSDOM } = require("C:/Users/user/.gemini/antigravity/brain/99c49d13-d52a-4e13-8019-1ac2b9523b4b/scratch/node_modules/jsdom");
const assert = require("assert");
const fs = require("fs");
const path = require("path");

console.log("================================================================");
console.log("TEST SUITE: EDUREV CASE-BASED QUESTIONS DETECTION PIPELINE");
console.log("================================================================\n");

// 1. Verify manifest.json matches edurev.in
const manifestPath = path.join(__dirname, "../chrome-extension/manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
assert(manifest.host_permissions.includes("*://*.edurev.in/*"), "manifest host_permissions must contain edurev.in");
assert(manifest.content_scripts[0].matches.includes("*://*.edurev.in/*"), "manifest content_scripts matches must contain edurev.in");
console.log("✓ manifest.json permissions and matches verified for edurev.in");

// 2. Comprehensive HTML covering EduRev Case Study variations
const edurevHtml = `
<!DOCTYPE html>
<html>
<head>
  <title>Class 10 Science Chapter 10 Light Reflection and Refraction Case Study Test | EduRev</title>
</head>
<body>
  <div id="root">
    <div class="test-container ed_container">
      <h1>Class 10 Science - Light Reflection and Refraction</h1>
      <div class="breadcrumb">Class 10 &gt; Science &gt; Light Reflection and Refraction</div>

      <!-- Section A: Standard MCQ -->
      <div class="section-title">Section A: Multiple Choice Questions</div>
      <div class="ed_question" id="standard-q1">
        <div class="questionBtext">
          1. The focal length of a concave mirror is 20 cm. Its radius of curvature is:
        </div>
        <ul class="answerList">
          <li><label class="control control--radio"><input type="radio" name="opt1">(A) 10 cm</label></li>
          <li><label class="control control--radio"><input type="radio" name="opt1">(B) 20 cm</label></li>
          <li><label class="control control--radio"><input type="radio" name="opt1">(C) 40 cm</label></li>
          <li><label class="control control--radio"><input type="radio" name="opt1">(D) 80 cm</label></li>
        </ul>
        <div class="marks">+1, 0</div>
      </div>

      <!-- Section E: Case Study Heading -->
      <div class="section-title">Section E: Case Study Based Questions</div>

      <!-- PATTERN 1: Sibling Passage Container followed by multiple sub-questions -->
      <div class="passageContainer directionText" id="case1-stimulus">
        <b>Case Study 1:</b>
        <p>A convex lens of focal length 20 cm produces an inverted image twice the size of an object placed in front of it. An optical bench is used for the experiment with a luminous source and a white screen.</p>
        <div class="passage-image">
          <img src="https://edurev.gumlet.io/content/physics/lens_experiment.png" alt="Convex lens optical bench setup" />
        </div>
      </div>

      <div class="ed_question" id="case1-subq1">
        <div class="questionBtext">
          2. What is the object distance for this position of the convex lens?
        </div>
        <ul class="answerList">
          <li><label class="control control--radio"><input type="radio" name="c1q1">(A) -30 cm</label></li>
          <li><label class="control control--radio"><input type="radio" name="c1q1">(B) -15 cm</label></li>
          <li><label class="control control--radio"><input type="radio" name="c1q1">(C) -20 cm</label></li>
          <li><label class="control control--radio"><input type="radio" name="c1q1">(D) -10 cm</label></li>
        </ul>
        <div class="marks">+4, -1</div>
      </div>

      <div class="ed_question" id="case1-subq2">
        <div class="questionBtext">
          3. What is the nature of the image formed if the object is shifted to 10 cm from the lens?
        </div>
        <ul class="answerList">
          <li><label class="control control--radio"><input type="radio" name="c1q2">(A) Real and inverted</label></li>
          <li><label class="control control--radio"><input type="radio" name="c1q2">(B) Virtual and erect</label></li>
          <li><label class="control control--radio"><input type="radio" name="c1q2">(C) Real and erect</label></li>
          <li><label class="control control--radio"><input type="radio" name="c1q2">(D) Virtual and inverted</label></li>
        </ul>
        <div class="marks">+4, -1</div>
      </div>

      <!-- PATTERN 2: Wrapper Case Study Container with child questions -->
      <div class="questionBox case_study" id="case2-wrapper">
        <div class="directionText">
          <strong>Direction:</strong> Read the passage given below and answer the questions that follow:
          <p>Electric current in a metallic wire is caused by the drift of free electrons under the influence of an electric field. Ohm's law defines the relationship between potential difference and current.</p>
        </div>
        <div class="ed_question" id="case2-subq1">
          <div class="questionBtext">4. The SI unit of electric resistance is:</div>
          <ul class="answerList">
            <li><label class="control control--radio"><input type="radio" name="c2q1">(A) Ohm</label></li>
            <li><label class="control control--radio"><input type="radio" name="c2q1">(B) Volt</label></li>
            <li><label class="control control--radio"><input type="radio" name="c2q1">(C) Ampere</label></li>
            <li><label class="control control--radio"><input type="radio" name="c2q1">(D) Joule</label></li>
          </ul>
        </div>
        <div class="ed_question" id="case2-subq2">
          <div class="questionBtext">5. If the diameter of a wire is halved keeping its length constant, its resistance will:</div>
          <ul class="answerList">
            <li><label class="control control--radio"><input type="radio" name="c2q2">(A) Double</label></li>
            <li><label class="control control--radio"><input type="radio" name="c2q2">(B) Become four times</label></li>
            <li><label class="control control--radio"><input type="radio" name="c2q2">(C) Be halved</label></li>
            <li><label class="control control--radio"><input type="radio" name="c2q2">(D) Remain unchanged</label></li>
          </ul>
        </div>
      </div>

      <!-- PATTERN 3: Single card enclosing passage, diagram, and questionBtext -->
      <div class="ed_question" id="case3-enclosed">
        <div class="directionText case_study_text">
          <b>Case Study 3:</b> Read the following and answer the question:
          <p>The human eye functions through refraction of light through a cornea and crystalline lens to form a real, inverted image on the retina.</p>
          <img src="https://edurev.gumlet.io/content/biology/human_eye_diagram.png" alt="Human eye structure" />
        </div>
        <div class="questionBtext">
          6. The ability of the eye lens to adjust its focal length is called:
        </div>
        <ul class="answerList">
          <li><label class="control control--radio"><input type="radio" name="c3q1">(A) Accommodation</label></li>
          <li><label class="control control--radio"><input type="radio" name="c3q1">(B) Presbyopia</label></li>
          <li><label class="control control--radio"><input type="radio" name="c3q1">(C) Astigmatism</label></li>
          <li><label class="control control--radio"><input type="radio" name="c3q1">(D) Dispersion</label></li>
        </ul>
        <div class="marks">+4, -1</div>
      </div>

      <!-- PATTERN 4: Subjective Case-Based question (No radio options) -->
      <div class="ed_question" id="case4-subjective">
        <div class="case_box">
          <b>Case Study 4:</b>
          <p>A student performs a decomposition reaction by heating 2 g of copper sulfate crystals in a dry boiling tube.</p>
        </div>
        <div class="questionBtext">
          7. (a) What is the color of copper sulfate before and after heating?
          (b) Write the chemical formula of hydrated and anhydrous copper sulfate.
        </div>
        <div class="ques-no"><span>4 Marks</span></div>
      </div>

    </div>
  </div>
</body>
</html>
`;

const edurevUrl = "https://edurev.in/studytube/Class-10-Science-Case-Study-Practice-Test/12345";
const dom = new JSDOM(edurevHtml, {
  url: edurevUrl,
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

// Mock visual dimensions for visibility checks
dom.window.HTMLElement.prototype.offsetWidth = 600;
dom.window.HTMLElement.prototype.offsetHeight = 250;
dom.window.HTMLElement.prototype.getClientRects = function () {
  return [{ width: 600, height: 250 }];
};
dom.window.HTMLElement.prototype.getBoundingClientRect = function () {
  return {
    top: 50,
    bottom: 300,
    left: 20,
    right: 620,
    width: 600,
    height: 250
  };
};

// Execute content.js in DOM context
const contentJsPath = path.join(__dirname, "../chrome-extension/content.js");
const contentJsCode = fs.readFileSync(contentJsPath, "utf8");
dom.window.eval(contentJsCode);

// Verify message handlers
const scrapeMsgHandler = messageListeners.find((fn) => typeof fn === "function");
assert(scrapeMsgHandler, "content.js must register chrome.runtime.onMessage listener");

// Test 1: Verify Metadata detection on EduRev
let pageInfo = null;
scrapeMsgHandler({ action: "getPageInfo" }, {}, (resp) => {
  pageInfo = resp;
});
assert(pageInfo && pageInfo.metadata, "getPageInfo must return metadata");
console.log("Metadata:", pageInfo.metadata);
assert.strictEqual(pageInfo.metadata.subject, "Science", "Subject must be Science");
assert.strictEqual(pageInfo.metadata.grade, "Class 10", "Grade must be Class 10");
console.log("✓ EduRev metadata verified successfully\n");

// Test 2: Scrape all questions on EduRev page
let scrapeResult = null;
scrapeMsgHandler({ action: "scrapeNow" }, {}, (resp) => {
  scrapeResult = resp;
});
assert(scrapeResult, "scrapeNow must return result");
console.log(`Total Scraped Question Count: ${scrapeResult.questionCount}`);
scrapeResult.questions.forEach((q, idx) => {
  console.log(`  [${idx + 1}] Q${q.number} | Cat: ${q.category} | Marks: ${q.marks} | Img: ${q.hasImage} | Options: ${q.options.length}`);
  console.log(`      Body snippet: ${q.body.substring(0, 90).replace(/\n/g, " ")}...`);
});

// We expect 7 total questions:
// 1 standard MCQ + 2 from Case 1 + 2 from Case 2 + 1 from Case 3 + 1 from Case 4
assert.strictEqual(scrapeResult.questionCount, 7, "All 7 questions must be extracted (no sub-questions dropped)");
console.log("✓ All 7 questions detected without any dropped sub-questions\n");

// Test 3: Verify Standard MCQ in Section A
const standardQ = scrapeResult.questions[0];
assert.strictEqual(standardQ.number, "1", "Q1 number must be 1");
assert.strictEqual(standardQ.category, "mcq", "Standard question must be category mcq");
assert.strictEqual(standardQ.options.length, 4, "Standard MCQ must have 4 options");
console.log("✓ Section A standard MCQ verified");

// Test 4: Verify Pattern 1 (Sibling passage container across sub-questions)
const case1Sub1 = scrapeResult.questions[1];
const case1Sub2 = scrapeResult.questions[2];

assert.strictEqual(case1Sub1.number, "2", "Case 1 Sub 1 must be Q2");
assert.strictEqual(case1Sub1.category, "case", "Case 1 Sub 1 must have category 'case'");
assert(case1Sub1.body.includes("Case Study 1:"), "Case 1 Sub 1 must include the passage text");
assert(case1Sub1.body.includes("What is the object distance"), "Case 1 Sub 1 must include question prompt");
assert.strictEqual(case1Sub1.hasImage, true, "Case 1 Sub 1 must inherit passage diagram image");
assert.strictEqual(case1Sub1.imageUrl, "https://edurev.gumlet.io/content/physics/lens_experiment.png", "Case 1 Sub 1 must have optical bench image URL");
assert.strictEqual(case1Sub1.options.length, 4, "Case 1 Sub 1 must retain its 4 options");
assert.strictEqual(case1Sub1.marks, 4, "Case 1 Sub 1 marks must be 4");

assert.strictEqual(case1Sub2.number, "3", "Case 1 Sub 2 must be Q3");
assert.strictEqual(case1Sub2.category, "case", "Case 1 Sub 2 must have category 'case'");
assert(case1Sub2.body.includes("Case Study 1:"), "Case 1 Sub 2 must include the passage text");
assert(case1Sub2.body.includes("What is the nature of the image"), "Case 1 Sub 2 must include question prompt");
assert.strictEqual(case1Sub2.hasImage, true, "Case 1 Sub 2 must inherit passage diagram image");
assert.strictEqual(case1Sub2.options.length, 4, "Case 1 Sub 2 must retain its 4 options");

// Verify unique keys (no false duplicate collision despite shared passage)
assert.notStrictEqual(case1Sub1.id, case1Sub2.id, "Case 1 sub-questions must have distinct normalized IDs");
console.log("✓ Pattern 1 (Sibling passage + sub-questions + shared diagram) verified");

// Test 5: Verify Pattern 2 (Wrapper Case Study container decomposed into child questions)
const case2Sub1 = scrapeResult.questions[3];
const case2Sub2 = scrapeResult.questions[4];

assert.strictEqual(case2Sub1.number, "4", "Case 2 Sub 1 must be Q4");
assert.strictEqual(case2Sub1.category, "case", "Case 2 Sub 1 must have category 'case'");
assert(case2Sub1.body.includes("Electric current in a metallic wire"), "Case 2 Sub 1 must include passage from wrapper");
assert(case2Sub1.body.includes("SI unit of electric resistance"), "Case 2 Sub 1 must include question prompt");
assert.strictEqual(case2Sub1.options.length, 4, "Case 2 Sub 1 must have 4 options");

assert.strictEqual(case2Sub2.number, "5", "Case 2 Sub 2 must be Q5");
assert.strictEqual(case2Sub2.category, "case", "Case 2 Sub 2 must have category 'case'");
assert(case2Sub2.body.includes("Electric current in a metallic wire"), "Case 2 Sub 2 must include passage from wrapper");
assert(case2Sub2.body.includes("diameter of a wire is halved"), "Case 2 Sub 2 must include question prompt");
assert.strictEqual(case2Sub2.options.length, 4, "Case 2 Sub 2 must have 4 options");
assert.notStrictEqual(case2Sub1.id, case2Sub2.id, "Case 2 sub-questions must have distinct normalized IDs");
console.log("✓ Pattern 2 (Wrapper case container decomposition + options preserved) verified");

// Test 6: Verify Pattern 3 (Single card enclosing passage, diagram, and questionBtext)
const case3 = scrapeResult.questions[5];
assert.strictEqual(case3.number, "6", "Case 3 must be Q6");
assert.strictEqual(case3.category, "case", "Case 3 must have category 'case'");
assert(case3.body.includes("Case Study 3:"), "Case 3 must preserve enclosed passage text");
assert(case3.body.includes("The human eye functions through refraction"), "Case 3 must preserve human eye passage");
assert(case3.body.includes("ability of the eye lens to adjust its focal length"), "Case 3 must preserve question statement");
assert.strictEqual(case3.hasImage, true, "Case 3 must extract diagram image");
assert.strictEqual(case3.imageUrl, "https://edurev.gumlet.io/content/biology/human_eye_diagram.png", "Case 3 image URL must match");
assert.strictEqual(case3.options.length, 4, "Case 3 options must be preserved");
console.log("✓ Pattern 3 (Enclosed passage + diagram + questionBtext preserved) verified");

// Test 7: Verify Pattern 4 (Subjective case-based question)
const case4 = scrapeResult.questions[6];
assert.strictEqual(case4.number, "7", "Case 4 must be Q7");
assert.strictEqual(case4.category, "case", "Subjective case study must have category 'case'");
assert(case4.body.includes("Case Study 4:"), "Case 4 must include case study header");
assert(case4.body.includes("heating 2 g of copper sulfate crystals"), "Case 4 must include passage");
assert(case4.body.includes("color of copper sulfate before and after heating"), "Case 4 must include sub-question parts");
assert.strictEqual(case4.marks, 4, "Case 4 marks must be 4");
assert.strictEqual(case4.options.length, 0, "Case 4 must have 0 options (subjective)");
console.log("✓ Pattern 4 (Subjective case-based question) verified");

console.log("\n================================================================");
console.log("  ALL EDUREV CASE-BASED PIPELINE TESTS PASSED (100% SUCCESS)    ");
console.log("================================================================\n");
