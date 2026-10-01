package com.example.expertclasses.ui.auth

import android.app.Activity
import androidx.lifecycle.ViewModel
import com.google.firebase.Firebase
import com.google.firebase.FirebaseException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.PhoneAuthCredential
import com.google.firebase.auth.PhoneAuthOptions
import com.google.firebase.auth.PhoneAuthProvider
import com.google.firebase.auth.auth
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.concurrent.TimeUnit

data class AuthState(
    val isAuthenticated: Boolean = false,
    val isLoading: Boolean = false,
    val email: String = "",
    val password: String = "",
    val name: String = "",
    val phone: String = "",
    val otpCode: String = "",
    val verificationId: String? = null,
    val isOtpSent: Boolean = false,
    val loginMode: String = "phone", // "phone" or "email"
    val errorMessage: String? = null,
)

class AuthViewModel : ViewModel() {
    private val auth: FirebaseAuth = Firebase.auth
    private val _state = MutableStateFlow(AuthState(isAuthenticated = auth.currentUser != null))
    val state: StateFlow<AuthState> = _state.asStateFlow()

    fun onEmailChange(email: String) {
        _state.value = _state.value.copy(email = email, errorMessage = null)
    }

    fun onPasswordChange(password: String) {
        _state.value = _state.value.copy(password = password, errorMessage = null)
    }

    fun onNameChange(name: String) {
        _state.value = _state.value.copy(name = name, errorMessage = null)
    }

    fun onPhoneChange(phone: String) {
        _state.value = _state.value.copy(phone = phone, errorMessage = null)
    }

    fun onOtpCodeChange(otpCode: String) {
        _state.value = _state.value.copy(otpCode = otpCode, errorMessage = null)
    }

    fun onLoginModeChange(mode: String) {
        _state.value = _state.value.copy(
            loginMode = mode,
            errorMessage = null,
            isOtpSent = false,
            phone = "",
            otpCode = "",
            name = "",
            verificationId = null
        )
    }

    fun onLoginClick() {
        val current = _state.value
        if (current.email.isBlank() || current.password.isBlank()) {
            _state.value = current.copy(errorMessage = "Please enter email and password")
            return
        }
        _state.value = current.copy(isLoading = true, errorMessage = null)
        
        auth.signInWithEmailAndPassword(current.email.trim(), current.password)
            .addOnCompleteListener { task ->
                if (task.isSuccessful) {
                    val user = task.result?.user
                    // Fetch name from Firestore and update displayName in Firebase Auth if needed
                    val uid = user?.uid ?: ""
                    val db = com.google.firebase.firestore.FirebaseFirestore.getInstance()
                    db.collection("users").document(uid).get()
                        .addOnSuccessListener { doc ->
                            if (doc.exists()) {
                                val firestoreName = doc.getString("name") ?: ""
                                if (firestoreName.isNotBlank() && user?.displayName.isNullOrBlank()) {
                                    val profileUpdates = com.google.firebase.auth.userProfileChangeRequest {
                                        displayName = firestoreName
                                    }
                                    user?.updateProfile(profileUpdates)
                                }
                            }
                            _state.value = current.copy(isAuthenticated = true, isLoading = false)
                        }
                        .addOnFailureListener {
                            _state.value = current.copy(isAuthenticated = true, isLoading = false)
                        }
                } else {
                    _state.value = current.copy(
                        isLoading = false,
                        errorMessage = task.exception?.message ?: "Login failed. Check credentials."
                    )
                }
            }
    }

    fun sendOtp(activity: Activity) {
        val current = _state.value
        val rawPhone = current.phone.trim()
        
        if (rawPhone.isBlank()) {
            _state.value = current.copy(errorMessage = "Please enter phone number")
            return
        }
        
        // Format the phone number to standard E.164 (e.g., +91XXXXXXXXXX)
        val cleaned = rawPhone.replace(Regex("[^0-9+]"), "")
        val formattedPhone = when {
            cleaned.startsWith("+") -> cleaned
            cleaned.length == 10 -> "+91$cleaned"
            cleaned.length == 12 && cleaned.startsWith("91") -> "+$cleaned"
            else -> cleaned
        }
        
        // Get the raw 10-digit version for database fallback lookup
        val raw10DigitPhone = if (formattedPhone.startsWith("+91") && formattedPhone.length == 13) {
            formattedPhone.substring(3)
        } else if (formattedPhone.startsWith("+") && formattedPhone.length > 1) {
            formattedPhone.substring(1)
        } else {
            formattedPhone
        }
        
        _state.value = current.copy(isLoading = true, errorMessage = null)
        
        // Verify phone is registered in Firestore first (look up standard or raw format)
        val db = com.google.firebase.firestore.FirebaseFirestore.getInstance()
        db.collection("users")
            .whereIn("phone", listOf(formattedPhone, raw10DigitPhone))
            .get()
            .addOnSuccessListener { querySnapshot ->
                if (querySnapshot.isEmpty) {
                    _state.value = _state.value.copy(
                        isLoading = false,
                        errorMessage = "Phone number is not registered. Contact your teacher."
                    )
                } else {
                    startFirebasePhoneVerification(formattedPhone, activity)
                }
            }
            .addOnFailureListener { e ->
                _state.value = _state.value.copy(
                    isLoading = false,
                    errorMessage = "Verification check failed: ${e.localizedMessage}"
                )
            }
    }

