package com.example.expertclasses.data.repository

import com.example.expertclasses.data.model.AppVersion
import com.google.firebase.firestore.ktx.firestore
import com.google.firebase.ktx.Firebase
import kotlinx.coroutines.tasks.await

class UpdateRepository {

    private val db = Firebase.firestore

    /**
     * Fetches the latest app version info from Firestore.
     * Returns null if the document doesn't exist or an error occurs.
     */
    suspend fun getLatestVersion(): AppVersion? {
        return try {
            val snapshot = db.collection("config")
                .document("app_version")
                .get()
                .await()
            snapshot.toObject(AppVersion::class.java)
        } catch (e: Exception) {
            null
        }
    }
}
