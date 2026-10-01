package com.example.expertclasses.ui.quiz

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.expertclasses.data.model.LeaderboardEntry
import com.example.expertclasses.data.model.TestLeaderboardSummary
import com.example.expertclasses.data.model.TestResult
import com.example.expertclasses.data.repository.FirestoreRepository
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class LeaderboardUiState(
    val isLoading: Boolean = true,
    val summary: TestLeaderboardSummary = TestLeaderboardSummary(),
    val error: String? = null
)

class LeaderboardViewModel(
    private val repository: FirestoreRepository = FirestoreRepository()
) : ViewModel() {

    private val _uiState = MutableStateFlow(LeaderboardUiState())
    val uiState: StateFlow<LeaderboardUiState> = _uiState.asStateFlow()

    private var activeTestId: String = ""

    fun loadLeaderboard(testId: String, testTitle: String = "") {
        if (testId.isBlank()) return
        activeTestId = testId
        _uiState.update { it.copy(isLoading = true, error = null) }

        val currentUid = Firebase.auth.currentUser?.uid ?: ""

        viewModelScope.launch {
            repository.getTestLeaderboard(testId)
                .catch { e ->
                    _uiState.update { it.copy(isLoading = false, error = e.localizedMessage ?: "Failed to load leaderboard") }
                }
                .collect { results ->
                    val summary = processResults(testId, testTitle, currentUid, results)
                    _uiState.update {
                        it.copy(
                            isLoading = false,
                            summary = summary,
                            error = null
                        )
                    }
                }
        }
    }

    private fun processResults(
        testId: String,
        testTitle: String,
        currentUid: String,
        results: List<TestResult>
    ): TestLeaderboardSummary {
        // Exclude revision attempts from the official leaderboard calculations
        val benchmarkResults = results.filter { !it.isRevision }
        if (benchmarkResults.isEmpty()) {
            return TestLeaderboardSummary(testId = testId, testTitle = testTitle)
        }

        // Keep highest score attempt per student (and earlier submittedAt for ties)
        val bestAttemptsByUser = benchmarkResults
            .groupBy { it.userId }
            .mapValues { (_, userResults) ->
                userResults.sortedWith(
                    compareByDescending<TestResult> { it.score }
                        .thenBy { it.submittedAt }
                ).first()
            }
            .values
            .toList()

        // Separate non-cheated and cheated
        val validAttempts = bestAttemptsByUser.filter { !it.cheated }
        val cheatedAttempts = bestAttemptsByUser.filter { it.cheated }

        // Sort valid: score descending, then submittedAt ascending
        val sortedValid = validAttempts.sortedWith(
            compareByDescending<TestResult> { it.score }
                .thenBy { it.submittedAt }
        )

        val totalStudents = bestAttemptsByUser.size

        // Build entries with rank and NTA/JEE percentile formula
        // Percentile = (Candidates with score <= studentScore / Total Candidates) * 100
        val entries = mutableListOf<LeaderboardEntry>()

        sortedValid.forEachIndexed { index, r ->
            val rank = index + 1
            val countLessOrEqual = sortedValid.count { it.score <= r.score }
            val percentile = if (totalStudents > 0) {
                (countLessOrEqual.toDouble() / totalStudents.toDouble()) * 100.0
            } else 100.0

            entries.add(
                LeaderboardEntry(
                    rank = rank,
                    userId = r.userId,
                    studentName = r.studentName.ifBlank { "Student ${rank}" },
                    score = r.score,
                    totalMarks = r.totalMarks,
                    correctCount = r.correctCount,
                    wrongCount = r.wrongCount,
                    totalQuestions = r.totalQuestions,
                    percentile = percentile,
                    submittedAt = r.submittedAt,
                    cheated = false,
                    isCurrentUser = r.userId == currentUid
                )
            )
        }

        // Append cheated attempts at bottom with rank 0 or flagged
        cheatedAttempts.forEach { r ->
            entries.add(
                LeaderboardEntry(
                    rank = entries.size + 1,
                    userId = r.userId,
                    studentName = r.studentName.ifBlank { "Student" },
                    score = r.score,
                    totalMarks = r.totalMarks,
                    correctCount = r.correctCount,
                    wrongCount = r.wrongCount,
                    totalQuestions = r.totalQuestions,
                    percentile = 0.0,
                    submittedAt = r.submittedAt,
                    cheated = true,
                    isCurrentUser = r.userId == currentUid
                )
            )
        }

        val currentUserEntry = entries.find { it.isCurrentUser }
        val avgScore = if (sortedValid.isNotEmpty()) sortedValid.map { it.score }.average() else 0.0
        val highestScore = if (sortedValid.isNotEmpty()) sortedValid.maxOf { it.score } else 0.0
        val effectiveTitle = testTitle.ifBlank { results.firstOrNull()?.testTitle ?: "Test" }

        return TestLeaderboardSummary(
            testId = testId,
            testTitle = effectiveTitle,
            totalParticipants = totalStudents,
            highestScore = highestScore,
            averageScore = avgScore,
            currentUserRank = currentUserEntry?.rank ?: 0,
            currentUserPercentile = currentUserEntry?.percentile ?: 0.0,
            entries = entries
        )
    }
}
