/**
 * Test Suite: Student Study Streak & Daily Goal Pipeline Verification
 * Verifies:
 * 1. Active today -> streak incremented
 * 2. Inactive today, but active yesterday -> streak kept alive (pending today's study)
 * 3. Inactive for 2+ days -> streak reset to 0
 * 4. Historical longest streak calculation
 * 5. Daily practice goal calculation (tests + flashcards)
 * 6. 7-day weekly tracker (Monday to Sunday) mapping
 */

const assert = require('assert');

console.log('======================================================================');
console.log('TEST SUITE: STUDY STREAKS & DAILY PRACTICE GOAL VERIFICATION');
console.log('======================================================================\n');

function calculateStudyStreak(results, flashcards, simulatedNow = Date.now()) {
    const formatDate = (ts) => {
        const d = new Date(ts);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const todayStr = formatDate(simulatedNow);

    const activityMap = {};

    for (const r of results) {
        if (r.submittedAt > 0) {
            const d = formatDate(r.submittedAt);
            const qCount = r.totalQuestions > 0 ? r.totalQuestions : Object.keys(r.answers || {}).length;
            activityMap[d] = (activityMap[d] || 0) + Math.max(1, qCount);
        }
    }

    for (const f of flashcards) {
        if (f.lastReviewedAt > 0) {
            const d = formatDate(f.lastReviewedAt);
            activityMap[d] = (activityMap[d] || 0) + 1;
        }
    }

    const activeDates = new Set(Object.keys(activityMap));

    // Calculate current streak
    let currentStreak = 0;
    const curDate = new Date(simulatedNow);
    curDate.setHours(0, 0, 0, 0);

    const todayCheckStr = formatDate(curDate.getTime());

    if (activeDates.has(todayCheckStr)) {
        currentStreak = 1;
        curDate.setDate(curDate.getDate() - 1);
        let prevStr = formatDate(curDate.getTime());
        while (activeDates.has(prevStr)) {
            currentStreak++;
            curDate.setDate(curDate.getDate() - 1);
            prevStr = formatDate(curDate.getTime());
        }
    } else {
        // Check yesterday
        curDate.setDate(curDate.getDate() - 1);
        let prevStr = formatDate(curDate.getTime());
        if (activeDates.has(prevStr)) {
            currentStreak = 1;
            curDate.setDate(curDate.getDate() - 1);
            prevStr = formatDate(curDate.getTime());
            while (activeDates.has(prevStr)) {
                currentStreak++;
                curDate.setDate(curDate.getDate() - 1);
                prevStr = formatDate(curDate.getTime());
            }
        } else {
            currentStreak = 0;
        }
    }

    // Longest streak
    const sortedDates = Array.from(activeDates).sort();
    let maxStreak = 0;
    let tempStreak = 0;
    let prevMs = null;

    for (const dStr of sortedDates) {
        const ms = new Date(dStr + 'T00:00:00').getTime();
        if (prevMs === null) {
            tempStreak = 1;
        } else {
            const diffDays = Math.round((ms - prevMs) / (1000 * 60 * 60 * 24));
            if (diffDays === 1) {
                tempStreak++;
            } else if (diffDays > 1) {
                tempStreak = 1;
            }
        }
        prevMs = ms;
        if (tempStreak > maxStreak) {
            maxStreak = tempStreak;
        }
    }

    const longestStreak = Math.max(maxStreak, currentStreak);
    const todayQuestions = activityMap[todayStr] || 0;
    const dailyTarget = 15;
    const isGoalCompleted = todayQuestions >= dailyTarget;

    // Week days (Mon - Sun)
    const nowD = new Date(simulatedNow);
    const dayOfWeek = (nowD.getDay() + 6) % 7; // Monday = 0
    const mondayD = new Date(simulatedNow);
    mondayD.setDate(mondayD.getDate() - dayOfWeek);
    mondayD.setHours(0, 0, 0, 0);

    const dayLabels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    const weekDays = [];

    for (let i = 0; i < 7; i++) {
        const d = new Date(mondayD);
        d.setDate(d.getDate() + i);
        const dStr = formatDate(d.getTime());
        weekDays.push({
            dayLabel: dayLabels[i],
            dateStr: dStr,
            isCompleted: activeDates.has(dStr),
            isToday: dStr === todayStr
        });
    }

    return {
        currentStreak,
        longestStreak,
        todayQuestionsSolved: todayQuestions,
        dailyTarget,
        isGoalCompleted,
        weekDays
    };
}

// Fixed timestamp: Wednesday 2026-09-30 14:00:00
const now = new Date('2026-09-30T14:00:00Z').getTime();
const oneDayMs = 24 * 60 * 60 * 1000;

console.log('1. Testing Active Today (Streak Incremented)...');
// Active on Monday (28th), Tuesday (29th), and Wednesday (30th)
const resultsCase1 = [
    { submittedAt: now - 2 * oneDayMs, totalQuestions: 10, answers: {} }, // 28th
    { submittedAt: now - 1 * oneDayMs, totalQuestions: 8, answers: {} },  // 29th
    { submittedAt: now, totalQuestions: 12, answers: {} }                 // 30th (Today)
];
const flashcardsCase1 = [
    { lastReviewedAt: now, cardId: 'c1' },
    { lastReviewedAt: now, cardId: 'c2' },
    { lastReviewedAt: now, cardId: 'c3' }
];

const streak1 = calculateStudyStreak(resultsCase1, flashcardsCase1, now);
assert.strictEqual(streak1.currentStreak, 3, 'Streak should be 3 days');
assert.strictEqual(streak1.todayQuestionsSolved, 15, '12 test questions + 3 flashcard reviews = 15');
assert.strictEqual(streak1.isGoalCompleted, true, 'Daily goal of 15 questions should be achieved');
console.log('   ✓ Streak is 3 days and daily target is 100% achieved (15/15 questions).\n');

console.log('2. Testing Inactive Today But Active Yesterday (Streak Alive)...');
// Active on Monday and Tuesday, but not yet studied today
const resultsCase2 = [
    { submittedAt: now - 2 * oneDayMs, totalQuestions: 5, answers: {} },
    { submittedAt: now - 1 * oneDayMs, totalQuestions: 10, answers: {} }
];
const streak2 = calculateStudyStreak(resultsCase2, [], now);
assert.strictEqual(streak2.currentStreak, 2, 'Streak should remain 2 days (pending today)');
assert.strictEqual(streak2.todayQuestionsSolved, 0, 'No questions yet today');
assert.strictEqual(streak2.isGoalCompleted, false, 'Daily goal not yet completed');
console.log('   ✓ Streak kept alive at 2 days with 0/15 questions solved today.\n');

console.log('3. Testing Streak Reset (Inactive for 2+ Days)...');
// Last active was Sunday (3 days ago)
const resultsCase3 = [
    { submittedAt: now - 3 * oneDayMs, totalQuestions: 15, answers: {} }
];
const streak3 = calculateStudyStreak(resultsCase3, [], now);
assert.strictEqual(streak3.currentStreak, 0, 'Streak should reset to 0 days');
console.log('   ✓ Streak correctly reset to 0 after missing study days.\n');

console.log('4. Testing Historical Longest Streak...');
// 4-day streak in the past: 20th, 21st, 22nd, 23rd
const resultsCase4 = [
    { submittedAt: now - 10 * oneDayMs, totalQuestions: 5, answers: {} },
    { submittedAt: now - 9 * oneDayMs, totalQuestions: 5, answers: {} },
    { submittedAt: now - 8 * oneDayMs, totalQuestions: 5, answers: {} },
    { submittedAt: now - 7 * oneDayMs, totalQuestions: 5, answers: {} },
    // Current streak is 1 day (today)
    { submittedAt: now, totalQuestions: 6, answers: {} }
];
const streak4 = calculateStudyStreak(resultsCase4, [], now);
assert.strictEqual(streak4.currentStreak, 1);
assert.strictEqual(streak4.longestStreak, 4, 'Longest historical streak should be 4');
console.log('   ✓ Longest streak accurately identified as 4 days.\n');

console.log('5. Testing 7-Day Week Tracker...');
// In Case 1: Monday, Tuesday, Wednesday active
const weekDays = streak1.weekDays;
assert.strictEqual(weekDays.length, 7, 'Must have 7 days Mon-Sun');
assert.strictEqual(weekDays[0].dayLabel, 'M');
assert.strictEqual(weekDays[0].isCompleted, true);
assert.strictEqual(weekDays[1].dayLabel, 'T');
assert.strictEqual(weekDays[1].isCompleted, true);
assert.strictEqual(weekDays[2].dayLabel, 'W');
assert.strictEqual(weekDays[2].isCompleted, true);
assert.strictEqual(weekDays[2].isToday, true); // Wednesday is today
assert.strictEqual(weekDays[3].dayLabel, 'T');
assert.strictEqual(weekDays[3].isCompleted, false);
console.log('   ✓ 7-day Monday-to-Sunday calendar correctly reflects activity and today status.\n');

console.log('======================================================================');
console.log('ALL STUDY STREAKS & DAILY GOAL PIPELINE TESTS PASSED WITH 100% SUCCESS!');
console.log('======================================================================');
