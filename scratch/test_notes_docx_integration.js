const { JSDOM } = require("C:/Users/user/.gemini/antigravity/brain/99c49d13-d52a-4e13-8019-1ac2b9523b4b/scratch/node_modules/jsdom");
const assert = require("assert");
const fs = require("fs");
const path = require("path");

// Mock global environment for DocumentGenerator
const dom = new JSDOM("<!DOCTYPE html><html><body></body></html>");
global.window = dom.window;
global.document = dom.window.document;

// Require document-generator.js directly
const DocumentGenerator = require(path.join(__dirname, "../chrome-extension/document-generator.js"));

function testCategorization() {
  const sampleItems = [
    {
      id: "q1",
      number: "1",
      body: "Which of the following is a unit of force?",
      options: ["(a) Joule", "(b) Newton", "(c) Pascal", "(d) Watt"],
      marks: 1
    },
    {
      id: "note_1",
      number: "1",
      title: "Newton's First Law (Law of Inertia)",
      body: "Every body continues in its state of rest or uniform motion in a straight line unless acted upon by a net external force.",
      points: [
        "Inertia of rest: Tendency of a body to remain at rest.",
        "Inertia of motion: Tendency to remain in uniform motion.",
        "Inertia of direction: Resistance to change of direction."
      ],
      category: "note",
      marks: 0
    }
  ];

  const sections = DocumentGenerator.categorizeQuestions(sampleItems);
  console.log("Categorized sections:", sections.map(s => ({ key: s.key, title: s.title, count: s.questions.length })));

  const noteSection = sections.find(s => s.key === "note");
  assert(noteSection, "Note section must be present");
  assert.strictEqual(noteSection.questions.length, 1, "Must contain 1 study note");
  assert.strictEqual(noteSection.questions[0].title, "Newton's First Law (Law of Inertia)");
  assert.strictEqual(noteSection.questions[0].points.length, 3);

  const mcqSection = sections.find(s => s.key === "mcq");
  assert(mcqSection, "MCQ section must be present");
  assert.strictEqual(mcqSection.questions.length, 1, "Must contain 1 MCQ");

  console.log("✓ Categorization test passed successfully!");
}

testCategorization();
