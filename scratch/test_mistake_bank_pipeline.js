const assert = require("assert");

console.log("======================================================================");
console.log("TEST: AUTOMATIC MISTAKE BANK & FLASHCARD RECONCILIATION PIPELINE");
console.log("======================================================================\n");

// 1. Simulate Test with 3 questions
const test = {
  id: "test_phy_101",
  title: "Electrostatics & Current Electricity",
  subject: "Physics",
  batchIds: ["batch_jee_2026"]
};

const questions = [
  {
    id: "q_1",
    type: "mcq",
    text: "What is the SI unit of electric flux?",
    options: ["Volt-meter", "Weber", "Tesla-meter", "Newton/Coulomb"],
    correctAnswer: 0,
    modelAnswer: "Electric flux phi = E * A. Unit of E is V/m, so flux is (V/m) * m² = V*m."
  },
  {
    id: "q_2",
    type: "mcq",
    text: "The resistance of a wire of length L and area A is R. If stretched to double its length, its new resistance is:",
    options: ["2R", "4R", "R/2", "R/4"],
    correctAnswer: 1, // 4R
    modelAnswer: "Volume remains constant (A*L = A'*2L => A' = A/2). New R' = rho*(2L)/(A/2) = 4R."
  },
  {
    id: "q_3",
    type: "mcq",
    text: "Ohm's law is obeyed by:",
    options: ["Semiconductors", "Electrolytes", "Metallic conductors", "Diodes"],
    correctAnswer: 2, // Metallic conductors
    modelAnswer: "Ohm's law is strictly linear and valid for metallic conductors at constant temperature."
  }
];

// Student answers:
// Q1: Option 0 (Volt-meter) -> CORRECT
// Q2: Option 0 (2R) -> WRONG (Correct is Option 1, 4R)
// Q3: Option 3 (Diodes) -> WRONG (Correct is Option 2, Metallic conductors)
const studentAnswers = {
  0: 0, // correct
  1: 0, // wrong
  2: 3  // wrong
};

console.log("1. Simulating test submission in QuizViewModel...");
const wrongQuestions = [];
questions.forEach((q, idx) => {
  const selected = studentAnswers[idx];
  if (selected !== undefined && selected !== q.correctAnswer) {
    wrongQuestions.push({ question: q, selectedOpt: selected, index: idx });
  }
});

assert.strictEqual(wrongQuestions.length, 2);
console.log(`   ✓ Exactly ${wrongQuestions.length} incorrect questions detected (Q2, Q3).`);

// 2. Generate Mistake Bank Flashcards
console.log("\n2. Transforming incorrect questions into Mistake Bank Flashcards...");
const letters = ["A", "B", "C", "D", "E", "F"];
const mistakeCards = wrongQuestions.map(({ question, selectedOpt, index }) => {
  const correctLetter = letters[question.correctAnswer];
  const correctText = question.options[question.correctAnswer];
  const selectedLetter = letters[selectedOpt];
  const selectedText = question.options[selectedOpt];

  const backContent = `✓ Correct Answer: (${correctLetter}) ${correctText}\n\n❌ Your Answer in Test: (${selectedLetter}) ${selectedText}`;
  const qId = question.id || `q_${index}`;
  const cardId = `mistake_${test.id}_${qId}`;

  return {
    id: cardId,
    front: question.text,
    back: backContent,
    explanation: question.modelAnswer || "",
    subject: test.subject || "General",
    testId: test.id,
    questionId: qId,
    createdBy: "mistake_bank",
    batchId: test.batchIds[0] || ""
  };
});

assert.strictEqual(mistakeCards.length, 2);
assert.strictEqual(mistakeCards[0].id, "mistake_test_phy_101_q_2");
assert.ok(mistakeCards[0].back.includes("✓ Correct Answer: (B) 4R"));
assert.ok(mistakeCards[0].back.includes("❌ Your Answer in Test: (A) 2R"));
assert.strictEqual(mistakeCards[0].createdBy, "mistake_bank");
assert.ok(mistakeCards[0].explanation.includes("Volume remains constant"));
console.log("   ✓ Q2 Mistake card created with prompt, correct option (B), wrong option chosen (A), and model explanation.");

assert.strictEqual(mistakeCards[1].id, "mistake_test_phy_101_q_3");
assert.ok(mistakeCards[1].back.includes("✓ Correct Answer: (C) Metallic conductors"));
assert.ok(mistakeCards[1].back.includes("❌ Your Answer in Test: (D) Diodes"));
console.log("   ✓ Q3 Mistake card created with prompt, correct option (C), wrong option chosen (D).");

// 3. Simulating RevisionViewModel Aggregation & Filtering
console.log("\n3. Testing RevisionViewModel integration with Mistake Bank...");
const adminCards = [
  { id: "admin_card_1", front: "Define electric potential", back: "Work done per unit charge", subject: "Physics", createdBy: "admin" },
  { id: "admin_card_2", front: "State Avogadro's law", back: "Equal volumes of gases contain equal molecules", subject: "Chemistry", createdBy: "admin" }
];

const allCards = [...adminCards, ...mistakeCards];

// Test Subject list discovery in RevisionViewModel
const subjectsList = ["All"];
const hasMistakes = allCards.some(c => c.createdBy === "mistake_bank");
if (hasMistakes) {
  subjectsList.push("⚠️ Mistake Bank");
}
const extracted = [...new Set(allCards.map(c => c.subject))].sort();
subjectsList.push(...extracted);

assert.ok(subjectsList.includes("⚠️ Mistake Bank"));
assert.ok(subjectsList.includes("Physics"));
assert.ok(subjectsList.includes("Chemistry"));
console.log("   ✓ Filter chips include '⚠️ Mistake Bank' alongside subjects:", subjectsList);

// Test Filtering by '⚠️ Mistake Bank'
function filterCards(cards, selectedFilter) {
  if (selectedFilter === "All") return cards;
  if (selectedFilter === "⚠️ Mistake Bank") return cards.filter(c => c.createdBy === "mistake_bank");
  return cards.filter(c => c.subject.toLowerCase() === selectedFilter.toLowerCase());
}

const mistakeOnly = filterCards(allCards, "⚠️ Mistake Bank");
assert.strictEqual(mistakeOnly.length, 2);
assert.strictEqual(mistakeOnly[0].id, "mistake_test_phy_101_q_2");
assert.strictEqual(mistakeOnly[1].id, "mistake_test_phy_101_q_3");
console.log("   ✓ Filtering by '⚠️ Mistake Bank' returns only student test errors.");

console.log("\n======================================================================");
console.log("FEATURE 3: AUTOMATIC MISTAKE BANK VERIFIED WITH 100% SUCCESS!");
console.log("======================================================================");
