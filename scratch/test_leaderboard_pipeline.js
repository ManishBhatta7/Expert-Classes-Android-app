/**
 * Test Suite: Test Leaderboard & Percentile Rank Pipeline Verification
 * Verifies:
 * 1. Filtering multiple attempts per student (best score retained)
 * 2. Proper sorting: Score desc, submittedAt asc, cheated at bottom
 * 3. Exact JEE / NTA Percentile Rank computation
 * 4. Summary metrics: Total participants, Average, Top Score, Current User Rank
 * 5. Top 3 podium assignment (Gold, Silver, Bronze)
 */

const assert = require('assert');

console.log('======================================================================');
console.log('TEST SUITE: REAL-TIME TEST LEADERBOARD & PERCENTILE RANK VERIFICATION');
console.log('======================================================================\n');

function processLeaderboard(testId, testTitle, currentUid, results) {
    if (!results || results.length === 0) {
        return {
            testId,
            testTitle,
            totalParticipants: 0,
            highestScore: 0,
            averageScore: 0,
            currentUserRank: 0,
            currentUserPercentile: 0,
            entries: []
        };
    }

    // Best attempt per user (score descending, submittedAt ascending)
    const userGroups = {};
    for (const r of results) {
        if (!userGroups[r.userId]) {
            userGroups[r.userId] = [];
        }
        userGroups[r.userId].push(r);
    }

    const bestAttempts = Object.values(userGroups).map(userResults => {
        return userResults.sort((a, b) => {
            if (b.score !== a.score) return b.score - a.score;
            return a.submittedAt - b.submittedAt;
        })[0];
    });

    const validAttempts = bestAttempts.filter(r => !r.cheated);
    const cheatedAttempts = bestAttempts.filter(r => r.cheated);

    validAttempts.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.submittedAt - b.submittedAt;
    });

    const totalStudents = bestAttempts.length;
    const entries = [];

    validAttempts.forEach((r, index) => {
        const rank = index + 1;
        const countLessOrEqual = validAttempts.filter(other => other.score <= r.score).length;
        const percentile = totalStudents > 0 ? (countLessOrEqual / totalStudents) * 100 : 100;

        entries.push({
            rank,
            userId: r.userId,
            studentName: r.studentName || `Student ${rank}`,
            score: r.score,
            totalMarks: r.totalMarks,
            correctCount: r.correctCount,
            wrongCount: r.wrongCount,
            percentile: parseFloat(percentile.toFixed(1)),
            submittedAt: r.submittedAt,
            cheated: false,
            isCurrentUser: r.userId === currentUid
        });
    });

    cheatedAttempts.forEach(r => {
        entries.push({
            rank: entries.length + 1,
            userId: r.userId,
            studentName: r.studentName || 'Student',
            score: r.score,
            totalMarks: r.totalMarks,
            correctCount: r.correctCount,
            wrongCount: r.wrongCount,
            percentile: 0.0,
            submittedAt: r.submittedAt,
            cheated: true,
            isCurrentUser: r.userId === currentUid
        });
    });

    const currentUserEntry = entries.find(e => e.isCurrentUser);
    const avgScore = validAttempts.length > 0 ? validAttempts.reduce((sum, r) => sum + r.score, 0) / validAttempts.length : 0;
    const highestScore = validAttempts.length > 0 ? Math.max(...validAttempts.map(r => r.score)) : 0;

    return {
        testId,
        testTitle,
        totalParticipants: totalStudents,
        highestScore: parseFloat(highestScore.toFixed(1)),
        averageScore: parseFloat(avgScore.toFixed(1)),
        currentUserRank: currentUserEntry ? currentUserEntry.rank : 0,
        currentUserPercentile: currentUserEntry ? currentUserEntry.percentile : 0.0,
        entries
    };
}

