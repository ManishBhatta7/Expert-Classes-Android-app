const assert = require("assert");

console.log("================================================================");
console.log("TEST SUITE: PUBLISH SCRAPED QUESTIONS TO STUDENT APP PIPELINE");
console.log("================================================================\n");

// 1. Mock Scraped Questions Basket
const sampleQuestions = [
  {
    number: "1",
    marks: 4,
    category: "mcq",
    body: "An ideal gas expands isothermally from volume V₁ to V₂ at temperature T. The work done W is:",
    text: "An ideal gas expands isothermally from volume V₁ to V₂ at temperature T. The work done W is:",
    options: [
      "(a) nRT ln(V₂ / V₁)",
      "(b) nRT ln(V₁ / V₂)",
      "(c) (nRT / V₂ - V₁)",
      "(d) nR(V₂ - V₁)"
    ],
    hasImage: false,
    imageUrl: null
  },
  {
    number: "2",
    marks: 4,
    category: "sa",
    body: "A ball is projected with speed 20 m/s at 30° to horizontal. Find maximum height achieved (g = 10 m/s²).",
    text: "A ball is projected with speed 20 m/s at 30° to horizontal. Find maximum height achieved (g = 10 m/s²).",
    options: [],
    hasImage: true,
    imageUrl: "https://assets.embibe.com/content/physics/projectile_path.png"
  }
];

// 2. Test Firestore document formatter function
function formatFirestoreTestDoc(config, questions) {
  const totalMarks = questions.reduce((sum, q) => sum + (parseInt(q.marks) || 1), 0);
  return {
    fields: {
      title: { stringValue: config.title || "Untitled Test" },
      subject: { stringValue: config.subject || "General" },
      className: { stringValue: config.className || "Class 10" },
      duration: { integerValue: String(config.duration || 30) },
      totalMarks: { integerValue: String(config.totalMarks || totalMarks) },
      questionCount: { integerValue: String(questions.length) },
      status: { stringValue: "published" },
      dueDate: { integerValue: String(config.dueDate || (Date.now() + 7 * 86400000)) },
      batchIds: {
        arrayValue: {
          values: config.batchId ? [{ stringValue: config.batchId }] : []
        }
      },
      createdAt: { integerValue: String(Date.now()) }
    }
  };
}

function formatFirestoreQuestionDoc(q, index, answerKeys, defaultNegMarks = 1.0) {
  const isMcq = Array.isArray(q.options) && q.options.length >= 2;
  const correctIdx = isMcq ? (answerKeys[index] !== undefined ? answerKeys[index] : 0) : -1;
  const marks = parseInt(q.marks) || (isMcq ? 4 : 2);
  const negMarks = isMcq ? (q.negativeMarks !== undefined ? parseFloat(q.negativeMarks) : defaultNegMarks) : 0.0;

  const doc = {
    fields: {
      text: { stringValue: q.body || q.text || "" },
      type: { stringValue: isMcq ? "mcq" : "subjective" },
      options: {
        arrayValue: {
          values: (q.options || []).map(opt => ({ stringValue: String(opt) }))
        }
      },
      correctAnswer: { integerValue: String(correctIdx) },
      modelAnswer: { stringValue: q.modelAnswer || "" },
      marks: { integerValue: String(marks) },
      negativeMarks: { doubleValue: negMarks },
      order: { integerValue: String(index) }
    }
  };

  if (q.imageUrl) {
    doc.fields.imageUrl = { stringValue: q.imageUrl };
  }

  return doc;
}

