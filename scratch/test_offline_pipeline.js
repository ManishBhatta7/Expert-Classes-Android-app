// scratch/test_offline_pipeline.js
const assert = require('assert');

// 1. Simulating SQLite LocalDatabaseHelper (downloaded_tests, downloaded_questions, pending_results)
class MockLocalDatabaseHelper {
    constructor() {
        this.downloadedTests = new Map(); // testId -> Test
        this.downloadedQuestions = new Map(); // testId -> Array<Question>
        this.pendingResults = new Map(); // resultId -> { id, testId, testTitle, resultJson, queuedAt }
    }

    saveTestWithQuestions(test, questions) {
        this.downloadedTests.set(test.id, { ...test, downloadedAt: Date.now() });
        // Serialize options to JSON string as SQLite does
        const storedQuestions = questions.map(q => ({
            ...q,
            testId: test.id,
            optionsJson: JSON.stringify(q.options || [])
        }));
        this.downloadedQuestions.set(test.id, storedQuestions);
    }

    isTestDownloaded(testId) {
        return this.downloadedTests.has(testId);
    }

    getDownloadedTestIds() {
        return new Set(this.downloadedTests.keys());
    }

    getDownloadedTests() {
        return Array.from(this.downloadedTests.values());
    }

    getDownloadedQuestions(testId) {
        const stored = this.downloadedQuestions.get(testId) || [];
        return stored.map(q => ({
            ...q,
            options: JSON.parse(q.optionsJson)
        }));
    }

    deleteDownloadedTest(testId) {
        this.downloadedTests.delete(testId);
        this.downloadedQuestions.delete(testId);
    }

    enqueuePendingResult(result) {
        const id = result.id || `offline_${Date.now()}_${result.testId}`;
        const jsonStr = JSON.stringify(result);
        this.pendingResults.set(id, {
            id,
            testId: result.testId,
            testTitle: result.testTitle,
            resultJson: jsonStr,
            queuedAt: Date.now()
        });
        return id;
    }

    getPendingResults() {
        return Array.from(this.pendingResults.values()).map(entry => JSON.parse(entry.resultJson));
    }

    removePendingResult(resultId) {
        this.pendingResults.delete(resultId);
    }

    getPendingResultCount() {
        return this.pendingResults.size;
    }
}

// 2. Simulating OfflineSyncManager
class MockOfflineSyncManager {
    constructor(dbHelper, remoteFirestore) {
        this.dbHelper = dbHelper;
        this.remoteFirestore = remoteFirestore;
        this.isOnline = false;
        this.isSyncing = false;
    }

    async downloadTest(test) {
        const questions = await this.remoteFirestore.getQuestions(test.id);
        if (questions && questions.length > 0) {
            this.dbHelper.saveTestWithQuestions(test, questions);
            return true;
        }
        return false;
    }

    async submitTestResult(result) {
        if (!this.isOnline) {
            this.dbHelper.enqueuePendingResult(result);
            return { status: 'queued_offline' };
        }
        try {
            await this.remoteFirestore.submit(result);
            return { status: 'submitted_online' };
        } catch (e) {
            this.dbHelper.enqueuePendingResult(result);
            return { status: 'queued_offline_fallback' };
        }
    }

    async syncPendingResults() {
        if (!this.isOnline) return 0;
        this.isSyncing = true;
        let syncedCount = 0;
        const pending = this.dbHelper.getPendingResults();
        for (const res of pending) {
            try {
                await this.remoteFirestore.submit(res);
                this.dbHelper.removePendingResult(res.id);
                syncedCount++;
            } catch (e) {
                // Keep in queue
            }
        }
        this.isSyncing = false;
        return syncedCount;
    }
}

// ================= TEST EXECUTION =================
console.log('--- Running Offline Mode & Local Cache Pipeline Tests ---');

// Mock remote Firestore
const mockRemoteTests = [
    { id: 'test_phy_01', title: 'Newton Laws of Motion', subject: 'Physics', duration: 30, totalMarks: 40, questionCount: 10 }
];
const mockRemoteQuestions = [
    { id: 'q1', text: 'Unit of force in SI system?', type: 'mcq', options: ['Newton', 'Joule', 'Pascal', 'Watt'], correctAnswer: 0, marks: 4 },
    { id: 'q2', text: 'Action and reaction act on?', type: 'mcq', options: ['Same body', 'Different bodies', 'At rest', 'None'], correctAnswer: 1, marks: 4 }
];

