package com.example.expertclasses.data.local

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import com.example.expertclasses.data.model.DailyQuestionAttempt
import com.example.expertclasses.data.model.Question
import com.example.expertclasses.data.model.StarredQuestion
import com.example.expertclasses.data.model.Test
import com.example.expertclasses.data.model.TestResult
import org.json.JSONArray
import org.json.JSONObject

class LocalDatabaseHelper private constructor(context: Context) :
    SQLiteOpenHelper(context.applicationContext, DATABASE_NAME, null, DATABASE_VERSION) {

    companion object {
        private const val DATABASE_NAME = "expert_classes_offline.db"
        private const val DATABASE_VERSION = 1

        private const val TABLE_TESTS = "downloaded_tests"
        private const val TABLE_QUESTIONS = "downloaded_questions"
        private const val TABLE_PENDING_RESULTS = "pending_results"
        private const val TABLE_DAILY_ATTEMPTS = "daily_attempts"
        private const val TABLE_STARRED_QUESTIONS = "starred_questions"
        private const val TABLE_PINNED_FORMULAS = "pinned_formulas"

        @Volatile
        private var INSTANCE: LocalDatabaseHelper? = null

        fun getInstance(context: Context): LocalDatabaseHelper {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: LocalDatabaseHelper(context).also { INSTANCE = it }
            }
        }
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS $TABLE_TESTS (
                id TEXT PRIMARY KEY,
                title TEXT,
                subject TEXT,
                className TEXT,
                duration INTEGER,
                totalMarks INTEGER,
                questionCount INTEGER,
                downloadedAt INTEGER
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS $TABLE_QUESTIONS (
                id TEXT PRIMARY KEY,
                testId TEXT,
                text TEXT,
                type TEXT,
                optionsJson TEXT,
                correctAnswer INTEGER,
                modelAnswer TEXT,
                marks INTEGER,
                negativeMarks REAL,
                orderNum INTEGER,
                imageUrl TEXT
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS $TABLE_PENDING_RESULTS (
                id TEXT PRIMARY KEY,
                testId TEXT,
                testTitle TEXT,
                subject TEXT,
                resultJson TEXT,
                queuedAt INTEGER
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS $TABLE_DAILY_ATTEMPTS (
                questionId TEXT PRIMARY KEY,
                date TEXT,
                selectedOption INTEGER,
                isCorrect INTEGER,
                attemptedAt INTEGER
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS $TABLE_STARRED_QUESTIONS (
                id TEXT PRIMARY KEY,
                userId TEXT,
                testId TEXT,
                testTitle TEXT,
                questionId TEXT,
                subject TEXT,
                questionText TEXT,
                optionsJson TEXT,
                correctAnswer INTEGER,
                modelAnswer TEXT,
                imageUrl TEXT,
                starredAt INTEGER
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS $TABLE_PINNED_FORMULAS (
                userId TEXT,
                formulaId TEXT,
                pinnedAt INTEGER,
                PRIMARY KEY(userId, formulaId)
            )
            """.trimIndent()
        )
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        db.execSQL("DROP TABLE IF EXISTS $TABLE_TESTS")
        db.execSQL("DROP TABLE IF EXISTS $TABLE_QUESTIONS")
        db.execSQL("DROP TABLE IF EXISTS $TABLE_PENDING_RESULTS")
        db.execSQL("DROP TABLE IF EXISTS $TABLE_DAILY_ATTEMPTS")
        db.execSQL("DROP TABLE IF EXISTS $TABLE_STARRED_QUESTIONS")
        db.execSQL("DROP TABLE IF EXISTS $TABLE_PINNED_FORMULAS")
        onCreate(db)
    }

    // ==========================================
    // DOWNLOADED TESTS & QUESTIONS OPERATIONS
    // ==========================================

    fun saveTestWithQuestions(test: Test, questions: List<Question>) {
        val db = writableDatabase
        db.beginTransaction()
        try {
            val testValues = ContentValues().apply {
                put("id", test.id)
                put("title", test.title)
                put("subject", test.subject)
                put("className", test.className)
                put("duration", test.duration)
                put("totalMarks", test.totalMarks)
                put("questionCount", test.questionCount.takeIf { it > 0 } ?: questions.size)
                put("downloadedAt", System.currentTimeMillis())
            }
            db.insertWithOnConflict(TABLE_TESTS, null, testValues, SQLiteDatabase.CONFLICT_REPLACE)

            // Remove existing questions for this test before re-saving
            db.delete(TABLE_QUESTIONS, "testId = ?", arrayOf(test.id))

            for (q in questions) {
                val qValues = ContentValues().apply {
                    put("id", q.id)
                    put("testId", test.id)
                    put("text", q.text)
                    put("type", q.type)
                    put("optionsJson", JSONArray(q.options).toString())
                    put("correctAnswer", q.correctAnswer)
                    put("modelAnswer", q.modelAnswer)
                    put("marks", q.marks)
                    put("negativeMarks", q.negativeMarks)
                    put("orderNum", q.order)
                    put("imageUrl", q.imageUrl)
                }
                db.insertWithOnConflict(TABLE_QUESTIONS, null, qValues, SQLiteDatabase.CONFLICT_REPLACE)
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    fun isTestDownloaded(testId: String): Boolean {
        if (testId.isBlank()) return false
        val db = readableDatabase
        val cursor = db.rawQuery("SELECT 1 FROM $TABLE_TESTS WHERE id = ?", arrayOf(testId))
        val exists = cursor.moveToFirst()
        cursor.close()
        return exists
    }

    fun getDownloadedTestIds(): Set<String> {
        val ids = mutableSetOf<String>()
        val db = readableDatabase
        val cursor = db.rawQuery("SELECT id FROM $TABLE_TESTS", null)
        while (cursor.moveToNext()) {
            ids.add(cursor.getString(0))
        }
        cursor.close()
        return ids
    }

    fun getDownloadedTests(): List<Test> {
        val list = mutableListOf<Test>()
        val db = readableDatabase
        val cursor = db.rawQuery("SELECT * FROM $TABLE_TESTS ORDER BY downloadedAt DESC", null)
        while (cursor.moveToNext()) {
            list.add(
                Test(
                    id = cursor.getString(cursor.getColumnIndexOrThrow("id")),
                    title = cursor.getString(cursor.getColumnIndexOrThrow("title")),
                    subject = cursor.getString(cursor.getColumnIndexOrThrow("subject")),
                    className = cursor.getString(cursor.getColumnIndexOrThrow("className")),
                    duration = cursor.getInt(cursor.getColumnIndexOrThrow("duration")),
                    totalMarks = cursor.getInt(cursor.getColumnIndexOrThrow("totalMarks")),
                    questionCount = cursor.getInt(cursor.getColumnIndexOrThrow("questionCount")),
                    status = "published"
                )
            )
        }
        cursor.close()
        return list
    }

    fun getDownloadedQuestions(testId: String): List<Question> {
        val list = mutableListOf<Question>()
        val db = readableDatabase
        val cursor = db.rawQuery(
            "SELECT * FROM $TABLE_QUESTIONS WHERE testId = ? ORDER BY orderNum ASC",
            arrayOf(testId)
        )
        while (cursor.moveToNext()) {
            val optionsJson = cursor.getString(cursor.getColumnIndexOrThrow("optionsJson")) ?: "[]"
            val options = mutableListOf<String>()
            try {
                val arr = JSONArray(optionsJson)
                for (i in 0 until arr.length()) {
                    options.add(arr.getString(i))
                }
            } catch (e: Exception) {
                // Fallback to empty options
            }

            list.add(
                Question(
                    id = cursor.getString(cursor.getColumnIndexOrThrow("id")),
                    text = cursor.getString(cursor.getColumnIndexOrThrow("text")),
                    type = cursor.getString(cursor.getColumnIndexOrThrow("type")),
                    options = options,
                    correctAnswer = cursor.getInt(cursor.getColumnIndexOrThrow("correctAnswer")),
                    modelAnswer = cursor.getString(cursor.getColumnIndexOrThrow("modelAnswer")) ?: "",
                    marks = cursor.getInt(cursor.getColumnIndexOrThrow("marks")),
                    negativeMarks = cursor.getDouble(cursor.getColumnIndexOrThrow("negativeMarks")),
                    order = cursor.getInt(cursor.getColumnIndexOrThrow("orderNum")),
                    imageUrl = cursor.getString(cursor.getColumnIndexOrThrow("imageUrl"))
                )
            )
        }
        cursor.close()
        return list
    }

    fun deleteDownloadedTest(testId: String) {
        val db = writableDatabase
        db.beginTransaction()
        try {
            db.delete(TABLE_TESTS, "id = ?", arrayOf(testId))
            db.delete(TABLE_QUESTIONS, "testId = ?", arrayOf(testId))
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    // ==========================================
    // PENDING RESULTS (OFFLINE SUBMISSIONS QUEUE)
    // ==========================================

    fun enqueuePendingResult(result: TestResult) {
        val db = writableDatabase
        val json = serializeTestResult(result)
        val id = if (result.id.isNotBlank()) result.id else "offline_${System.currentTimeMillis()}_${result.testId}"
        val values = ContentValues().apply {
            put("id", id)
            put("testId", result.testId)
            put("testTitle", result.testTitle)
            put("subject", result.subject)
            put("resultJson", json.toString())
            put("queuedAt", System.currentTimeMillis())
        }
        db.insertWithOnConflict(TABLE_PENDING_RESULTS, null, values, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun getPendingResults(): List<TestResult> {
        val list = mutableListOf<TestResult>()
        val db = readableDatabase
        val cursor = db.rawQuery("SELECT * FROM $TABLE_PENDING_RESULTS ORDER BY queuedAt ASC", null)
        while (cursor.moveToNext()) {
            val jsonStr = cursor.getString(cursor.getColumnIndexOrThrow("resultJson"))
            val id = cursor.getString(cursor.getColumnIndexOrThrow("id"))
            try {
                val json = JSONObject(jsonStr)
                val result = deserializeTestResult(id, json)
                list.add(result)
            } catch (e: Exception) {
                // Ignore corrupted entry
            }
        }
        cursor.close()
        return list
    }

    fun removePendingResult(resultId: String) {
        val db = writableDatabase
        db.delete(TABLE_PENDING_RESULTS, "id = ?", arrayOf(resultId))
    }

    fun getPendingResultCount(): Int {
        val db = readableDatabase
        val cursor = db.rawQuery("SELECT COUNT(*) FROM $TABLE_PENDING_RESULTS", null)
        var count = 0
        if (cursor.moveToFirst()) {
            count = cursor.getInt(0)
        }
        cursor.close()
        return count
    }

    // Helper serialization
    private fun serializeTestResult(r: TestResult): JSONObject {
        val obj = JSONObject()
        obj.put("id", r.id)
        obj.put("testId", r.testId)
        obj.put("testTitle", r.testTitle)
        obj.put("subject", r.subject)
        obj.put("userId", r.userId)
        obj.put("studentName", r.studentName)
        obj.put("studentPhone", r.studentPhone)
        obj.put("score", r.score)
        obj.put("totalMarks", r.totalMarks)
        obj.put("correctCount", r.correctCount)
        obj.put("wrongCount", r.wrongCount)
        obj.put("unansweredCount", r.unansweredCount)
        obj.put("totalQuestions", r.totalQuestions)
        obj.put("submittedAt", r.submittedAt)
        obj.put("cheated", r.cheated)
        obj.put("autoSubmitted", r.autoSubmitted)
        obj.put("isRevision", r.isRevision)

        val wrongQArr = JSONArray()
        for (wq in r.wrongQuestionIds) wrongQArr.put(wq)
        obj.put("wrongQuestionIds", wrongQArr)

        val answersObj = JSONObject()
        for ((k, v) in r.answers) answersObj.put(k, v)
        obj.put("answers", answersObj)

        val subjObj = JSONObject()
        for ((k, v) in r.subjectiveAnswers) subjObj.put(k, v)
        obj.put("subjectiveAnswers", subjObj)

        val timeObj = JSONObject()
        for ((k, v) in r.questionTimeSpent) timeObj.put(k, v)
        obj.put("questionTimeSpent", timeObj)

        val flagsArr = JSONArray()
        for (f in r.flaggedQuestions) flagsArr.put(f)
        obj.put("flaggedQuestions", flagsArr)

        return obj
    }

    private fun deserializeTestResult(id: String, obj: JSONObject): TestResult {
        val answersMap = mutableMapOf<String, Int>()
        if (obj.has("answers")) {
            val aObj = obj.getJSONObject("answers")
            val keys = aObj.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                answersMap[k] = aObj.getInt(k)
            }
        }

        val subjMap = mutableMapOf<String, String>()
        if (obj.has("subjectiveAnswers")) {
            val sObj = obj.getJSONObject("subjectiveAnswers")
            val keys = sObj.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                subjMap[k] = sObj.getString(k)
            }
        }

        val timeMap = mutableMapOf<String, Int>()
        if (obj.has("questionTimeSpent")) {
            val tObj = obj.getJSONObject("questionTimeSpent")
            val keys = tObj.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                timeMap[k] = tObj.getInt(k)
            }
        }

        val flagsList = mutableListOf<Int>()
        if (obj.has("flaggedQuestions")) {
            val fArr = obj.getJSONArray("flaggedQuestions")
            for (i in 0 until fArr.length()) {
                flagsList.add(fArr.getInt(i))
            }
        }

        val wrongQList = mutableListOf<String>()
        if (obj.has("wrongQuestionIds")) {
            val wArr = obj.getJSONArray("wrongQuestionIds")
            for (i in 0 until wArr.length()) {
                wrongQList.add(wArr.getString(i))
            }
        }

        return TestResult(
            id = id,
            testId = obj.optString("testId", ""),
            testTitle = obj.optString("testTitle", ""),
            subject = obj.optString("subject", ""),
            userId = obj.optString("userId", ""),
            studentName = obj.optString("studentName", ""),
            studentPhone = obj.optString("studentPhone", ""),
            score = obj.optDouble("score", 0.0),
            totalMarks = obj.optInt("totalMarks", 0),
            correctCount = obj.optInt("correctCount", 0),
            wrongCount = obj.optInt("wrongCount", 0),
            unansweredCount = obj.optInt("unansweredCount", 0),
            totalQuestions = obj.optInt("totalQuestions", 0),
            answers = answersMap,
            subjectiveAnswers = subjMap,
            questionTimeSpent = timeMap,
            flaggedQuestions = flagsList,
            submittedAt = obj.optLong("submittedAt", System.currentTimeMillis()),
            cheated = obj.optBoolean("cheated", false),
            autoSubmitted = obj.optBoolean("autoSubmitted", false),
            isRevision = obj.optBoolean("isRevision", false),
            wrongQuestionIds = wrongQList
        )
    }

    // ==========================================
    // DAILY QUESTION ATTEMPTS OPERATIONS
    // ==========================================

    fun saveDailyAttempt(attempt: DailyQuestionAttempt) {
        val db = writableDatabase
        val values = ContentValues().apply {
            put("questionId", attempt.questionId)
            put("date", attempt.date)
            put("selectedOption", attempt.selectedOption)
            put("isCorrect", if (attempt.isCorrect) 1 else 0)
            put("attemptedAt", attempt.attemptedAt)
        }
        db.insertWithOnConflict(TABLE_DAILY_ATTEMPTS, null, values, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun getDailyAttempt(questionId: String): DailyQuestionAttempt? {
        if (questionId.isBlank()) return null
        val db = readableDatabase
        val cursor = db.rawQuery("SELECT * FROM $TABLE_DAILY_ATTEMPTS WHERE questionId = ?", arrayOf(questionId))
        var attempt: DailyQuestionAttempt? = null
        if (cursor.moveToFirst()) {
            attempt = DailyQuestionAttempt(
                questionId = cursor.getString(cursor.getColumnIndexOrThrow("questionId")),
                date = cursor.getString(cursor.getColumnIndexOrThrow("date")),
                selectedOption = cursor.getInt(cursor.getColumnIndexOrThrow("selectedOption")),
                isCorrect = cursor.getInt(cursor.getColumnIndexOrThrow("isCorrect")) == 1,
                attemptedAt = cursor.getLong(cursor.getColumnIndexOrThrow("attemptedAt"))
            )
        }
        cursor.close()
        return attempt
    }

    fun getDailyAttemptForDate(date: String): DailyQuestionAttempt? {
        if (date.isBlank()) return null
        val db = readableDatabase
        val cursor = db.rawQuery("SELECT * FROM $TABLE_DAILY_ATTEMPTS WHERE date = ?", arrayOf(date))
        var attempt: DailyQuestionAttempt? = null
        if (cursor.moveToFirst()) {
            attempt = DailyQuestionAttempt(
                questionId = cursor.getString(cursor.getColumnIndexOrThrow("questionId")),
                date = cursor.getString(cursor.getColumnIndexOrThrow("date")),
                selectedOption = cursor.getInt(cursor.getColumnIndexOrThrow("selectedOption")),
                isCorrect = cursor.getInt(cursor.getColumnIndexOrThrow("isCorrect")) == 1,
                attemptedAt = cursor.getLong(cursor.getColumnIndexOrThrow("attemptedAt"))
            )
        }
        cursor.close()
        return attempt
    }

    fun hasAttemptedToday(todayDate: String): Boolean {
        return getDailyAttemptForDate(todayDate) != null
    }

    // ==========================================
    // STARRED QUESTIONS OPERATIONS
    // ==========================================

    fun saveStarredQuestion(question: StarredQuestion) {
        val db = writableDatabase
        val optArr = JSONArray()
        question.options.forEach { optArr.put(it) }

        val docId = if (question.id.isNotBlank()) question.id else "${question.userId}_${question.questionId}"

        val values = ContentValues().apply {
            put("id", docId)
            put("userId", question.userId)
            put("testId", question.testId)
            put("testTitle", question.testTitle)
            put("questionId", question.questionId)
            put("subject", question.subject)
            put("questionText", question.questionText)
            put("optionsJson", optArr.toString())
            put("correctAnswer", question.correctAnswer)
            put("modelAnswer", question.modelAnswer)
            put("imageUrl", question.imageUrl)
            put("starredAt", if (question.starredAt > 0L) question.starredAt else System.currentTimeMillis())
        }
        db.insertWithOnConflict(TABLE_STARRED_QUESTIONS, null, values, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun deleteStarredQuestion(userId: String, questionId: String) {
        val db = writableDatabase
        val docId = "${userId}_${questionId}"
        db.delete(TABLE_STARRED_QUESTIONS, "id = ? OR (userId = ? AND questionId = ?)", arrayOf(docId, userId, questionId))
    }

    fun getStarredQuestions(userId: String): List<StarredQuestion> {
        val list = mutableListOf<StarredQuestion>()
        val db = readableDatabase
        val cursor = db.rawQuery(
            "SELECT * FROM $TABLE_STARRED_QUESTIONS WHERE userId = ? ORDER BY starredAt DESC",
            arrayOf(userId)
        )
        while (cursor.moveToNext()) {
            val optJson = cursor.getString(cursor.getColumnIndexOrThrow("optionsJson")) ?: "[]"
            val optList = mutableListOf<String>()
            try {
                val arr = JSONArray(optJson)
                for (i in 0 until arr.length()) optList.add(arr.getString(i))
            } catch (_: Exception) {}

            list.add(
                StarredQuestion(
                    id = cursor.getString(cursor.getColumnIndexOrThrow("id")),
                    userId = cursor.getString(cursor.getColumnIndexOrThrow("userId")),
                    testId = cursor.getString(cursor.getColumnIndexOrThrow("testId")),
                    testTitle = cursor.getString(cursor.getColumnIndexOrThrow("testTitle")),
                    questionId = cursor.getString(cursor.getColumnIndexOrThrow("questionId")),
                    subject = cursor.getString(cursor.getColumnIndexOrThrow("subject")),
                    questionText = cursor.getString(cursor.getColumnIndexOrThrow("questionText")),
                    options = optList,
                    correctAnswer = cursor.getInt(cursor.getColumnIndexOrThrow("correctAnswer")),
                    modelAnswer = cursor.getString(cursor.getColumnIndexOrThrow("modelAnswer")),
                    imageUrl = cursor.getString(cursor.getColumnIndexOrThrow("imageUrl")),
                    starredAt = cursor.getLong(cursor.getColumnIndexOrThrow("starredAt"))
                )
            )
        }
        cursor.close()
        return list
    }

    fun getStarredQuestionIds(userId: String): Set<String> {
        val ids = mutableSetOf<String>()
        val db = readableDatabase
        val cursor = db.rawQuery(
            "SELECT questionId FROM $TABLE_STARRED_QUESTIONS WHERE userId = ?",
            arrayOf(userId)
        )
        while (cursor.moveToNext()) {
            ids.add(cursor.getString(0))
        }
        cursor.close()
        return ids
    }

    fun isQuestionStarred(userId: String, questionId: String): Boolean {
        val db = readableDatabase
        val cursor = db.rawQuery(
            "SELECT 1 FROM $TABLE_STARRED_QUESTIONS WHERE userId = ? AND questionId = ? LIMIT 1",
            arrayOf(userId, questionId)
        )
        val exists = cursor.count > 0
        cursor.close()
        return exists
    }

    // ==========================================
    // PINNED FORMULAS OPERATIONS
    // ==========================================

    fun pinFormula(userId: String, formulaId: String) {
        val db = writableDatabase
        val values = ContentValues().apply {
            put("userId", userId)
            put("formulaId", formulaId)
            put("pinnedAt", System.currentTimeMillis())
        }
        db.insertWithOnConflict(TABLE_PINNED_FORMULAS, null, values, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun unpinFormula(userId: String, formulaId: String) {
        val db = writableDatabase
        db.delete(TABLE_PINNED_FORMULAS, "userId = ? AND formulaId = ?", arrayOf(userId, formulaId))
    }

    fun getPinnedFormulaIds(userId: String): Set<String> {
        val ids = mutableSetOf<String>()
        val db = readableDatabase
        val cursor = db.rawQuery(
            "SELECT formulaId FROM $TABLE_PINNED_FORMULAS WHERE userId = ? ORDER BY pinnedAt DESC",
            arrayOf(userId)
        )
        while (cursor.moveToNext()) {
            ids.add(cursor.getString(0))
        }
        cursor.close()
        return ids
    }

    fun isFormulaPinned(userId: String, formulaId: String): Boolean {
        val db = readableDatabase
        val cursor = db.rawQuery(
            "SELECT 1 FROM $TABLE_PINNED_FORMULAS WHERE userId = ? AND formulaId = ? LIMIT 1",
            arrayOf(userId, formulaId)
        )
        val exists = cursor.count > 0
        cursor.close()
        return exists
    }
}
