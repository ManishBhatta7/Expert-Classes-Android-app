package com.example.expertclasses.data.local

import android.content.Context
import android.util.Log
import com.example.expertclasses.ExpertClassesApp
import com.example.expertclasses.data.model.Question
import com.example.expertclasses.data.model.Test
import com.example.expertclasses.data.model.TestResult
import com.example.expertclasses.data.network.ConnectivityObserver
import com.example.expertclasses.data.repository.FirestoreRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class OfflineSyncManager(
    private val context: Context = ExpertClassesApp.instance,
    private val repository: FirestoreRepository = FirestoreRepository()
) {
    private val dbHelper = LocalDatabaseHelper.getInstance(context)
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val _downloadedTestIds = MutableStateFlow<Set<String>>(emptySet())
    val downloadedTestIds: StateFlow<Set<String>> = _downloadedTestIds.asStateFlow()

    private val _isSyncing = MutableStateFlow(false)
    val isSyncing: StateFlow<Boolean> = _isSyncing.asStateFlow()

    private val _pendingCount = MutableStateFlow(0)
    val pendingCount: StateFlow<Int> = _pendingCount.asStateFlow()

    companion object {
        private const val TAG = "OfflineSyncManager"

        @Volatile
        private var INSTANCE: OfflineSyncManager? = null

        fun getInstance(context: Context = ExpertClassesApp.instance): OfflineSyncManager {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: OfflineSyncManager(context.applicationContext).also { INSTANCE = it }
            }
        }
    }

    init {
        refreshDownloadedIds()
        refreshPendingCount()
        startNetworkAutoSync()
    }

    fun refreshDownloadedIds() {
        scope.launch {
            val ids = dbHelper.getDownloadedTestIds()
            _downloadedTestIds.value = ids
        }
    }

    fun refreshPendingCount() {
        scope.launch {
            _pendingCount.value = dbHelper.getPendingResultCount()
        }
    }

    suspend fun downloadTest(test: Test): Boolean = withContext(Dispatchers.IO) {
        try {
            val questions = repository.getQuestions(test.id)
            if (questions.isNotEmpty()) {
                dbHelper.saveTestWithQuestions(test, questions)
                refreshDownloadedIds()
                Log.d(TAG, "Test ${test.id} downloaded successfully with ${questions.size} questions")
                true
            } else {
                Log.w(TAG, "Cannot download test ${test.id}: no questions found")
                false
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to download test ${test.id}", e)
            false
        }
    }

    fun deleteDownloadedTest(testId: String) {
        scope.launch {
            dbHelper.deleteDownloadedTest(testId)
            refreshDownloadedIds()
        }
    }

    fun isTestDownloaded(testId: String): Boolean {
        return _downloadedTestIds.value.contains(testId) || dbHelper.isTestDownloaded(testId)
    }

    fun getDownloadedQuestions(testId: String): List<Question> {
        return dbHelper.getDownloadedQuestions(testId)
    }

    fun queuePendingResult(result: TestResult) {
        dbHelper.enqueuePendingResult(result)
        refreshPendingCount()
        Log.d(TAG, "Queued offline result for test: ${result.testTitle}")
    }

    suspend fun syncPendingResults(): Int = withContext(Dispatchers.IO) {
        if (!ConnectivityObserver.isOnline(context)) {
            Log.d(TAG, "Offline, skipping sync")
            return@withContext 0
        }

        val pending = dbHelper.getPendingResults()
        if (pending.isEmpty()) {
            return@withContext 0
        }

        _isSyncing.value = true
        var syncedCount = 0
        try {
            for (result in pending) {
                try {
                    repository.submitTestResultDirect(result)
                    dbHelper.removePendingResult(result.id)
                    syncedCount++
                    Log.d(TAG, "Synced pending result: ${result.id} for ${result.testTitle}")
                } catch (e: Exception) {
                    Log.e(TAG, "Failed syncing result ${result.id}, keeping in queue", e)
                }
            }
        } finally {
            _isSyncing.value = false
            refreshPendingCount()
        }
        syncedCount
    }

    private fun startNetworkAutoSync() {
        scope.launch {
            ConnectivityObserver.observeNetwork(context).collect { isOnline ->
                if (isOnline) {
                    Log.d(TAG, "Network restored, attempting auto-sync of pending test submissions")
                    syncPendingResults()
                }
            }
        }
    }
}