const mockRemoteFirestore = {
    getQuestions: async (id) => (id === 'test_phy_01' ? mockRemoteQuestions : []),
    submittedResults: [],
    submit: async function(res) { this.submittedResults.push(res); }
};

const db = new MockLocalDatabaseHelper();
const syncManager = new MockOfflineSyncManager(db, mockRemoteFirestore);

// Test 1: Download test and verify local caching
(async () => {
    // 1. Initially online to download
    syncManager.isOnline = true;
    const downloaded = await syncManager.downloadTest(mockRemoteTests[0]);
    assert.strictEqual(downloaded, true, 'Test download must succeed');
    assert.strictEqual(db.isTestDownloaded('test_phy_01'), true, 'Test must be marked as downloaded');
    assert.deepStrictEqual(Array.from(db.getDownloadedTestIds()), ['test_phy_01']);

    const cachedQuestions = db.getDownloadedQuestions('test_phy_01');
    assert.strictEqual(cachedQuestions.length, 2, 'Must retrieve both questions from local cache');
    assert.strictEqual(cachedQuestions[0].options[0], 'Newton', 'Options JSON must deserialize cleanly');
    console.log('✅ Test 1 Passed: Test & question downloading to local SQLite cache verified');

    // Test 2: Take test while offline
    syncManager.isOnline = false; // GO OFFLINE!
    assert.strictEqual(db.isTestDownloaded('test_phy_01'), true, 'Test must still be available offline');

    const offlineResult = {
        id: 'off_res_101',
        testId: 'test_phy_01',
        testTitle: 'Newton Laws of Motion',
        subject: 'Physics',
        score: 8,
        totalMarks: 8,
        correctCount: 2,
        wrongCount: 0,
        unansweredCount: 0,
        totalQuestions: 2,
        answers: { '0': 0, '1': 1 },
        questionTimeSpent: { 'q1': 45, 'q2': 50 },
        submittedAt: Date.now(),
        cheated: false,
        autoSubmitted: false
    };

    const submitResponse = await syncManager.submitTestResult(offlineResult);
    assert.strictEqual(submitResponse.status, 'queued_offline', 'Must queue offline result without throwing error');
    assert.strictEqual(db.getPendingResultCount(), 1, 'Queue must hold 1 pending submission');
    console.log('✅ Test 2 Passed: Offline test submission queued smoothly');

    // Test 3: Multiple submissions queueing
    const secondOfflineResult = {
        id: 'off_res_102',
        testId: 'test_phy_01',
        testTitle: 'Newton Laws of Motion (Reattempt)',
        subject: 'Physics',
        score: 4,
        totalMarks: 8,
        correctCount: 1,
        wrongCount: 1,
        unansweredCount: 0,
        totalQuestions: 2,
        answers: { '0': 0, '1': 0 },
        submittedAt: Date.now() + 1000
    };
    await syncManager.submitTestResult(secondOfflineResult);
    assert.strictEqual(db.getPendingResultCount(), 2, 'Queue must hold 2 pending submissions');
    console.log('✅ Test 3 Passed: Multiple offline submissions queued in order');

    // Test 4: Reconnect to network and auto-sync
    syncManager.isOnline = true; // RECONNECT ONLINE!
    const syncedCount = await syncManager.syncPendingResults();
    assert.strictEqual(syncedCount, 2, 'Must sync both pending results to Firestore');
    assert.strictEqual(db.getPendingResultCount(), 0, 'Pending queue must be completely empty after sync');
    assert.strictEqual(mockRemoteFirestore.submittedResults.length, 2, 'Remote Firestore must have received both submissions');
    assert.strictEqual(mockRemoteFirestore.submittedResults[0].id, 'off_res_101');
    assert.strictEqual(mockRemoteFirestore.submittedResults[1].id, 'off_res_102');
    console.log('✅ Test 4 Passed: Network reconnect auto-sync and queue clearance verified');

    // Test 5: Delete downloaded test
    db.deleteDownloadedTest('test_phy_01');
    assert.strictEqual(db.isTestDownloaded('test_phy_01'), false, 'Deleted test must no longer be in local cache');
    assert.strictEqual(db.getDownloadedQuestions('test_phy_01').length, 0, 'Questions for deleted test must be purged');
    console.log('✅ Test 5 Passed: Test deletion and local storage cleanup verified');

    console.log('\n🎉 ALL OFFLINE MODE & LOCAL CACHE PIPELINE TESTS PASSED!');
})();
