// Verification script for Feature 4: Weekly Performance Report & WhatsApp Summary Card
const assert = require('assert');

function computeWeeklyReport({ studentName, now, testResults, flashcardProgress }) {
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
    
    // Filter tests submitted in the last 7 days
    const pastWeekResults = testResults.filter(r => r.submittedAt >= weekAgo);
    
    const testsAttempted = pastWeekResults.length;
    const totalScoreSum = pastWeekResults.reduce((acc, r) => acc + r.score, 0);
    const avgScore = testsAttempted > 0 ? totalScoreSum / testsAttempted : 0.0;
    
    const correctCount = pastWeekResults.reduce((acc, r) => acc + r.correctCount, 0);
    const wrongCount = pastWeekResults.reduce((acc, r) => acc + r.wrongCount, 0);
    const totalQuestions = pastWeekResults.reduce((acc, r) => acc + r.totalQuestions, 0);
    
    const totalAttemptedQs = correctCount + wrongCount;
    const accuracy = totalAttemptedQs > 0 ? (correctCount / totalAttemptedQs) * 100.0 : 0.0;
    
    // Subject breakdown
    const subjectMap = {};
    for (const test of pastWeekResults) {
        const subj = test.subject || "General";
        if (!subjectMap[subj]) subjectMap[subj] = [];
        subjectMap[subj].push(test);
    }
    
    const subjectItems = Object.entries(subjectMap).map(([subject, tests]) => {
        const subjCorrect = tests.reduce((acc, t) => acc + t.correctCount, 0);
        const subjWrong = tests.reduce((acc, t) => acc + t.wrongCount, 0);
        const subjAttempted = subjCorrect + subjWrong;
        const subjAccuracy = subjAttempted > 0 ? (subjCorrect / subjAttempted) * 100.0 : 0.0;
        return {
            subject,
            accuracy: subjAccuracy,
            testsCount: tests.length,
            isStrength: subjAccuracy >= 75.0
        };
    }).sort((a, b) => b.accuracy - a.accuracy);
    
    const strengths = subjectItems.filter(s => s.accuracy >= 75.0).map(s => s.subject);
    const weaknesses = subjectItems.filter(s => s.accuracy < 65.0).map(s => s.subject);
    
    const flashcardsReviewed = flashcardProgress.filter(p => p.lastReviewedAt >= weekAgo).length;
    
    const report = {
        studentName: studentName || "Student",
        weekStart: weekAgo,
        weekEnd: now,
        testsAttempted,
        avgScore,
        accuracy,
        strengths,
        weaknesses,
        totalQuestionsSolved: totalQuestions,
        correctCount,
        wrongCount,
        flashcardsReviewed,
        subjectAccuracies: Object.fromEntries(subjectItems.map(s => [s.subject, s.accuracy]))
    };
    
    const whatsAppText = generateWhatsAppSummary(studentName, "20 Sep - 27 Sep", report, subjectItems);
    return { report, subjectItems, whatsAppText };
}

function generateWhatsAppSummary(studentName, period, report, subjects) {
    let text = "📊 *EXPERT CLASSES ROURKELA*\n" +
               "*Weekly Student Performance Report*\n" +
               "━━━━━━━━━━━━━━━━━━━━━━━━\n" +
               `👤 *Student:* ${studentName}\n` +
               `📅 *Period:* ${period}\n\n` +
               `📝 *Tests Attempted:* ${report.testsAttempted}\n` +
               `🎯 *Overall Accuracy:* ${report.accuracy.toFixed(1)}%\n` +
               `🏆 *Average Score:* ${report.avgScore.toFixed(1)} marks\n` +
               `⚡ *Questions Solved:* ${report.totalQuestionsSolved} (${report.correctCount} Correct, ${report.wrongCount} Mistakes)\n` +
               `🔄 *Flashcards Mastered:* ${report.flashcardsReviewed} reviews\n\n`;

    if (subjects.length > 0) {
        text += "📚 *Subject Performance:*\n";
        for (const item of subjects) {
            const status = item.accuracy >= 75.0 ? "⭐ Strong" : (item.accuracy >= 60.0 ? "✓ Good" : "⚠️ Needs Practice");
            text += `• *${item.subject}:* ${item.accuracy.toFixed(1)}% (${status})\n`;
        }
        text += "\n";
    }

    if (report.weaknesses.length > 0) {
        text += "💡 *Faculty Recommendation:*\n" +
                `Focus extra revision on ${report.weaknesses.join(", ")}. Review your Mistake Bank flashcards daily.\n\n`;
    } else if (report.testsAttempted > 0) {
        text += "💡 *Faculty Recommendation:*\n" +
                "Excellent consistency this week! Keep maintaining high accuracy in upcoming mock tests.\n\n";
    }

    text += "_Expert Classes — Learn Today. Lead Tomorrow._";
    return text;
}

