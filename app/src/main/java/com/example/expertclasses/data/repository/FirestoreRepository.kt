package com.example.expertclasses.data.repository

import com.example.expertclasses.data.model.*
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.firestore
import android.net.Uri
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await

class FirestoreRepository {
    private val db = Firebase.firestore

    fun getTests(): Flow<List<Test>> = callbackFlow {
        val listener = db.collection("tests")
            .whereEqualTo("status", "published")
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    close(error)
                    return@addSnapshotListener
                }
                
                val tests = snapshot?.documents?.mapNotNull { it.toObject(Test::class.java)?.copy(id = it.id) } ?: emptyList()
                trySend(tests)
            }
            
        awaitClose { listener.remove() }
    }

    fun getStudyMaterials(): Flow<List<StudyMaterial>> = callbackFlow {
        val listener = db.collection("study")
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    close(error)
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
                    close(error)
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
                    close(error)
                    return@addSnapshotListener
                }
                
                val resources = snapshot?.documents?.mapNotNull { it.toObject(Resource::class.java)?.copy(id = it.id) } ?: emptyList()
                trySend(resources)
            }
            
        awaitClose { listener.remove() }
    }

    suspend fun getQuestions(testId: String): List<Question> {
        return try {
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
    }

    suspend fun submitTestResult(result: TestResult) {
        val user = Firebase.auth.currentUser ?: return
        val userId = user.uid
        var studentName = user.displayName ?: ""
        val studentEmail = user.email ?: user.phoneNumber ?: "No Contact"
        
        if (studentName.isBlank()) {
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
            "studentEmail" to studentEmail,
            "score" to result.score,
            "mcqScore" to result.score,
            "totalMarks" to result.totalMarks,
            "correctCount" to result.correctCount,
            "wrongCount" to result.wrongCount,
            "unansweredCount" to result.unansweredCount,
            "totalQuestions" to result.totalQuestions,
            "answers" to result.answers,
            "subjectiveAnswers" to result.subjectiveAnswers,
            "answerSheets" to result.answerSheets,
            "answerSheetUrls" to result.answerSheets,
            "questionTimeSpent" to result.questionTimeSpent,
            "flaggedQuestions" to result.flaggedQuestions,
            "cheated" to result.cheated,
            "submittedAt" to System.currentTimeMillis()
        )
        db.collection("results").add(data).await()
    }

    suspend fun uploadAnswerSheet(
        bytes: ByteArray,
        fileName: String,
        mimeType: String,
        studentName: String,
        subject: String
    ): String {
        return GoogleDriveUploader.uploadBytes(bytes, fileName, mimeType, studentName, subject)
    }

    suspend fun getAttemptCount(testId: String): Int {
        val userId = Firebase.auth.currentUser?.uid ?: return 0
        val snapshot = db.collection("results")
            .whereEqualTo("testId", testId)
            .whereEqualTo("userId", userId)
            .get()
            .await()
        return snapshot.size()
    }

    fun getTestResults(): Flow<List<TestResult>> = callbackFlow {
        val userId = Firebase.auth.currentUser?.uid ?: ""
        val listener = db.collection("results")
            .whereEqualTo("userId", userId)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    close(error)
                    return@addSnapshotListener
                }
                val results = snapshot?.documents?.mapNotNull { 
                    it.toObject(TestResult::class.java)?.copy(id = it.id) 
                } ?: emptyList()
                trySend(results)
            }
        awaitClose { listener.remove() }
    }
}
