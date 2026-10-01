/**
 * Test Suite: Weekly Parent WhatsApp Progress Report Card Generator Pipeline
 * Verifies:
 * 1. Weekly Letter Grade & Remark Calculation (A+, A, B, C)
 * 2. Study Streak Integration & Retention
 * 3. Parent Phone Number Cleaning & WhatsApp URL Generation
 * 4. Customizer Toggles (Subjects, Recommendations, Streak)
 * 5. Full WhatsApp Markdown Format & Divider Alignment
 */

const assert = require('assert');

console.log('🧪 Starting Weekly Parent WhatsApp Report Card Pipeline Test Suite...\n');

// 1. Grade & Remark Calculation
function calculateWeeklyGrade(accuracy) {
    let letterGrade, gradeRemark;
    if (accuracy >= 85.0) {
        letterGrade = "A+";
        gradeRemark = "Outstanding Mastery";
    } else if (accuracy >= 70.0) {
        letterGrade = "A";
        gradeRemark = "Strong Consistent Performance";
    } else if (accuracy >= 55.0) {
        letterGrade = "B";
        gradeRemark = "Steady Progress — Needs Practice";
    } else {
        letterGrade = "C";
        gradeRemark = "Needs Extra Faculty Support";
    }
    return { letterGrade, gradeRemark };
}

console.log('Test 1: Testing Weekly Letter Grade & Remark Calculation...');
assert.deepStrictEqual(calculateWeeklyGrade(92.5), { letterGrade: "A+", gradeRemark: "Outstanding Mastery" });
assert.deepStrictEqual(calculateWeeklyGrade(85.0), { letterGrade: "A+", gradeRemark: "Outstanding Mastery" });
assert.deepStrictEqual(calculateWeeklyGrade(78.0), { letterGrade: "A", gradeRemark: "Strong Consistent Performance" });
assert.deepStrictEqual(calculateWeeklyGrade(62.5), { letterGrade: "B", gradeRemark: "Steady Progress — Needs Practice" });
assert.deepStrictEqual(calculateWeeklyGrade(45.0), { letterGrade: "C", gradeRemark: "Needs Extra Faculty Support" });
assert.deepStrictEqual(calculateWeeklyGrade(0.0), { letterGrade: "C", gradeRemark: "Needs Extra Faculty Support" });
console.log('✅ Passed Test 1: Grade thresholds and faculty remarks verified.\n');

// 2. Phone Number Cleaning & WhatsApp Link Generation
function generateWhatsAppUrl(phone, message) {
    const cleanDigits = (phone || "").replace(/\D/g, "");
    if (!cleanDigits) return null;
    const targetPhone = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
    return `https://api.whatsapp.com/send?phone=${targetPhone}&text=${encodeURIComponent(message)}`;
}

console.log('Test 2: Testing Phone Number Normalization & WhatsApp Deep-link...');
const sampleMsg = "Official Report Card for Student";
const url10Digit = generateWhatsAppUrl("9876543210", sampleMsg);
assert(url10Digit.includes("phone=919876543210"));
assert(url10Digit.includes(encodeURIComponent(sampleMsg)));

const urlFormatted = generateWhatsAppUrl("+91 94370-12345", sampleMsg);
assert(urlFormatted.includes("phone=919437012345"));

const urlBlank = generateWhatsAppUrl("", sampleMsg);
assert.strictEqual(urlBlank, null);
console.log('✅ Passed Test 2: Phone normalization (10-digit to 91 standard) and URL formatting verified.\n');

// 3. Customizer Toggles & Message Generator
function generateParentReportMessage({
    studentName,
    batchName,
    period,
    report,
    subjects,
    streakDays,
    options
}) {
    let text = "📋 *EXPERT CLASSES ROURKELA*\n" +
               "*Official Weekly Student Progress Report Card*\n" +
               "══════════════════════════════\n" +
               `👤 *Student Name:* ${studentName}\n` +
               `🏫 *Batch:* ${batchName}\n` +
               `📅 *Evaluation Period:* ${period}\n` +
               `⭐ *Weekly Grade:* *${report.letterGrade}* (${report.gradeRemark})\n` +
               "══════════════════════════════\n\n" +
               "📊 *Key Academic Metrics:*\n" +
               `• 📝 *Tests Attempted:* ${report.testsAttempted}\n` +
               `• 🎯 *Overall Accuracy:* ${report.accuracy.toFixed(1)}%\n` +
               `• 🏆 *Average Score:* ${report.avgScore.toFixed(1)} marks\n` +
               `• ⚡ *Questions Solved:* ${report.totalQuestionsSolved} (${report.correctCount} Correct, ${report.wrongCount} Mistakes)\n`;

    if (options.includeStreak) {
        text += `• 🔥 *Active Study Streak:* ${streakDays} Consecutive Days\n`;
    }
    text += `• 🔄 *Flashcards Mastered:* ${report.flashcardsReviewed} reviews\n\n`;

    if (options.includeSubjects && subjects.length > 0) {
        text += "📚 *Subject-wise Performance:*\n";
        for (const item of subjects) {
            const status = item.accuracy >= 75.0 ? "⭐ Strong" : (item.accuracy >= 60.0 ? "✓ Good" : "⚠️ Needs Practice");
            text += `• *${item.subject}:* ${item.accuracy.toFixed(1)}% (${status})\n`;
        }
        text += "\n";
    }

    if (options.includeRecommendations) {
        if (report.weaknesses.length > 0) {
            text += "💡 *Faculty Academic Recommendation:*\n" +
                    `Please ensure ${studentName} revises ${report.weaknesses.join(", ")}. Practicing questions in the Mistake Bank daily will reinforce key concepts.\n\n`;
        } else if (report.testsAttempted > 0) {
            text += "💡 *Faculty Academic Recommendation:*\n" +
                    `Outstanding consistency this week! ${studentName} is performing with great rigor. Continue this momentum into the next assessment cycle.\n\n`;
        }
    }

    text += "══════════════════════════════\n" +
            "📍 *Expert Classes Rourkela*\n" +
            "_Learn Today. Lead Tomorrow._\n" +
            "📞 Helpline / Faculty Desk: +91 94370 00000";

    return text;
}

