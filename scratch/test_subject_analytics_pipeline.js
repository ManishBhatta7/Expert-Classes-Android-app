// scratch/test_subject_analytics_pipeline.js
// Verification suite for Subject Analytics & Radar Engine logic

const assert = require('assert');

const MasteryTier = {
    MASTERED: 'MASTERED',
    PROFICIENT: 'PROFICIENT',
    NEEDS_FOCUS: 'NEEDS_FOCUS'
};

const SubjectAnalyticsCalculator = {
    calculateSubjectStats(results) {
        if (!results || results.length === 0) return [];

        const grouped = {};
        for (const r of results) {
            const s = (r.subject || '').trim() || 'General';
            if (!grouped[s]) grouped[s] = [];
            grouped[s].push(r);
        }

        const stats = Object.entries(grouped).map(([subject, list]) => {
            const totalCorrect = list.reduce((acc, it) => acc + (it.correctCount || 0), 0);
            const totalWrong = list.reduce((acc, it) => acc + (it.wrongCount || 0), 0);
            const totalUnanswered = list.reduce((acc, it) => acc + (it.unansweredCount || 0), 0);
            const totalQuestions = list.reduce((acc, it) => {
                if (it.totalQuestions > 0) return acc + it.totalQuestions;
                const ansCount = it.answers ? Object.keys(it.answers).length : 0;
                return acc + Math.max((it.correctCount || 0) + (it.wrongCount || 0) + (it.unansweredCount || 0), ansCount);
            }, 0);

            let accuracy = 0;
            if (totalQuestions > 0) {
                accuracy = (totalCorrect / totalQuestions) * 100.0;
            } else {
                const scoreSum = list.reduce((acc, it) => acc + (it.score || 0), 0);
                const marksSum = list.reduce((acc, it) => acc + (it.totalMarks || 0), 0);
                accuracy = marksSum > 0 ? (scoreSum / marksSum) * 100.0 : 0.0;
            }

            let totalTime = 0;
            let timeEntryCount = 0;
            for (const r of list) {
                if (r.questionTimeSpent) {
                    for (const sec of Object.values(r.questionTimeSpent)) {
                        if (sec > 0) {
                            totalTime += sec;
                            timeEntryCount++;
                        }
                    }
                }
            }
            const avgTimeSec = timeEntryCount > 0 ? Math.floor(totalTime / timeEntryCount) : 45;

            let tier = MasteryTier.NEEDS_FOCUS;
            if (accuracy >= 80.0) {
                tier = MasteryTier.MASTERED;
            } else if (accuracy >= 65.0) {
                tier = MasteryTier.PROFICIENT;
            }

            return {
                subject,
                accuracy: Math.round(accuracy * 10.0) / 10.0,
                correctCount: totalCorrect,
                wrongCount: totalWrong,
                unansweredCount: totalUnanswered,
                totalQuestions,
                testsAttempted: list.length,
                avgTimeSeconds: avgTimeSec,
                masteryTier: tier
            };
        });

        return stats.sort((a, b) => b.accuracy - a.accuracy);
    },

    calculateTrajectory(results, limit = 5) {
        if (!results || results.length === 0) return [];
        const sorted = [...results].sort((a, b) => (a.submittedAt || 0) - (b.submittedAt || 0));
        const sliced = sorted.slice(-limit);
        return sliced.map(r => {
            const totalMarks = r.totalMarks || 0;
            const score = r.score || 0;
            const percent = totalMarks > 0 ? Math.max(0, Math.min(100, Math.floor((score / totalMarks) * 100))) : 0;
            const d = new Date(r.submittedAt || 0);
            const dateStr = r.submittedAt > 0 ? d.toLocaleDateString('en-US', { day: '2-digit', month: 'short' }) : 'Recent';
            return {
                testTitle: (r.testTitle || '').trim() || 'Test',
                subject: (r.subject || '').trim() || 'All',
                scorePercent: percent,
                dateStr
            };
        });
    },

    calculateRadarData(stats) {
        if (!stats || stats.length === 0) return [];
        const statMap = {};
        for (const s of stats) {
            statMap[s.subject.toLowerCase()] = s;
        }

        if (stats.length >= 3) {
            return stats.slice(0, 6).map(it => ({
                subject: it.subject,
                valuePercent: it.accuracy
            }));
        }

        return ['Physics', 'Chemistry', 'Mathematics'].map(subj => {
            const match = statMap[subj.toLowerCase()];
            return {
                subject: subj,
                valuePercent: match ? match.accuracy : 0
            };
        });
    }
};

// --- RUN TESTS ---
console.log('Testing Subject Analytics & Radar Pipeline...');

// Test 1: Empty input handling
assert.deepStrictEqual(SubjectAnalyticsCalculator.calculateSubjectStats([]), []);
assert.deepStrictEqual(SubjectAnalyticsCalculator.calculateTrajectory([]), []);
assert.deepStrictEqual(SubjectAnalyticsCalculator.calculateRadarData([]), []);
console.log('✔ Test 1: Empty inputs handled correctly');