// Export Bundle Formatter (for Admin Panel bulk import)
function formatTestJsonBundle(config, questions, answerKeys, defaultNegMarks = 1.0) {
  const totalMarks = questions.reduce((sum, q) => sum + (parseInt(q.marks) || 1), 0);
  return {
    test: {
      title: config.title || "Untitled Test",
      subject: config.subject || "General",
      className: config.className || "Class 10",
      duration: parseInt(config.duration) || 30,
      totalMarks: parseInt(config.totalMarks) || totalMarks,
      questionCount: questions.length,
      status: "published",
      dueDate: config.dueDate || (Date.now() + 7 * 86400000),
      batchIds: config.batchId ? [config.batchId] : []
    },
    questions: questions.map((q, idx) => {
      const isMcq = Array.isArray(q.options) && q.options.length >= 2;
      return {
        text: q.body || q.text || "",
        type: isMcq ? "mcq" : "subjective",
        options: q.options || [],
        correctAnswer: isMcq ? (answerKeys[idx] !== undefined ? answerKeys[idx] : 0) : -1,
        modelAnswer: q.modelAnswer || "",
        marks: parseInt(q.marks) || (isMcq ? 4 : 2),
        negativeMarks: isMcq ? (q.negativeMarks !== undefined ? parseFloat(q.negativeMarks) : defaultNegMarks) : 0.0,
        order: idx,
        imageUrl: q.imageUrl || null
      };
    })
  };
}

// 3. Run Validations
const testConfig = {
  title: "JEE Main Physics - Work, Power & Energy",
  subject: "Physics",
  className: "Class 12 / JEE Main",
  duration: 60,
  totalMarks: 8,
  batchId: "batch_jee_2026"
};
const answerKeys = { 0: 0, 1: -1 }; // Question 0: A (0), Question 1: subjective (-1)

// Test Firestore Doc formatting
const testDoc = formatFirestoreTestDoc(testConfig, sampleQuestions);
console.log("Formatted Firestore Test Doc:", JSON.stringify(testDoc, null, 2));
assert.strictEqual(testDoc.fields.title.stringValue, "JEE Main Physics - Work, Power & Energy");
assert.strictEqual(testDoc.fields.subject.stringValue, "Physics");
assert.strictEqual(testDoc.fields.status.stringValue, "published");
assert.strictEqual(testDoc.fields.questionCount.integerValue, "2");
assert.strictEqual(testDoc.fields.batchIds.arrayValue.values[0].stringValue, "batch_jee_2026");
console.log("✓ Firestore Test document schema matches Android Test model\n");

// Test Question 1 (MCQ) Doc formatting
const q1Doc = formatFirestoreQuestionDoc(sampleQuestions[0], 0, answerKeys);
console.log("Formatted Q1 Doc:", JSON.stringify(q1Doc, null, 2));
assert.strictEqual(q1Doc.fields.type.stringValue, "mcq");
assert.strictEqual(q1Doc.fields.options.arrayValue.values.length, 4);
assert.strictEqual(q1Doc.fields.correctAnswer.integerValue, "0");
assert.strictEqual(q1Doc.fields.marks.integerValue, "4");
assert.strictEqual(q1Doc.fields.negativeMarks.doubleValue, 1.0);
console.log("✓ MCQ Question document schema verified with 4 options and answer key A (0)\n");

// Test Question 2 (Subjective with Image) Doc formatting
const q2Doc = formatFirestoreQuestionDoc(sampleQuestions[1], 1, answerKeys);
console.log("Formatted Q2 Doc:", JSON.stringify(q2Doc, null, 2));
assert.strictEqual(q2Doc.fields.type.stringValue, "subjective");
assert.strictEqual(q2Doc.fields.options.arrayValue.values.length, 0);
assert.strictEqual(q2Doc.fields.correctAnswer.integerValue, "-1");
assert.strictEqual(q2Doc.fields.imageUrl.stringValue, "https://assets.embibe.com/content/physics/projectile_path.png");
console.log("✓ Subjective Question with diagram imageUrl verified\n");

// Test JSON Bundle
const bundle = formatTestJsonBundle(testConfig, sampleQuestions, answerKeys);
assert.strictEqual(bundle.test.title, testConfig.title);
assert.strictEqual(bundle.questions.length, 2);
assert.strictEqual(bundle.questions[0].correctAnswer, 0);
assert.strictEqual(bundle.questions[1].imageUrl, "https://assets.embibe.com/content/physics/projectile_path.png");
console.log("✓ Complete JSON bundle valid and compatible with Admin Panel batch import\n");

console.log("================================================================");
console.log("ALL DIRECT PUBLISH PIPELINE TESTS PASSED!");
console.log("================================================================");
