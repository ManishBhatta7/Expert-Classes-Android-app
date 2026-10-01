package com.example.expertclasses.data.model

data class ExamDrillTopic(
    val id: String = "",
    val title: String = "",
    val subject: String = "",
    val examTarget: String = "JEE / NEET",
    val weightage: String = "",
    val isHighYield: Boolean = true,
    val description: String = "",
    val questions: List<Question> = emptyList()
)

data class ExamIqReadiness(
    val scorePercentage: Int = 0,
    val readinessTitle: String = "",
    val speedRating: String = "",
    val feedback: String = "",
    val highYieldMastery: String = ""
)