// === RUN TEST SUITE ===
console.log("Running Weekly Report Pipeline Tests...");

const now = Date.now();
const oneDay = 24 * 60 * 60 * 1000;

const mockTestResults = [
    // Within last 7 days
    {
        id: "res1",
        subject: "Physics",
        score: 40,
        totalMarks: 50,
        correctCount: 10,
        wrongCount: 2,
        totalQuestions: 12,
        submittedAt: now - 2 * oneDay
    },
    {
        id: "res2",
        subject: "Chemistry",
        score: 30,
        totalMarks: 50,
        correctCount: 8,
        wrongCount: 6,
        totalQuestions: 15,
        submittedAt: now - 3 * oneDay
    },
    {
        id: "res3",
        subject: "Mathematics",
        score: 48,
        totalMarks: 50,
        correctCount: 12,
        wrongCount: 1,
        totalQuestions: 13,
        submittedAt: now - 5 * oneDay
    },
    // Older than 7 days (should be excluded)
    {
        id: "res4",
        subject: "Physics",
        score: 10,
        totalMarks: 50,
        correctCount: 2,
        wrongCount: 10,
        totalQuestions: 12,
        submittedAt: now - 10 * oneDay
    }
];

const mockFlashcardProgress = [
    { cardId: "c1", lastReviewedAt: now - 1 * oneDay },
    { cardId: "c2", lastReviewedAt: now - 4 * oneDay },
    { cardId: "c3", lastReviewedAt: now - 9 * oneDay } // old, excluded
];

const result = computeWeeklyReport({
    studentName: "Aman Sharma",
    now,
    testResults: mockTestResults,
    flashcardProgress: mockFlashcardProgress
});

// Assertions
assert.strictEqual(result.report.testsAttempted, 3, "Should count only tests in the last 7 days");
assert.strictEqual(result.report.flashcardsReviewed, 2, "Should count 2 flashcards reviewed in last 7 days");
assert.strictEqual(result.report.correctCount, 30, "Correct count sum: 10+8+12 = 30");
assert.strictEqual(result.report.wrongCount, 9, "Wrong count sum: 2+6+1 = 9");
assert.strictEqual(result.report.totalQuestionsSolved, 40, "Total questions sum: 12+15+13 = 40");

const expectedAccuracy = (30 / 39) * 100;
assert.strictEqual(result.report.accuracy.toFixed(2), expectedAccuracy.toFixed(2));

// Check subjects
const math = result.subjectItems.find(s => s.subject === "Mathematics");
assert(math.accuracy > 90, "Math accuracy should be ~92.3%");
assert(result.report.strengths.includes("Mathematics"));
assert(result.report.strengths.includes("Physics")); // 10/12 = 83.3%

const chem = result.subjectItems.find(s => s.subject === "Chemistry"); // 8/14 = 57.1%
assert(result.report.weaknesses.includes("Chemistry"));

assert(result.whatsAppText.includes("Aman Sharma"));
assert(result.whatsAppText.includes("Focus extra revision on Chemistry"));
assert(result.whatsAppText.includes("⭐ Strong"));
assert(result.whatsAppText.includes("⚠️ Needs Practice"));

console.log("Weekly Report Summary Output:\n");
console.log(result.whatsAppText);
console.log("\n✅ All Weekly Report Pipeline Tests Passed Successfully!");
