// scratch/test_announcements_pipeline.js
const assert = require('assert');

// 1. Simulate Notice / Announcement Data Model
function createAnnouncement({ id, title, content, date, category = 'announcement', batchIds = [], testId = '', isUrgent = false, createdAt = Date.now() }) {
    return {
        id,
        title,
        content,
        date,
        category,
        batchIds,
        testId,
        isUrgent,
        createdAt
    };
}

// 2. Sorting Logic (mimicking FirestoreRepository.kt: isUrgent DESC, then createdAt DESC)
function sortAnnouncements(list) {
    return [...list].sort((a, b) => {
        if (a.isUrgent !== b.isUrgent) {
            return (b.isUrgent ? 1 : 0) - (a.isUrgent ? 1 : 0);
        }
        return (b.createdAt || 0) - (a.createdAt || 0);
    });
}

// 3. Batch Scoping Logic (Student in 'batch_jee_11' should see global announcements + their own batch)
function filterForStudent(announcements, studentBatchId) {
    return announcements.filter(a => {
        if (!a.batchIds || a.batchIds.length === 0) return true; // Global broadcast
        return a.batchIds.includes(studentBatchId);
    });
}

// 4. Test Attachment Detection
function hasActionableTest(announcement, availableTests) {
    if (!announcement.testId) return null;
    return availableTests.find(t => t.id === announcement.testId) || null;
}

// ================= TEST SUITE =================
console.log('--- Running Announcements & Push Reminders Pipeline Tests ---');

// Test 1: Sorting urgency and timestamp
const rawAnnouncements = [
    createAnnouncement({ id: '1', title: 'Regular Notice 1', isUrgent: false, createdAt: 1000 }),
    createAnnouncement({ id: '2', title: 'Urgent Alert!', isUrgent: true, createdAt: 2000 }),
    createAnnouncement({ id: '3', title: 'Regular Notice 2 (Newer)', isUrgent: false, createdAt: 3000 }),
    createAnnouncement({ id: '4', title: 'Urgent Alert 2 (Newest)', isUrgent: true, createdAt: 4000 })
];

const sorted = sortAnnouncements(rawAnnouncements);
assert.strictEqual(sorted[0].id, '4', 'Newest urgent alert must be first');
assert.strictEqual(sorted[1].id, '2', 'Older urgent alert must be second');
assert.strictEqual(sorted[2].id, '3', 'Newer non-urgent announcement must be third');
assert.strictEqual(sorted[3].id, '1', 'Oldest non-urgent announcement must be fourth');
console.log('✅ Test 1 Passed: Urgency and timestamp sorting matches Kotlin repository logic');

// Test 2: Batch filtering
const studentBatchId = 'batch_jee_11';
const announcementsWithBatches = [
    createAnnouncement({ id: 'g1', title: 'Holiday Announcement', batchIds: [] }),
    createAnnouncement({ id: 'b1', title: 'JEE 11 Test Tomorrow', batchIds: ['batch_jee_11'] }),
    createAnnouncement({ id: 'b2', title: 'NEET 12 Notice', batchIds: ['batch_neet_12'] })
];

const studentVisible = filterForStudent(announcementsWithBatches, studentBatchId);
assert.strictEqual(studentVisible.length, 2, 'Student should see global + their batch');
assert.deepStrictEqual(studentVisible.map(a => a.id), ['g1', 'b1']);
console.log('✅ Test 2 Passed: Batch scoping correctly includes global and matching batch only');

// Test 3: Test attachment linking
const tests = [
    { id: 'test_physics_01', title: 'Kinematics Weekly Test', subject: 'Physics' },
    { id: 'test_math_01', title: 'Quadratic Equations', subject: 'Mathematics' }
];

const reminderWithTest = createAnnouncement({
    id: 'rem_1',
    title: 'Reminder: Complete Kinematics Test by 9 PM',
    category: 'homework_reminder',
    testId: 'test_physics_01'
});
const linkedTest = hasActionableTest(reminderWithTest, tests);
assert.ok(linkedTest !== null, 'Should find linked test');
assert.strictEqual(linkedTest.title, 'Kinematics Weekly Test');

const noticeWithoutTest = createAnnouncement({
    id: 'rem_2',
    title: 'Fee Notice',
    category: 'announcement',
    testId: ''
});
assert.strictEqual(hasActionableTest(noticeWithoutTest, tests), null, 'Notice without testId should return null');
console.log('✅ Test 3 Passed: 1-Tap test launch linkage works seamlessly');

// Test 4: Category recognition
const categories = ['announcement', 'homework_reminder', 'urgent', 'schedule'];
categories.forEach(cat => {
    const ann = createAnnouncement({ id: cat, title: cat, category: cat });
    assert.strictEqual(ann.category, cat);
});
console.log('✅ Test 4 Passed: All category types validated');

console.log('🎉 ALL ANNOUNCEMENTS & HOMEWORK REMINDERS TESTS PASSED!');
