package com.example.expertclasses.ui.profile

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.auth.userProfileChangeRequest
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

data class ProfileState(
    val isLoading: Boolean = true,
    val name: String = "",
    val email: String = "",
    val phone: String = "",
    val batchName: String = "Default Batch",
    val successMessage: String? = null,
    val errorMessage: String? = null
)

class ProfileViewModel : ViewModel() {
    private val auth = Firebase.auth
    private val db = Firebase.firestore

    private val _state = MutableStateFlow(ProfileState())
    val state: StateFlow<ProfileState> = _state.asStateFlow()

    init {
        loadProfile()
    }

    fun loadProfile() {
        viewModelScope.launch {
            _state.value = _state.value.copy(isLoading = true, errorMessage = null, successMessage = null)
            val user = auth.currentUser
            if (user == null) {
                _state.value = _state.value.copy(isLoading = false, errorMessage = "User not logged in")
                return@launch
            }

            var name = user.displayName ?: ""
            val email = user.email ?: ""
            var phone = user.phoneNumber ?: ""
            var batchName = "General Batch"

            try {
                // Try fetching by UID first
                var userDoc = db.collection("users").document(user.uid).get().await()
                if (!userDoc.exists() && email.isNotBlank()) {
                    // Fallback to query by email
                    val query = db.collection("users").whereEqualTo("email", email).get().await()
                    if (!query.isEmpty) {
                        userDoc = query.documents.first()
                    }
                }

                if (userDoc.exists()) {
                    val firestoreName = userDoc.getString("name") ?: ""
                    if (firestoreName.isNotBlank()) name = firestoreName
                    
                    val firestorePhone = userDoc.getString("phone") ?: ""
                    if (firestorePhone.isNotBlank()) phone = firestorePhone

                    val batchId = userDoc.getString("batchId") ?: userDoc.getString("batch") ?: ""
                    if (batchId.isNotBlank()) {
                        val batchDoc = db.collection("batches").document(batchId).get().await()
                        if (batchDoc.exists()) {
                            batchName = batchDoc.getString("name") ?: batchId
                        }
                    }
                }
            } catch (e: Exception) {
                // Log exception silently and keep defaults
            }

            _state.value = ProfileState(
                isLoading = false,
                name = if (name.isBlank()) "Student" else name,
                email = if (email.isBlank()) "No Email" else email,
                phone = phone,
                batchName = batchName
            )
        }
    }

    fun updateProfile(newName: String, newPhone: String) {
        viewModelScope.launch {
            val user = auth.currentUser ?: return@launch
            val trimmedName = newName.trim()
            val trimmedPhone = newPhone.trim()

            if (trimmedName.isBlank()) {
                _state.value = _state.value.copy(errorMessage = "Name cannot be empty")
                return@launch
            }

            _state.value = _state.value.copy(isLoading = true, errorMessage = null, successMessage = null)

            try {
                // Update Firebase Auth Display Name
                val profileUpdates = userProfileChangeRequest {
                    displayName = trimmedName
                }
                user.updateProfile(profileUpdates).await()

                // Update Firestore user document
                val updates = hashMapOf<String, Any>(
                    "name" to trimmedName,
                    "phone" to trimmedPhone
                )
                db.collection("users").document(user.uid).set(updates, com.google.firebase.firestore.SetOptions.merge()).await()

                _state.value = _state.value.copy(
                    isLoading = false,
                    name = trimmedName,
                    phone = trimmedPhone,
                    successMessage = "Profile updated successfully!"
                )
            } catch (e: Exception) {
                _state.value = _state.value.copy(
                    isLoading = false,
                    errorMessage = "Failed to update profile: ${e.localizedMessage}"
                )
            }
        }
    }

    fun clearMessages() {
        _state.value = _state.value.copy(successMessage = null, errorMessage = null)
    }
}
