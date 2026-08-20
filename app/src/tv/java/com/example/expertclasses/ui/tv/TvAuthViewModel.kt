package com.example.expertclasses.ui.tv

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

data class TvAuthState(
    val isAuthenticated: Boolean = false,
    val isLoading: Boolean = false,
    val error: String? = null,
    /** Current PIN digits entered (max 4 digits) */
    val enteredPin: String = "",
)

class TvAuthViewModel : ViewModel() {

    private val auth = Firebase.auth
    private val db   = Firebase.firestore

    private val _state = MutableStateFlow(TvAuthState())
    val state: StateFlow<TvAuthState> = _state.asStateFlow()

    init {
        // If already signed in (e.g. anonymous auth from a previous session), skip PIN
        if (auth.currentUser != null) {
            _state.value = _state.value.copy(isAuthenticated = true)
        }
    }

    /** Append a digit (0–9) to the entered PIN. Max 4 digits. */
    fun appendDigit(digit: Int) {
        val current = _state.value.enteredPin
        if (current.length >= 4) return
        val updated = current + digit.toString()
        _state.value = _state.value.copy(enteredPin = updated, error = null)
        if (updated.length == 4) verifyPin(updated)
    }

    /** Delete the last digit entered. */
    fun deleteLastDigit() {
        val current = _state.value.enteredPin
        if (current.isEmpty()) return
        _state.value = _state.value.copy(enteredPin = current.dropLast(1), error = null)
    }

    /** Clear entered PIN (e.g. after a failed attempt). */
    fun clearPin() {
        _state.value = _state.value.copy(enteredPin = "", error = null)
    }

    private fun verifyPin(enteredPin: String) {
        viewModelScope.launch {
            _state.value = _state.value.copy(isLoading = true, error = null)
            try {
                // Fetch the PIN stored by the admin in Firestore: config/tvAccess { pin: "XXXX" }
                val doc = db.collection("config").document("tvAccess").get().await()
                val correctPin = doc.getString("pin") ?: ""

                if (enteredPin == correctPin) {
                    // Sign in anonymously so Firestore auth rules are satisfied
                    if (auth.currentUser == null) {
                        auth.signInAnonymously().await()
                    }
                    _state.value = _state.value.copy(
                        isAuthenticated = true,
                        isLoading = false,
                        enteredPin = "",
                    )
                } else {
                    _state.value = _state.value.copy(
                        isLoading = false,
                        enteredPin = "",
                        error = "Incorrect PIN. Please try again.",
                    )
                }
            } catch (e: Exception) {
                _state.value = _state.value.copy(
                    isLoading = false,
                    enteredPin = "",
                    error = "Error: ${e.localizedMessage}",
                )
            }
        }
    }
}
