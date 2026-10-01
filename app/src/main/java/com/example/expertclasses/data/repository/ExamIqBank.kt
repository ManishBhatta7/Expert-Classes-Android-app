package com.example.expertclasses.data.repository

import com.example.expertclasses.data.model.ExamDrillTopic
import com.example.expertclasses.data.model.Question
import com.example.expertclasses.data.model.Test

object ExamIqBank {

    val drillTopics: List<ExamDrillTopic> = listOf(
        // Topic 1: Physics - Mechanics & Laws of Motion
        ExamDrillTopic(
            id = "topic_nlm_friction",
            title = "Laws of Motion & Friction",
            subject = "Physics",
            examTarget = "JEE Main / NEET",
            weightage = "3-4 Qs (12-16 Marks)",
            isHighYield = true,
            description = "High-frequency questions on pseudo forces, two-block slipping limits, and inclined planes.",
            questions = listOf(
                Question(
                    id = "iq_nlm_1",
                    text = "A block of mass m is placed on a smooth inclined plane of angle θ. What minimum horizontal acceleration 'a' must be given to the incline so that the block remains stationary relative to the incline?",
                    type = "mcq",
                    options = listOf("a = g sin θ", "a = g tan θ", "a = g cos θ", "a = g / tan θ"),
                    correctAnswer = 1,
                    marks = 4,
                    negativeMarks = 1.0,
                    order = 0,
                    topic = "Laws of Motion",
                    difficulty = "Medium",
                    isHighYield = true,
                    examIqTip = "Exam Shortcut: In non-inertial frame of the wedge, pseudo force ma acts horizontally backwards. Balancing along the incline: ma cos θ = mg sin θ ⇒ a = g tan θ. Eliminates writing ground-frame simultaneous equations in 15 seconds!",
                    examTarget = "JEE Main",
                    pyqYear = "JEE 2023"
                ),
                Question(
                    id = "iq_nlm_2",
                    text = "A block of mass 2 kg rests on top of a 4 kg block on a frictionless table. The coefficient of static friction between the blocks is 0.4. What is the maximum horizontal force F applied to the lower block so that both blocks accelerate together without slipping? (g = 10 m/s²)",
                    type = "mcq",
                    options = listOf("12 N", "24 N", "8 N", "16 N"),
                    correctAnswer = 1,
                    marks = 4,
                    negativeMarks = 1.0,
                    order = 1,
                    topic = "Friction",
                    difficulty = "Hard",
                    isHighYield = true,
                    examIqTip = "Exam Trap Alert: Maximum common acceleration is governed ONLY by the block that is driven by friction alone! Upper block has f_max = μ * m1 * g = 0.4 * 2 * 10 = 8 N. So a_max = 8/2 = 4 m/s². Total force F_max = (m1 + m2) * a_max = 6 * 4 = 24 N.",
                    examTarget = "JEE / NEET",
                    pyqYear = "JEE PYQ"
                ),
                Question(
                    id = "iq_nlm_3",
                    text = "A spring balance and a simple pendulum are placed inside an elevator accelerating upward with acceleration a = g/2. Which of the following is TRUE?",
                    type = "mcq",
                    options = listOf(
                        "Spring balance reading increases; pendulum time period increases",
                        "Spring balance reading increases; pendulum time period decreases",
                        "Spring balance reading decreases; pendulum time period decreases",
                        "Both balance reading and pendulum time period remain unchanged"
                    ),
                    correctAnswer = 1,
                    marks = 4,
                    negativeMarks = 1.0,
                    order = 2,
                    topic = "Pseudo Force & Oscillations",
                    difficulty = "Medium",
                    isHighYield = true,
                    examIqTip = "Exam IQ Concept: Effective gravity inside upward accelerating elevator is g_eff = g + a = 1.5g. Scale reads m * g_eff (increases). Pendulum period T = 2π√(L / g_eff), so as g_eff increases, T decreases.",
                    examTarget = "NEET / JEE",
                    pyqYear = "NEET 2022"
                )
            )
        ),

        // Topic 2: Physics - Current Electricity
        ExamDrillTopic(
            id = "topic_current_circuits",
            title = "Current Electricity & Circuits",
            subject = "Physics",
            examTarget = "JEE Main / NEET",
            weightage = "3 Qs (12 Marks)",
            isHighYield = true,
            description = "Crucial symmetry reductions, potentiometer sensitivity, and Kirchhoff loops.",
            questions = listOf(
                Question(
                    id = "iq_elec_1",
                    text = "Twelve identical resistors, each of resistance R, form a cube network. What is the equivalent resistance between two diagonally opposite body corners of the cube?",
                    type = "mcq",
                    options = listOf("(5/6) R", "(3/4) R", "(7/12) R", "(4/3) R"),
                    correctAnswer = 0,
                    marks = 4,
                    negativeMarks = 1.0,
                    order = 0,
                    topic = "Current Electricity",
                    difficulty = "Medium",
                    isHighYield = true,
                    examIqTip = "Symmetry Memory Hack: Body diagonal = (5/6)R. Face diagonal = (3/4)R. Single edge = (7/12)R. Memorizing this order (5/6, 3/4, 7/12) saves 3 full minutes of nodal analysis during JEE Main!",
                    examTarget = "JEE Main",
                    pyqYear = "JEE Main"
                ),
                Question(
                    id = "iq_elec_2",
                    text = "In a potentiometer experiment, the balancing length with a cell of emf E is 240 cm. When a shunt resistance of 2 Ω is connected across the cell, the balance point shifts to 120 cm. The internal resistance 'r' of the cell is:",
                    type = "mcq",
                    options = listOf("1 Ω", "2 Ω", "0.5 Ω", "4 Ω"),
                    correctAnswer = 1,
                    marks = 4,
                    negativeMarks = 1.0,
                    order = 1,
                    topic = "Potentiometer",
                    difficulty = "Medium",
                    isHighYield = true,
                    examIqTip = "Direct Formula: r = R * ((L1 / L2) - 1). Here r = 2 * ((240 / 120) - 1) = 2 * (2 - 1) = 2 Ω. Always ensure L1 is open circuit length and L2 is shunted length!",
                    examTarget = "JEE / NEET",
                    pyqYear = "NEET 2021"
                )
            )
        ),

        // Topic 3: Chemistry - Chemical Thermodynamics
        ExamDrillTopic(
            id = "topic_chem_thermo",
            title = "Chemical Thermodynamics & Energetics",
            subject = "Chemistry",
            examTarget = "JEE Main / NEET",
            weightage = "2-3 Qs (8-12 Marks)",
            isHighYield = true,
            description = "High-yield spontaneity conditions, sign conventions, and work done comparisons.",
            questions = listOf(
                Question(
                    id = "iq_thermo_1",
                    text = "For a reaction, ΔH = +30.5 kJ/mol and ΔS = +66 J/(K·mol). At what temperature does the reaction switch from non-spontaneous to spontaneous?",
                    type = "mcq",
                    options = listOf("462 K", "298 K", "373 K", "525 K"),
                    correctAnswer = 0,
                    marks = 4,
                    negativeMarks = 1.0,
                    order = 0,
                    topic = "Thermodynamics",
                    difficulty = "Medium",
                    isHighYield = true,
                    examIqTip = "Unit Trap Alert: Notice ΔH is in kJ (30500 J) while ΔS is in J. At equilibrium, ΔG = 0 ⇒ T = ΔH / ΔS = 30,500 / 66 ≈ 462.1 K. Always convert kJ to Joules before dividing!",
                    examTarget = "JEE / NEET",
                    pyqYear = "JEE 2022"
                ),
                Question(
                    id = "iq_thermo_2",
                    text = "An ideal gas undergoes expansion from volume V1 to V2. The magnitude of work done is greatest when the expansion is carried out:",
                    type = "mcq",
                    options = listOf(
                        "Isothermally and reversibly",
                        "Adiabatically and reversibly",
                        "Isothermally and irreversibly against constant external pressure",
                        "Adiabatically and irreversibly"
                    ),
                    correctAnswer = 0,
                    marks = 4,
                    negativeMarks = 1.0,
                    order = 1,
                    topic = "Thermodynamic Work",
                    difficulty = "Medium",
                    isHighYield = true,
                    examIqTip = "P-V Curve Rule: Area under the P-V curve represents work done. Isothermal expansion curve lies strictly ABOVE the adiabatic expansion curve (since slope of adiabatic is γ times steeper). Reversible work always encloses more area than irreversible work.",
                    examTarget = "JEE Main",
                    pyqYear = "JEE PYQ"
                )
            )
        ),

        // Topic 4: Chemistry - Organic Reaction Mechanisms
        ExamDrillTopic(
            id = "topic_chem_organic",
            title = "Carbonyl Compounds & Name Reactions",
            subject = "Chemistry",
            examTarget = "JEE / NEET / Boards",
            weightage = "4 Qs (16 Marks)",
            isHighYield = true,
            description = "Aldol, Cannizzaro, Iodoform, and nucleophilic addition mechanisms.",
            questions = listOf(
                Question(
                    id = "iq_org_1",
                    text = "Which of the following compounds will undergo Cannizzaro reaction when treated with concentrated 50% NaOH?",
                    type = "mcq",
                    options = listOf("CH3-CHO (Acetaldehyde)", "C6H5-CHO (Benzaldehyde)", "CH3-CH2-CHO (Propanal)", "(CH3)2CH-CHO (Isobutyraldehyde)"),
                    correctAnswer = 1,
                    marks = 4,
                    negativeMarks = 1.0,
                    order = 0,
                    topic = "Aldehydes & Ketones",
                    difficulty = "Easy",
                    isHighYield = true,
                    examIqTip = "Exam Rule: Cannizzaro reaction is given ONLY by aldehydes lacking α-hydrogen (e.g., Benzaldehyde C6H5CHO, Formaldehyde HCHO, Trimethylacetaldehyde). Those with α-H undergo Aldol condensation instead.",
                    examTarget = "JEE / NEET / Boards",
                    pyqYear = "CBSE 12th & NEET"
                ),
                Question(
                    id = "iq_org_2",
                    text = "Which of the following pairs can be distinguished by the Iodoform test (I2 + NaOH)?",
                    type = "mcq",
                    options = listOf(
                        "Pentanoic acid and Hexanoic acid",
                        "Pentan-2-one and Pentan-3-one",
                        "Methanol and Diethyl ether",
                        "Benzaldehyde and Acetophenone (both give positive)"
                    ),
                    correctAnswer = 1,
                    marks = 4,
                    negativeMarks = 1.0,
                    order = 1,
                    topic = "Qualitative Organic Analysis",
                    difficulty = "Medium",
                    isHighYield = true,
                    examIqTip = "Exam IQ Tip: Iodoform test requires a CH3-C=O or CH3-CH(OH)- group. Pentan-2-one has CH3-CO- (gives yellow CHI3 precipitate), while Pentan-3-one has CH3-CH2-CO- (negative). One of the most tested distinctions in CBSE 12th and JEE!",
                    examTarget = "NEET / JEE / Boards",
                    pyqYear = "NEET 2023"
                )
            )
        ),

        // Topic 5: Mathematics - Definite Integrals & Calculus
        ExamDrillTopic(
            id = "topic_calculus_integrals",
            title = "Definite Integrals & Area Under Curves",
            subject = "Mathematics",
            examTarget = "JEE Main / Advanced",
            weightage = "3-4 Qs (12-16 Marks)",
            isHighYield = true,
            description = "Master King's property, Leibniz differentiation rule, and standard parabola enclosed areas.",
            questions = listOf(
                Question(
                    id = "iq_math_1",
                    text = "Evaluate the definite integral: I = ∫ [0 to π/2] (sin^3(x)) / (sin^3(x) + cos^3(x)) dx",
                    type = "mcq",
                    options = listOf("π / 2", "π / 4", "π / 3", "0"),
                    correctAnswer = 1,
                    marks = 4,
                    negativeMarks = 1.0,
                    order = 0,
                    topic = "Definite Integrals",
                    difficulty = "Easy",
                    isHighYield = true,
                    examIqTip = "King's Property Shortcut: Whenever integrand f(x) has f(a+b-x) = denominator - numerator, 2I = ∫ 1 dx from a to b ⇒ I = (b - a) / 2. Here: (π/2 - 0)/2 = π/4. Guaranteed 4 marks in 10 seconds!",
                    examTarget = "JEE Main",
                    pyqYear = "JEE Main PYQ"
                ),
                Question(
                    id = "iq_math_2",
                    text = "If f(x) = ∫ [0 to x^2] √t dt, what is the derivative f'(x) at x = 4?",
                    type = "mcq",
                    options = listOf("16", "32", "64", "8"),
                    correctAnswer = 1,
                    marks = 4,
                    negativeMarks = 1.0,
                    order = 1,
                    topic = "Newton-Leibniz Rule",
                    difficulty = "Medium",
                    isHighYield = true,
                    examIqTip = "Exam Shortcut: Don't calculate the anti-derivative first! Apply Newton-Leibniz rule directly: Substitute the upper limit into integrand and multiply by its derivative: √(x^2) * 2x = 2x^2. At x = 4: 2 * 16 = 32.",
                    examTarget = "JEE Main",
                    pyqYear = "JEE Main 2022"
                ),
                Question(
                    id = "iq_math_3",
                    text = "The area enclosed between the parabola y² = 4x and the line y = 2x is:",
                    type = "mcq",
                    options = listOf("8/3 sq units", "1/3 sq units", "2/3 sq units", "4/3 sq units"),
                    correctAnswer = 1,
                    marks = 4,
                    negativeMarks = 1.0,
                    order = 2,
                    topic = "Area Under Curves",
                    difficulty = "Medium",
                    isHighYield = true,
                    examIqTip = "Formula Shortcut: Area between y² = 4ax and y = mx is 8a² / (3m³). Here 4a = 4 ⇒ a = 1, and m = 2. Area = 8(1)² / (3 * 2³) = 8/24 = 1/3 sq units. Solves parabola-line enclosed area without performing integration!",
                    examTarget = "JEE Main",
                    pyqYear = "JEE PYQ"
                )
            )
        ),

        // Topic 6: Biology - Genetics & Molecular Basis
        ExamDrillTopic(
            id = "topic_genetics_molecular",
            title = "Genetics & Molecular Inheritance",
            subject = "Biology",
            examTarget = "NEET / CBSE Boards",
            weightage = "5-6 Qs (20-24 Marks)",
            isHighYield = true,
            description = "High-frequency questions on Mendelian crosses, Chargaff rules, and replication enzymes.",
            questions = listOf(
                Question(
                    id = "iq_bio_1",
                    text = "A dihybrid cross between two heterozygous parents (AaBb × AaBb) with independent assortment produces what proportion of offspring that are heterozygous for BOTH genes?",
                    type = "mcq",
                    options = listOf("1/16", "4/16 (1/4)", "9/16", "2/16 (1/8)"),
                    correctAnswer = 1,
                    marks = 4,
                    negativeMarks = 1.0,
                    order = 0,
                    topic = "Mendelian Genetics",
                    difficulty = "Medium",
                    isHighYield = true,
                    examIqTip = "Exam IQ Tip: Probability product rule: P(Aa) = 2/4 = 1/2, and P(Bb) = 2/4 = 1/2. Thus P(AaBb) = (1/2) * (1/2) = 1/4 = 4/16. Never sketch a 16-box Punnett square in NEET for simple double heterozygotes!",
                    examTarget = "NEET",
                    pyqYear = "NEET 2022"
                ),
                Question(
                    id = "iq_bio_2",
                    text = "In a sample of double-stranded DNA, cytosine content is found to be 30%. What will be the percentage of adenine in this DNA?",
                    type = "mcq",
                    options = listOf("30%", "20%", "40%", "70%"),
                    correctAnswer = 1,
                    marks = 4,
                    negativeMarks = 1.0,
                    order = 1,
                    topic = "Chargaff's Rule",
                    difficulty = "Easy",
                    isHighYield = true,
                    examIqTip = "Chargaff's Rule Formula: %C = %G = 30%, so C + G = 60%. Remaining 40% is shared equally between A and T (A + T = 40%). Thus %A = 40% / 2 = 20%.",
                    examTarget = "NEET / Boards",
                    pyqYear = "NEET PYQ"
                ),
                Question(
                    id = "iq_bio_3",
                    text = "During transcription in prokaryotes, which subunit of RNA polymerase is responsible for the specific recognition of the promoter sequence?",
                    type = "mcq",
                    options = listOf("Alpha (α) subunit", "Beta (β) subunit", "Sigma (σ) factor", "Rho (ρ) factor"),
                    correctAnswer = 2,
                    marks = 4,
                    negativeMarks = 1.0,
                    order = 2,
                    topic = "Molecular Basis of Inheritance",
                    difficulty = "Medium",
                    isHighYield = true,
                    examIqTip = "Exam Trap Warning: Sigma (σ) factor is required for INITIATION (promoter recognition). Once transcription starts, σ factor dissociates. Rho (ρ) factor is for TERMINATION. Do not confuse initiation factor σ with termination factor ρ!",
                    examTarget = "NEET",
                    pyqYear = "NEET 2021"
                )
            )
        )
    )

