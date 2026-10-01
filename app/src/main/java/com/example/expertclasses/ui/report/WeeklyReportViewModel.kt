package com.example.expertclasses.ui.report

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.expertclasses.data.model.StudyStreak
import com.example.expertclasses.data.model.WeeklyReport
import com.example.expertclasses.data.repository.FirestoreRepository
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class WeeklyReportUiState(
    val isLoading: Boolean = true,
    val studentName: String = "Student",
    val batchName: String = "JEE/NEET Batch",
    val report: WeeklyReport = WeeklyReport(),
    val periodLabel: String = "",
    val subjectBreakdown: List<SubjectReportItem> = emptyList(),
    val streak: StudyStreak = StudyStreak(),
    val parentPhone: String = "",
    val includeSubjects: Boolean = true,
    val includeRecommendations: Boolean = true,
    val includeStreak: Boolean = true,
    val whatsAppMessage: String = ""
)

data class SubjectReportItem(
    val subject: String,
    val accuracy: Double,
    val testsCount: Int,
    val isStrength: Boolean
)

private data class ReportCustomizerOptions(
    val parentPhone: String,
    val includeSubjects: Boolean,
    val includeRecommendations: Boolean,
    val includeStreak: Boolean
)

class WeeklyReportViewModel(
    private val repository: FirestoreRepository = FirestoreRepository()
) : ViewModel() {

    private val user = Firebase.auth.currentUser
    private val userId: String get() = user?.uid ?: ""

    private val studentNameFlow = MutableStateFlow(user?.displayName ?: "")
    private val batchNameFlow = MutableStateFlow("JEE/NEET Batch")

    private val parentPhoneFlow = MutableStateFlow("")
    private val includeSubjectsFlow = MutableStateFlow(true)
    private val includeRecommendationsFlow = MutableStateFlow(true)
    private val includeStreakFlow = MutableStateFlow(true)

    init {
        loadUserProfile()
    }

    private fun loadUserProfile() {
        val uid = userId
        if (uid.isBlank()) return

        viewModelScope.launch {
            try {
                val doc = Firebase.firestore.collection("users").document(uid).get().await()
                val name = doc.getString("name") ?: doc.getString("displayName") ?: "Student"
                studentNameFlow.value = name

                val batchId = doc.getString("batchId") ?: ""
                if (batchId.isNotBlank()) {
                    val batchDoc = Firebase.firestore.collection("batches").document(batchId).get().await()
                    val bName = batchDoc.getString("name") ?: "Class 12 - Target JEE"
                    batchNameFlow.value = bName
                }
            } catch (_: Exception) {
                studentNameFlow.value = "Student"
            }
        }
    }

    fun setParentPhone(phone: String) {
        parentPhoneFlow.value = phone
    }

    fun setIncludeSubjects(include: Boolean) {
        includeSubjectsFlow.value = include
    }

    fun setIncludeRecommendations(include: Boolean) {
        includeRecommendationsFlow.value = include
    }

    fun setIncludeStreak(include: Boolean) {
        includeStreakFlow.value = include
    }

    private val optionsFlow = combine(
        parentPhoneFlow,
        includeSubjectsFlow,
        includeRecommendationsFlow,
        includeStreakFlow
    ) { phone, subjects, recs, streak ->
        ReportCustomizerOptions(phone, subjects, recs, streak)
    }

    val uiState: StateFlow<WeeklyReportUiState> = combine(
        repository.getTestResults(),
        repository.getFlashcardProgress(userId),
        repository.getWeeklyReport(userId),
        repository.getStudyStreak(),
        studentNameFlow,
        batchNameFlow,
        optionsFlow
    ) { args: Array<Any?> ->
        @Suppress("UNCHECKED_CAST")
        val resultsList = args[0] as List<com.example.expertclasses.data.model.TestResult>
        @Suppress("UNCHECKED_CAST")
        val flashcardProgressList = args[1] as List<com.example.expertclasses.data.model.FlashcardProgress>
        val savedReport = args[2] as? WeeklyReport
        val streak = args[3] as? StudyStreak ?: StudyStreak()
        val name = (args[4] as? String) ?: "Student"
        val batch = (args[5] as? String) ?: "JEE/NEET Batch"
        val options = args[6] as ReportCustomizerOptions

        val now = System.currentTimeMillis()
        val weekAgo = now - 7 * 24 * 60 * 60 * 1000L

        val dateFormat = SimpleDateFormat("dd MMM", Locale.getDefault())
        val periodText = "${dateFormat.format(Date(weekAgo))} - ${dateFormat.format(Date(now))}"

        val resolvedName = name.ifBlank { "Student" }

        // Filter tests submitted in the last 7 days
        val pastWeekResults = resultsList.filter { it.submittedAt >= weekAgo }

        val testsAttempted = pastWeekResults.size
        val totalScoreSum = pastWeekResults.sumOf { it.score }
        val avgScore = if (testsAttempted > 0) totalScoreSum / testsAttempted else 0.0

        val correctCount = pastWeekResults.sumOf { it.correctCount }
        val wrongCount = pastWeekResults.sumOf { it.wrongCount }
        val totalQuestions = pastWeekResults.sumOf { it.totalQuestions }

        val totalAttemptedQs = correctCount + wrongCount
        val accuracy = if (totalAttemptedQs > 0) {
            (correctCount.toDouble() / totalAttemptedQs.toDouble()) * 100.0
        } else 0.0

        // Subject breakdown
        val subjectGroups = pastWeekResults.groupBy { it.subject.ifBlank { "General" } }
        val subjectItems = subjectGroups.map { (subject, tests) ->
            val subjCorrect = tests.sumOf { it.correctCount }
            val subjWrong = tests.sumOf { it.wrongCount }
            val subjAttempted = subjCorrect + subjWrong
            val subjAccuracy = if (subjAttempted > 0) (subjCorrect.toDouble() / subjAttempted.toDouble()) * 100.0 else 0.0
            SubjectReportItem(
                subject = subject,
                accuracy = subjAccuracy,
                testsCount = tests.size,
                isStrength = subjAccuracy >= 75.0
            )
        }.sortedByDescending { it.accuracy }

        val strengths = subjectItems.filter { it.accuracy >= 75.0 }.map { it.subject }
        val weaknesses = subjectItems.filter { it.accuracy < 65.0 }.map { it.subject }

        // Flashcards reviewed in the last 7 days
        val flashcardsReviewed = flashcardProgressList.count { it.lastReviewedAt >= weekAgo }

        // Weekly Letter Grade calculation
        val letterGrade = when {
            accuracy >= 85.0 -> "A+"
            accuracy >= 70.0 -> "A"
            accuracy >= 55.0 -> "B"
            else -> "C"
        }

        val gradeRemark = when {
            accuracy >= 85.0 -> "Outstanding Mastery"
            accuracy >= 70.0 -> "Strong Consistent Performance"
            accuracy >= 55.0 -> "Steady Progress — Needs Practice"
            else -> "Needs Extra Faculty Support"
        }

        val computedReport = savedReport ?: WeeklyReport(
            studentId = userId,
            studentName = resolvedName,
            weekStart = weekAgo,
            weekEnd = now,
            testsAttempted = testsAttempted,
            avgScore = avgScore,
            accuracy = accuracy,
            strengths = strengths,
            weaknesses = weaknesses,
            totalQuestionsSolved = totalQuestions,
            correctCount = correctCount,
            wrongCount = wrongCount,
            flashcardsReviewed = flashcardsReviewed,
            subjectAccuracies = subjectItems.associate { it.subject to it.accuracy },
            streakDays = streak.currentStreak,
            letterGrade = letterGrade,
            gradeRemark = gradeRemark
        )

        val whatsAppText = generateWhatsAppSummary(
            studentName = resolvedName,
            batchName = batch,
            period = periodText,
            report = computedReport,
            subjects = subjectItems,
            streakDays = streak.currentStreak,
            options = options
        )

        WeeklyReportUiState(
            isLoading = false,
            studentName = resolvedName,
            batchName = batch,
            report = computedReport,
            periodLabel = periodText,
            subjectBreakdown = subjectItems,
            streak = streak,
            parentPhone = options.parentPhone,
            includeSubjects = options.includeSubjects,
            includeRecommendations = options.includeRecommendations,
            includeStreak = options.includeStreak,
            whatsAppMessage = whatsAppText
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5000),
        initialValue = WeeklyReportUiState()
    )

    private fun generateWhatsAppSummary(
        studentName: String,
        batchName: String,
        period: String,
        report: WeeklyReport,
        subjects: List<SubjectReportItem>,
        streakDays: Int,
        options: ReportCustomizerOptions
    ): String {
        return buildString {
            append("📋 *EXPERT CLASSES ROURKELA*\n")
            append("*Official Weekly Student Progress Report Card*\n")
            append("══════════════════════════════\n")
            append("👤 *Student Name:* $studentName\n")
            append("🏫 *Batch:* $batchName\n")
            append("📅 *Evaluation Period:* $period\n")
            append("⭐ *Weekly Grade:* *${report.letterGrade}* (${report.gradeRemark})\n")
            append("══════════════════════════════\n\n")

            append("📊 *Key Academic Metrics:*\n")
            append("• 📝 *Tests Attempted:* ${report.testsAttempted}\n")
            append("• 🎯 *Overall Accuracy:* ${String.format(Locale.US, "%.1f", report.accuracy)}%\n")
            append("• 🏆 *Average Score:* ${String.format(Locale.US, "%.1f", report.avgScore)} marks\n")
            append("• ⚡ *Questions Solved:* ${report.totalQuestionsSolved} (${report.correctCount} Correct, ${report.wrongCount} Mistakes)\n")
            if (options.includeStreak) {
                append("• 🔥 *Active Study Streak:* $streakDays Consecutive Days\n")
            }
            append("• 🔄 *Flashcards Mastered:* ${report.flashcardsReviewed} reviews\n\n")

            if (options.includeSubjects && subjects.isNotEmpty()) {
                append("📚 *Subject-wise Performance:*\n")
                subjects.forEach { item ->
                    val status = when {
                        item.accuracy >= 75.0 -> "⭐ Strong"
                        item.accuracy >= 60.0 -> "✓ Good"
                        else -> "⚠️ Needs Practice"
                    }
                    append("• *${item.subject}:* ${String.format(Locale.US, "%.1f", item.accuracy)}% ($status)\n")
                }
                append("\n")
            }

            if (options.includeRecommendations) {
                if (report.weaknesses.isNotEmpty()) {
                    append("💡 *Faculty Academic Recommendation:*\n")
                    append("Please ensure $studentName revises ${report.weaknesses.joinToString(", ")}. Practicing questions in the Mistake Bank daily will reinforce key concepts.\n\n")
                } else if (report.testsAttempted > 0) {
                    append("💡 *Faculty Academic Recommendation:*\n")
                    append("Outstanding consistency this week! $studentName is performing with great rigor. Continue this momentum into the next assessment cycle.\n\n")
                }
            }

            append("══════════════════════════════\n")
            append("📍 *Expert Classes Rourkela*\n")
            append("_Learn Today. Lead Tomorrow._\n")
            append("📞 Helpline / Faculty Desk: +91 94370 00000")
        }
    }
}
