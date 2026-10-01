/**
 * Test Suite: Revision Daily Reminder & Push Scheduling Pipeline
 * Verifies:
 * 1. Alarm Trigger Time Calculation (Today vs Tomorrow)
 * 2. 12-hour AM/PM Time Formatting
 * 3. Dynamic Notification Content & Target Tab Decision Matrix
 * 4. Daily Deduplication & Instant Test Override
 * 5. Preference State Management (Toggle, Persistence, Clamping)
 */

const assert = require('assert');

console.log('🧪 Starting Revision Daily Reminder Pipeline Test Suite...\n');

// --- 1. Next Trigger Calculation ---
function calculateNextTriggerMillis(hour, minute, nowMillis) {
    const now = new Date(nowMillis);
    const target = new Date(nowMillis);
    target.setHours(hour, minute, 0, 0);

    if (target.getTime() <= nowMillis) {
        // Target has already passed today -> schedule for tomorrow
        target.setDate(target.getDate() + 1);
    }
    return target.getTime();
}

console.log('Test 1: Testing Next Trigger Time Calculation Logic...');
// Simulation: Current time is 2:30 PM (14:30) on 2026-10-01
const simNow = new Date(2026, 9, 1, 14, 30, 0, 0).getTime();

// 1a. Reminder at 7:00 PM (19:00) -> Should be today at 19:00
const triggerEvening = calculateNextTriggerMillis(19, 0, simNow);
const targetEveningDate = new Date(triggerEvening);
assert.strictEqual(targetEveningDate.getDate(), 1);
assert.strictEqual(targetEveningDate.getHours(), 19);
assert.strictEqual(targetEveningDate.getMinutes(), 0);
assert(triggerEvening > simNow, "Trigger time must be in the future");

// 1b. Reminder at 9:00 AM (09:00) -> Already passed today -> Should be tomorrow (2026-10-02) at 09:00
const triggerMorning = calculateNextTriggerMillis(9, 0, simNow);
const targetMorningDate = new Date(triggerMorning);
assert.strictEqual(targetMorningDate.getDate(), 2);
assert.strictEqual(targetMorningDate.getHours(), 9);
assert.strictEqual(targetMorningDate.getMinutes(), 0);
assert(triggerMorning > simNow, "Tomorrow trigger must be in future");
console.log('✅ Passed Test 1: Today vs Tomorrow schedule calculations verified.\n');

// --- 2. Time Formatting ---
function formatTime(hour, minute) {
    const period = hour >= 12 ? 'PM' : 'AM';
    let h12 = hour % 12;
    if (h12 === 0) h12 = 12;
    const hStr = h12.toString().padStart(2, '0');
    const mStr = minute.toString().padStart(2, '0');
    return `${hStr}:${mStr} ${period}`;
}

console.log('Test 2: Testing Time Formatting (24-hour to 12-hour AM/PM)...');
assert.strictEqual(formatTime(7, 0), "07:00 AM");
assert.strictEqual(formatTime(14, 30), "02:30 PM");
assert.strictEqual(formatTime(19, 0), "07:00 PM");
assert.strictEqual(formatTime(21, 15), "09:15 PM");
assert.strictEqual(formatTime(0, 5), "12:05 AM");
assert.strictEqual(formatTime(12, 0), "12:00 PM");
assert.strictEqual(formatTime(23, 59), "11:59 PM");
console.log('✅ Passed Test 2: Standard 12-hour AM/PM formatting verified.\n');

// --- 3. Dynamic Notification Decision Matrix ---
console.log('Test 3: Testing Dynamic Notification Content Matrix...');

function generateNotificationContent(dueCardsCount, streakPending, hasAttemptedDaily) {
    const effectiveStreakPending = hasAttemptedDaily ? false : streakPending;

    if (dueCardsCount > 0 && effectiveStreakPending) {
        return {
            title: "🔥 Revision & Daily Streak Due!",
            body: `You have ${dueCardsCount} flashcard(s) due and today's practice goal is waiting. Tap to study!`,
            targetTab: 1 // Revision tab
        };
    } else if (dueCardsCount > 0 && !effectiveStreakPending) {
        return {
            title: "📚 Spaced Repetition Due Today",
            body: `You have ${dueCardsCount} flashcard(s) ready for review. Keep your memory sharp!`,
            targetTab: 1 // Revision tab
        };
    } else if (dueCardsCount === 0 && effectiveStreakPending) {
        return {
            title: "⚡ Keep Your Daily Streak Alive!",
            body: "Don't break your momentum! Complete today's practice question now.",
            targetTab: 0 // Homework / Daily question tab
        };
    } else {
        return {
            title: "🌟 All Caught Up Today!",
            body: "Great job! You've completed your daily practice and revision. Keep it up!",
            targetTab: 1 // Revision tab
        };
    }
}

