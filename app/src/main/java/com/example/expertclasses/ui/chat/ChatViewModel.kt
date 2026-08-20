package com.example.expertclasses.ui.chat

import android.content.ContentResolver
import android.media.MediaRecorder
import android.net.Uri
import android.webkit.MimeTypeMap
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.expertclasses.data.model.ChatMessage
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.ListenerRegistration
import com.example.expertclasses.data.repository.GoogleDriveUploader
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import java.io.File
import java.io.FileInputStream

data class ChatUiState(
    val messages: List<ChatMessage> = emptyList(),
    val isLoading: Boolean = false,
    val unreadByStudent: Boolean = false,
    val unreadByAdmin: Boolean = false,
    val adminLastReadTime: Long = 0L,
    val isAdminTyping: Boolean = false,
    val studentName: String = "",
    val isRecording: Boolean = false,
    val amplitudes: List<Float> = emptyList(),
    val errorMessage: String? = null
)

class ChatViewModel : ViewModel() {
    private val db = FirebaseFirestore.getInstance()
    private val auth = Firebase.auth
    private var messagesListener: ListenerRegistration? = null
    private var conversationListener: ListenerRegistration? = null

    private var mediaRecorder: MediaRecorder? = null
    private var audioFile: File? = null

    private val _state = MutableStateFlow(ChatUiState())
    val state: StateFlow<ChatUiState> = _state.asStateFlow()

    init {
        startConversationListener()
    }

    private fun startConversationListener() {
        val userId = auth.currentUser?.uid ?: return
        
        // Listen to parent conversation document to get unreadByStudent state
        conversationListener = db.collection("chats").document(userId)
            .addSnapshotListener { snapshot, error ->
                if (error == null && snapshot != null && snapshot.exists()) {
                    val unreadStudent = snapshot.getBoolean("unreadByStudent") ?: false
                    val unreadAdmin = snapshot.getBoolean("unreadByAdmin") ?: false
                    val adminLastRead = snapshot.getLong("adminLastReadTime") ?: 0L
                    val isTyping = snapshot.getBoolean("isAdminTyping") ?: false
                    val name = snapshot.getString("studentName") ?: ""
                    _state.update { it.copy(
                        unreadByStudent = unreadStudent,
                        unreadByAdmin = unreadAdmin,
                        adminLastReadTime = adminLastRead,
                        isAdminTyping = isTyping,
                        studentName = name
                    ) }
                }
            }
        
        // Listen to messages subcollection
        _state.update { it.copy(isLoading = true) }
        messagesListener = db.collection("chats").document(userId)
            .collection("messages")
            .orderBy("timestamp", Query.Direction.ASCENDING)
            .addSnapshotListener { snapshot, error ->
                _state.update { it.copy(isLoading = false) }
                if (error == null && snapshot != null) {
                    val msgList = snapshot.documents.mapNotNull { doc ->
                        doc.toObject(ChatMessage::class.java)?.copy(
                            id = doc.id,
                            isSentToServer = !doc.metadata.hasPendingWrites()
                        )
                    }
                    _state.update { it.copy(messages = msgList) }
                }
            }
    }

    private suspend fun sendMessageInternal(text: String, imageUrl: String? = null, audioUrl: String? = null) {
        val userId = auth.currentUser?.uid ?: return
        if (text.isBlank() && imageUrl == null && audioUrl == null) return

        // Get student's details
        var studentName = auth.currentUser?.displayName ?: ""
        val studentEmail = auth.currentUser?.email ?: "No Email"
        
        if (studentName.isBlank()) {
            val userDoc = db.collection("users").document(userId).get().await()
            if (userDoc.exists()) {
                studentName = userDoc.getString("name") ?: "Student"
            }
        }
        if (studentName.isBlank()) studentName = "Student"

        val timestamp = System.currentTimeMillis()
        
        // Add message to subcollection
        val message = ChatMessage(
            senderId = userId,
            senderName = studentName,
            text = text.trim(),
            timestamp = timestamp,
            imageUrl = imageUrl,
            audioUrl = audioUrl
        )
        db.collection("chats").document(userId)
            .collection("messages")
            .add(message)
            .await()

        // Update parent conversation metadata
        val updateData = hashMapOf(
            "studentId" to userId,
            "studentName" to studentName,
            "studentEmail" to studentEmail,
            "lastMessage" to when {
                imageUrl != null -> "[Image Attachment]"
                audioUrl != null -> "[Voice Message]"
                else -> text.trim()
            },
            "lastMessageAt" to timestamp,
            "unreadByAdmin" to true,
            "unreadByStudent" to false
        )
        db.collection("chats").document(userId).set(updateData).await()
    }

    fun sendMessage(text: String, imageUrl: String? = null, audioUrl: String? = null) {
        viewModelScope.launch {
            try {
                sendMessageInternal(text, imageUrl, audioUrl)
            } catch (e: Exception) {
                android.util.Log.e("ChatViewModel", "Error sending message", e)
                _state.update { it.copy(errorMessage = "Failed to send message: ${e.localizedMessage}") }
            }
        }
    }

