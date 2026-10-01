const { JSDOM } = require("C:/Users/user/.gemini/antigravity/brain/99c49d13-d52a-4e13-8019-1ac2b9523b4b/scratch/node_modules/jsdom");
const assert = require("assert");
const fs = require("fs");
const path = require("path");

console.log("================================================================");
console.log("EXACT URL VERIFICATION: app.supertutor.in/syllabus?tab_name=study_notes");
console.log("================================================================\n");

const exactUrl = "https://app.supertutor.in/syllabus?chapter_id=8895&subject_id=1605&subscription_id=117711&tab_name=study_notes";

const mockHtml = `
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

      </div>
    </div>
  </div>
</body>
</html>
`;

const dom = new JSDOM(mockHtml, {
  url: exactUrl,
  runScripts: "dangerously"
});

// Chrome extension mock APIs
let messageListeners = [];
let localStore = {};

dom.window.chrome = {
  runtime: {
    getURL: (path) => `chrome-extension://mock/${path}`,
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

// Execute real content.js in the environment
const contentJsCode = fs.readFileSync(path.join(__dirname, "../chrome-extension/content.js"), "utf8");
dom.window.eval(contentJsCode);

// Trigger scrapeNotes message
let responseData = null;
const message = { action: "scrapeNotes" };
for (const listener of messageListeners) {
  listener(message, {}, (res) => {
    responseData = res;
  });
}

assert(responseData, "Must receive response from scrapeNotes listener");
console.log("Metadata:", responseData.metadata);
console.log(`Extracted Note Count: ${responseData.noteCount}`);
assert.strictEqual(responseData.noteCount, 3, "Must extract 3 notes");
assert.strictEqual(responseData.metadata.subject, "Chemistry", "Subject must be Chemistry");
assert.strictEqual(responseData.metadata.grade, "Class 10", "Grade must be Class 10");
assert.strictEqual(responseData.metadata.chapter, "Chemical Reactions and Equations", "Chapter title must match");
assert(responseData.metadata.exercise.includes("(Study Notes)"), "Exercise title must have (Study Notes)");

responseData.notes.forEach((n, idx) => {
  console.log(`\nNote ${idx + 1}:`);
  console.log(`  Title: ${n.title}`);
  console.log(`  Points (${n.points.length}):`, n.points);
  console.log(`  Body preview: ${n.body.substring(0, 80)}...`);
  assert(n.category === "note", "Category must be note");
  assert(n.title.length > 0, "Title must not be empty");
  assert(n.body.length > 0, "Body must not be empty");
});

console.log("\n================================================================");
console.log("EXACT URL VERIFICATION PASSED SUCCESSFULLY!");
console.log("================================================================");
