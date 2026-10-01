// scratch/test_daily_question_pipeline.js
const assert = require('assert');

// 1. Daily Question Data Model & Factory
function createDailyQuestion({
    id = 'dq_1',
    date = '2026-09-28',
    subject = 'Physics',
    targetExam = 'JEE Main',
    text = 'A projectile is fired at 45° with speed v. At highest point, kinetic energy is:',
    options = ['Zero', 'mv²/4', 'mv²/2', 'mv²'],
    correctAnswer = 1, // Option B (mv²/4 = (1/2)m(v cos 45°)² = mv²/4)
    explanation = 'At the highest point, vertical velocity is 0. Horizontal velocity is v_x = v cos(45°) = v/√2. Therefore, KE = (1/2)m(v/√2)² = mv²/4.',
    createdAt = Date.now()
} = {}) {
    assert.strictEqual(options.length, 4, 'Must have exactly 4 options');
    assert.ok(correctAnswer >= 0 && correctAnswer < 4, 'Correct answer index must be 0..3');
    return {
        id,
        date,
        subject,
        targetExam,
        text,
        options,
        correctAnswer,
        explanation,
        createdAt
    };
}

// 2. Daily Question Evaluator
function evaluateAttempt(question, selectedOption) {
    assert.ok(selectedOption >= 0 && selectedOption < 4, 'Selected option must be 0..3');
    const isCorrect = selectedOption === question.correctAnswer;
    return {
        questionId: question.id,
        date: question.date,
        selectedOption,
        isCorrect,
        attemptedAt: Date.now()
    };
}

// 3. Question Selector (mimics FirestoreRepository client-side query)
function selectActiveDailyQuestion(questionList, todayDateStr) {
    if (!questionList || questionList.length === 0) return null;
    const matchToday = questionList.find(q => q.date === todayDateStr);
    if (matchToday) return matchToday;
    return [...questionList].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
}

// 4. Streak Updater Integration
function updateStreakWithDailyAttempt(currentStreakObj, hasAttemptedDaily) {
    const todayQuestions = currentStreakObj.todayQuestionsSolved + (hasAttemptedDaily ? 1 : 0);
    const isGoalCompleted = todayQuestions >= currentStreakObj.dailyTarget;
    return {
        ...currentStreakObj,
        todayQuestionsSolved: todayQuestions,
        isGoalCompleted: isGoalCompleted,
        currentStreak: (currentStreakObj.currentStreak === 0 && hasAttemptedDaily) ? 1 : currentStreakObj.currentStreak
    };
}

// ================= TEST SUITE =================
console.log('--- Running Daily Practice Question Pipeline Tests ---');

// Test 1: Daily Question Creation & Validation
const q1 = createDailyQuestion();
assert.strictEqual(q1.options.length, 4);
assert.strictEqual(q1.correctAnswer, 1);
assert.strictEqual(q1.targetExam, 'JEE Main');
console.log('✅ Test 1 Passed: DailyQuestion model schema and validation verified');

// Test 2: Correct answer evaluation
const correctAttempt = evaluateAttempt(q1, 1);
assert.strictEqual(correctAttempt.isCorrect, true);
assert.strictEqual(correctAttempt.selectedOption, 1);
console.log('✅ Test 2 Passed: Correct option evaluation verified');

// Test 3: Incorrect answer evaluation
const wrongAttempt = evaluateAttempt(q1, 0); // Student picked 'Zero'
assert.strictEqual(wrongAttempt.isCorrect, false);
assert.strictEqual(wrongAttempt.selectedOption, 0);
console.log('✅ Test 3 Passed: Incorrect option evaluation and error state verified');

// Test 4: Active Question Selection (Today match vs Latest fallback)
const questionsPool = [
    createDailyQuestion({ id: 'old_1', date: '2026-09-26', createdAt: 1000 }),
    createDailyQuestion({ id: 'yesterday', date: '2026-09-27', createdAt: 2000 }),
    createDailyQuestion({ id: 'today', date: '2026-09-28', createdAt: 3000 })
];

const selectedForToday = selectActiveDailyQuestion(questionsPool, '2026-09-28');
assert.strictEqual(selectedForToday.id, 'today', 'Must select question matching today date');

const selectedFallback = selectActiveDailyQuestion(questionsPool, '2026-09-29'); // Tomorrow when no new q yet
assert.strictEqual(selectedFallback.id, 'today', 'Must fallback to latest created question');
console.log('✅ Test 4 Passed: Date priority and fallback selection verified');

// Test 5: Streak count contribution
const initialStreak = {
    currentStreak: 2,
    longestStreak: 5,
    todayQuestionsSolved: 14,
    dailyTarget: 15,
    isGoalCompleted: false
};

const updatedStreak = updateStreakWithDailyAttempt(initialStreak, true);
assert.strictEqual(updatedStreak.todayQuestionsSolved, 15, 'Daily question must add +1 to today questions solved');
assert.strictEqual(updatedStreak.isGoalCompleted, true, '15/15 target reached via daily question');
console.log('✅ Test 5 Passed: Daily question contribution to study streak verified');

// Test 6: Explanation clarity
assert.ok(q1.explanation.length > 20, 'Explanation should provide detailed rationale');
assert.ok(q1.explanation.includes('highest point'), 'Explanation context intact');
console.log('✅ Test 6 Passed: Model solution and takeaway verified');

console.log('\n🎉 ALL DAILY PRACTICE QUESTION PIPELINE TESTS PASSED!');
