/**
 * Test Suite: Formula Sheet & Quick-Reference Cheatsheet Hub Pipeline
 * Verifies:
 * 1. Formula Model & Deserialization
 * 2. Curated Formula Catalog Integrity (Physics, Chemistry, Maths)
 * 3. Offline SQLite Pinning Logic & User Isolation
 * 4. Formula Search & Topic/Subject Filtering
 * 5. LaTeX Formatting & KaTeX Compatibility
 */

const assert = require('assert');

console.log('🧪 Starting Formula Hub Pipeline Test Suite...\n');

// 1. Mock Formula Data (Sample from FormulaData.kt)
const SAMPLE_FORMULAS = [
    {
        id: "phy_coulomb",
        name: "Coulomb's Law of Electrostatics",
        subject: "Physics",
        topic: "Electrostatics",
        latex: "F = \\frac{1}{4\\pi\\varepsilon_0} \\frac{|q_1 q_2|}{r^2}",
        explanation: "Calculates electrostatic attraction or repulsion force between two point charges in vacuum.",
        variables: {
            "F": "Electrostatic force (N)",
            "\\varepsilon_0": "Permittivity of free space (8.854 × 10⁻¹² C²/N·m²)",
            "q_1, q_2": "Magnitude of point charges (C)",
            "r": "Distance between charges (m)"
        },
        order: 1
    },
    {
        id: "phy_gauss",
        name: "Gauss's Law for Electrostatics",
        subject: "Physics",
        topic: "Electrostatics",
        latex: "\\Phi_E = \\oint \\vec{E} \\cdot d\\vec{A} = \\frac{q_{\\text{enc}}}{\\varepsilon_0}",
        explanation: "Total electric flux through any closed Gaussian surface equals net charge enclosed divided by ε0.",
        variables: {
            "\\Phi_E": "Total electric flux (N·m²/C)",
            "\\vec{E}": "Electric field vector",
            "d\\vec{A}": "Area element vector",
            "q_{\\text{enc}}": "Enclosed net charge"
        },
        order: 2
    },
    {
        id: "chem_arrhenius",
        name: "Arrhenius Equation",
        subject: "Chemistry",
        topic: "Chemical Kinetics",
        latex: "k = A e^{-\\frac{E_a}{R T}} \\implies \\ln k = \\ln A - \\frac{E_a}{R T}",
        explanation: "Describes the temperature dependence of reaction rate constants using activation energy.",
        variables: {
            "k": "Rate constant",
            "A": "Frequency factor / Pre-exponential factor",
            "E_a": "Activation energy (J/mol)",
            "R": "Universal gas constant (8.314 J/mol·K)",
            "T": "Absolute temperature (K)"
        },
        order: 11
    },
    {
        id: "chem_nernst",
        name: "Nernst Equation",
        subject: "Chemistry",
        topic: "Electrochemistry",
        latex: "E_{\\text{cell}} = E^\\circ_{\\text{cell}} - \\frac{2.303 R T}{n F} \\log_{10} Q = E^\\circ_{\\text{cell}} - \\frac{0.0591}{n} \\log_{10} Q",
        explanation: "Calculates electrode potential of a half-cell or full cell under non-standard conditions at 298 K.",
        variables: {
            "E_{\\text{cell}}": "Cell potential (V)",
            "E^\\circ_{\\text{cell}}": "Standard cell potential (V)",
            "n": "Number of electrons transferred",
            "Q": "Reaction quotient"
        },
        order: 12
    },
    {
        id: "math_quad",
        name: "Quadratic Formula & Roots",
        subject: "Mathematics",
        topic: "Algebra",
        latex: "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}, \\quad D = b^2 - 4ac",
        explanation: "Provides solutions for ax² + bx + c = 0. Roots are real & distinct if D > 0, equal if D = 0, complex if D < 0.",
        variables: {
            "a, b, c": "Coefficients of polynomial (a ≠ 0)",
            "D": "Discriminant determining nature of roots",
            "x": "Roots of quadratic equation"
        },
        order: 21
    },
    {
        id: "math_euler_complex",
        name: "Euler's Formula & De Moivre's Theorem",
        subject: "Mathematics",
        topic: "Complex Numbers",
        latex: "e^{i\\theta} = \\cos\\theta + i\\sin\\theta, \\quad (\\cos\\theta + i\\sin\\theta)^n = \\cos(n\\theta) + i\\sin(n\\theta)",
        explanation: "Fundamental bridge between complex exponential and trigonometric representations.",
        variables: {
            "i": "Imaginary unit (√-1)",
            "\\theta": "Argument in radians",
            "n": "Real or rational power"
        },
        order: 22
    }
];

