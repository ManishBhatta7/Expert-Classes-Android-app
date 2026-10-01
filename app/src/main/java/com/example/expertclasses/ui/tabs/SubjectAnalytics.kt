package com.example.expertclasses.ui.tabs

import com.example.expertclasses.data.model.TestResult
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

enum class MasteryTier {
    MASTERED,   // >= 80%
    PROFICIENT, // 65% - 79%
    NEEDS_FOCUS // < 65%
}

data class SubjectStats(
    val subject: String,
    val accuracy: Double, // 0.0 to 100.0
    val correctCount: Int,
    val wrongCount: Int,
    val unansweredCount: Int,
    val totalQuestions: Int,
    val testsAttempted: Int,
    val avgTimeSeconds: Int,
    val masteryTier: MasteryTier
)

data class TestTrajectoryPoint(
    val testTitle: String,
    val subject: String,
    val scorePercent: Int,
    val dateStr: String
)

data class RadarAxis(
    val subject: String,
    val valuePercent: Float // 0.0f to 100.0f
)

object SubjectAnalyticsCalculator {

    fun calculateSubjectStats(results: List<TestResult>): List<SubjectStats> {
        if (results.isEmpty()) return emptyList()

        val grouped = results.groupBy {
            val s = it.subject.trim()
            if (s.isEmpty()) "General" else s
        }

        return grouped.map { (subject, list) ->
            val totalCorrect = list.sumOf { it.correctCount }
            val totalWrong = list.sumOf { it.wrongCount }
            val totalUnanswered = list.sumOf { it.unansweredCount }
            val totalQuestions = list.sumOf {
                if (it.totalQuestions > 0) it.totalQuestions
                else (it.correctCount + it.wrongCount + it.unansweredCount).coerceAtLeast(it.answers.size)
            }

            val accuracy = if (totalQuestions > 0) {
                (totalCorrect.toDouble() / totalQuestions.toDouble()) * 100.0
            } else {
                val scoreSum = list.sumOf { it.score }
                val marksSum = list.sumOf { it.totalMarks }
                if (marksSum > 0) (scoreSum / marksSum) * 100.0 else 0.0
            }

            var totalTime = 0
            var timeEntryCount = 0
            for (r in list) {
                for ((_, sec) in r.questionTimeSpent) {
                    if (sec > 0) {
                        totalTime += sec
                        timeEntryCount++
                    }
                }
            }
            val avgTimeSec = if (timeEntryCount > 0) totalTime / timeEntryCount else 45

            val tier = when {
                accuracy >= 80.0 -> MasteryTier.MASTERED
                accuracy >= 65.0 -> MasteryTier.PROFICIENT
                else -> MasteryTier.NEEDS_FOCUS
            }

            SubjectStats(
                subject = subject,
                accuracy = Math.round(accuracy * 10.0) / 10.0,
                correctCount = totalCorrect,
                wrongCount = totalWrong,
                unansweredCount = totalUnanswered,
                totalQuestions = totalQuestions,
                testsAttempted = list.size,
                avgTimeSeconds = avgTimeSec,
                masteryTier = tier
            )
        }.sortedByDescending { it.accuracy }
    }

    fun calculateTrajectory(results: List<TestResult>, limit: Int = 5): List<TestTrajectoryPoint> {
        val sdf = SimpleDateFormat("dd MMM", Locale.getDefault())
        return results
            .sortedBy { it.submittedAt }
            .takeLast(limit)
            .map { r ->
                val percent = if (r.totalMarks > 0) {
                    ((r.score / r.totalMarks) * 100).toInt().coerceIn(0, 100)
                } else 0
                val dateStr = if (r.submittedAt > 0) sdf.format(Date(r.submittedAt)) else "Recent"
                TestTrajectoryPoint(
                    testTitle = r.testTitle.ifBlank { "Test" },
                    subject = r.subject.ifBlank { "All" },
                    scorePercent = percent,
                    dateStr = dateStr
                )
            }
    }

    fun calculateRadarData(stats: List<SubjectStats>): List<RadarAxis> {
        if (stats.isEmpty()) return emptyList()

        // If we have at least 3 subjects, return them all
        // If we have fewer than 3 (e.g. only Physics and Chemistry), add placeholders or pad to 3 for geometric radar polygon
        val canonicalSubjects = listOf("Physics", "Chemistry", "Mathematics", "Biology")
        val statMap = stats.associateBy { it.subject.lowercase(Locale.ROOT) }

        if (stats.size >= 3) {
            return stats.take(6).map {
                RadarAxis(subject = it.subject, valuePercent = it.accuracy.toFloat())
            }
        }

        // Return canonical 3 (Physics, Chemistry, Mathematics)
        return listOf("Physics", "Chemistry", "Mathematics").map { subj ->
            val match = statMap[subj.lowercase(Locale.ROOT)]
            RadarAxis(
                subject = subj,
                valuePercent = match?.accuracy?.toFloat() ?: 0f
            )
        }
    }
}
