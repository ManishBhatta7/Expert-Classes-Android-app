package com.example.expertclasses.ui.quiz

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.expertclasses.data.model.Flashcard
import com.example.expertclasses.data.model.Question
import com.example.expertclasses.data.model.StarredQuestion
import com.example.expertclasses.data.model.Test
import com.example.expertclasses.data.model.TestResult
import com.example.expertclasses.data.repository.FirestoreRepository
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

data class QuizUiState(
    val isLoading: Boolean = true,
    val test: Test = Test(),
    val questions: List<Question> = emptyList(),
    val currentIndex: Int = 0,
    val answers: MutableMap<Int, Int> = mutableMapOf(), // questionIndex -> selectedOption
    val subjectiveAnswers: Map<Int, String> = emptyMap(), // questionIndex -> subjectiveText
    val uploadedAnswerSheets: Map<Int, String> = emptyMap(), // questionIndex -> downloadUrl
    val uploadingQuestions: Set<Int> = emptySet(), // questionIndexes currently uploading
    val attemptCount: Int = 0,
    val maxAttempts: Int = 3,
    val timeRemainingSeconds: Int = 0,
    val totalDurationSeconds: Int = 0, // Original total time for progress bar calculation
    val isSubmitted: Boolean = false,
    val isAutoSubmitted: Boolean = false, // True when time expired and test auto-submitted
    val result: TestResult? = null,
    val error: String? = null,
    val uploadError: String? = null,
    val outOfAppCount: Int = 0,
    val questionTimeSpent: Map<Int, Int> = emptyMap(),
    val flaggedQuestions: Set<Int> = emptySet(),
    val tickSoundPlayed: Boolean = false, // True after 60-second warning tick triggered
    val isRevisionMode: Boolean = false,
    val targetQuestionCount: Int = 0,
    val originalTotalMarks: Int = 0,
    val starredQuestionIds: Set<String> = emptySet()
)

class QuizViewModel(application: android.app.Application) : androidx.lifecycle.AndroidViewModel(application) {
    private val repository = FirestoreRepository()
    private val _state = MutableStateFlow(QuizUiState())
    val state: StateFlow<QuizUiState> = _state.asStateFlow()
    
    private var timerJob: Job? = null

    fun loadTest(
        test: Test,
        isRevisionMode: Boolean = false,
        targetQuestionIds: List<String> = emptyList(),
        customQuestions: List<Question> = emptyList()
    ) {
        viewModelScope.launch {
            _state.value = QuizUiState() // Reset state fully on load
            
            val attemptCount = if (customQuestions.isNotEmpty()) 0 else repository.getAttemptCount(test.id)
            if (!isRevisionMode && attemptCount >= 3) {
                _state.update { it.copy(isLoading = false, error = "Maximum attempts reached. Only 3 attempts allowed per test.") }
                return@launch
            }

            val allQuestions = if (customQuestions.isNotEmpty()) customQuestions else repository.getQuestions(test.id)
            if (allQuestions.isEmpty()) {
                _state.update { it.copy(isLoading = false, error = "No questions found for this test.") }
                return@launch
            }
            
            // If in revision mode and specific target weak questions were requested, filter to them
            val questions = if (isRevisionMode && targetQuestionIds.isNotEmpty()) {
                val filtered = allQuestions.filter { q ->
                    targetQuestionIds.contains(q.id) || targetQuestionIds.contains("q_${q.order}")
                }
                if (filtered.isNotEmpty()) filtered else allQuestions
            } else {
                allQuestions
            }
            
            // Adjust duration proportionally for revision drills if filtered
            val durationMinutes = if (isRevisionMode && questions.size < allQuestions.size) {
                maxOf(3, (test.duration * questions.size) / maxOf(1, allQuestions.size))
            } else {
                test.duration
            }
            val totalSecs = durationMinutes * 60

            _state.update {
                it.copy(
                    isLoading = true,
                    test = test,
                    timeRemainingSeconds = totalSecs,
                    totalDurationSeconds = totalSecs,
                    isRevisionMode = isRevisionMode,
                    targetQuestionCount = questions.size,
                    originalTotalMarks = test.totalMarks
                )
            }
            
            // Scramble (shuffle) questions if this is a re-attempt (attemptCount > 0 or revision mode)
            val finalQuestions = if (attemptCount > 0 || isRevisionMode) questions.shuffled() else questions
            
            val uid = Firebase.auth.currentUser?.uid ?: ""
            val existingStarred = if (uid.isNotBlank()) {
                repository.getStarredQuestionIds(uid)
            } else emptySet()

            _state.update { it.copy(
                isLoading = false, 
                questions = finalQuestions,
                attemptCount = attemptCount,
                starredQuestionIds = existingStarred
            ) }
            
            if (!isRevisionMode) {
                loadBackupState(getApplication(), test.id)
            }
            startTimer()
        }
    }