// 3a. Both due
const notifBoth = generateNotificationContent(4, true, false);
assert.strictEqual(notifBoth.title, "🔥 Revision & Daily Streak Due!");
assert(notifBoth.body.includes("4 flashcard(s)"));
assert.strictEqual(notifBoth.targetTab, 1);

// 3b. Flashcards due, streak already completed
const notifCardsOnly = generateNotificationContent(5, true, true); // hasAttemptedDaily = true overrides streakPending
assert.strictEqual(notifCardsOnly.title, "📚 Spaced Repetition Due Today");
assert(notifCardsOnly.body.includes("5 flashcard(s)"));
assert.strictEqual(notifCardsOnly.targetTab, 1);

// 3c. Zero cards due, streak incomplete
const notifStreakOnly = generateNotificationContent(0, true, false);
assert.strictEqual(notifStreakOnly.title, "⚡ Keep Your Daily Streak Alive!");
assert.strictEqual(notifStreakOnly.targetTab, 0); // Directly routes to homework tab for quick question solve

// 3d. All caught up
const notifAllDone = generateNotificationContent(0, false, true);
assert.strictEqual(notifAllDone.title, "🌟 All Caught Up Today!");
assert.strictEqual(notifAllDone.targetTab, 1);
console.log('✅ Passed Test 3: Dynamic notification decision matrix routes and messages verified.\n');

// --- 4. Daily Deduplication & Test Override ---
console.log('Test 4: Testing Daily Deduplication & Test Trigger Logic...');
class MockReminderEngine {
    constructor() {
        this.lastFiredDate = null;
        this.sentNotifications = [];
    }

    fireDailyReminder(todayDate, isTest = false, dueCount = 2, streakPending = true) {
        if (!isTest && this.lastFiredDate === todayDate) {
            return false; // Skip firing, already fired today
        }

        const notif = generateNotificationContent(dueCount, streakPending, false);
        this.sentNotifications.push({ ...notif, date: todayDate, isTest });
        if (!isTest) {
            this.lastFiredDate = todayDate;
        }
        return true;
    }
}

const engine = new MockReminderEngine();
const today = "2026-10-01";

// First regular fire today
const fired1 = engine.fireDailyReminder(today, false);
assert.strictEqual(fired1, true);
assert.strictEqual(engine.sentNotifications.length, 1);

// Second regular fire on same day -> Should be deduplicated
const fired2 = engine.fireDailyReminder(today, false);
assert.strictEqual(fired2, false);
assert.strictEqual(engine.sentNotifications.length, 1);

// User clicks "Send Test Notification" -> Should bypass deduplication
const firedTest = engine.fireDailyReminder(today, true);
assert.strictEqual(firedTest, true);
assert.strictEqual(engine.sentNotifications.length, 2);
assert.strictEqual(engine.sentNotifications[1].isTest, true);

// Next day regular fire -> Should succeed
const firedTomorrow = engine.fireDailyReminder("2026-10-02", false);
assert.strictEqual(firedTomorrow, true);
assert.strictEqual(engine.sentNotifications.length, 3);
console.log('✅ Passed Test 4: Deduplication and manual test bypass verified.\n');

// --- 5. Preference State Management ---
console.log('Test 5: Testing Preference Storage & Value Clamping...');
class MockReminderPreferences {
    constructor() {
        this.enabled = true;
        this.hour = 19;
        this.minute = 0;
        this.dueCount = 0;
        this.streakPending = true;
    }

    setTime(h, m) {
        this.hour = Math.max(0, Math.min(23, h));
        this.minute = Math.max(0, Math.min(59, m));
    }

    updateCached(due, pending) {
        this.dueCount = Math.max(0, due);
        this.streakPending = pending;
    }
}

const prefs = new MockReminderPreferences();
assert.strictEqual(prefs.enabled, true);
assert.strictEqual(prefs.hour, 19);

// Test clamping
prefs.setTime(25, 70);
assert.strictEqual(prefs.hour, 23);
assert.strictEqual(prefs.minute, 59);

prefs.setTime(-5, -10);
assert.strictEqual(prefs.hour, 0);
assert.strictEqual(prefs.minute, 0);

prefs.updateCached(-3, false);
assert.strictEqual(prefs.dueCount, 0);
assert.strictEqual(prefs.streakPending, false);
console.log('✅ Passed Test 5: Clamping and preference validation verified.\n');

console.log('🎉 ALL REVISION REMINDER PIPELINE TESTS PASSED SUCCESSFULLY! (5/5)');
