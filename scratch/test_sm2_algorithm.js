const assert = require("assert");

console.log("======================================================================");
console.log("TEST: SM-2 (SUPERMEMO-2) SPACED REPETITION ALGORITHM VERIFICATION");
console.log("======================================================================\n");

function calculateSM2(currentProgress, quality) {
  const oldRepetitions = currentProgress.repetitions || 0;
  const oldInterval = Math.max(1, currentProgress.interval || 1);
  const oldEase = Math.max(1.3, currentProgress.easeFactor || 2.5);

  let newRepetitions = 0;
  let newInterval = 1;

  if (quality < 3) {
    // Again: reset repetitions, interval to 1
    newRepetitions = 0;
    newInterval = 1;
  } else {
    newRepetitions = oldRepetitions + 1;
    if (oldRepetitions === 0) {
      newInterval = 1;
    } else if (oldRepetitions === 1) {
      newInterval = 6;
    } else {
      newInterval = Math.max(1, Math.round(oldInterval * oldEase));
    }
  }

  // SM-2 Ease Factor formula: EF' = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
  const qDiff = 5 - quality;
  let newEase = oldEase + (0.1 - qDiff * (0.08 + qDiff * 0.02));
  if (newEase < 1.3) newEase = 1.3;

  return {
    repetitions: newRepetitions,
    interval: newInterval,
    easeFactor: parseFloat(newEase.toFixed(3))
  };
}

// 1. Initial Card (unreviewed)
let card = { cardId: "card_1", repetitions: 0, interval: 1, easeFactor: 2.5 };
console.log("Initial Card:", card);

// Review 1: Good (q = 4)
console.log("\n1. Student rates card as 'Good' (q = 4)...");
card = calculateSM2(card, 4);
assert.strictEqual(card.repetitions, 1);
assert.strictEqual(card.interval, 1);
assert.strictEqual(card.easeFactor, 2.5); // 2.5 + (0.1 - 1 * (0.08 + 0.02)) = 2.5
console.log("   ✓ Repetitions: 1, Interval: 1 day, Ease: 2.5");

// Review 2: Good (q = 4)
console.log("\n2. Student rates card as 'Good' again (q = 4)...");
card = calculateSM2(card, 4);
assert.strictEqual(card.repetitions, 2);
assert.strictEqual(card.interval, 6); // 2nd repetition -> 6 days
assert.strictEqual(card.easeFactor, 2.5);
console.log("   ✓ Repetitions: 2, Interval: 6 days, Ease: 2.5");

// Review 3: Good (q = 4)
console.log("\n3. Student rates card as 'Good' third time (q = 4)...");
card = calculateSM2(card, 4);
assert.strictEqual(card.repetitions, 3);
assert.strictEqual(card.interval, 15); // 6 * 2.5 = 15 days
assert.strictEqual(card.easeFactor, 2.5);
console.log("   ✓ Repetitions: 3, Interval: 15 days, Ease: 2.5");

// Review 4: Easy (q = 5)
console.log("\n4. Student rates card as 'Easy' (q = 5)...");
card = calculateSM2(card, 5);
assert.strictEqual(card.repetitions, 4);
assert.strictEqual(card.interval, 38); // 15 * 2.5 = 37.5 -> 38 days
assert.strictEqual(card.easeFactor, 2.6); // 2.5 + (0.1 - 0) = 2.6
console.log("   ✓ Repetitions: 4, Interval: 38 days, Ease: 2.6 (ease bonus rewarded)");

// Review 5: Hard (q = 3)
console.log("\n5. Student struggles slightly, rates as 'Hard' (q = 3)...");
card = calculateSM2(card, 3);
assert.strictEqual(card.repetitions, 5);
assert.strictEqual(card.interval, 99); // 38 * 2.6 = 98.8 -> 99 days
assert.strictEqual(card.easeFactor, 2.46); // Ease drops slightly
console.log("   ✓ Repetitions: 5, Interval: 99 days, Ease: 2.46");

// Review 6: Forgot, rates 'Again' (q = 1)
console.log("\n6. Student forgot, rates as 'Again' (q = 1)...");
card = calculateSM2(card, 1);
assert.strictEqual(card.repetitions, 0); // Reset to 0
assert.strictEqual(card.interval, 1);   // Reset to 1 day
assert.strictEqual(card.easeFactor, 1.92); // Ease drops significantly
console.log("   ✓ Repetitions: 0 (reset), Interval: 1 day (reset), Ease: 1.92");

console.log("\n======================================================================");
console.log("ALL SM-2 ALGORITHM UNIT TESTS PASSED WITH 100% PRECISION!");
console.log("======================================================================");
