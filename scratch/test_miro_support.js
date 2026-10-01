const { JSDOM } = require("C:/Users/user/.gemini/antigravity/brain/99c49d13-d52a-4e13-8019-1ac2b9523b4b/scratch/node_modules/jsdom");
const assert = require("assert");
const fs = require("fs");
const path = require("path");

console.log("================================================================");
console.log("TEST SUITE: MIRO WHITEBOARD NOTES EXTRACTION INTEGRATION");
console.log("================================================================\n");

// 1. Verify manifest.json
const manifestPath = path.join(__dirname, "../chrome-extension/manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
assert(manifest.host_permissions.includes("*://*.miro.com/*"), "manifest host_permissions must contain miro.com");
assert(manifest.content_scripts[0].matches.includes("*://*.miro.com/*"), "manifest content_scripts matches must contain miro.com");
assert(manifest.web_accessible_resources[0].matches.includes("*://*.miro.com/*"), "manifest web_accessible_resources matches must contain miro.com");
assert(manifest.description.includes("Miro"), "manifest description must mention Miro");
console.log("✓ Step 1: manifest.json permissions, matches, and description verified for miro.com");

// 2. Mock HTML representing a real Miro Whiteboard with Frames, Sticky Notes, Cards, and Text Blocks
const miroBoardHtml = `
<!DOCTYPE html>
<html>
<head>
  <title>Class 12 Physics - Ray Optics & Optical Instruments | Miro</title>
</head>
<body>
  <div id="root">
    <!-- Miro Board Header -->
    <header class="board-header">
      <div class="board-title" data-testid="board-header-title">Class 12 Physics - Ray Optics & Optical Instruments</div>
    </header>

    <!-- Miro Canvas Container -->
    <div id="canvas-container" class="board-container boardWrapper">
      <canvas class="main-canvas" data-testid="canvas" width="1200" height="800"></canvas>

      <!-- Frame 1: Laws of Reflection & Refraction -->
      <div class="board-item-frame" data-element-type="frame" data-testid="frame-1" style="position: absolute; left: 100px; top: 100px; width: 600px; height: 500px;">
        <div class="frame-header">
          <span class="frame-title">Laws of Reflection & Refraction</span>
        </div>

        <!-- Sticky Note 1 (Yellow) -->
        <div class="sticky-note sticky-note--yellow" data-element-type="sticker" data-testid="sticky-1" data-color="yellow" style="position: absolute; left: 120px; top: 150px; width: 200px; height: 200px;">
          <div class="sticky-note__text content-text">
            <strong>Snell's Law of Refraction</strong>
            <p>The ratio of the sine of the angle of incidence to the sine of the angle of refraction is a constant.</p>
            <ul>
              <li>Formula: n1 * sin(i) = n2 * sin(r)</li>
              <li>Light bends towards normal in denser medium</li>
              <li>Frequency remains invariant across boundaries</li>
            </ul>
          </div>
        </div>

        <!-- Sticky Note 2 (Green) -->
        <div class="canvas-sticky-note" data-element-type="sticker" data-testid="sticky-2" data-color="green" style="position: absolute; left: 350px; top: 150px; width: 200px; height: 200px;">
          <div class="content-text">
            <strong>Total Internal Reflection (TIR)</strong>
            <p>Occurs when light travels from denser to rarer medium with angle of incidence greater than critical angle.</p>
            <p>Key Condition 1: Ray must travel denser to rarer.</p>
            <p>Key Condition 2: Angle i &gt; critical angle C (sin C = 1/n).</p>
          </div>
        </div>
      </div>

      <!-- Frame 2: Lens Maker's Formula & Optical Instruments -->
      <div class="board-frame" data-element-type="frame" data-testid="frame-2" style="position: absolute; left: 750px; top: 100px; width: 600px; height: 500px;">
        <div class="frame-title">Lens Maker Formula & Optical Instruments</div>

        <!-- Card: Lens Maker Formula -->
        <div class="card-view" data-element-type="card" data-testid="card-1" style="position: absolute; left: 780px; top: 160px;">
          <div class="card-content">
            <h3 class="card-title">Lens Maker's Formula</h3>
            <div class="card-description">
              <p>Relates focal length f of a lens to refractive index of material and radii of curvature of surfaces.</p>
              <p>Formula: 1/f = (n - 1) * [1/R1 - 1/R2]</p>
              <p>For equiconvex lens of radius R: f = R / (2*(n-1))</p>
            </div>
            <img src="https://miro.com/app/static/lens_diagram.png" alt="Ray Optics Convex Lens Diagram" />
          </div>
        </div>

        <!-- Text Block: Compound Microscope -->
        <div class="text-block" data-element-type="text" data-testid="text-1" style="position: absolute; left: 780px; top: 380px;">
          <div class="text-content">
            <strong>Compound Microscope Magnification</strong>
            <p>Consists of objective lens of small focal length and eyepiece of larger focal length.</p>
            <p>Magnification formula: m = -(L / fo) * (D / fe)</p>
          </div>
        </div>
      </div>

      <!-- Standalone Shape (Outside frame): Sign Convention -->
      <div class="shape-view" data-element-type="shape" data-testid="shape-1" style="position: absolute; left: 100px; top: 650px;">
        <div class="shape-text">
          <strong>Cartesian Sign Convention for Spherical Mirrors</strong>
          <p>1. All distances are measured from the pole of the mirror.</p>
          <p>2. Distances in the direction of incident light are taken as positive.</p>
          <p>3. Distances against incident light are negative.</p>
        </div>
      </div>

    </div>
  </div>
</body>
</html>
`;

// 3. Setup JSDOM
const dom = new JSDOM(miroBoardHtml, {
  url: "https://miro.com/app/board/uXjVO12345_optics/",
  contentType: "text/html",
  runScripts: "dangerously"
});

const window = dom.window;
const document = window.document;

// Setup mock chrome API with message listener tracking
let messageListeners = [];
let localStore = {};

const chromeMock = {
  runtime: {
    sendMessage: (msg, cb) => {
      if (msg && msg.action === "captureScreen") {
        if (cb) cb({ success: true, dataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==" });
      } else if (cb) {
        cb({ success: true });
      }
    },
    getURL: (p) => `chrome-extension://mock/${p}`,
    onMessage: {
      addListener: (fn) => messageListeners.push(fn)
    }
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
      set: (data, cb) => {
        Object.assign(localStore, data);
        if (cb) cb();
        return Promise.resolve();
      }
    }
  }
};

window.chrome = chromeMock;

// Mock canvas toDataURL
window.HTMLCanvasElement.prototype.toDataURL = function() {
  return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
};

// Mock bounding rects based on element style positioning
window.HTMLElement.prototype.getBoundingClientRect = function() {
  const left = parseInt(this.style?.left) || 100;
  const top = parseInt(this.style?.top) || 100;
  const width = parseInt(this.style?.width) || 200;
  const height = parseInt(this.style?.height) || 200;
  return { top, bottom: top + height, left, right: left + width, width, height };
};

// 4. Load content.js
const contentJsPath = path.join(__dirname, "../chrome-extension/content.js");
const contentJsCode = fs.readFileSync(contentJsPath, "utf8");
window.eval(contentJsCode);

// 5. Test Site Metadata Extraction via message
let pageInfo = null;
for (const listener of messageListeners) {
  listener({ action: "getPageInfo" }, {}, (res) => {
    if (res) pageInfo = res;
  });
}

assert(pageInfo && pageInfo.metadata, "Must receive getPageInfo metadata");
const meta = pageInfo.metadata;
console.log("Extracted Miro Metadata:", meta);
assert.strictEqual(meta.chapter, "Class 12 Physics - Ray Optics & Optical Instruments");
assert.strictEqual(meta.subject, "Physics");
assert.strictEqual(meta.grade, "Class 12");
console.log("✓ Step 2: Miro board title, grade (Class 12), and subject (Physics) accurately extracted!");

// 6. Test Miro Whiteboard Notes Extraction via scrapeNotes message
let scrapeNotesRes = null;
for (const listener of messageListeners) {
  listener({ action: "scrapeNotes" }, {}, (res) => {
    if (res) scrapeNotesRes = res;
  });
}

assert(scrapeNotesRes && scrapeNotesRes.notes, "Must receive scrapeNotes response");
const notes = scrapeNotesRes.notes;
console.log(`\nExtracted ${notes.length} Miro Whiteboard Notes via scrapeNotes:`);
notes.forEach((n, idx) => {
  console.log(`  [Note ${idx + 1}] Title: "${n.title}" | Category: ${n.category} | Points: ${n.points.length} | HasImage: ${n.hasImage}`);
});

assert(notes.length >= 5, `Expected at least 5 whiteboard notes, got ${notes.length}`);

// Verify Snell's Law Sticky Note with Frame Context
const snellNote = notes.find(n => n.title.includes("Snell's Law"));
assert(snellNote, "Must extract Snell's Law note");
assert(snellNote.title.includes("Laws of Reflection"), "Note must include parent frame context");
assert(snellNote.points.some(p => p.includes("n1 * sin(i) = n2 * sin(r)")), "Must extract Snell's law formula bullet");
console.log("✓ Step 3: Sticky notes extracted with frame hierarchy & formula bullet points");

// Verify Total Internal Reflection
const tirNote = notes.find(n => n.title.includes("Total Internal Reflection"));
assert(tirNote, "Must extract TIR note");
assert(tirNote.body.includes("critical angle"), "TIR body must include critical angle text");
console.log("✓ Step 4: Green sticky note correctly parsed with conditions");

// Verify Lens Maker Card with Image
const lensNote = notes.find(n => n.title.includes("Lens Maker"));
assert(lensNote, "Must extract Lens Maker note");
assert(lensNote.hasImage, "Lens Maker card diagram image must be captured");
assert(lensNote.imageUrl && lensNote.imageUrl.includes("lens_diagram.png"), "Image URL must match diagram");
console.log("✓ Step 5: Miro card with diagram extracted properly");

// Verify Compound Microscope text block
const microNote = notes.find(n => n.title.includes("Compound Microscope"));
assert(microNote, "Must extract Compound Microscope text block");
assert(microNote.body.includes("objective lens"), "Microscope note body verified");
console.log("✓ Step 6: Text block element extracted");

// Verify Standalone Shape outside frame
const signNote = notes.find(n => n.title.includes("Cartesian Sign Convention"));
assert(signNote, "Must extract Cartesian Sign Convention shape");
assert(signNote.title.includes("[Concept Shape]"), "Standalone shape tagged with [Concept Shape]");
console.log("✓ Step 7: Concept shape extracted and tagged");

// 7. Test Current Screen Capture (addCurrentQuestion message)
let currentQRes = null;
for (const listener of messageListeners) {
  listener({ action: "addCurrentQuestion" }, {}, (res) => {
    if (res) currentQRes = res;
  });
}

assert(currentQRes && currentQRes.question, "addCurrentQuestion must return a question/note on screen");
assert.strictEqual(currentQRes.question.category, "note");
console.log("✓ Step 8: addCurrentQuestion extracts visible whiteboard note:", currentQRes.question.title);

// 8. Test Canvas Snapshot Fallback for Canvas-only board
const emptyDom = new JSDOM(`
<!DOCTYPE html>
<html>
<head><title>Class 10 Math Whiteboard | Miro</title></head>
<body>
  <div id="canvas-container" class="board-container">
    <canvas class="main-canvas" width="800" height="600"></canvas>
  </div>
</body>
</html>
`, {
  url: "https://miro.com/app/board/uXjVO_empty/",
  contentType: "text/html",
  runScripts: "dangerously"
});

const emptyWin = emptyDom.window;
let emptyListeners = [];
emptyWin.chrome = {
  runtime: {
    sendMessage: (msg, cb) => cb && cb({ success: true, dataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==" }),
    getURL: (p) => p,
    onMessage: { addListener: (fn) => emptyListeners.push(fn) }
  },
  storage: {
    local: {
      get: (k, cb) => {
        if (cb) cb({});
        return Promise.resolve({});
      },
      set: (d, cb) => {
        if (cb) cb();
        return Promise.resolve();
      }
    }
  }
};
emptyWin.HTMLCanvasElement.prototype.toDataURL = function() {
  return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
};

emptyWin.eval(contentJsCode);

let emptyNotesRes = null;
for (const listener of emptyListeners) {
  listener({ action: "scrapeNotes" }, {}, (res) => {
    if (res) emptyNotesRes = res;
  });
}

assert(emptyNotesRes && emptyNotesRes.notes, "Must receive notes from empty board");
const canvasNotes = emptyNotesRes.notes;
assert.strictEqual(canvasNotes.length, 1, "Should fallback to canvas screenshot note");
assert.strictEqual(canvasNotes[0].hasImage, true, "Canvas fallback note must have image");
assert(canvasNotes[0].imageData.startsWith("data:image/png;base64,"), "Canvas fallback must contain imageData");
console.log("✓ Step 9: WebGL / Canvas-only boards fallback seamlessly to visual whiteboard screen capture");

// 9. Test DOCX Document Generator Integration
const DocGen = require(path.join(__dirname, "../chrome-extension/document-generator.js"));

const exportBasket = notes.map((n, i) => ({
  id: n.id,
  number: String(i + 1),
  title: n.title,
  body: n.body,
  text: n.text,
  points: n.points,
  category: "note",
  marks: 0,
  hasImage: n.hasImage,
  imageUrl: n.imageUrl,
  imageData: n.imageData
}));

const sections = DocGen.categorizeQuestions(exportBasket);
console.log("\nDOCX Document Generator Sections:");
sections.forEach(sec => {
  if (sec.questions.length > 0) {
    console.log(`  Section "${sec.title}": ${sec.questions.length} items`);
  }
});

const noteSection = sections.find(s => s.key === "note");
assert(noteSection, "DOCX sections must have 'note' section");
assert.strictEqual(noteSection.questions.length, exportBasket.length, "All Miro notes must be classified into Study Notes section");
console.log("✓ Step 10: Universal DOCX generator classifies Miro notes directly into 'STUDY NOTES & KEY CONCEPTS' section!");

console.log("\n================================================================");
console.log("ALL MIRO WHITEBOARD INTEGRATION TESTS PASSED PERFECTLY (10/10)!");
console.log("================================================================\n");