    fun toggleStarQuestion(questionIndex: Int) {
        val currentState = _state.value
        val question = currentState.questions.getOrNull(questionIndex) ?: return
        val qId = question.id.ifBlank { "q_$questionIndex" }
        val uid = Firebase.auth.currentUser?.uid ?: "offline_user"

        val isCurrentlyStarred = currentState.starredQuestionIds.contains(qId)
        val newStarred = currentState.starredQuestionIds.toMutableSet()

        if (isCurrentlyStarred) {
            newStarred.remove(qId)
            _state.update { it.copy(starredQuestionIds = newStarred) }
            viewModelScope.launch {
                repository.unstarQuestion(uid, qId)
            }
        } else {
            newStarred.add(qId)
            _state.update { it.copy(starredQuestionIds = newStarred) }
            val starredQ = StarredQuestion(
                id = "${uid}_$qId",
                userId = uid,
                testId = currentState.test.id,
                testTitle = currentState.test.title,
                questionId = qId,
                subject = currentState.test.subject.ifBlank { "General" },
                questionText = question.text,
                options = question.options,
                correctAnswer = question.correctAnswer,
                modelAnswer = question.modelAnswer,
                imageUrl = question.imageUrl,
                starredAt = System.currentTimeMillis()
            )
            viewModelScope.launch {
                repository.starQuestion(starredQ)
            }
        }
    }

    private fun startTimer() {
        timerJob?.cancel()
        timerJob = viewModelScope.launch {
            while (_state.value.timeRemainingSeconds > 0 && !_state.value.isSubmitted) {
                delay(1000)
                var timeRemaining = 0
                _state.update { state ->
                    val newTime = state.timeRemainingSeconds - 1
                    timeRemaining = newTime
                    val newTimeSpent = state.questionTimeSpent.toMutableMap()
                    val currentIndex = state.currentIndex
                    newTimeSpent[currentIndex] = (newTimeSpent[currentIndex] ?: 0) + 1
                    // Trigger tick sound notification when exactly 60 seconds remain
                    val shouldTriggerTick = !state.tickSoundPlayed && newTime <= 60 && newTime > 0
                    state.copy(
                        timeRemainingSeconds = newTime,
                        questionTimeSpent = newTimeSpent,
                        tickSoundPlayed = state.tickSoundPlayed || shouldTriggerTick
                    )
                }
                if (timeRemaining % 5 == 0) {
                    saveBackupState(getApplication())
                }
            }
            if (!_state.value.isSubmitted && _state.value.timeRemainingSeconds <= 0) {
                _state.update { it.copy(isAutoSubmitted = true) }
                submitTest()
            }
        }
    }

    fun selectAnswer(questionIndex: Int, optionIndex: Int) {
        _state.update { state ->
            val newAnswers = state.answers.toMutableMap()
            if (newAnswers[questionIndex] == optionIndex) {
                newAnswers.remove(questionIndex) // deselect
            } else {
                newAnswers[questionIndex] = optionIndex
            }
            state.copy(answers = newAnswers)
        }
        saveBackupState(getApplication())
    }

    fun clearAnswer(questionIndex: Int) {
        _state.update { state ->
            val newAnswers = state.answers.toMutableMap()
            newAnswers.remove(questionIndex)
            state.copy(answers = newAnswers)
        }
        saveBackupState(getApplication())
    }

    fun enterSubjectiveAnswer(questionIndex: Int, answerText: String) {
        _state.update { state ->
            val newSubjectiveAnswers = state.subjectiveAnswers.toMutableMap()
            newSubjectiveAnswers[questionIndex] = answerText
            state.copy(subjectiveAnswers = newSubjectiveAnswers)
        }
        saveBackupState(getApplication())
    }

    fun goToQuestion(index: Int) {
        if (index in _state.value.questions.indices) {
            _state.update { it.copy(currentIndex = index) }
        }
    }

    fun nextQuestion() {
        goToQuestion(_state.value.currentIndex + 1)
    }

    fun previousQuestion() {
        goToQuestion(_state.value.currentIndex - 1)
    }

