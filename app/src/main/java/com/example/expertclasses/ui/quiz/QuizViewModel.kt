package com.example.expertclasses.ui.quiz

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.expertclasses.data.model.Question
import com.example.expertclasses.data.model.Test
import com.example.expertclasses.data.model.TestResult
import com.example.expertclasses.data.repository.FirestoreRepository
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import android.net.Uri
import android.content.ContentResolver
import android.webkit.MimeTypeMap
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
    val isSubmitted: Boolean = false,
    val result: TestResult? = null,
    val error: String? = null,
    val uploadError: String? = null,
    val outOfAppCount: Int = 0,
    val questionTimeSpent: Map<Int, Int> = emptyMap(),
    val flaggedQuestions: Set<Int> = emptySet()
)

class QuizViewModel(application: android.app.Application) : androidx.lifecycle.AndroidViewModel(application) {
    private val repository = FirestoreRepository()
    private val _state = MutableStateFlow(QuizUiState())
    val state: StateFlow<QuizUiState> = _state.asStateFlow()
    
    private var timerJob: Job? = null

    fun loadTest(test: Test) {
        viewModelScope.launch {
            _state.value = QuizUiState() // Reset state fully on load
            _state.update { it.copy(isLoading = true, test = test, timeRemainingSeconds = test.duration * 60) }
            
            val attemptCount = repository.getAttemptCount(test.id)
            if (attemptCount >= 3) {
                _state.update { it.copy(isLoading = false, error = "Maximum attempts reached. Only 3 attempts allowed per test.") }
                return@launch
            }

            val questions = repository.getQuestions(test.id)
            if (questions.isEmpty()) {
                _state.update { it.copy(isLoading = false, error = "No questions found for this test.") }
                return@launch
            }
            
            // Scramble (shuffle) questions if this is a re-attempt (attemptCount > 0)
            val finalQuestions = if (attemptCount > 0) questions.shuffled() else questions
            
            _state.update { it.copy(
                isLoading = false, 
                questions = finalQuestions,
                attemptCount = attemptCount
            ) }
            
            loadBackupState(getApplication(), test.id)
            startTimer()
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
                    state.copy(timeRemainingSeconds = newTime, questionTimeSpent = newTimeSpent)
                }
                if (timeRemaining % 5 == 0) {
                    saveBackupState(getApplication())
                }
            }
            if (!_state.value.isSubmitted && _state.value.timeRemainingSeconds <= 0) {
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

    fun enterSubjectiveAnswer(questionIndex: Int, answerText: String) {
        _state.update { state ->
            val newSubjectiveAnswers = state.subjectiveAnswers.toMutableMap()
            newSubjectiveAnswers[questionIndex] = answerText
            state.copy(subjectiveAnswers = newSubjectiveAnswers)
        }
        saveBackupState(getApplication())
    }

    fun uploadAnswerFile(questionIndex: Int, uri: Uri, contentResolver: ContentResolver) {
        viewModelScope.launch {
            _state.update { state ->
                val newLoading = state.uploadingQuestions.toMutableSet()
                newLoading.add(questionIndex)
                state.copy(uploadingQuestions = newLoading, uploadError = null)
            }
            try {
                val user = Firebase.auth.currentUser
                val userId = user?.uid ?: "anonymous"
                var studentName = user?.displayName ?: ""
                
                if (studentName.isBlank() && user != null) {
                    try {
                        val doc = com.google.firebase.firestore.FirebaseFirestore.getInstance()
                            .collection("users").document(userId).get().await()
                        if (doc.exists()) {
                            studentName = doc.getString("name") ?: ""
                        }
                    } catch (e: Exception) {
                        // ignore and fallback
                    }
                }
                if (studentName.isBlank()) studentName = "Student"

                val test = _state.value.test
                val subject = test.subject.ifBlank { "General" }
                val extension = getFileExtension(uri, contentResolver)
                val mimeType = contentResolver.getType(uri) ?: "application/octet-stream"
                val fileName = "${test.id}_q${questionIndex}_${System.currentTimeMillis()}.$extension"
                
                val inputStream = contentResolver.openInputStream(uri) ?: throw Exception("Could not open file stream")
                val bytes = inputStream.use { it.readBytes() }
                
                val downloadUrl = repository.uploadAnswerSheet(
                    bytes = bytes,
                    fileName = fileName,
                    mimeType = mimeType,
                    studentName = studentName,
                    subject = subject
                )
                
                _state.update { state ->
                    val newSheets = state.uploadedAnswerSheets.toMutableMap()
                    newSheets[questionIndex] = downloadUrl
                    state.copy(uploadedAnswerSheets = newSheets)
                }
                saveBackupState(getApplication())
            } catch (e: Exception) {
                _state.update { it.copy(uploadError = "Upload failed: ${e.message}") }
            } finally {
                _state.update { state ->
                    val newLoading = state.uploadingQuestions.toMutableSet()
                    newLoading.remove(questionIndex)
                    state.copy(uploadingQuestions = newLoading)
                }
            }
        }
    }

    private fun getFileExtension(uri: Uri, contentResolver: ContentResolver): String {
        val mime = MimeTypeMap.getSingleton()
        return mime.getExtensionFromMimeType(contentResolver.getType(uri)) ?: "jpg"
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
            flaggedQuestions = currentState.flaggedQuestions.toList()
        )

        _state.update { it.copy(isSubmitted = true, result = result) }
        clearBackupState(getApplication(), currentState.test.id)

        viewModelScope.launch {
            try {
                repository.submitTestResult(result)
            } catch (_: Exception) {
                // Result saved locally in state even if upload fails
            }
        }
    }

    fun userLeftApp() {
        if (_state.value.isSubmitted || _state.value.isLoading) return
        
        _state.update { state ->
            val newCount = state.outOfAppCount + 1
            state.copy(outOfAppCount = newCount)
        }
        
        if (_state.value.outOfAppCount >= 2) {
            cancelTestDueToCheating()
        }
    }

    private fun cancelTestDueToCheating() {
        timerJob?.cancel()
        val currentState = _state.value
        val questions = currentState.questions
        val timeSpentMap = currentState.questionTimeSpent.mapKeys { entry ->
            questions.getOrNull(entry.key)?.id ?: entry.key.toString()
        }
        val totalMarks = questions.sumOf { it.marks }
        
        val result = TestResult(
            testId = currentState.test.id,
            testTitle = currentState.test.title,
            subject = currentState.test.subject,
            score = 0.0,
            totalMarks = totalMarks,
            correctCount = 0,
            wrongCount = 0,
            unansweredCount = questions.size,
            totalQuestions = questions.size,
            answers = emptyMap(),
            subjectiveAnswers = emptyMap(),
            answerSheets = emptyMap(),
            questionTimeSpent = timeSpentMap,
            flaggedQuestions = currentState.flaggedQuestions.toList(),
            cheated = true
        )
        
        _state.update { it.copy(isSubmitted = true, result = result) }
        clearBackupState(getApplication(), currentState.test.id)
        
        viewModelScope.launch {
            try {
                repository.submitTestResult(result)
            } catch (_: Exception) {}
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
