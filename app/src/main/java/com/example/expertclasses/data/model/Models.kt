package com.example.expertclasses.data.model

data class Test(
    val id: String = "",
    val title: String = "",
    val subject: String = "",
    val className: String = "",
    val duration: Int = 0,
    val totalMarks: Int = 0,
    val batchIds: List<String> = emptyList(),
    val status: String = "published",
    val questionCount: Int = 0,
    val dueDate: Long = 0L
)

data class Question(
    val id: String = "",
    val text: String = "",
    val type: String = "mcq",
    val options: List<String> = emptyList(),
    val correctAnswer: Int = 0,
    val modelAnswer: String = "",
    val marks: Int = 1,
    val negativeMarks: Double = 0.0,
    val order: Int = 0,
    val imageUrl: String? = null,
    val topic: String = "",
    val difficulty: String = "Medium",
    val isHighYield: Boolean = false,
    val examIqTip: String = "",
    val examTarget: String = "JEE / NEET",
    val pyqYear: String = ""
)

data class TestResult(
    val id: String = "",
    val testId: String = "",
    val testTitle: String = "",
    val subject: String = "",
    val userId: String = "",
    val studentName: String = "",
    val studentPhone: String = "",
    val score: Double = 0.0,
    val totalMarks: Int = 0,
    val correctCount: Int = 0,
    val wrongCount: Int = 0,
    val unansweredCount: Int = 0,
    val totalQuestions: Int = 0,
    val answers: Map<String, Int> = emptyMap(),
    val subjectiveAnswers: Map<String, String> = emptyMap(),
    val answerSheets: Map<String, String> = emptyMap(),
    val questionTimeSpent: Map<String, Int> = emptyMap(),
    val flaggedQuestions: List<Int> = emptyList(),
    val submittedAt: Long = 0L,
    val cheated: Boolean = false,
    val autoSubmitted: Boolean = false,
    val isRevision: Boolean = false,
    val wrongQuestionIds: List<String> = emptyList(),
    val graded: Boolean = false,
    val mcqScore: Double = 0.0,
    val subjectiveScore: Double = 0.0,
    val subjectiveScores: Map<String, Double> = emptyMap(),
    val subjectiveFeedbacks: Map<String, String> = emptyMap()
)

data class QuizLaunchConfig(
    val test: Test = Test(),
    val isRevisionMode: Boolean = false,
    val targetQuestionIds: List<String> = emptyList(),
    val customQuestions: List<Question> = emptyList()
)

data class StarredQuestion(
    val id: String = "",
    val userId: String = "",
    val testId: String = "",
    val testTitle: String = "",
    val questionId: String = "",
    val subject: String = "",
    val questionText: String = "",
    val options: List<String> = emptyList(),
    val correctAnswer: Int = 0,
    val modelAnswer: String = "",
    val imageUrl: String? = null,
    val starredAt: Long = 0L
)

data class LeaderboardEntry(
    val rank: Int = 0,
    val userId: String = "",
    val studentName: String = "",
    val score: Double = 0.0,
    val totalMarks: Int = 0,
    val correctCount: Int = 0,
    val wrongCount: Int = 0,
    val totalQuestions: Int = 0,
    val percentile: Double = 0.0,
    val submittedAt: Long = 0L,
    val cheated: Boolean = false,
    val isCurrentUser: Boolean = false
)

data class TestLeaderboardSummary(
    val testId: String = "",
    val testTitle: String = "",
    val totalParticipants: Int = 0,
    val highestScore: Double = 0.0,
    val averageScore: Double = 0.0,
    val currentUserRank: Int = 0,
    val currentUserPercentile: Double = 0.0,
    val entries: List<LeaderboardEntry> = emptyList()
)

data class Batch(
    val id: String = "",
    val name: String = "",
    val className: String = "",
    val board: String = "",
    val subject: String? = null
)

data class StudyMaterial(
    val id: String = "",
    val title: String = "",
    val type: String = "pdf",
    val url: String = "",
    val subject: String = "General",
    val batchIds: List<String> = emptyList()
)

data class Video(
    val id: String = "",
    val title: String = "",
    val youtubeId: String = "",
    val thumbnailUrl: String = "",
    val subject: String = "",
    val batchIds: List<String> = emptyList()
)

data class Resource(
    val id: String = "",
    val title: String = "",
    val content: String = "",
    val date: String = "",
    val batchIds: List<String> = emptyList(),
    val category: String = "announcement",
    val testId: String = "",
    val isUrgent: Boolean = false,
    val createdAt: Long = 0L
)

data class Flashcard(
    val id: String = "",
    val front: String = "",
    val back: String = "",
    val subject: String = "General",
    val batchId: String = "",
    val testId: String = "",
    val questionId: String = "",
    val createdBy: String = "admin",
    val explanation: String = ""
)

data class FlashcardProgress(
    val cardId: String = "",
    val nextReviewAt: Long = 0L,
    val interval: Int = 1,
    val easeFactor: Double = 2.5,
    val repetitions: Int = 0,
    val lastReviewedAt: Long = 0L
)

data class WeeklyReport(
    val id: String = "",
    val studentId: String = "",
    val studentName: String = "",
    val weekStart: Long = 0L,
    val weekEnd: Long = 0L,
    val testsAttempted: Int = 0,
    val avgScore: Double = 0.0,
    val accuracy: Double = 0.0,
    val strengths: List<String> = emptyList(),
    val weaknesses: List<String> = emptyList(),
    val totalQuestionsSolved: Int = 0,
    val correctCount: Int = 0,
    val wrongCount: Int = 0,
    val flashcardsReviewed: Int = 0,
    val subjectAccuracies: Map<String, Double> = emptyMap(),
    val streakDays: Int = 0,
    val letterGrade: String = "A",
    val gradeRemark: String = "Strong Performance",
    val parentViewed: Boolean = false
)

data class DayActivity(
    val dayLabel: String = "",
    val dateStr: String = "",
    val isCompleted: Boolean = false,
    val isToday: Boolean = false
)

data class StudyStreak(
    val currentStreak: Int = 0,
    val longestStreak: Int = 0,
    val todayQuestionsSolved: Int = 0,
    val dailyTarget: Int = 15,
    val isGoalCompleted: Boolean = false,
    val weekDays: List<DayActivity> = emptyList()
)

data class DailyQuestion(
    val id: String = "",
    val date: String = "",
    val subject: String = "",
    val targetExam: String = "JEE Main",
    val text: String = "",
    val options: List<String> = emptyList(),
    val correctAnswer: Int = 0,
    val explanation: String = "",
    val createdAt: Long = 0L
)

data class DailyQuestionAttempt(
    val questionId: String = "",
    val date: String = "",
    val selectedOption: Int = -1,
    val isCorrect: Boolean = false,
    val attemptedAt: Long = 0L
)

data class Formula(
    val id: String = "",
    val name: String = "",
    val subject: String = "",
    val topic: String = "",
    val latex: String = "",
    val explanation: String = "",
    val variables: Map<String, String> = emptyMap(),
    val isPinned: Boolean = false,
    val order: Int = 0
)


