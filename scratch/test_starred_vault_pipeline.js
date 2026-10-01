// scratch/test_starred_vault_pipeline.js
// Automated verification suite for Feature 16: Bookmarking & Starred Questions Vault

const assert = require('assert');

console.log('--- Testing Starred Questions Vault Pipeline ---');

// 1. Data Model & Defaults
function createStarredQuestion(params = {}) {
    return {
        id: params.id || '',
        userId: params.userId || '',
        testId: params.testId || '',
        testTitle: params.testTitle || '',
        questionId: params.questionId || '',
        subject: params.subject || 'General',
        questionText: params.questionText || '',
        options: params.options || [],
        correctAnswer: params.correctAnswer !== undefined ? params.correctAnswer : 0,
        modelAnswer: params.modelAnswer || '',
        starredAt: params.starredAt || Date.now()
    };
}

// 2. Simulated Local SQLite Database (LocalDatabaseHelper)
class MockStarredDatabase {
    constructor() {
        this.rows = [];
    }

    saveStarredQuestion(question) {
        // Upsert on (userId, questionId)
        const idx = this.rows.findIndex(r => r.userId === question.userId && r.questionId === question.questionId);
        if (idx >= 0) {
            this.rows[idx] = { ...question };
        } else {
            this.rows.push({ ...question });
        }
    }

    deleteStarredQuestion(userId, questionId) {
        this.rows = this.rows.filter(r => !(r.userId === userId && r.questionId === questionId));
    }

    getStarredQuestions(userId) {
        return this.rows
            .filter(r => r.userId === userId)
            .sort((a, b) => b.starredAt - a.starredAt);
    }

    getStarredQuestionIds(userId) {
        return new Set(this.rows.filter(r => r.userId === userId).map(r => r.questionId));
    }

    isQuestionStarred(userId, questionId) {
        return this.rows.some(r => r.userId === userId && r.questionId === questionId);
    }
}

// 3. Subject Filtering & Distinct Chips Logic
function getDistinctSubjects(starredList) {
    const subjects = new Set(['All']);
    starredList.forEach(q => {
        if (q.subject && q.subject.trim()) {
            subjects.add(q.subject.trim());
        }
    });
    return Array.from(subjects);
}

function filterStarredQuestions(starredList, selectedSubject) {
    if (!selectedSubject || selectedSubject === 'All') {
        return starredList;
    }
    return starredList.filter(q => q.subject.toLowerCase() === selectedSubject.toLowerCase());
}

// 4. Practice Drill Synthesis Logic
function synthesizePracticeDrill(starredList, selectedSubject = 'All') {
    const filtered = filterStarredQuestions(starredList, selectedSubject);
    const questions = filtered.map((sq, idx) => ({
        id: sq.questionId,
        text: sq.questionText,
        type: 'mcq',
        options: sq.options,
        correctAnswer: sq.correctAnswer,
        modelAnswer: sq.modelAnswer,
        marks: 1,
        order: idx + 1
    }));

    const durationMinutes = Math.max(3, questions.length * 2);
    const test = {
        id: 'starred_vault_drill',
        title: '⭐ Starred Vault Drill',
        subject: selectedSubject === 'All' ? 'Multi-Subject' : selectedSubject,
        duration: durationMinutes,
        totalMarks: questions.length,
        questionCount: questions.length,
        status: 'published'
    };

    const launchConfig = {
        test: test,
        isRevisionMode: true,
        targetQuestionIds: [],
        customQuestions: questions
    };

    return { test, questions, launchConfig };
}

// ─── RUN VERIFICATION SUITE ──────────────────────────────────────────

// Test 1: Data Model defaults and property serialization
console.log('Test 1: StarredQuestion model integrity...');
const defaultQ = createStarredQuestion();
assert.strictEqual(defaultQ.id, '');
assert.strictEqual(defaultQ.correctAnswer, 0);
assert.strictEqual(defaultQ.subject, 'General');
assert.deepStrictEqual(defaultQ.options, []);
console.log('✓ Model defaults verified');

// Test 2: Local SQLite CRUD Operations
console.log('Test 2: Local SQLite CRUD operations...');
const db = new MockStarredDatabase();
const user1 = 'usr_101';
const user2 = 'usr_102';

const q1 = createStarredQuestion({
    id: `${user1}_q_chem_01`,
    userId: user1,
    testId: 'test_chem_101',
    testTitle: 'Organic Chemistry Mock',
    questionId: 'q_chem_01',
    subject: 'Chemistry',
    questionText: 'What is the hybridization of carbon in benzene?',
    options: ['sp', 'sp2', 'sp3', 'dsp2'],
    correctAnswer: 1,
    modelAnswer: 'Benzene carbon atoms form 3 sigma bonds (planar geometry), so they are sp2 hybridized.',
    starredAt: 1000
});

const q2 = createStarredQuestion({
    id: `${user1}_q_phy_01`,
    userId: user1,
    testId: 'test_phy_101',
    testTitle: 'Optics Quiz',
    questionId: 'q_phy_01',
    subject: 'Physics',
    questionText: 'What is Snell\'s law of refraction?',
    options: ['n1 sin i = n2 sin r', 'n1 cos i = n2 cos r', 'n1/sin i = n2/sin r', 'None'],
    correctAnswer: 0,
    modelAnswer: 'n1 * sin(theta_1) = n2 * sin(theta_2)',
    starredAt: 2000
});

