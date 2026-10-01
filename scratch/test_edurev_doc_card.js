const fs = require('fs');
const { JSDOM } = require('C:/Users/user/.gemini/antigravity/brain/99c49d13-d52a-4e13-8019-1ac2b9523b4b/scratch/node_modules/jsdom');
const path = require('path');
const assert = require('assert');

const rawHtml = fs.readFileSync('C:/Users/user/.gemini/antigravity/brain/99c49d13-d52a-4e13-8019-1ac2b9523b4b/.system_generated/steps/8116/content.md', 'utf8');
const html = rawHtml.substring(rawHtml.indexOf('<!DOCTYPE html>'));
const dom = new JSDOM(html, { url: 'https://edurev.in/t/385731/Case-Based-Questions-Carbon-and-Its-Compounds/#course_614', runScripts: 'dangerously' });

let messageListeners = [];
dom.window.chrome = {
  runtime: {
    getURL: (p) => 'chrome-extension://mock-id/' + p,
    sendMessage: (msg, cb) => { if (cb) cb({ success: true }); },
    onMessage: { addListener: (fn) => messageListeners.push(fn) }
  },
  storage: { local: { get: (k, cb) => { if (typeof cb === 'function') cb({}); }, set: (o, cb) => { if (typeof cb === 'function') cb(); } } }
};
dom.window.HTMLElement.prototype.offsetWidth = 600;
dom.window.HTMLElement.prototype.offsetHeight = 250;
dom.window.HTMLElement.prototype.getClientRects = () => [{ width: 600, height: 250 }];
dom.window.HTMLElement.prototype.getBoundingClientRect = () => ({ top: 50, bottom: 300, left: 20, right: 620, width: 600, height: 250 });

const contentJsCode = fs.readFileSync(path.join(__dirname, '../chrome-extension/content.js'), 'utf8');
dom.window.eval(contentJsCode);

const handler = messageListeners.find(fn => typeof fn === 'function');
assert(handler, 'chrome.runtime.onMessage handler must be registered');

let scrapeResult = null;
handler({ action: 'scrapeNow' }, {}, (resp) => {
  scrapeResult = resp;
});

assert(scrapeResult, 'scrapeNow must return response');
console.log('Total Scraped Question Count:', scrapeResult.questionCount);
assert.strictEqual(scrapeResult.questionCount, 2, 'Must extract both Case Study questions from this EduRev document');

scrapeResult.questions.forEach((q, i) => {
  console.log(`\n================ Question ${i+1} ===============`);
  console.log('Number:', q.number);
  console.log('Category:', q.category);
  console.log('Marks:', q.marks);
  console.log('Has Image:', q.hasImage);
  if (q.imageUrl) console.log('Image URL:', q.imageUrl);
  console.log('Body:');
  console.log(q.body);
});

// Assertions on Question 1
const q1 = scrapeResult.questions[0];
assert.strictEqual(q1.number, '1', 'Question 1 number must be 1');
assert.strictEqual(q1.category, 'case', 'Question 1 category must be case');
assert.strictEqual(q1.marks, 4, 'Question 1 marks must be 4');
assert(q1.body.includes('The atomic number of carbon is 6'), 'Q1 must include stimulus');
assert(q1.body.includes('(a) Identify the number of valence electrons in a carbon atom'), 'Q1 must include sub-question (a)');
assert(q1.body.includes('(b) Write the electron dot structure for methane'), 'Q1 must include sub-question (b)');
assert(!q1.body.includes('Ans:'), 'Q1 must not contain the solution text');
assert.strictEqual(q1.hasImage, true, 'Q1 must capture the electron dot structure diagram');
assert.strictEqual(q1.imageUrl, 'https://cn.edurev.in/ApplicationImages/Temp/24497664_d615832d-1fae-4a44-aa9c-89a486e77afb_lg.png', 'Q1 image URL must match');

// Assertions on Question 2
const q2 = scrapeResult.questions[1];
assert.strictEqual(q2.number, '2', 'Question 2 number must be 2');
assert.strictEqual(q2.category, 'case', 'Question 2 category must be case');
assert.strictEqual(q2.marks, 4, 'Question 2 marks must be 4');
assert(q2.body.includes('structural isomers'), 'Q2 must include stimulus');
assert(q2.body.includes('(a) Identify the term used for compounds with the same molecular formula'), 'Q2 must include sub-question (a)');
assert(q2.body.includes('(b) Draw the possible structural isomers of butane'), 'Q2 must include sub-question (b)');
assert(!q2.body.includes('Ans:'), 'Q2 must not contain the solution text');

console.log('\n✓ ALL ASSERTIONS PASSED FOR https://edurev.in/t/385731/Case-Based-Questions-Carbon-and-Its-Compounds/#course_614');
