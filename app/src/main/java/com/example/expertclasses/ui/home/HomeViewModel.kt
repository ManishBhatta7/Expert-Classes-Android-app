package com.example.expertclasses.ui.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.expertclasses.ExpertClassesApp
import com.example.expertclasses.data.local.OfflineSyncManager
import com.example.expertclasses.data.model.*
import com.example.expertclasses.data.network.ConnectivityObserver
import com.example.expertclasses.data.repository.FirestoreRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import com.google.firebase.Firebase
import com.google.firebase.auth.auth

class HomeViewModel : ViewModel() {
    private val repository = FirestoreRepository()
    private val offlineSyncManager = OfflineSyncManager.getInstance()

    val tests: StateFlow<List<Test>> = repository.getTests()
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = emptyList()
        )

    val testResults: StateFlow<List<TestResult>> = repository.getTestResults()
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = emptyList()
        )

    val studyMaterials: StateFlow<List<StudyMaterial>> = repository.getStudyMaterials()
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = emptyList()
        )

    val videos: StateFlow<List<Video>> = repository.getVideos()
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = emptyList()
        )

    val resources: StateFlow<List<Resource>> = repository.getResources()
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = emptyList()
        )

    val studyStreak: StateFlow<StudyStreak> = repository.getStudyStreak()
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = StudyStreak()
        )

    val isOnline: StateFlow<Boolean> = ConnectivityObserver.observeNetwork(ExpertClassesApp.instance)
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = ConnectivityObserver.isOnline(ExpertClassesApp.instance)
        )

    val downloadedTestIds: StateFlow<Set<String>> = offlineSyncManager.downloadedTestIds

    val isSyncing: StateFlow<Boolean> = offlineSyncManager.isSyncing

    val pendingCount: StateFlow<Int> = offlineSyncManager.pendingCount

    private val _downloadingTestIds = MutableStateFlow<Set<String>>(emptySet())
    val downloadingTestIds: StateFlow<Set<String>> = _downloadingTestIds.asStateFlow()

    fun downloadTest(test: Test, onComplete: (Boolean) -> Unit = {}) {
        viewModelScope.launch {
            _downloadingTestIds.value = _downloadingTestIds.value + test.id
            val success = offlineSyncManager.downloadTest(test)
            _downloadingTestIds.value = _downloadingTestIds.value - test.id
            onComplete(success)
        }
    }

    fun deleteDownloadedTest(testId: String) {
        offlineSyncManager.deleteDownloadedTest(testId)
    }

    fun syncPendingResults() {
        viewModelScope.launch {
            offlineSyncManager.syncPendingResults()
        }
    }

    val dailyQuestion: StateFlow<DailyQuestion?> = repository.getDailyQuestion()
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = null
        )

    private val _dailyAttempt = MutableStateFlow<DailyQuestionAttempt?>(null)
    val dailyAttempt: StateFlow<DailyQuestionAttempt?> = _dailyAttempt.asStateFlow()

    init {
        viewModelScope.launch {
            dailyQuestion.collect { q ->
                if (q != null) {
                    _dailyAttempt.value = repository.getDailyAttempt(q.id)
                } else {
                    _dailyAttempt.value = null
                }
            }
        }
    }

    fun submitDailyAttempt(question: DailyQuestion, selectedOption: Int) {
        val isCorrect = selectedOption == question.correctAnswer
        val attempt = DailyQuestionAttempt(
            questionId = question.id,
            date = question.date,
            selectedOption = selectedOption,
            isCorrect = isCorrect,
            attemptedAt = System.currentTimeMillis()
        )
        _dailyAttempt.value = attempt
        viewModelScope.launch {
            repository.saveDailyQuestionAttempt(attempt)
        }
    }

    val starredQuestionIds: StateFlow<Set<String>> = repository.getStarredQuestions(Firebase.auth.currentUser?.uid ?: "")
        .map { list -> list.map { it.questionId }.toSet() }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = emptySet()
        )

    fun toggleStarDailyQuestion(dailyQuestion: DailyQuestion) {
        val uid = Firebase.auth.currentUser?.uid ?: "offline_user"
        val qId = dailyQuestion.id.ifBlank { "daily_${dailyQuestion.date}" }
        val isCurrentlyStarred = starredQuestionIds.value.contains(qId)
        viewModelScope.launch {
            if (isCurrentlyStarred) {
                repository.unstarQuestion(uid, qId)
            } else {
                val starredQ = StarredQuestion(
                    id = "${uid}_$qId",
                    userId = uid,
                    testId = "daily_challenge",
                    testTitle = "Daily Practice Challenge",
                    questionId = qId,
                    subject = dailyQuestion.subject.ifBlank { "General" },
                    questionText = dailyQuestion.text,
                    options = dailyQuestion.options,
                    correctAnswer = dailyQuestion.correctAnswer,
                    modelAnswer = dailyQuestion.explanation,
                    starredAt = System.currentTimeMillis()
                )
                repository.starQuestion(starredQ)
            }
        }
    }
}