    fun uploadChatImage(uri: Uri, caption: String, contentResolver: ContentResolver) {
        val userId = auth.currentUser?.uid ?: return
        _state.update { it.copy(isLoading = true, errorMessage = null) }
        
        viewModelScope.launch {
            try {
                val mime = MimeTypeMap.getSingleton()
                val mimeType = contentResolver.getType(uri) ?: "image/jpeg"
                val extension = mime.getExtensionFromMimeType(mimeType) ?: "jpg"
                val fileName = "chat_image_${System.currentTimeMillis()}.$extension"
                
                val inputStream = contentResolver.openInputStream(uri) 
                    ?: throw Exception("Could not open image stream")
                val bytes = inputStream.use { it.readBytes() }
                
                val studentName = _state.value.studentName.ifBlank {
                    auth.currentUser?.displayName ?: "Student"
                }
                
                val downloadUrl = GoogleDriveUploader.uploadBytes(
                    bytes = bytes,
                    fileName = fileName,
                    mimeType = mimeType,
                    studentName = studentName,
                    subject = "Support Chat"
                )
                
                sendMessageInternal(caption, imageUrl = downloadUrl)
            } catch (e: Exception) {
                android.util.Log.e("ChatViewModel", "Error uploading image", e)
                _state.update { it.copy(isLoading = false, errorMessage = "Failed to upload image: ${e.localizedMessage}") }
            }
        }
    }

    fun startVoiceRecording(context: android.content.Context) {
        val userId = auth.currentUser?.uid ?: return
        if (_state.value.isRecording) return

        try {
            audioFile = File(context.cacheDir, "chat_temp_${userId}_${System.currentTimeMillis()}.m4a")
            mediaRecorder = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S) {
                MediaRecorder(context)
            } else {
                @Suppress("DEPRECATION")
                MediaRecorder()
            }.apply {
                setAudioSource(MediaRecorder.AudioSource.MIC)
                setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
                setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                setOutputFile(audioFile?.absolutePath)
                prepare()
                start()
            }
            _state.update { it.copy(isRecording = true, amplitudes = emptyList()) }

            viewModelScope.launch {
                while (_state.value.isRecording) {
                    val amp = try {
                        mediaRecorder?.maxAmplitude ?: 0
                    } catch (_: Exception) {
                        0
                    }
                    val normalized = (amp.toFloat() / 32767f).coerceIn(0f, 1f)
                    _state.update { state ->
                        val updatedList = (state.amplitudes + normalized).takeLast(40)
                        state.copy(amplitudes = updatedList)
                    }
                    kotlinx.coroutines.delay(100)
                }
            }
        } catch (e: Exception) {
            android.util.Log.e("ChatViewModel", "Error starting voice recording", e)
            audioFile?.delete()
            audioFile = null
        }
    }

    fun stopVoiceRecording() {
        if (!_state.value.isRecording) return
        val userId = auth.currentUser?.uid ?: return

        try {
            mediaRecorder?.apply {
                stop()
                release()
            }
        } catch (e: Exception) {
            android.util.Log.e("ChatViewModel", "Error stopping MediaRecorder", e)
            mediaRecorder = null
            audioFile?.delete()
            audioFile = null
            _state.update { it.copy(isRecording = false, isLoading = false) }
            return
        }
        mediaRecorder = null
        _state.update { it.copy(isRecording = false, isLoading = true, errorMessage = null) }

        val fileToUpload = audioFile
        if (fileToUpload != null && fileToUpload.exists() && fileToUpload.length() > 0) {
            viewModelScope.launch {
                try {
                    val fileName = "chat_audio_${System.currentTimeMillis()}.m4a"
                    val bytes = fileToUpload.readBytes()
                    
                    val studentName = _state.value.studentName.ifBlank {
                        auth.currentUser?.displayName ?: "Student"
                    }
                    
                    val downloadUrl = GoogleDriveUploader.uploadBytes(
                        bytes = bytes,
                        fileName = fileName,
                        mimeType = "audio/mp4",
                        studentName = studentName,
                        subject = "Support Chat"
                    )
                    
                    sendMessageInternal("", audioUrl = downloadUrl)
                } catch (e: Exception) {
                    android.util.Log.e("ChatViewModel", "Error uploading voice message", e)
                    _state.update { it.copy(isLoading = false, errorMessage = "Failed to upload voice message: ${e.localizedMessage}") }
                } finally {
                    fileToUpload.delete()
                    audioFile = null
                }
            }
        } else {
            fileToUpload?.delete()
            audioFile = null
            _state.update { it.copy(isLoading = false) }
        }
    }

    fun cancelVoiceRecording() {
        if (!_state.value.isRecording) return
        try {
            mediaRecorder?.apply {
                stop()
                release()
            }
        } catch (e: Exception) {
            android.util.Log.e("ChatViewModel", "Error cancelling voice recording", e)
        }
        mediaRecorder = null
        audioFile?.delete()
        audioFile = null
        _state.update { it.copy(isRecording = false) }
    }

    fun clearError() {
        _state.update { it.copy(errorMessage = null) }
    }

    fun markAsRead() {
        val userId = auth.currentUser?.uid ?: return
        db.collection("chats").document(userId)
            .update("unreadByStudent", false)
    }

    private var typingJob: kotlinx.coroutines.Job? = null
    fun setTyping(isTyping: Boolean) {
        val userId = auth.currentUser?.uid ?: return
        typingJob?.cancel()
        typingJob = viewModelScope.launch {
            try {
                db.collection("chats").document(userId)
                    .set(mapOf("isStudentTyping" to isTyping), com.google.firebase.firestore.SetOptions.merge())
                    .await()
            } catch (_: Exception) {}
        }
    }

    fun deleteMessage(messageId: String) {
        val userId = auth.currentUser?.uid ?: return
        viewModelScope.launch {
            try {
                db.collection("chats").document(userId)
                    .collection("messages").document(messageId)
                    .delete()
                    .await()
            } catch (e: Exception) {
                android.util.Log.e("ChatViewModel", "Error deleting message", e)
                _state.update { it.copy(errorMessage = "Failed to delete message: ${e.localizedMessage}") }
            }
        }
    }

    override fun onCleared() {
        super.onCleared()
        messagesListener?.remove()
        conversationListener?.remove()
        cancelVoiceRecording()
    }
}
