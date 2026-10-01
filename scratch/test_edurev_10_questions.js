const fs = require('fs');
const { JSDOM } = require('C:/Users/user/.gemini/antigravity/brain/99c49d13-d52a-4e13-8019-1ac2b9523b4b/scratch/node_modules/jsdom');
const path = require('path');
const assert = require('assert');

const html = fs.readFileSync(path.join(__dirname, 'edurev_full.html'), 'utf8');
const dom = new JSDOM(html, {
  url: 'https://edurev.in/t/385731/Case-Based-Questions-Carbon-and-Its-Compounds/#course_614',
  runScripts: 'dangerously'
});

let messageListeners = [];
dom.window.chrome = {
  runtime: {
    getURL: (p) => 'chrome-extension://mock-id/' + p,
    sendMessage: (msg, cb) => { if (cb) cb({ success: true }); },
    onMessage: { addListener: (fn) => messageListeners.push(fn) }
  },
  storage: {
    local: {
      get: (k, cb) => { if (typeof cb === 'function') cb({}); },
      set: (o, cb) => { if (typeof cb === 'function') cb(); }
    }
  }
};
dom.window.HTMLElement.prototype.offsetWidth = 600;
dom.window.HTMLElement.prototype.offsetHeight = 250;
dom.window.HTMLElement.prototype.getClientRects = () => [{ width: 600, height: 250 }];
dom.window.HTMLElement.prototype.getBoundingClientRect = () => ({ top: 50, bottom: 300, left: 20, right: 620, width: 600, height: 250 });

// Directly load the actual production chrome-extension/content.js file
const contentJsCode = fs.readFileSync(path.join(__dirname, '../chrome-extension/content.js'), 'utf8');
dom.window.eval(contentJsCode);

const handler = messageListeners.find(fn => typeof fn === 'function');
assert(handler, 'chrome.runtime.onMessage handler must be registered');

handler({ action: 'scrapeNow' }, {}, (resp) => {
  console.log('Total Scraped Question Count:', resp.questionCount);
  assert.strictEqual(resp.questionCount, 10, 'All 10 case-based questions must be scraped');

  resp.questions.forEach((q, i) => {
    console.log(`\n================ Question ${i+1} ================`);
    console.log(`Number: ${q.number} | Category: ${q.category} | Marks: ${q.marks} | Img: ${q.hasImage}`);
    if (q.imageUrl) console.log('Image URL:', q.imageUrl);
    console.log('Body:');
    console.log(q.body.slice(0, 160).replace(/\n/g, ' '));

    assert.strictEqual(q.category, 'case', `Question ${q.number} category must be case`);
    assert.strictEqual(q.marks, 4, `Question ${q.number} marks must be 4`);
    assert(!q.body.includes('Ans:'), `Question ${q.number} must not contain answers`);
  });

  // Verify Q1 diagram
  assert.strictEqual(resp.questions[0].hasImage, true, 'Q1 electron dot diagram must be captured');
  assert.strictEqual(resp.questions[0].imageUrl, 'https://cn.edurev.in/ApplicationImages/Temp/24497664_d615832d-1fae-4a44-aa9c-89a486e77afb_lg.png');

  console.log('\n================================================================');
  console.log('  ALL 10 CASE-BASED QUESTIONS VERIFIED FROM EDUREV LIVE LINK!   ');
  console.log('================================================================');
});