    private fun startFirebasePhoneVerification(phone: String, activity: Activity) {
        val callbacks = object : PhoneAuthProvider.OnVerificationStateChangedCallbacks() {
            override fun onVerificationCompleted(credential: PhoneAuthCredential) {
                signInWithPhoneCredential(credential)
            }

            override fun onVerificationFailed(e: FirebaseException) {
                _state.value = _state.value.copy(
                    isLoading = false,
                    errorMessage = e.message ?: "Phone verification failed"
                )
            }

            override fun onCodeSent(
                verificationId: String,
                token: PhoneAuthProvider.ForceResendingToken
            ) {
                _state.value = _state.value.copy(
                    isLoading = false,
                    verificationId = verificationId,
                    isOtpSent = true,
                    errorMessage = null
                )
            }
        }

        val options = PhoneAuthOptions.newBuilder(auth)
            .setPhoneNumber(phone)
            .setTimeout(60L, TimeUnit.SECONDS)
            .setActivity(activity)
            .setCallbacks(callbacks)
            .build()
        
        PhoneAuthProvider.verifyPhoneNumber(options)
    }

    fun verifyOtp() {
        val current = _state.value
        val verificationId = current.verificationId
        val otpCode = current.otpCode.trim()
        
        if (verificationId == null) {
            _state.value = current.copy(errorMessage = "Verification ID missing. Send OTP again.")
            return
        }
        if (otpCode.length < 6) {
            _state.value = current.copy(errorMessage = "Please enter 6-digit OTP code")
            return
        }
        
        _state.value = current.copy(isLoading = true, errorMessage = null)
        
        val credential = PhoneAuthProvider.getCredential(verificationId, otpCode)
        signInWithPhoneCredential(credential)
    }

    private fun signInWithPhoneCredential(credential: PhoneAuthCredential) {
        auth.signInWithCredential(credential)
            .addOnCompleteListener { task ->
                if (task.isSuccessful) {
                    val user = task.result?.user
                    val uid = user?.uid ?: ""
                    val rawPhone = _state.value.phone.trim()
                    val enteredName = _state.value.name.trim()

                    if (enteredName.isNotBlank()) {
                        val profileUpdates = com.google.firebase.auth.userProfileChangeRequest {
                            displayName = enteredName
                        }
                        user?.updateProfile(profileUpdates)
                    }

                    // Build both phone formats to match whatever is stored in Firestore
                    val cleaned = rawPhone.replace(Regex("[^0-9+]"), "")
                    val formattedPhone = when {
                        cleaned.startsWith("+") -> cleaned
                        cleaned.length == 10 -> "+91$cleaned"
                        cleaned.length == 12 && cleaned.startsWith("91") -> "+$cleaned"
                        else -> cleaned
                    }
                    val raw10DigitPhone = if (formattedPhone.startsWith("+91") && formattedPhone.length == 13) {
                        formattedPhone.substring(3)
                    } else {
                        rawPhone
                    }

                    // Bind UID and optionally name to Firestore student profile
                    val db = com.google.firebase.firestore.FirebaseFirestore.getInstance()
                    db.collection("users")
                        .whereIn("phone", listOf(formattedPhone, raw10DigitPhone))
                        .get()
                        .addOnSuccessListener { querySnapshot ->
                            if (!querySnapshot.isEmpty) {
                                val doc = querySnapshot.documents.first()
                                val updates = mutableMapOf<String, Any>("uid" to uid)
                                if (enteredName.isNotBlank()) {
                                    updates["name"] = enteredName
                                }
                                doc.reference.update(updates)
                                    .addOnCompleteListener {
                                        _state.value = _state.value.copy(
                                            isAuthenticated = true,
                                            isLoading = false
                                        )
                                    }
                            } else {
                                _state.value = _state.value.copy(
                                    isAuthenticated = true,
                                    isLoading = false
                                )
                            }
                        }
                        .addOnFailureListener {
                            _state.value = _state.value.copy(
                                isAuthenticated = true,
                                isLoading = false
                            )
                        }
                } else {
                    _state.value = _state.value.copy(
                        isLoading = false,
                        errorMessage = task.exception?.message ?: "OTP Verification failed."
                    )
                }
            }
    }

    fun onForgotPasswordClick() {
        val currentEmail = _state.value.email.trim()
        if (currentEmail.isBlank()) {
            _state.value = _state.value.copy(errorMessage = "Please enter your email first to reset password")
            return
        }
        
        _state.value = _state.value.copy(isLoading = true, errorMessage = null)
        
        auth.sendPasswordResetEmail(currentEmail)
            .addOnCompleteListener { task ->
                if (task.isSuccessful) {
                    _state.value = _state.value.copy(
                        isLoading = false,
                        errorMessage = "Password reset email sent!"
                    )
                } else {
                    _state.value = _state.value.copy(
                        isLoading = false,
                        errorMessage = task.exception?.message ?: "Failed to send reset email"
                    )
                }
            }
    }

    fun onSkipLogin() {
        _state.value = _state.value.copy(isLoading = true)
        auth.signInAnonymously()
            .addOnCompleteListener {
                _state.value = _state.value.copy(
                    isLoading = false,
                    isAuthenticated = true
                )
            }
            .addOnFailureListener {
                _state.value = _state.value.copy(
                    isLoading = false,
                    isAuthenticated = true
                )
            }
    }

    fun onLogout() {
        auth.signOut()
        _state.value = AuthState()
    }
}
