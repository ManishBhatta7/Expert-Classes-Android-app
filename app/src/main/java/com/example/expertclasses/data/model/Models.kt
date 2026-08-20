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
    val questionCount: Int = 0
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
    val imageUrl: String? = null
)

data class TestResult(
    val id: String = "",
    val testId: String = "",
    val testTitle: String = "",
    val subject: String = "",
    val userId: String = "",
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
    val cheated: Boolean = false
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
    val batchIds: List<String> = emptyList()
)

data class ChatMessage(
    val id: String = "",
    val senderId: String = "",
    val senderName: String = "",
    val text: String = "",
    val timestamp: Long = 0L,
    val imageUrl: String? = null,
    val audioUrl: String? = null,
    val isSentToServer: Boolean = true
)

data class ChatConversation(
    val studentId: String = "",
    val studentName: String = "",
    val studentEmail: String = "",
    val lastMessage: String = "",
    val lastMessageAt: Long = 0L,
    val unreadByAdmin: Boolean = false,
    val unreadByStudent: Boolean = false,
    val adminLastReadTime: Long = 0L
)
