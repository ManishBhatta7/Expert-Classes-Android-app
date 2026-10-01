// scratch/test_revision_mode_pipeline.js
// Verification suite for Test Re-attempt & Revision Mode logic

const assert = require('assert');

// 1. Weak Question Filtering Logic
function filterRevisionQuestions(allQuestions, targetQuestionIds) {
    if (!targetQuestionIds || targetQuestionIds.length === 0) {
        return allQuestions;
    }
    const targetSet = new Set(targetQuestionIds);
    const filtered = allQuestions.filter(q => targetSet.has(q.id) || targetSet.has(`q_${q.order}`));
    return filtered.length > 0 ? filtered : allQuestions;
}

// 2. Proportional Duration Calculation
function calculateRevisionDuration(originalDurationMinutes, revisionQuestionCount, totalQuestionCount) {
    if (totalQuestionCount <= 0 || revisionQuestionCount >= totalQuestionCount) {
        return originalDurationMinutes;
    }
    const scaled = Math.floor((originalDurationMinutes * revisionQuestionCount) / totalQuestionCount);
    return Math.max(3, scaled); // minimum 3 minutes for focused drill
}

// 3. Leaderboard Filtering (Isolating benchmark vs revision attempts)
function processLeaderboardResults(testId, testTitle, currentUid, results) {
    // Only benchmark attempts (isRevision != true) are counted
    const benchmarkResults = results.filter(r => !r.isRevision);
    if (benchmarkResults.length === 0) {
        return {
            testId,
            testTitle,
            entries: [],
            totalParticipants: 0,
            batchTopScore: 0,
            batchAverageScore: 0,
            userRank: 0,
            userPercentile: 0
        };
    }

    // Keep highest score attempt per student
    const bestByUser = {};
    for (const r of benchmarkResults) {
        if (!bestByUser[r.userId] || r.score > bestByUser[r.userId].score) {
            bestByUser[r.userId] = r;
        }
    }
    const bestAttempts = Object.values(bestByUser);
    const validAttempts = bestAttempts.filter(r => !r.cheated);

    validAttempts.sort((a, b) => b.score - a.score || (a.submittedAt || 0) - (b.submittedAt || 0));

    const totalStudents = bestAttempts.length;
    const entries = validAttempts.map((r, index) => {
        const rank = index + 1;
        const countLessOrEqual = validAttempts.filter(it => it.score <= r.score).length;
        const percentile = totalStudents > 0 ? Math.round((countLessOrEqual / totalStudents) * 1000) / 10 : 0;
        return {
            rank,
            userId: r.userId,
            studentName: r.studentName,
            score: r.score,
            totalMarks: r.totalMarks,
            percentile
        };
    });

    const userEntry = entries.find(e => e.userId === currentUid);
    const topScore = entries.length > 0 ? entries[0].score : 0;
    const avgScore = entries.length > 0 ? Math.round(entries.reduce((a, b) => a + b.score, 0) / entries.length) : 0;

    return {
        testId,
        testTitle,
        entries,
        totalParticipants: totalStudents,
        batchTopScore: topScore,
        batchAverageScore: avgScore,
        userRank: userEntry ? userEntry.rank : 0,
        userPercentile: userEntry ? userEntry.percentile : 0
    };
}

// 4. Attempt Count Check
function canAttemptTest(attemptCount, isRevisionMode, maxAttempts = 3) {
    if (isRevisionMode) {
        return true; // Revision practice is never blocked by official attempt quota
    }
    return attemptCount < maxAttempts;
}

// --- RUN TESTS ---
console.log('Testing Test Re-attempt & Revision Mode Pipeline...');

// Test 1: Weak question filtering
const mockAllQuestions = [
    { id: 'q1', order: 0, text: 'Optics problem' },
    { id: 'q2', order: 1, text: 'Thermodynamics' },
    { id: 'q3', order: 2, text: 'Electrostatics' },
    { id: 'q4', order: 3, text: 'Magnetism' }
];

const targetWeakIds = ['q2', 'q4'];
const revisionQuestions = filterRevisionQuestions(mockAllQuestions, targetWeakIds);
assert.strictEqual(revisionQuestions.length, 2);
assert.strictEqual(revisionQuestions[0].id, 'q2');
assert.strictEqual(revisionQuestions[1].id, 'q4');
console.log('✔ Test 1: Weak question targeted filtering verified');

// Test 2: Fallback when target list empty or unmatched
assert.strictEqual(filterRevisionQuestions(mockAllQuestions, []).length, 4);
assert.strictEqual(filterRevisionQuestions(mockAllQuestions, ['non_existent']).length, 4);
console.log('✔ Test 2: Full question fallback on empty/unmatched target list verified');

// Test 3: Proportional timer scaling
// 60 minutes for 30 questions -> 3 weak questions = (60 * 3)/30 = 6 minutes
assert.strictEqual(calculateRevisionDuration(60, 3, 30), 6);
// 45 minutes for 15 questions -> 1 weak question = max(3, 3) = 3 minutes
assert.strictEqual(calculateRevisionDuration(45, 1, 15), 3);
// All questions attempted -> preserves original duration
assert.strictEqual(calculateRevisionDuration(60, 30, 30), 60);
console.log('✔ Test 3: Proportional timer scaling for weak question drill verified');

// Test 4: Leaderboard benchmark isolation
const mockSubmissions = [
    // Official benchmark attempt: Aman (score 30/50)
    {
        testId: 'test_1',
        userId: 'student_aman',
        studentName: 'Aman',
        score: 30,
        totalMarks: 50,
        isRevision: false,
        submittedAt: 1000
    },
    // Official benchmark attempt: Priya (score 45/50)
    {
        testId: 'test_1',
        userId: 'student_priya',
        studentName: 'Priya',
        score: 45,
        totalMarks: 50,
        isRevision: false,
        submittedAt: 2000
    },
    // Aman later does a Revision Drill on 2 weak questions and scores 50/50!
    // This MUST NOT overwrite Aman's official rank #2 or Priya's #1 on the class leaderboard!
    {
        testId: 'test_1',
        userId: 'student_aman',
        studentName: 'Aman',
        score: 50,
        totalMarks: 50,
        isRevision: true,
        submittedAt: 3000
    }
];

const leaderboard = processLeaderboardResults('test_1', 'Physics Mock', 'student_aman', mockSubmissions);
assert.strictEqual(leaderboard.totalParticipants, 2);
assert.strictEqual(leaderboard.batchTopScore, 45); // Priya's official 45, NOT Aman's revision 50
assert.strictEqual(leaderboard.entries[0].userId, 'student_priya'); // Rank 1 is Priya
assert.strictEqual(leaderboard.entries[1].userId, 'student_aman');  // Rank 2 is Aman with official score 30
assert.strictEqual(leaderboard.entries[1].score, 30);
assert.strictEqual(leaderboard.userRank, 2);
console.log('✔ Test 4: Official class leaderboard isolation (revision score excluded) verified');

// Test 5: Attempt quota exemption for revision mode
assert.strictEqual(canAttemptTest(3, false), false); // Standard test blocked at 3 attempts
assert.strictEqual(canAttemptTest(3, true), true);   // Revision mode allowed even at 3 attempts
assert.strictEqual(canAttemptTest(10, true), true);  // Unlimited revision practice permitted
console.log('✔ Test 5: Revision mode attempt quota exemption verified');

console.log('\nAll 5 Test Re-attempt & Revision Mode unit tests passed successfully!');