    /**
     * Aggregates all high-yield questions into an instant 10-Question High-Yield Sprint test.
     */
    fun createHighYieldSprintTest(): Pair<Test, List<Question>> {
        val allQuestions = drillTopics.flatMap { it.questions }.shuffled().take(10)
        val sprintQuestions = allQuestions.mapIndexed { idx, q ->
            q.copy(order = idx, marks = 4, negativeMarks = 1.0)
        }

        val test = Test(
            id = "drill_exam_iq_sprint",
            title = "⚡ 10-Q High-Yield Exam IQ Sprint",
            subject = "Full Syllabus (JEE / NEET)",
            className = "Class 12 / Dropper",
            duration = 15, // 15 minutes rapid sprint
            totalMarks = sprintQuestions.size * 4,
            questionCount = sprintQuestions.size,
            status = "published"
        )

        return Pair(test, sprintQuestions)
    }

    /**
     * Creates a topic-focused drill test for a selected ExamDrillTopic.
     */
    fun createTopicDrillTest(topic: ExamDrillTopic): Pair<Test, List<Question>> {
        val topicQuestions = topic.questions.mapIndexed { idx, q ->
            q.copy(order = idx, marks = 4, negativeMarks = 1.0)
        }

        val test = Test(
            id = "drill_${topic.id}",
            title = "⚡ ${topic.title} (Exam IQ Drill)",
            subject = topic.subject,
            className = "Class 12 / Dropper",
            duration = maxOf(5, topicQuestions.size * 2), // 2 mins per question
            totalMarks = topicQuestions.size * 4,
            questionCount = topicQuestions.size,
            status = "published"
        )

        return Pair(test, topicQuestions)
    }
}