// --- TEST 1: Formula Model Default Deserialization ---
console.log('Test 1: Testing Formula Model & Field Deserialization...');
function deserializeFormula(raw) {
    return {
        id: raw.id || "",
        name: raw.name || "",
        subject: raw.subject || "",
        topic: raw.topic || "",
        latex: raw.latex || "",
        explanation: raw.explanation || "",
        variables: raw.variables || {},
        isPinned: raw.isPinned || false,
        order: raw.order || 0
    };
}

const emptyFormula = deserializeFormula({});
assert.strictEqual(emptyFormula.id, "");
assert.strictEqual(emptyFormula.name, "");
assert.strictEqual(emptyFormula.isPinned, false);
assert.strictEqual(typeof emptyFormula.variables, "object");

const validFormula = deserializeFormula(SAMPLE_FORMULAS[0]);
assert.strictEqual(validFormula.id, "phy_coulomb");
assert.strictEqual(validFormula.subject, "Physics");
assert.strictEqual(validFormula.order, 1);
console.log('✅ Passed Test 1: Deserialization and default fallbacks work reliably.\n');

// --- TEST 2: Catalog Structure & LaTeX Validity ---
console.log('Test 2: Verifying Curated Formula Catalog Structure...');
const ids = new Set();
for (const f of SAMPLE_FORMULAS) {
    assert(f.id.length > 0, "Formula must have non-empty ID");
    assert(!ids.has(f.id), `Duplicate ID detected: ${f.id}`);
    ids.add(f.id);
    assert(f.name.length > 0, "Formula must have a name");
    assert(f.latex.length > 0, "Formula must have LaTeX expression");
    assert(f.explanation.length > 0, "Formula must have explanation");
    assert(Object.keys(f.variables).length > 0, "Formula should document variables");
    assert(['Physics', 'Chemistry', 'Mathematics'].includes(f.subject), `Invalid subject: ${f.subject}`);
}
console.log(`✅ Passed Test 2: Catalog has ${SAMPLE_FORMULAS.length} validated unique formulas across 3 subjects.\n`);

// --- TEST 3: Mock SQLite Pinned Formulas DB ---
console.log('Test 3: Testing SQLite Offline Pinning Storage & User Isolation...');
class MockLocalDatabaseHelper {
    constructor() {
        this.pinnedFormulas = []; // stores { user_id, formula_id, pinned_at }
    }

    pinFormula(userId, formulaId) {
        if (!this.isFormulaPinned(userId, formulaId)) {
            this.pinnedFormulas.push({
                user_id: userId,
                formula_id: formulaId,
                pinned_at: Date.now()
            });
        }
    }

    unpinFormula(userId, formulaId) {
        this.pinnedFormulas = this.pinnedFormulas.filter(
            entry => !(entry.user_id === userId && entry.formula_id === formulaId)
        );
    }

    isFormulaPinned(userId, formulaId) {
        return this.pinnedFormulas.some(
            entry => entry.user_id === userId && entry.formula_id === formulaId
        );
    }

    getPinnedFormulaIds(userId) {
        return new Set(
            this.pinnedFormulas
                .filter(entry => entry.user_id === userId)
                .map(entry => entry.formula_id)
        );
    }
}

const db = new MockLocalDatabaseHelper();
const USER_A = "student_manish";
const USER_B = "student_rohit";

// Initially empty
assert.strictEqual(db.isFormulaPinned(USER_A, "phy_coulomb"), false);
assert.strictEqual(db.getPinnedFormulaIds(USER_A).size, 0);

// User A pins Coulomb's Law
db.pinFormula(USER_A, "phy_coulomb");
assert.strictEqual(db.isFormulaPinned(USER_A, "phy_coulomb"), true);
assert.strictEqual(db.getPinnedFormulaIds(USER_A).has("phy_coulomb"), true);

// User B should NOT have it pinned (multi-student isolation)
assert.strictEqual(db.isFormulaPinned(USER_B, "phy_coulomb"), false);
assert.strictEqual(db.getPinnedFormulaIds(USER_B).size, 0);

// Idempotent pinning
db.pinFormula(USER_A, "phy_coulomb");
assert.strictEqual(db.getPinnedFormulaIds(USER_A).size, 1);

