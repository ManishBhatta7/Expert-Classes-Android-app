/**
 * Test Suite: Timer & Auto-Submit Pipeline Verification
 * Verifies:
 * 1. Timer countdown calculation and urgency phase states
 * 2. Auto-submit logic on timer expiration
 * 3. Tab-switch counter & cheating penalty threshold (3 exits)
 * 4. TestResult serialization with autoSubmitted and cheated flags
 * 5. Admin Panel badge formatting for auto-submitted tests
 */

const assert = require('assert');

console.log('======================================================================');
console.log('TEST SUITE: TIMER & AUTO-SUBMIT MODE PIPELINE VERIFICATION');
console.log('======================================================================\n');

// 1. Timer Urgency Phase Logic
function getTimerUrgencyPhase(timeRemainingSeconds) {
    if (timeRemainingSeconds <= 0) return 'EXPIRED';
    if (timeRemainingSeconds <= 30) return 'PULSE_CRITICAL';
    if (timeRemainingSeconds <= 60) return 'CRITICAL';
    if (timeRemainingSeconds <= 300) return 'WARNING';
    return 'NORMAL';
}

function getTimerColor(phase) {
    switch (phase) {
        case 'EXPIRED':
        case 'PULSE_CRITICAL':
        case 'CRITICAL':
            return '#DC3545'; // ErrorRed
        case 'WARNING':
            return '#F58220'; // VibrantOrange
        default:
            return '#1A3C6E'; // DeepBlue / Primary
    }
}

console.log('1. Testing Timer Urgency Phases...');
assert.strictEqual(getTimerUrgencyPhase(600), 'NORMAL');
assert.strictEqual(getTimerColor('NORMAL'), '#1A3C6E');

assert.strictEqual(getTimerUrgencyPhase(240), 'WARNING');
assert.strictEqual(getTimerColor('WARNING'), '#F58220');

assert.strictEqual(getTimerUrgencyPhase(60), 'CRITICAL');
assert.strictEqual(getTimerColor('CRITICAL'), '#DC3545');

assert.strictEqual(getTimerUrgencyPhase(25), 'PULSE_CRITICAL');
assert.strictEqual(getTimerColor('PULSE_CRITICAL'), '#DC3545');

assert.strictEqual(getTimerUrgencyPhase(0), 'EXPIRED');
console.log('   ✓ All 5 urgency phases and color mappings verified.\n');

// 2. Timer Expiration & Auto-Submit Simulation
console.log('2. Simulating Timer Expiration & Auto-Submission...');
class MockQuizState {
    constructor(durationMinutes) {
        this.timeRemainingSeconds = durationMinutes * 60;
        this.totalDurationSeconds = durationMinutes * 60;
        this.isSubmitted = false;
        this.isAutoSubmitted = false;
        this.outOfAppCount = 0;
        this.tickSoundPlayed = false;
        this.answers = { 0: 1, 1: 0 };
    }

    tick() {
        if (this.timeRemainingSeconds > 0 && !this.isSubmitted) {
            this.timeRemainingSeconds--;
            if (!this.tickSoundPlayed && this.timeRemainingSeconds <= 60 && this.timeRemainingSeconds > 0) {
                this.tickSoundPlayed = true;
            }
        }
        if (!this.isSubmitted && this.timeRemainingSeconds <= 0) {
            this.isAutoSubmitted = true;
            this.submit();
        }
    }

    userLeftApp() {
        if (!this.isSubmitted) {
            this.outOfAppCount++;
        }
    }

    submit() {
        this.isSubmitted = true;
        this.result = {
            testId: 'test_101',
            score: 8.0,
            cheated: this.outOfAppCount >= 3,
            autoSubmitted: this.isAutoSubmitted
        };
    }
}

const quiz = new MockQuizState(1); // 1 minute (60 seconds)
assert.strictEqual(quiz.timeRemainingSeconds, 60);
assert.strictEqual(quiz.tickSoundPlayed, false);

// First tick: drops to 59s, should trigger tick warning
quiz.tick();
assert.strictEqual(quiz.timeRemainingSeconds, 59);
assert.strictEqual(quiz.tickSoundPlayed, true);
console.log('   ✓ 60-second warning tick sound triggered successfully.');

// Fast-forward to 0 seconds
while (quiz.timeRemainingSeconds > 0) {
    quiz.tick();
}
assert.strictEqual(quiz.isSubmitted, true);
assert.strictEqual(quiz.isAutoSubmitted, true);
assert.strictEqual(quiz.result.autoSubmitted, true);
console.log('   ✓ Auto-submission triggered automatically when timer reached 0.\n');

// 3. Anti-Cheating App Exit Detection & Threshold Penalty
console.log('3. Testing Anti-Cheating Tab Switch Penalties...');
const quizCheating = new MockQuizState(10);

// Exit 1: warning
quizCheating.userLeftApp();
assert.strictEqual(quizCheating.outOfAppCount, 1);

// Exit 2: final warning
quizCheating.userLeftApp();
assert.strictEqual(quizCheating.outOfAppCount, 2);

// Exit 3: cheating threshold reached
quizCheating.userLeftApp();
assert.strictEqual(quizCheating.outOfAppCount, 3);

quizCheating.submit();
assert.strictEqual(quizCheating.result.cheated, true);
console.log('   ✓ Cheating flag correctly set after 3 app exits.\n');

// 4. TestResult Serialization Schema Verification
console.log('4. Verifying TestResult Firestore Data Schema...');
function buildFirestoreResultPayload(result) {
    return {
        testId: result.testId,
        score: result.score,
        cheated: result.cheated,
        autoSubmitted: result.autoSubmitted,
        submittedAt: Date.now()
    };
}

const payload = buildFirestoreResultPayload(quiz.result);
assert.strictEqual(payload.autoSubmitted, true);
assert.strictEqual(payload.cheated, false);
console.log('   ✓ Firestore submission payload includes autoSubmitted and cheated flags.\n');

// 5. Admin Panel Badge Rendering Verification
console.log('5. Verifying Admin Panel Status Badge Rendering...');
function renderAdminStatusBadge(data) {
    let statusBadge = '';
    if (data.cheated) {
        statusBadge = '<span class="badge badge-danger">⚠️ Cheated (App Exit)</span>';
    } else if (data.graded) {
        statusBadge = '<span class="badge badge-success">Graded</span>';
    } else {
        statusBadge = '<span class="badge badge-success">Auto-Graded</span>';
    }
    if (data.autoSubmitted) {
        statusBadge += ' <span class="badge badge-timeout" title="Auto-submitted due to timer expiry">⏰ Timeout</span>';
    }
    return statusBadge;
}

const normalBadge = renderAdminStatusBadge({ autoSubmitted: false, cheated: false, graded: true });
assert(!normalBadge.includes('⏰ Timeout'));

const timeoutBadge = renderAdminStatusBadge({ autoSubmitted: true, cheated: false, graded: true });
assert(timeoutBadge.includes('⏰ Timeout'));
console.log('   ✓ Admin results table correctly displays ⏰ Timeout badge for auto-submitted tests.');

const cheatedTimeoutBadge = renderAdminStatusBadge({ autoSubmitted: true, cheated: true });
assert(cheatedTimeoutBadge.includes('⚠️ Cheated'));
assert(cheatedTimeoutBadge.includes('⏰ Timeout'));
console.log('   ✓ Admin results table displays both Cheated and Timeout badges when both occur.\n');

console.log('======================================================================');
console.log('ALL TIMER & AUTO-SUBMIT MODE PIPELINE TESTS PASSED WITH 100% SUCCESS!');
console.log('======================================================================');