// Test 2: Multi-subject aggregation & Mastery Tiers
const mockResults = [
    // Physics: 8/10 correct = 80% (Mastered)
    {
        subject: 'Physics',
        score: 32,
        totalMarks: 40,
        correctCount: 8,
        wrongCount: 2,
        unansweredCount: 0,
        totalQuestions: 10,
        questionTimeSpent: { q1: 40, q2: 50 },
        submittedAt: 1000
    },
    // Chemistry: 7/10 correct = 70% (Proficient)
    {
        subject: 'Chemistry',
        score: 28,
        totalMarks: 40,
        correctCount: 7,
        wrongCount: 3,
        unansweredCount: 0,
        totalQuestions: 10,
        questionTimeSpent: { q1: 60, q2: 60 },
        submittedAt: 2000
    },
    // Mathematics: 5/10 correct = 50% (Needs Focus)
    {
        subject: 'Mathematics',
        score: 20,
        totalMarks: 40,
        correctCount: 5,
        wrongCount: 3,
        unansweredCount: 2,
        totalQuestions: 10,
        questionTimeSpent: { q1: 90, q2: 110 },
        submittedAt: 3000
    },
    // Second Physics test: 9/10 correct -> Combined Physics = (8+9)/(10+10) = 17/20 = 85.0%
    {
        subject: 'Physics',
        score: 36,
        totalMarks: 40,
        correctCount: 9,
        wrongCount: 1,
        unansweredCount: 0,
        totalQuestions: 10,
        questionTimeSpent: { q1: 45, q2: 35 },
        submittedAt: 4000
    }
];

const stats = SubjectAnalyticsCalculator.calculateSubjectStats(mockResults);
assert.strictEqual(stats.length, 3);
// Sorted by accuracy descending: Physics (85%), Chemistry (70%), Math (50%)
assert.strictEqual(stats[0].subject, 'Physics');
assert.strictEqual(stats[0].accuracy, 85.0);
assert.strictEqual(stats[0].masteryTier, MasteryTier.MASTERED);
assert.strictEqual(stats[0].testsAttempted, 2);
assert.strictEqual(stats[0].correctCount, 17);
assert.strictEqual(stats[0].wrongCount, 3);
assert.strictEqual(stats[0].avgTimeSeconds, 42); // (40+50+45+35)/4 = 42.5 -> 42

assert.strictEqual(stats[1].subject, 'Chemistry');
assert.strictEqual(stats[1].accuracy, 70.0);
assert.strictEqual(stats[1].masteryTier, MasteryTier.PROFICIENT);

assert.strictEqual(stats[2].subject, 'Mathematics');
assert.strictEqual(stats[2].accuracy, 50.0);
assert.strictEqual(stats[2].masteryTier, MasteryTier.NEEDS_FOCUS);
console.log('✔ Test 2: Multi-subject aggregation, time metrics & tier assignment verified');

// Test 3: Trajectory calculation (last 5 tests chronologically)
const mockManyResults = [
    { testTitle: 'T1', subject: 'P', score: 10, totalMarks: 20, submittedAt: 100 },
    { testTitle: 'T2', subject: 'C', score: 15, totalMarks: 20, submittedAt: 200 },
    { testTitle: 'T3', subject: 'M', score: 20, totalMarks: 20, submittedAt: 300 },
    { testTitle: 'T4', subject: 'P', score: 12, totalMarks: 20, submittedAt: 400 },
    { testTitle: 'T5', subject: 'C', score: 18, totalMarks: 20, submittedAt: 500 },
    { testTitle: 'T6', subject: 'M', score: 16, totalMarks: 20, submittedAt: 600 }
];
const traj = SubjectAnalyticsCalculator.calculateTrajectory(mockManyResults, 5);
assert.strictEqual(traj.length, 5);
assert.strictEqual(traj[0].testTitle, 'T2');
assert.strictEqual(traj[4].testTitle, 'T6');
assert.strictEqual(traj[4].scorePercent, 80); // 16/20 = 80%
console.log('✔ Test 3: Trajectory chronological ordering and score percentage verified');

// Test 4: Radar data generation with >= 3 subjects
const radarData3 = SubjectAnalyticsCalculator.calculateRadarData(stats);
assert.strictEqual(radarData3.length, 3);
assert.strictEqual(radarData3[0].subject, 'Physics');
assert.strictEqual(radarData3[0].valuePercent, 85.0);
assert.strictEqual(radarData3[1].subject, 'Chemistry');
assert.strictEqual(radarData3[1].valuePercent, 70.0);
assert.strictEqual(radarData3[2].subject, 'Mathematics');
assert.strictEqual(radarData3[2].valuePercent, 50.0);
console.log('✔ Test 4: Radar data generation with >=3 subjects verified');

// Test 5: Radar data padding when < 3 subjects present
const partialStats = [
    { subject: 'Physics', accuracy: 92.5 }
];
const radarDataPadded = SubjectAnalyticsCalculator.calculateRadarData(partialStats);
assert.strictEqual(radarDataPadded.length, 3);
assert.strictEqual(radarDataPadded[0].subject, 'Physics');
assert.strictEqual(radarDataPadded[0].valuePercent, 92.5);
assert.strictEqual(radarDataPadded[1].subject, 'Chemistry');
assert.strictEqual(radarDataPadded[1].valuePercent, 0);
assert.strictEqual(radarDataPadded[2].subject, 'Mathematics');
assert.strictEqual(radarDataPadded[2].valuePercent, 0);
console.log('✔ Test 5: Radar data canonical fallback padding (<3 subjects) verified');

console.log('\nAll 5 Subject Analytics unit tests passed successfully!');