    fun submitTest() {
        timerJob?.cancel()
        val currentState = _state.value
        val questions = currentState.questions
        val answers = currentState.answers
        val subjectiveAnswers = currentState.subjectiveAnswers
        
        var score = 0.0
        var correctCount = 0
        var wrongCount = 0
        var unansweredCount = 0
        val wrongQuestions = mutableListOf<Pair<Question, Int>>() // Pair of Question and selected wrong option

        questions.forEachIndexed { index, question ->
            if (question.type == "subjective") {
                val ans = subjectiveAnswers[index]
                if (ans.isNullOrBlank()) {
                    unansweredCount++
                }
            } else {
                val selected = answers[index]
                if (selected == null) {
                    unansweredCount++
                } else if (selected == question.correctAnswer) {
                    correctCount++
                    score += question.marks
                } else {
                    wrongCount++
                    score -= question.negativeMarks
                    wrongQuestions.add(Pair(question, selected))
                }
            }
        }

        val totalMarks = questions.sumOf { it.marks }
        val answersMap = answers.mapKeys { it.key.toString() }
        val subjectiveAnswersMap = subjectiveAnswers.mapKeys { it.key.toString() }
        val uploadedAnswerSheetsMap = currentState.uploadedAnswerSheets.mapKeys { it.key.toString() }
        val timeSpentMap = currentState.questionTimeSpent.mapKeys { entry ->
            questions.getOrNull(entry.key)?.id ?: entry.key.toString()
        }

        val wrongQuestionIds = wrongQuestions.map { it.first.id.ifBlank { "q_${it.first.order}" } }

        val result = TestResult(
            testId = currentState.test.id,
            testTitle = currentState.test.title,
            subject = currentState.test.subject,
            score = score,
            totalMarks = totalMarks,
            correctCount = correctCount,
            wrongCount = wrongCount,
            unansweredCount = unansweredCount,
            totalQuestions = questions.size,
            answers = answersMap,
            subjectiveAnswers = subjectiveAnswersMap,
            answerSheets = uploadedAnswerSheetsMap,
            questionTimeSpent = timeSpentMap,
            flaggedQuestions = currentState.flaggedQuestions.toList(),
            cheated = currentState.outOfAppCount >= 3,
            autoSubmitted = currentState.isAutoSubmitted,
            isRevision = currentState.isRevisionMode,
            wrongQuestionIds = wrongQuestionIds
        )

        _state.update { it.copy(isSubmitted = true, result = result) }
        clearBackupState(getApplication(), currentState.test.id)

        val user = Firebase.auth.currentUser
        val uid = user?.uid ?: ""

        viewModelScope.launch {
            try {
                repository.submitTestResult(result)
            } catch (_: Exception) {
                // Result saved locally in state even if upload fails
            }

            // Automatic Mistake Bank: create flashcards for incorrectly answered questions
            if (uid.isNotBlank() && wrongQuestions.isNotEmpty()) {
                val letters = listOf("A", "B", "C", "D", "E", "F")
                wrongQuestions.forEachIndexed { idx, (question, selectedOpt) ->
                    try {
                        val correctLetter = letters.getOrNull(question.correctAnswer) ?: "?"
                        val correctText = question.options.getOrNull(question.correctAnswer) ?: ""
                        val selectedLetter = letters.getOrNull(selectedOpt) ?: "?"
                        val selectedText = question.options.getOrNull(selectedOpt) ?: ""

                        val backContent = buildString {
                            append("✓ Correct Answer: ($correctLetter) $correctText\n\n")
                            append("❌ Your Answer in Test: ($selectedLetter) $selectedText")
                        }

                        val explanationContent = question.modelAnswer.ifBlank { "" }
                        val qId = question.id.ifBlank { "q_$idx" }
                        val cardId = "mistake_${currentState.test.id}_$qId"

                        val card = Flashcard(
                            id = cardId,
                            front = question.text,
                            back = backContent,
                            explanation = explanationContent,
                            subject = currentState.test.subject.ifBlank { "General" },
                            testId = currentState.test.id,
                            questionId = qId,
                            createdBy = "mistake_bank",
                            batchId = currentState.test.batchIds.firstOrNull() ?: ""
                        )

                        repository.addMistakeFlashcard(uid, card)
                    } catch (_: Exception) {
                        // continue processing next mistake
                    }
                }
            }
        }
    }

    fun userLeftApp() {
        if (_state.value.isSubmitted || _state.value.isLoading) return
        
        _state.update { state ->
            val newCount = state.outOfAppCount + 1
            state.copy(outOfAppCount = newCount)
        }
    }

    fun toggleFlagQuestion(questionIndex: Int) {
        _state.update { state ->
            val newFlagged = state.flaggedQuestions.toMutableSet()
            if (newFlagged.contains(questionIndex)) {
                newFlagged.remove(questionIndex)
            } else {
                newFlagged.add(questionIndex)
            }
            state.copy(flaggedQuestions = newFlagged)
        }
        saveBackupState(getApplication())
    }