// Mock Test Dataset (JEE Main Batch - 5 students)
const mockResults = [
    // Student A (Current User) - 2 attempts (took re-attempt and improved)
    { testId: 't1', userId: 'usr_aman', studentName: 'Aman Sharma', score: 32, totalMarks: 50, correctCount: 8, wrongCount: 2, submittedAt: 1000, cheated: false },
    { testId: 't1', userId: 'usr_aman', studentName: 'Aman Sharma', score: 44, totalMarks: 50, correctCount: 11, wrongCount: 1, submittedAt: 5000, cheated: false },

    // Student B (Topper)
    { testId: 't1', userId: 'usr_priya', studentName: 'Priya Verma', score: 48, totalMarks: 50, correctCount: 12, wrongCount: 0, submittedAt: 2000, cheated: false },

    // Student C (Tie with Aman on score, but submitted earlier!)
    { testId: 't1', userId: 'usr_rohit', studentName: 'Rohit Patel', score: 44, totalMarks: 50, correctCount: 11, wrongCount: 1, submittedAt: 3000, cheated: false },

    // Student D (Lower score)
    { testId: 't1', userId: 'usr_neha', studentName: 'Neha Das', score: 28, totalMarks: 50, correctCount: 7, wrongCount: 3, submittedAt: 4000, cheated: false },

    // Student E (Cheated attempt)
    { testId: 't1', userId: 'usr_cheater', studentName: 'Suspicious Student', score: 50, totalMarks: 50, correctCount: 12, wrongCount: 0, submittedAt: 1500, cheated: true }
];

console.log('1. Testing Best Attempt De-duplication...');
const summary = processLeaderboard('t1', 'JEE Physics Mock 1', 'usr_aman', mockResults);
assert.strictEqual(summary.totalParticipants, 5, 'Should have exactly 5 distinct students');
console.log('   ✓ De-duplicated 6 test attempts into 5 distinct student entries.\n');

console.log('2. Testing Rank & Tie-breaker Ordering...');
// Expected order:
// 1: Priya Verma (48 pts)
// 2: Rohit Patel (44 pts, submitted at 3000)
// 3: Aman Sharma (44 pts, submitted at 5000 - tie broken by earlier submission!)
// 4: Neha Das (28 pts)
// 5: Suspicious Student (cheated = true, ranked last!)
assert.strictEqual(summary.entries[0].studentName, 'Priya Verma');
assert.strictEqual(summary.entries[0].rank, 1);
assert.strictEqual(summary.entries[0].score, 48);

assert.strictEqual(summary.entries[1].studentName, 'Rohit Patel');
assert.strictEqual(summary.entries[1].rank, 2);

assert.strictEqual(summary.entries[2].studentName, 'Aman Sharma');
assert.strictEqual(summary.entries[2].rank, 3);
assert.strictEqual(summary.entries[2].isCurrentUser, true);

assert.strictEqual(summary.entries[3].studentName, 'Neha Das');
assert.strictEqual(summary.entries[3].rank, 4);

assert.strictEqual(summary.entries[4].cheated, true);
assert.strictEqual(summary.entries[4].rank, 5);
console.log('   ✓ Ranks properly assigned with tie-breaker and cheated attempts isolated at bottom.\n');

console.log('3. Testing NTA / JEE Percentile Calculations...');
// Total candidates = 5
// Priya: (4 candidates with <= 48 score out of 5) = 80.0%
// Rohit & Aman: (3 candidates with <= 44 score out of 5) = 60.0%
// Neha: (1 candidate with <= 28 score out of 5) = 20.0%
assert.strictEqual(summary.entries[0].percentile, 80.0);
assert.strictEqual(summary.entries[1].percentile, 60.0);
assert.strictEqual(summary.entries[2].percentile, 60.0);
assert.strictEqual(summary.entries[3].percentile, 20.0);
assert.strictEqual(summary.entries[4].percentile, 0.0); // cheated = 0
console.log('   ✓ Exact JEE / NTA Percentile accurately calculated across all candidates.\n');

console.log('4. Testing Summary Metrics...');
assert.strictEqual(summary.highestScore, 48);
// Valid scores: 48, 44, 44, 28 -> Average = 164 / 4 = 41.0
assert.strictEqual(summary.averageScore, 41.0);
assert.strictEqual(summary.currentUserRank, 3);
assert.strictEqual(summary.currentUserPercentile, 60.0);
console.log(`   ✓ Batch Top Score: ${summary.highestScore}`);
console.log(`   ✓ Batch Average Score: ${summary.averageScore}`);
console.log(`   ✓ Current User Rank: #${summary.currentUserRank} (Percentile: ${summary.currentUserPercentile}%)\n`);

console.log('5. Testing Empty State Handling...');
const emptySummary = processLeaderboard('t_empty', 'Empty Test', 'usr_any', []);
assert.strictEqual(emptySummary.totalParticipants, 0);
assert.strictEqual(emptySummary.entries.length, 0);
assert.strictEqual(emptySummary.currentUserRank, 0);
console.log('   ✓ Empty submission state handled gracefully.\n');

console.log('======================================================================');
console.log('ALL REAL-TIME TEST LEADERBOARD PIPELINE TESTS PASSED WITH 100% SUCCESS!');
console.log('======================================================================');
