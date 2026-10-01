package com.example.expertclasses.data.repository

import com.example.expertclasses.data.model.*
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.tasks.await
import com.example.expertclasses.ExpertClassesApp
import com.example.expertclasses.data.local.LocalDatabaseHelper
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

class FirestoreRepository {
    private val db = Firebase.firestore

    fun getTests(): Flow<List<Test>> = callbackFlow {
        val listener = db.collection("tests")
            .whereEqualTo("status", "published")
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    android.util.Log.w("FirestoreRepo", "getTests error: ${error.message}")
                    val local = try {
                        LocalDatabaseHelper.getInstance(ExpertClassesApp.instance).getDownloadedTests()
                    } catch (e: Exception) { emptyList() }
                    trySend(local)
                    return@addSnapshotListener
                }
                
                val tests = snapshot?.documents?.mapNotNull { it.toObject(Test::class.java)?.copy(id = it.id) } ?: emptyList()
                if (tests.isEmpty()) {
                    val local = try {
                        LocalDatabaseHelper.getInstance(ExpertClassesApp.instance).getDownloadedTests()
                    } catch (e: Exception) { emptyList() }
                    trySend(local)
                } else {
                    trySend(tests)
                }
            }
            
        awaitClose { listener.remove() }
    }

    fun getStudyMaterials(): Flow<List<StudyMaterial>> = callbackFlow {
        val listener = db.collection("study")
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    android.util.Log.w("FirestoreRepo", "getStudyMaterials error: ${error.message}")
                    trySend(emptyList())
                    return@addSnapshotListener
                }
                val materials = snapshot?.documents?.mapNotNull { it.toObject(StudyMaterial::class.java)?.copy(id = it.id) } ?: emptyList()
                trySend(materials)
            }
        awaitClose { listener.remove() }
    }

    fun getVideos(): Flow<List<Video>> = callbackFlow {
        val listener = db.collection("videos")
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    android.util.Log.w("FirestoreRepo", "getVideos error: ${error.message}")
                    trySend(emptyList())
                    return@addSnapshotListener
                }
                val videos = snapshot?.documents?.mapNotNull { it.toObject(Video::class.java)?.copy(id = it.id) } ?: emptyList()
                trySend(videos)
            }
        awaitClose { listener.remove() }
    }

    fun getResources(): Flow<List<Resource>> = callbackFlow {
        val listener = db.collection("resources")
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    android.util.Log.w("FirestoreRepo", "getResources error: ${error.message}")
                    trySend(emptyList())
                    return@addSnapshotListener
                }
                val resources = snapshot?.documents?.mapNotNull { doc ->
                    val r = doc.toObject(Resource::class.java)?.copy(id = doc.id)
                    val ts = doc.getTimestamp("createdAt")?.toDate()?.time ?: 0L
                    if (r != null && r.createdAt == 0L && ts > 0L) {
                        r.copy(createdAt = ts)
                    } else {
                        r
                    }
                } ?: emptyList()

                val sorted = resources.sortedWith(
                    compareByDescending<Resource> { it.isUrgent }
                        .thenByDescending { it.createdAt }
                )
                trySend(sorted)
            }
        awaitClose { listener.remove() }
    }

    suspend fun getQuestions(testId: String): List<Question> {
        val remote = try {
            val snapshot = db.collection("tests").document(testId)
                .collection("questions")
                .orderBy("order")
                .get()
                .await()
            snapshot.documents.mapNotNull { 
                it.toObject(Question::class.java)?.copy(id = it.id) 
            }
        } catch (e: Exception) {
            emptyList()
        }

        if (remote.isNotEmpty()) {
            return remote
        }

        return try {
            LocalDatabaseHelper.getInstance(ExpertClassesApp.instance).getDownloadedQuestions(testId)
        } catch (e: Exception) {
            emptyList()
        }
    }

    suspend fun submitTestResult(result: TestResult) {
        try {
            submitTestResultDirect(result)
        } catch (e: Exception) {
            android.util.Log.w("FirestoreRepo", "Remote submit failed, queuing offline result: ${e.message}")
            try {
                LocalDatabaseHelper.getInstance(ExpertClassesApp.instance).enqueuePendingResult(result)
            } catch (le: Exception) {
                android.util.Log.e("FirestoreRepo", "Failed to queue offline result", le)
            }
        }
    }

    suspend fun submitTestResultDirect(result: TestResult) {
        val user = Firebase.auth.currentUser
        val userId = result.userId.takeIf { it.isNotBlank() } ?: user?.uid ?: "offline_user"
        var studentName = result.studentName.takeIf { it.isNotBlank() } ?: user?.displayName ?: ""
        val studentPhone = result.studentPhone.takeIf { it.isNotBlank() } ?: user?.phoneNumber ?: "No Contact"
        
        if (studentName.isBlank() && user != null) {
            try {
                val doc = db.collection("users").document(userId).get().await()
                if (doc.exists()) {
                    studentName = doc.getString("name") ?: ""
                }
            } catch (e: Exception) {
                // Ignore and fallback
            }
        }
        if (studentName.isBlank()) {
            studentName = "Student"
        }
        
        val data = hashMapOf(
            "testId" to result.testId,
            "testTitle" to result.testTitle,
            "subject" to result.subject,
            "userId" to userId,
            "studentName" to studentName,
            "studentPhone" to studentPhone,
            "score" to result.score,
            "mcqScore" to result.score,
            "totalMarks" to result.totalMarks,
            "correctCount" to result.correctCount,
            "wrongCount" to result.wrongCount,
            "unansweredCount" to result.unansweredCount,
            "totalQuestions" to result.totalQuestions,
            "answers" to result.answers,
            "subjectiveAnswers" to result.subjectiveAnswers,
            "questionTimeSpent" to result.questionTimeSpent,
            "flaggedQuestions" to result.flaggedQuestions,
            "cheated" to result.cheated,
            "autoSubmitted" to result.autoSubmitted,
            "isRevision" to result.isRevision,
            "wrongQuestionIds" to result.wrongQuestionIds,
            "submittedAt" to if (result.submittedAt > 0L) result.submittedAt else System.currentTimeMillis()
        )
        db.collection("results").add(data).await()
    }

    suspend fun getAttemptCount(testId: String): Int {
        val userId = Firebase.auth.currentUser?.uid ?: return 0
        return try {
            val snapshot = db.collection("results")
                .whereEqualTo("testId", testId)
                .whereEqualTo("userId", userId)
                .get()
                .await()
            snapshot.documents.count { doc ->
                doc.getBoolean("isRevision") != true
            }
        } catch (e: Exception) {
            android.util.Log.w("FirestoreRepo", "getAttemptCount failed (offline): ${e.message}")
            0
        }
    }

    fun getTestResults(): Flow<List<TestResult>> = callbackFlow {
        val userId = Firebase.auth.currentUser?.uid ?: ""
        val listener = db.collection("results")
            .whereEqualTo("userId", userId)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    android.util.Log.w("FirestoreRepo", "getTestResults error: ${error.message}")
                    trySend(emptyList())
                    return@addSnapshotListener
                }
                val results = snapshot?.documents?.mapNotNull { 
                    it.toObject(TestResult::class.java)?.copy(id = it.id) 
                } ?: emptyList()
                trySend(results)
            }
        awaitClose { listener.remove() }
    }

    fun getTestLeaderboard(testId: String): Flow<List<TestResult>> = callbackFlow {
        val listener = db.collection("results")
            .whereEqualTo("testId", testId)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    android.util.Log.w("FirestoreRepo", "getTestLeaderboard error: ${error.message}")
                    trySend(emptyList())
                    return@addSnapshotListener
                }
                val results = snapshot?.documents?.mapNotNull { 
                    it.toObject(TestResult::class.java)?.copy(id = it.id) 
                } ?: emptyList()
                trySend(results)
            }
        awaitClose { listener.remove() }
    }

    fun getFlashcards(): Flow<List<Flashcard>> = callbackFlow {
        val listener = db.collection("flashcards")
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    android.util.Log.w("FirestoreRepo", "getFlashcards error: ${error.message}")
                    trySend(emptyList())
                    return@addSnapshotListener
                }
                val cards = snapshot?.documents?.mapNotNull {
                    it.toObject(Flashcard::class.java)?.copy(id = it.id)
                } ?: emptyList()
                trySend(cards)
            }
        awaitClose { listener.remove() }
    }

    fun getFlashcardProgress(userId: String): Flow<List<FlashcardProgress>> = callbackFlow {
        if (userId.isBlank()) {
            trySend(emptyList())
            awaitClose { }
            return@callbackFlow
        }
        val listener = db.collection("users").document(userId)
            .collection("flashcard_progress")
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    android.util.Log.w("FirestoreRepo", "getFlashcardProgress error: ${error.message}")
                    trySend(emptyList())
                    return@addSnapshotListener
                }
                val progress = snapshot?.documents?.mapNotNull {
                    it.toObject(FlashcardProgress::class.java)?.copy(cardId = it.id)
                } ?: emptyList()
                trySend(progress)
            }
        awaitClose { listener.remove() }
    }

    suspend fun updateFlashcardProgress(userId: String, progress: FlashcardProgress) {
        if (userId.isBlank() || progress.cardId.isBlank()) return
        db.collection("users").document(userId)
            .collection("flashcard_progress")
            .document(progress.cardId)
            .set(progress)
            .await()
    }

    fun getMistakeFlashcards(userId: String): Flow<List<Flashcard>> = callbackFlow {
        if (userId.isBlank()) {
            trySend(emptyList())
            awaitClose { }
            return@callbackFlow
        }
        val listener = db.collection("users").document(userId)
            .collection("mistakes")
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    android.util.Log.w("FirestoreRepo", "getMistakeFlashcards error: ${error.message}")
                    trySend(emptyList())
                    return@addSnapshotListener
                }
                val cards = snapshot?.documents?.mapNotNull {
                    it.toObject(Flashcard::class.java)?.copy(id = it.id)
                } ?: emptyList()
                trySend(cards)
            }
        awaitClose { listener.remove() }
    }

    suspend fun addMistakeFlashcard(userId: String, flashcard: Flashcard) {
        if (userId.isBlank()) return
        val docId = flashcard.id.ifBlank { "mistake_${flashcard.testId}_${flashcard.questionId}" }
        db.collection("users").document(userId)
            .collection("mistakes")
            .document(docId)
            .set(flashcard.copy(id = docId))
            .await()
    }

    fun getWeeklyReport(studentId: String): Flow<WeeklyReport?> = callbackFlow {
        if (studentId.isBlank()) {
            trySend(null)
            awaitClose { }
            return@callbackFlow
        }
        val now = System.currentTimeMillis()
        val weekAgo = now - 7 * 24 * 60 * 60 * 1000L
        val listener = db.collection("weekly_reports")
            .whereEqualTo("studentId", studentId)
            .whereGreaterThanOrEqualTo("weekStart", weekAgo)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    android.util.Log.w("FirestoreRepo", "getWeeklyReport error: ${error.message}")
                    trySend(null)
                    return@addSnapshotListener
                }
                val report = snapshot?.documents?.firstOrNull()?.let {
                    it.toObject(WeeklyReport::class.java)?.copy(id = it.id)
                }
                trySend(report)
            }
        awaitClose { listener.remove() }
    }

    fun getStudyStreak(): Flow<StudyStreak> {
        val userId = Firebase.auth.currentUser?.uid ?: ""
        return combine(getTestResults(), getFlashcardProgress(userId)) { results, flashcards ->
            calculateStudyStreak(results, flashcards)
        }
    }

    private fun calculateStudyStreak(
        results: List<TestResult>,
        flashcards: List<FlashcardProgress>
    ): StudyStreak {
        val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault())
        val now = System.currentTimeMillis()
        val todayStr = sdf.format(Date(now))

        val activityMap = mutableMapOf<String, Int>()

        for (r in results) {
            if (r.submittedAt > 0) {
                val d = sdf.format(Date(r.submittedAt))
                val qCount = if (r.totalQuestions > 0) r.totalQuestions else r.answers.size
                activityMap[d] = (activityMap[d] ?: 0) + qCount.coerceAtLeast(1)
            }
        }

        for (f in flashcards) {
            if (f.lastReviewedAt > 0) {
                val d = sdf.format(Date(f.lastReviewedAt))
                activityMap[d] = (activityMap[d] ?: 0) + 1
            }
        }

        // Check if daily question attempted today
        val dailyAttemptToday = try {
            LocalDatabaseHelper.getInstance(ExpertClassesApp.instance).hasAttemptedToday(todayStr)
        } catch (_: Exception) { false }
        if (dailyAttemptToday) {
            activityMap[todayStr] = (activityMap[todayStr] ?: 0) + 1
        }

        val activeDates = activityMap.keys.toSet()

        // Calculate current streak
        var currentStreak = 0
        val checkCal = Calendar.getInstance()
        val todayCheckStr = sdf.format(checkCal.time)

        if (activeDates.contains(todayCheckStr)) {
            currentStreak = 1
            checkCal.add(Calendar.DAY_OF_YEAR, -1)
            var prevStr = sdf.format(checkCal.time)
            while (activeDates.contains(prevStr)) {
                currentStreak++
                checkCal.add(Calendar.DAY_OF_YEAR, -1)
                prevStr = sdf.format(checkCal.time)
            }
        } else {
            // Not practiced today yet; check if active yesterday to keep streak alive
            checkCal.add(Calendar.DAY_OF_YEAR, -1)
            var prevStr = sdf.format(checkCal.time)
            if (activeDates.contains(prevStr)) {
                currentStreak = 1
                checkCal.add(Calendar.DAY_OF_YEAR, -1)
                prevStr = sdf.format(checkCal.time)
                while (activeDates.contains(prevStr)) {
                    currentStreak++
                    checkCal.add(Calendar.DAY_OF_YEAR, -1)
                    prevStr = sdf.format(checkCal.time)
                }
            } else {
                currentStreak = 0
            }
        }

        // Longest streak across history
        val sortedDates = activeDates.sorted()
        var maxStreak = 0
        var tempStreak = 0
        var prevCal: Calendar? = null

        for (dateStr in sortedDates) {
            val date = try { sdf.parse(dateStr) } catch (_: Exception) { null } ?: continue
            val cal = Calendar.getInstance().apply { time = date }
            if (prevCal == null) {
                tempStreak = 1
            } else {
                val diffDays = ((cal.timeInMillis - prevCal.timeInMillis) / (1000 * 60 * 60 * 24)).toInt()
                if (diffDays == 1) {
                    tempStreak++
                } else if (diffDays > 1) {
                    tempStreak = 1
                }
            }
            prevCal = cal
            if (tempStreak > maxStreak) {
                maxStreak = tempStreak
            }
        }
        val longestStreak = maxOf(maxStreak, currentStreak)

        val todayQuestions = activityMap[todayStr] ?: 0
        val dailyTarget = 15
        val isGoalCompleted = todayQuestions >= dailyTarget

        // 7 days of the current week (Monday to Sunday)
        val weekCal = Calendar.getInstance().apply {
            firstDayOfWeek = Calendar.MONDAY
            set(Calendar.DAY_OF_WEEK, Calendar.MONDAY)
        }
        val dayLabels = listOf("M", "T", "W", "T", "F", "S", "S")
        val weekDays = mutableListOf<DayActivity>()

        for (i in 0..6) {
            val dStr = sdf.format(weekCal.time)
            weekDays.add(
                DayActivity(
                    dayLabel = dayLabels[i],
                    dateStr = dStr,
                    isCompleted = activeDates.contains(dStr),
                    isToday = dStr == todayStr
                )
            )
            weekCal.add(Calendar.DAY_OF_YEAR, 1)
        }

        return StudyStreak(
            currentStreak = currentStreak,
            longestStreak = longestStreak,
            todayQuestionsSolved = todayQuestions,
            dailyTarget = dailyTarget,
            isGoalCompleted = isGoalCompleted,
            weekDays = weekDays
        )
    }

    fun getDailyQuestion(): Flow<DailyQuestion?> = callbackFlow {
        val listener = db.collection("daily_questions")
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    android.util.Log.w("FirestoreRepo", "getDailyQuestion error: ${error.message}")
                    trySend(null)
                    return@addSnapshotListener
                }
                val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault())
                val todayStr = sdf.format(Date())

                val questions = snapshot?.documents?.mapNotNull { doc ->
                    doc.toObject(DailyQuestion::class.java)?.copy(id = doc.id)
                } ?: emptyList()

                // Prioritize question for today's date, or fallback to most recent question
                val target = questions.firstOrNull { it.date == todayStr }
                    ?: questions.maxByOrNull { it.createdAt }

                trySend(target)
            }
        awaitClose { listener.remove() }
    }

    suspend fun saveDailyQuestionAttempt(attempt: DailyQuestionAttempt) {
        try {
            LocalDatabaseHelper.getInstance(ExpertClassesApp.instance).saveDailyAttempt(attempt)
        } catch (e: Exception) {
            android.util.Log.e("FirestoreRepo", "Error saving daily attempt locally", e)
        }

        val userId = Firebase.auth.currentUser?.uid
        if (!userId.isNullOrBlank()) {
            try {
                db.collection("users").document(userId)
                    .collection("daily_attempts").document(attempt.date.ifBlank { attempt.questionId })
                    .set(attempt)
                    .await()
            } catch (e: Exception) {
                // Ignore remote save error if offline
            }
        }
    }

    fun getDailyAttempt(questionId: String): DailyQuestionAttempt? {
        return try {
            LocalDatabaseHelper.getInstance(ExpertClassesApp.instance).getDailyAttempt(questionId)
        } catch (e: Exception) {
            null
        }
    }

    // ==========================================
    // STARRED QUESTIONS REPOSITORY METHODS
    // ==========================================

    suspend fun starQuestion(question: StarredQuestion) {
        val user = Firebase.auth.currentUser
        val uid = question.userId.takeIf { it.isNotBlank() } ?: user?.uid ?: "offline_user"
        val q = question.copy(userId = uid)

        // 1. Save to local SQLite cache
        try {
            LocalDatabaseHelper.getInstance(ExpertClassesApp.instance).saveStarredQuestion(q)
        } catch (e: Exception) {
            android.util.Log.e("FirestoreRepo", "Error saving starred question locally", e)
        }

        // 2. Save to Firestore if online
        if (uid.isNotBlank() && uid != "offline_user") {
            try {
                db.collection("users").document(uid)
                    .collection("starred_questions").document(q.questionId)
                    .set(q)
                    .await()
            } catch (e: Exception) {
                android.util.Log.w("FirestoreRepo", "Remote star question failed, kept in local cache: ${e.message}")
            }
        }
    }

    suspend fun unstarQuestion(userId: String = "", questionId: String) {
        val uid = userId.takeIf { it.isNotBlank() } ?: Firebase.auth.currentUser?.uid ?: "offline_user"

        // 1. Remove from local SQLite cache
        try {
            LocalDatabaseHelper.getInstance(ExpertClassesApp.instance).deleteStarredQuestion(uid, questionId)
        } catch (e: Exception) {
            android.util.Log.e("FirestoreRepo", "Error deleting starred question locally", e)
        }

        // 2. Remove from Firestore if online
        if (uid.isNotBlank() && uid != "offline_user") {
            try {
                db.collection("users").document(uid)
                    .collection("starred_questions").document(questionId)
                    .delete()
                    .await()
            } catch (e: Exception) {
                android.util.Log.w("FirestoreRepo", "Remote unstar question failed: ${e.message}")
            }
        }
    }

    fun getStarredQuestions(userId: String): Flow<List<StarredQuestion>> = callbackFlow {
        val uid = userId.takeIf { it.isNotBlank() } ?: Firebase.auth.currentUser?.uid ?: ""
        if (uid.isBlank()) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }

        // Send local cache first
        try {
            val localList = LocalDatabaseHelper.getInstance(ExpertClassesApp.instance).getStarredQuestions(uid)
            trySend(localList)
        } catch (_: Exception) {}

        val listener = db.collection("users").document(uid)
            .collection("starred_questions")
            .orderBy("starredAt", com.google.firebase.firestore.Query.Direction.DESCENDING)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    android.util.Log.w("FirestoreRepo", "getStarredQuestions error (using local cache): ${error.message}")
                    try {
                        val localList = LocalDatabaseHelper.getInstance(ExpertClassesApp.instance).getStarredQuestions(uid)
                        trySend(localList)
                    } catch (_: Exception) {
                        trySend(emptyList())
                    }
                    return@addSnapshotListener
                }

                val remoteList = snapshot?.documents?.mapNotNull { doc ->
                    doc.toObject(StarredQuestion::class.java)?.copy(id = doc.id)
                } ?: emptyList()

                // Sync remote list into local SQLite cache
                for (sq in remoteList) {
                    try {
                        LocalDatabaseHelper.getInstance(ExpertClassesApp.instance).saveStarredQuestion(sq)
                    } catch (_: Exception) {}
                }

                trySend(remoteList)
            }
        awaitClose { listener.remove() }
    }

    suspend fun getStarredQuestionIds(userId: String): Set<String> {
        val uid = userId.takeIf { it.isNotBlank() } ?: Firebase.auth.currentUser?.uid ?: ""
        if (uid.isBlank()) return emptySet()

        val localIds = try {
            LocalDatabaseHelper.getInstance(ExpertClassesApp.instance).getStarredQuestionIds(uid)
        } catch (_: Exception) {
            emptySet()
        }

        if (localIds.isNotEmpty()) return localIds

        return try {
            val snapshot = db.collection("users").document(uid)
                .collection("starred_questions")
                .get()
                .await()
            snapshot.documents.map { it.id }.toSet()
        } catch (_: Exception) {
            emptySet()
        }
    }

    // ==========================================
    // FORMULA CHEATSHEETS & PINNING
    // ==========================================

    fun getFormulas(): Flow<List<Formula>> = callbackFlow {
        // 1. Emit curated offline formulas immediately
        val curated = FormulaData.curatedFormulas
        trySend(curated)

        // 2. Listen to Firestore collection "formulas" for dynamic additions
        val listener = db.collection("formulas")
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    return@addSnapshotListener
                }
                val remoteFormulas = snapshot?.documents?.mapNotNull { doc ->
                    doc.toObject(Formula::class.java)?.copy(id = doc.id)
                } ?: emptyList()

                val merged = (curated + remoteFormulas).distinctBy { it.id.ifBlank { it.name } }
                trySend(merged)
            }
        awaitClose { listener.remove() }
    }

    fun getPinnedFormulaIds(userId: String = ""): Set<String> {
        val uid = userId.takeIf { it.isNotBlank() } ?: Firebase.auth.currentUser?.uid ?: "offline_user"
        return try {
            LocalDatabaseHelper.getInstance(ExpertClassesApp.instance).getPinnedFormulaIds(uid)
        } catch (_: Exception) {
            emptySet()
        }
    }

    fun pinFormula(userId: String = "", formulaId: String) {
        val uid = userId.takeIf { it.isNotBlank() } ?: Firebase.auth.currentUser?.uid ?: "offline_user"
        try {
            LocalDatabaseHelper.getInstance(ExpertClassesApp.instance).pinFormula(uid, formulaId)
        } catch (e: Exception) {
            android.util.Log.e("FirestoreRepo", "Error pinning formula locally", e)
        }
    }

    fun unpinFormula(userId: String = "", formulaId: String) {
        val uid = userId.takeIf { it.isNotBlank() } ?: Firebase.auth.currentUser?.uid ?: "offline_user"
        try {
            LocalDatabaseHelper.getInstance(ExpertClassesApp.instance).unpinFormula(uid, formulaId)
        } catch (e: Exception) {
            android.util.Log.e("FirestoreRepo", "Error unpinning formula locally", e)
        }
    }
}