const q3 = createStarredQuestion({
    id: `${user2}_q_math_01`,
    userId: user2,
    testId: 'test_math_101',
    testTitle: 'Calculus Test',
    questionId: 'q_math_01',
    subject: 'Mathematics',
    questionText: 'What is the derivative of sin(x)?',
    options: ['cos(x)', '-cos(x)', 'tan(x)', 'sec(x)'],
    correctAnswer: 0,
    starredAt: 3000
});

db.saveStarredQuestion(q1);
db.saveStarredQuestion(q2);
db.saveStarredQuestion(q3);

assert.strictEqual(db.isQuestionStarred(user1, 'q_chem_01'), true);
assert.strictEqual(db.isQuestionStarred(user1, 'q_phy_01'), true);
assert.strictEqual(db.isQuestionStarred(user1, 'q_math_01'), false); // belonged to user2
assert.strictEqual(db.isQuestionStarred(user2, 'q_math_01'), true);

const user1Questions = db.getStarredQuestions(user1);
assert.strictEqual(user1Questions.length, 2);
// Sorted by starredAt DESC
assert.strictEqual(user1Questions[0].questionId, 'q_phy_01');
assert.strictEqual(user1Questions[1].questionId, 'q_chem_01');

const user1Ids = db.getStarredQuestionIds(user1);
assert.strictEqual(user1Ids.has('q_phy_01'), true);
assert.strictEqual(user1Ids.has('q_chem_01'), true);
assert.strictEqual(user1Ids.size, 2);
console.log('✓ Multi-user isolation, ordering, and set lookup verified');

// Test 3: Upsert & Deletion (Unstar)
console.log('Test 3: Star and Unstar toggle logic...');
// Upsert duplicate (re-star)
const q1Updated = { ...q1, starredAt: 4000 };
db.saveStarredQuestion(q1Updated);
assert.strictEqual(db.getStarredQuestions(user1).length, 2); // No duplicates
assert.strictEqual(db.getStarredQuestions(user1)[0].questionId, 'q_chem_01'); // newly top-ordered

// Unstar
db.deleteStarredQuestion(user1, 'q_chem_01');
assert.strictEqual(db.isQuestionStarred(user1, 'q_chem_01'), false);
assert.strictEqual(db.getStarredQuestions(user1).length, 1);
assert.strictEqual(db.getStarredQuestionIds(user1).has('q_chem_01'), false);
console.log('✓ Idempotent upsert & clean deletion verified');

// Test 4: Subject Filtering Chips
console.log('Test 4: Subject filtering chips generation...');
const testVault = [
    createStarredQuestion({ subject: 'Physics', questionId: 'p1' }),
    createStarredQuestion({ subject: 'Chemistry', questionId: 'c1' }),
    createStarredQuestion({ subject: 'Physics', questionId: 'p2' }),
    createStarredQuestion({ subject: 'Mathematics', questionId: 'm1' }),
    createStarredQuestion({ subject: 'Biology', questionId: 'b1' })
];

const chips = getDistinctSubjects(testVault);
assert.deepStrictEqual(chips, ['All', 'Physics', 'Chemistry', 'Mathematics', 'Biology']);

const physicsOnly = filterStarredQuestions(testVault, 'Physics');
assert.strictEqual(physicsOnly.length, 2);
assert.strictEqual(physicsOnly[0].questionId, 'p1');
assert.strictEqual(physicsOnly[1].questionId, 'p2');

const mathOnly = filterStarredQuestions(testVault, 'Mathematics');
assert.strictEqual(mathOnly.length, 1);
assert.strictEqual(mathOnly[0].questionId, 'm1');

const allFiltered = filterStarredQuestions(testVault, 'All');
assert.strictEqual(allFiltered.length, 5);
console.log('✓ Subject filtering chips & subset extraction verified');

// Test 5: Practice Drill Synthesis & QuizLaunchConfig
console.log('Test 5: Starred Questions Practice Drill synthesis...');
const drill = synthesizePracticeDrill(testVault, 'Physics');
assert.strictEqual(drill.test.id, 'starred_vault_drill');
assert.strictEqual(drill.test.subject, 'Physics');
assert.strictEqual(drill.test.questionCount, 2);
assert.strictEqual(drill.test.duration, 4); // 2 questions * 2 min = 4 min
assert.strictEqual(drill.questions.length, 2);
assert.strictEqual(drill.questions[0].order, 1);
assert.strictEqual(drill.questions[1].order, 2);
assert.strictEqual(drill.launchConfig.isRevisionMode, true);
assert.strictEqual(drill.launchConfig.customQuestions.length, 2);

// Single question drill should have min 3 minutes duration
const singleDrill = synthesizePracticeDrill([testVault[0]], 'Physics');
assert.strictEqual(singleDrill.test.duration, 3); // max(3, 1 * 2) = 3 min

console.log('✓ Practice Drill synthesis & QuizLaunchConfig verified');

console.log('\n======================================================');
console.log('ALL STARRED VAULT PIPELINE TESTS PASSED SUCCESSFULLY!');
console.log('======================================================');