console.log('Test 3: Testing Customizer Toggles & Dynamic Message Composition...');
const sampleReport = {
    testsAttempted: 4,
    avgScore: 36.5,
    accuracy: 88.0,
    letterGrade: "A+",
    gradeRemark: "Outstanding Mastery",
    totalQuestionsSolved: 50,
    correctCount: 44,
    wrongCount: 6,
    flashcardsReviewed: 18,
    weaknesses: ["Optics", "Thermodynamics"]
};

const sampleSubjects = [
    { subject: "Physics", accuracy: 82.0 },
    { subject: "Chemistry", accuracy: 94.0 },
    { subject: "Mathematics", accuracy: 72.0 }
];

// 3a. All options enabled
const fullMsg = generateParentReportMessage({
    studentName: "Manish Bhatta",
    batchName: "Class 12 - Target JEE",
    period: "24 Sep - 01 Oct",
    report: sampleReport,
    subjects: sampleSubjects,
    streakDays: 5,
    options: { includeSubjects: true, includeRecommendations: true, includeStreak: true }
});

assert(fullMsg.includes("👤 *Student Name:* Manish Bhatta"));
assert(fullMsg.includes("⭐ *Weekly Grade:* *A+* (Outstanding Mastery)"));
assert(fullMsg.includes("🔥 *Active Study Streak:* 5 Consecutive Days"));
assert(fullMsg.includes("📚 *Subject-wise Performance:*"));
assert(fullMsg.includes("• *Chemistry:* 94.0% (⭐ Strong)"));
assert(fullMsg.includes("💡 *Faculty Academic Recommendation:*"));
assert(fullMsg.includes("Optics, Thermodynamics"));

// 3b. Streak disabled
const noStreakMsg = generateParentReportMessage({
    studentName: "Manish Bhatta",
    batchName: "Class 12 - Target JEE",
    period: "24 Sep - 01 Oct",
    report: sampleReport,
    subjects: sampleSubjects,
    streakDays: 5,
    options: { includeSubjects: true, includeRecommendations: true, includeStreak: false }
});
assert(!noStreakMsg.includes("Active Study Streak"));

// 3c. Subjects disabled
const noSubjectsMsg = generateParentReportMessage({
    studentName: "Manish Bhatta",
    batchName: "Class 12 - Target JEE",
    period: "24 Sep - 01 Oct",
    report: sampleReport,
    subjects: sampleSubjects,
    streakDays: 5,
    options: { includeSubjects: false, includeRecommendations: true, includeStreak: true }
});
assert(!noSubjectsMsg.includes("Subject-wise Performance"));
console.log('✅ Passed Test 3: Dynamic customization toggles reflect accurately in WhatsApp card.\n');

// 4. Verification of Header and Footer Formatting
console.log('Test 4: Verifying Professional Dividers & Brand Contact Footer...');
assert(fullMsg.includes("📋 *EXPERT CLASSES ROURKELA*"));
assert(fullMsg.includes("══════════════════════════════"));
assert(fullMsg.includes("_Learn Today. Lead Tomorrow._"));
assert(fullMsg.includes("📞 Helpline / Faculty Desk: +91 94370 00000"));
console.log('✅ Passed Test 4: Official institute headers, dividers, and faculty contact verified.\n');

// 5. Verification with Zero Tests (Empty state)
console.log('Test 5: Testing Empty State Robustness (0 tests taken)...');
const emptyReport = {
    testsAttempted: 0,
    avgScore: 0.0,
    accuracy: 0.0,
    letterGrade: "C",
    gradeRemark: "Needs Extra Faculty Support",
    totalQuestionsSolved: 0,
    correctCount: 0,
    wrongCount: 0,
    flashcardsReviewed: 0,
    weaknesses: []
};

const emptyMsg = generateParentReportMessage({
    studentName: "New Student",
    batchName: "Class 11 - Foundation",
    period: "24 Sep - 01 Oct",
    report: emptyReport,
    subjects: [],
    streakDays: 0,
    options: { includeSubjects: true, includeRecommendations: true, includeStreak: true }
});

assert(emptyMsg.includes("Tests Attempted:* 0"));
assert(emptyMsg.includes("Grade:* *C*"));
assert(!emptyMsg.includes("Subject-wise Performance")); // Empty subject list safely omitted
console.log('✅ Passed Test 5: Empty state handled gracefully without NaN or errors.\n');

console.log('🎉 ALL WEEKLY PARENT WHATSAPP REPORT CARD TESTS PASSED! (5/5)');