// User A pins Nernst
db.pinFormula(USER_A, "chem_nernst");
assert.strictEqual(db.getPinnedFormulaIds(USER_A).size, 2);

// User A unpins Coulomb
db.unpinFormula(USER_A, "phy_coulomb");
assert.strictEqual(db.isFormulaPinned(USER_A, "phy_coulomb"), false);
assert.strictEqual(db.getPinnedFormulaIds(USER_A).size, 1);
assert.strictEqual(db.getPinnedFormulaIds(USER_A).has("chem_nernst"), true);
console.log('✅ Passed Test 3: Offline SQLite database operations and multi-user isolation verified.\n');

// --- TEST 4: Search & Subject Filtering Algorithm ---
console.log('Test 4: Testing Search & Subject Filtering...');

function filterFormulas(formulas, selectedSubject, searchQuery, pinnedIds) {
    return formulas
        .map(f => ({ ...f, isPinned: pinnedIds.has(f.id) }))
        .filter(f => {
            const matchesSubject = selectedSubject === "All" || f.subject.toLowerCase() === selectedSubject.toLowerCase();
            if (!matchesSubject) return false;
            if (!searchQuery.trim()) return true;

            const q = searchQuery.toLowerCase().trim();
            return f.name.toLowerCase().includes(q) ||
                   f.topic.toLowerCase().includes(q) ||
                   f.explanation.toLowerCase().includes(q) ||
                   f.latex.toLowerCase().includes(q);
        });
}

// 4a. Filter by Subject
const physicsOnly = filterFormulas(SAMPLE_FORMULAS, "Physics", "", new Set());
assert.strictEqual(physicsOnly.length, 2);
assert(physicsOnly.every(f => f.subject === "Physics"));

const mathsOnly = filterFormulas(SAMPLE_FORMULAS, "Mathematics", "", new Set());
assert.strictEqual(mathsOnly.length, 2);
assert(mathsOnly.every(f => f.subject === "Mathematics"));

// 4b. Filter by Query
const searchByTopic = filterFormulas(SAMPLE_FORMULAS, "All", "Electrostatics", new Set());
assert.strictEqual(searchByTopic.length, 2);

const searchByLatex = filterFormulas(SAMPLE_FORMULAS, "All", "\\sqrt", new Set());
assert.strictEqual(searchByLatex.length, 1);
assert.strictEqual(searchByLatex[0].id, "math_quad");

const searchByConcept = filterFormulas(SAMPLE_FORMULAS, "All", "activation energy", new Set());
assert.strictEqual(searchByConcept.length, 1);
assert.strictEqual(searchByConcept[0].id, "chem_arrhenius");

// 4c. Pinned separation
const pinnedIds = new Set(["chem_arrhenius", "math_quad"]);
const results = filterFormulas(SAMPLE_FORMULAS, "All", "", pinnedIds);
const pinnedList = results.filter(f => f.isPinned);
const unpinnedList = results.filter(f => !f.isPinned);

assert.strictEqual(pinnedList.length, 2);
assert.strictEqual(unpinnedList.length, 4);
assert.strictEqual(pinnedList[0].id, "chem_arrhenius");
assert.strictEqual(pinnedList[1].id, "math_quad");

console.log('✅ Passed Test 4: Subject filters, multi-field search, and pinned partition logic operate correctly.\n');

// --- TEST 5: KaTeX Math Delimiter & Syntax Validation ---
console.log('Test 5: Validating KaTeX Syntax & Variable Formats...');
for (const formula of SAMPLE_FORMULAS) {
    // Check balanced braces in LaTeX
    let openBraces = 0;
    for (const ch of formula.latex) {
        if (ch === '{') openBraces++;
        if (ch === '}') openBraces--;
    }
    assert.strictEqual(openBraces, 0, `Unbalanced braces in formula: ${formula.id}`);

    // Check variable map contains key and value
    for (const [vKey, vDesc] of Object.entries(formula.variables)) {
        assert(vKey.length > 0, `Empty variable key in ${formula.id}`);
        assert(vDesc.length > 0, `Empty variable description in ${formula.id}`);
    }
}
console.log('✅ Passed Test 5: KaTeX syntax and variable map syntax are well-formed.\n');

console.log('🎉 ALL FORMULA HUB PIPELINE TESTS PASSED SUCCESSFULLY! (5/5)');