    private fun saveBackupState(application: android.app.Application) {
        viewModelScope.launch {
            try {
                val stateVal = _state.value
                val testId = stateVal.test.id
                if (testId.isBlank()) return@launch
                
                val sharedPref = application.getSharedPreferences("quiz_backup_prefs", android.content.Context.MODE_PRIVATE)
                val json = org.json.JSONObject().apply {
                    put("timeRemainingSeconds", stateVal.timeRemainingSeconds)
                    
                    val answersObj = org.json.JSONObject()
                    stateVal.answers.forEach { (k, v) -> answersObj.put(k.toString(), v) }
                    put("answers", answersObj)
                    
                    val subjObj = org.json.JSONObject()
                    stateVal.subjectiveAnswers.forEach { (k, v) -> subjObj.put(k.toString(), v) }
                    put("subjectiveAnswers", subjObj)
                    
                    val sheetsObj = org.json.JSONObject()
                    stateVal.uploadedAnswerSheets.forEach { (k, v) -> sheetsObj.put(k.toString(), v) }
                    put("uploadedAnswerSheets", sheetsObj)
                    
                    val timeSpentObj = org.json.JSONObject()
                    stateVal.questionTimeSpent.forEach { (k, v) -> timeSpentObj.put(k.toString(), v) }
                    put("questionTimeSpent", timeSpentObj)
                    
                    val flaggedArr = org.json.JSONArray()
                    stateVal.flaggedQuestions.forEach { flaggedArr.put(it) }
                    put("flaggedQuestions", flaggedArr)
                }
                
                sharedPref.edit().putString("backup_$testId", json.toString()).apply()
            } catch (e: Exception) {
                android.util.Log.e("QuizViewModel", "Error saving backup", e)
            }
        }
    }

    private fun loadBackupState(application: android.app.Application, testId: String): Boolean {
        try {
            val sharedPref = application.getSharedPreferences("quiz_backup_prefs", android.content.Context.MODE_PRIVATE)
            val jsonStr = sharedPref.getString("backup_$testId", null) ?: return false
            val json = org.json.JSONObject(jsonStr)
            
            val backupTime = json.optInt("timeRemainingSeconds", _state.value.timeRemainingSeconds)
            
            val backupAnswers = mutableMapOf<Int, Int>()
            val answersObj = json.optJSONObject("answers")
            answersObj?.keys()?.forEach { key ->
                backupAnswers[key.toInt()] = answersObj.getInt(key)
            }
            
            val backupSubj = mutableMapOf<Int, String>()
            val subjObj = json.optJSONObject("subjectiveAnswers")
            subjObj?.keys()?.forEach { key ->
                backupSubj[key.toInt()] = subjObj.getString(key)
            }
            
            val backupSheets = mutableMapOf<Int, String>()
            val sheetsObj = json.optJSONObject("uploadedAnswerSheets")
            sheetsObj?.keys()?.forEach { key ->
                backupSheets[key.toInt()] = sheetsObj.getString(key)
            }
            
            val backupTimeSpent = mutableMapOf<Int, Int>()
            val timeSpentObj = json.optJSONObject("questionTimeSpent")
            timeSpentObj?.keys()?.forEach { key ->
                backupTimeSpent[key.toInt()] = timeSpentObj.getInt(key)
            }
            
            val backupFlagged = mutableSetOf<Int>()
            val flaggedArr = json.optJSONArray("flaggedQuestions")
            if (flaggedArr != null) {
                for (i in 0 until flaggedArr.length()) {
                    backupFlagged.add(flaggedArr.getInt(i))
                }
            }
            
            _state.update { state ->
                state.copy(
                    timeRemainingSeconds = backupTime,
                    answers = backupAnswers,
                    subjectiveAnswers = backupSubj,
                    uploadedAnswerSheets = backupSheets,
                    questionTimeSpent = backupTimeSpent,
                    flaggedQuestions = backupFlagged
                )
            }
            return true
        } catch (e: Exception) {
            android.util.Log.e("QuizViewModel", "Error loading backup", e)
            return false
        }
    }

    private fun clearBackupState(application: android.app.Application, testId: String) {
        try {
            val sharedPref = application.getSharedPreferences("quiz_backup_prefs", android.content.Context.MODE_PRIVATE)
            sharedPref.edit().remove("backup_$testId").apply()
        } catch (_: Exception) {}
    }

    override fun onCleared() {
        super.onCleared()
        timerJob?.cancel()
    }
}
