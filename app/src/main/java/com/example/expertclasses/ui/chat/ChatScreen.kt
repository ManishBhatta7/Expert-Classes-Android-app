package com.example.expertclasses.ui.chat

import android.Manifest
import android.content.pm.PackageManager
import android.media.MediaPlayer
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asAndroidPath
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import coil3.compose.AsyncImage
import com.example.expertclasses.theme.*
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import java.text.SimpleDateFormat
import java.util.*

@OptIn(ExperimentalMaterial3Api::class, ExperimentalFoundationApi::class)
@Composable
fun ChatScreen(
    onBack: () -> Unit,
    viewModel: ChatViewModel = viewModel()
) {
    val state by viewModel.state.collectAsState()
    var textInput by remember { mutableStateOf("") }
    val listState = rememberLazyListState()
    val context = LocalContext.current
    val currentUserId = Firebase.auth.currentUser?.uid ?: ""

    var pendingImageUri by remember { mutableStateOf<Uri?>(null) }
    var captionText by remember { mutableStateOf("") }

    // Image Editing States
    var editBitmap by remember { mutableStateOf<android.graphics.Bitmap?>(null) }
    var originalBitmap by remember { mutableStateOf<android.graphics.Bitmap?>(null) }
    var isDrawingMode by remember { mutableStateOf(false) }
    var isCropMode by remember { mutableStateOf(false) }
    var selectedColor by remember { mutableStateOf(Color.Red) }
    var strokeWidth by remember { mutableStateOf(10f) }
    var displayWidth by remember { mutableStateOf(1f) }
    var displayHeight by remember { mutableStateOf(1f) }
    val drawPaths = remember { mutableStateListOf<PathStroke>() }
    var currentPath by remember { mutableStateOf<androidx.compose.ui.graphics.Path?>(null) }
    var recomposeTrigger by remember { mutableStateOf(false) }
    var cropRect by remember { mutableStateOf(androidx.compose.ui.geometry.Rect(150f, 150f, 650f, 650f)) }

    // Message Deletion States
    var selectedMessageForDelete by remember { mutableStateOf<com.example.expertclasses.data.model.ChatMessage?>(null) }
    var showDeleteDialog by remember { mutableStateOf(false) }

    // Load selected image Uri as a mutable Bitmap
    LaunchedEffect(pendingImageUri) {
        if (pendingImageUri != null) {
            editBitmap = null
            originalBitmap = null
            drawPaths.clear()
            isDrawingMode = false
            isCropMode = false
            try {
                val source = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) {
                    android.graphics.ImageDecoder.createSource(context.contentResolver, pendingImageUri!!)
                } else {
                    null
                }
                val rawBitmap = if (source != null) {
                    android.graphics.ImageDecoder.decodeBitmap(source) { decoder, _, _ ->
                        decoder.isMutableRequired = true
                    }
                } else {
                    @Suppress("DEPRECATION")
                    android.provider.MediaStore.Images.Media.getBitmap(context.contentResolver, pendingImageUri)
                }
                val mutableBitmap = rawBitmap.copy(android.graphics.Bitmap.Config.ARGB_8888, true)
                editBitmap = mutableBitmap
                originalBitmap = mutableBitmap.copy(android.graphics.Bitmap.Config.ARGB_8888, true)
            } catch (e: Exception) {
                android.util.Log.e("ChatScreen", "Error loading bitmap", e)
            }
        }
    }

    // Image Picker Launcher
    val imagePickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent(),
        onResult = { uri ->
            if (uri != null) {
                pendingImageUri = uri
                captionText = ""
            }
        }
    )

    // Audio Permission Launcher
    val recordAudioPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
        onResult = { isGranted ->
            if (isGranted) {
                viewModel.startVoiceRecording(context)
            }
        }
    )

    // Mark messages as read when opening chat
    LaunchedEffect(Unit) {
        viewModel.markAsRead()
    }

    // Typing Status Debounce
    LaunchedEffect(textInput) {
        if (textInput.isNotEmpty()) {
            viewModel.setTyping(true)
            kotlinx.coroutines.delay(3000)
            viewModel.setTyping(false)
        } else {
            viewModel.setTyping(false)
        }
    }

    // Scroll to the bottom when new messages arrive
    LaunchedEffect(state.messages.size) {
        if (state.messages.isNotEmpty()) {
            listState.animateScrollToItem(state.messages.size - 1)
            viewModel.markAsRead()
        }
    }

    // Show error toast if any error occurs
    LaunchedEffect(state.errorMessage) {
        state.errorMessage?.let { error ->
            android.widget.Toast.makeText(context, error, android.widget.Toast.LENGTH_LONG).show()
            viewModel.clearError()
        }
    }

    var recordingSeconds by remember { mutableStateOf(0) }
    LaunchedEffect(state.isRecording) {
        if (state.isRecording) {
            recordingSeconds = 0
            while (state.isRecording) {
                kotlinx.coroutines.delay(1000)
                recordingSeconds++
            }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = "Teacher Chat Support",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = White
                        )
                        Text(
                            text = "Ask questions or request help",
                            style = MaterialTheme.typography.labelSmall,
                            color = White.copy(alpha = 0.8f)
                        )
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Back", tint = White)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = DeepBlue
                )
            )
        }
    ) { paddingValues ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .background(MaterialTheme.colorScheme.background)
        ) {
            // Messages List
            LazyColumn(
                state = listState,
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                contentPadding = PaddingValues(top = 16.dp, bottom = 16.dp)
            ) {
                if (state.messages.isEmpty()) {
                    item {
                        Box(
                            modifier = Modifier.fillParentMaxSize(),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "No messages yet. Send a message to start chatting with your teacher!",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.7f),
                                modifier = Modifier.padding(32.dp),
                                textAlign = androidx.compose.ui.text.style.TextAlign.Center
                            )
                        }
                    }
                }

                items(state.messages) { message ->
                    val isOwnMessage = message.senderId == currentUserId
                    val timeString = formatTime(message.timestamp)

                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalAlignment = if (isOwnMessage) Alignment.End else Alignment.Start
                    ) {
                        // Sender Name
                        if (!isOwnMessage) {
                            Text(
                                text = "Teacher (${message.senderName})",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(start = 4.dp, bottom = 2.dp)
                            )
                        }

                        // Message Bubble
                        Box(
                            modifier = Modifier
                                .clip(
                                    RoundedCornerShape(
                                        topStart = 16.dp,
                                        topEnd = 16.dp,
                                        bottomStart = if (isOwnMessage) 16.dp else 2.dp,
                                        bottomEnd = if (isOwnMessage) 2.dp else 16.dp
                                    )
                                )
                                .background(
                                    if (isOwnMessage) VibrantOrange else DeepBlue.copy(alpha = 0.08f)
                                )
                                .combinedClickable(
                                    onClick = {},
                                    onLongClick = {
                                        selectedMessageForDelete = message
                                        showDeleteDialog = true
                                    }
                                )
                                .padding(horizontal = 14.dp, vertical = 10.dp)
                                .widthIn(max = 280.dp)
                        ) {
                            Column {
                                if (message.imageUrl != null) {
                                    // Image Content
                                    AsyncImage(
                                        model = convertToDirectLink(message.imageUrl),
                                        contentDescription = "Image Attachment",
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .heightIn(max = 200.dp)
                                            .clip(RoundedCornerShape(12.dp))
                                    )
                                    Spacer(modifier = Modifier.height(4.dp))
                                }
                                if (message.audioUrl != null) {
                                    // Audio Playback Content
                                    AudioPlayerBubble(
                                        audioUrl = message.audioUrl,
                                        textColor = if (isOwnMessage) White else MaterialTheme.colorScheme.onBackground
                                    )
                                    Spacer(modifier = Modifier.height(4.dp))
                                }
                                if (message.text.isNotEmpty()) {
                                    // Text Content
                                    Text(
                                        text = message.text,
                                        color = if (isOwnMessage) White else MaterialTheme.colorScheme.onBackground,
                                        fontSize = 15.sp,
                                        lineHeight = 20.sp
                                    )
                                    Spacer(modifier = Modifier.height(2.dp))
                                }
                                
                                if (isOwnMessage) {
                                    val isSent = message.isSentToServer
                                    val isRead = (message.timestamp <= state.adminLastReadTime) || !state.unreadByAdmin
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.End,
                                        modifier = Modifier.align(Alignment.End)
                                    ) {
                                        Text(
                                            text = timeString,
                                            color = White.copy(alpha = 0.6f),
                                            fontSize = 10.sp
                                        )
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Icon(
                                            imageVector = if (isRead) Icons.Default.DoneAll else if (isSent) Icons.Default.DoneAll else Icons.Default.Done,
                                            contentDescription = if (isRead) "Read" else if (isSent) "Delivered" else "Sending",
                                            tint = if (isRead) Color(0xFF34B7F1) else if (isSent) Color.LightGray else Color.White.copy(alpha = 0.4f),
                                            modifier = Modifier.size(14.dp)
                                        )
                                    }
                                } else {
                                    Text(
                                        text = timeString,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f),
                                        fontSize = 10.sp,
                                        modifier = Modifier.align(Alignment.End)
                                    )
                                }
                            }
                        }
                    }
                }
            }

            if (state.isLoading) {
                LinearProgressIndicator(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 4.dp),
                    color = VibrantOrange
                )
            }

            if (state.isAdminTyping) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 24.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Teacher is typing",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Spacer(modifier = Modifier.width(4.dp))
                    TypingDots()
                }
            }

            // Input field & media selectors
            Card(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(8.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                shape = RoundedCornerShape(24.dp)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    if (state.isRecording) {
                        // Left side: Recording indicator, Timer & Waveform
                        Row(
                            modifier = Modifier.weight(1f),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            // Blinking red dot
                            val infiniteTransition = rememberInfiniteTransition(label = "blink")
                            val alpha by infiniteTransition.animateFloat(
                                initialValue = 1f,
                                targetValue = 0.2f,
                                animationSpec = infiniteRepeatable(
                                    animation = tween(800, easing = LinearEasing),
                                    repeatMode = RepeatMode.Reverse
                                ),
                                label = "blinkAlpha"
                            )
                            Box(
                                modifier = Modifier
                                    .padding(start = 8.dp)
                                    .size(8.dp)
                                    .clip(CircleShape)
                                    .background(Color.Red.copy(alpha = alpha))
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            val minutes = recordingSeconds / 60
                            val seconds = recordingSeconds % 60
                            Text(
                                text = String.format("%02d:%02d", minutes, seconds),
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.Bold,
                                color = Color.Red
                            )
                            Spacer(modifier = Modifier.width(12.dp))

                            // Waveform amplitude visualization
                            Row(
                                modifier = Modifier
                                    .weight(1f)
                                    .height(24.dp)
                                    .padding(horizontal = 8.dp),
                                horizontalArrangement = Arrangement.Center,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                state.amplitudes.takeLast(20).forEach { amplitude ->
                                    val barHeight = (24.dp * amplitude).coerceAtLeast(2.dp)
                                    Box(
                                        modifier = Modifier
                                            .padding(horizontal = 1.dp)
                                            .width(2.dp)
                                            .height(barHeight)
                                            .background(VibrantOrange)
                                    )
                                }
                            }

                            Text(
                                text = "⬅ Slide left to cancel",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f),
                                modifier = Modifier.padding(end = 8.dp)
                            )
                        }
                    } else {
                        // Left side: Regular input layout (Image attachment and Text input)
                        IconButton(onClick = { imagePickerLauncher.launch("image/*") }) {
                            Icon(
                                imageVector = Icons.Default.AddPhotoAlternate,
                                contentDescription = "Add Photo",
                                tint = DeepBlue
                            )
                        }

                        OutlinedTextField(
                            value = textInput,
                            onValueChange = { textInput = it },
                            placeholder = { Text("Type a message...") },
                            modifier = Modifier
                                .weight(1f)
                                .padding(end = 8.dp),
                            maxLines = 4,
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = Color.Transparent,
                                unfocusedBorderColor = Color.Transparent,
                                cursorColor = DeepBlue
                            ),
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                            keyboardActions = KeyboardActions(onSend = {
                                if (textInput.isNotBlank()) {
                                    viewModel.sendMessage(textInput)
                                    textInput = ""
                                }
                            })
                        )
                    }

                    // Right side: Action Button (Mic or Send)
                    if (textInput.isBlank()) {
                        // Mic button: Always on screen, keeps touch session active
                        Box(
                            modifier = Modifier
                                .padding(end = 4.dp)
                                .size(48.dp)
                                .pointerInput(Unit) {
                                    awaitPointerEventScope {
                                        while (true) {
                                            val down = awaitFirstDown(requireUnconsumed = false)
                                            down.consume()
                                            val hasPermission = ContextCompat.checkSelfPermission(
                                                context, Manifest.permission.RECORD_AUDIO
                                            ) == PackageManager.PERMISSION_GRANTED
                                            if (hasPermission) {
                                                viewModel.startVoiceRecording(context)
                                            } else {
                                                recordAudioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                            }

                                            var isCancelled = false
                                            val startX = down.position.x

                                            do {
                                                val event = awaitPointerEvent()
                                                val pointerChange = event.changes.firstOrNull()
                                                if (pointerChange != null) {
                                                    val currentX = pointerChange.position.x
                                                    // Slide left by more than 120 pixels to cancel
                                                    if (startX - currentX > 120f) {
                                                        isCancelled = true
                                                        viewModel.cancelVoiceRecording()
                                                    }
                                                    pointerChange.consume()
                                                }
                                            } while (event.changes.any { it.pressed } && !isCancelled)

                                            if (!isCancelled) {
                                                viewModel.stopVoiceRecording()
                                            }
                                        }
                                    }
                                },
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Default.Mic,
                                contentDescription = "Hold to record voice message",
                                tint = if (state.isRecording) Color.Red else DeepBlue,
                                modifier = Modifier.size(if (state.isRecording) 32.dp else 24.dp)
                            )
                        }
                    } else {
                        IconButton(
                            onClick = {
                                if (textInput.isNotBlank()) {
                                    viewModel.sendMessage(textInput)
                                    textInput = ""
                                }
                            },
                            colors = IconButtonDefaults.iconButtonColors(
                                containerColor = VibrantOrange,
                                contentColor = White
                            ),
                            modifier = Modifier.size(40.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Default.Send,
                                contentDescription = "Send",
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                }
            }
        }
    }

    if (pendingImageUri != null) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color.Black)
        ) {
            if (editBitmap != null) {
                val bitmapRatio = editBitmap!!.width.toFloat() / editBitmap!!.height.toFloat()
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(bottom = 100.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Box(
                        modifier = Modifier
                            .aspectRatio(bitmapRatio)
                            .onGloballyPositioned { coordinates ->
                                displayWidth = coordinates.size.width.toFloat()
                                displayHeight = coordinates.size.height.toFloat()
                            }
                    ) {
                        Image(
                            bitmap = editBitmap!!.asImageBitmap(),
                            contentDescription = "Editing Image",
                            modifier = Modifier.fillMaxSize(),
                            contentScale = androidx.compose.ui.layout.ContentScale.FillBounds
                        )

                        Canvas(
                            modifier = Modifier
                                .fillMaxSize()
                                .pointerInput(isDrawingMode) {
                                    if (isDrawingMode) {
                                        detectDragGestures(
                                            onDragStart = { offset ->
                                                val newPath = androidx.compose.ui.graphics.Path().apply {
                                                    moveTo(offset.x, offset.y)
                                                }
                                                currentPath = newPath
                                                drawPaths.add(PathStroke(newPath, selectedColor, strokeWidth))
                                            },
                                            onDrag = { change, dragAmount ->
                                                currentPath?.lineTo(change.position.x, change.position.y)
                                                recomposeTrigger = !recomposeTrigger
                                            },
                                            onDragEnd = {
                                                currentPath = null
                                            }
                                        )
                                    }
                                }
                        ) {
                            val _trigger = recomposeTrigger
                            drawPaths.forEach { stroke ->
                                drawPath(
                                    path = stroke.path,
                                    color = stroke.color,
                                    style = androidx.compose.ui.graphics.drawscope.Stroke(
                                        width = stroke.width,
                                        cap = androidx.compose.ui.graphics.StrokeCap.Round,
                                        join = androidx.compose.ui.graphics.StrokeJoin.Round
                                    )
                                )
                            }
                        }

                        if (isCropMode) {
                            Canvas(modifier = Modifier.fillMaxSize()) {
                                val w = size.width
                                val h = size.height
                                drawRect(Color.Black.copy(alpha = 0.6f), size = androidx.compose.ui.geometry.Size(w, cropRect.top))
                                drawRect(
                                    color = Color.Black.copy(alpha = 0.6f),
                                    topLeft = androidx.compose.ui.geometry.Offset(0f, cropRect.bottom),
                                    size = androidx.compose.ui.geometry.Size(w, h - cropRect.bottom)
                                )
                                drawRect(
                                    color = Color.Black.copy(alpha = 0.6f),
                                    topLeft = androidx.compose.ui.geometry.Offset(0f, cropRect.top),
                                    size = androidx.compose.ui.geometry.Size(cropRect.left, cropRect.height)
                                )
                                drawRect(
                                    color = Color.Black.copy(alpha = 0.6f),
                                    topLeft = androidx.compose.ui.geometry.Offset(cropRect.right, cropRect.top),
                                    size = androidx.compose.ui.geometry.Size(w - cropRect.right, cropRect.height)
                                )
                                drawRect(
                                    color = Color.White,
                                    topLeft = cropRect.topLeft,
                                    size = cropRect.size,
                                    style = androidx.compose.ui.graphics.drawscope.Stroke(width = 2.dp.toPx())
                                )
                            }

                            Box(
                                modifier = Modifier
                                    .offset(
                                        x = with(LocalDensity.current) { (cropRect.right - 20f).toDp() },
                                        y = with(LocalDensity.current) { (cropRect.bottom - 20f).toDp() }
                                    )
                                    .size(40.dp)
                                    .background(Color.White, CircleShape)
                                    .pointerInput(Unit) {
                                        detectDragGestures { change, dragAmount ->
                                            change.consume()
                                            val newRight = (cropRect.right + dragAmount.x).coerceIn(cropRect.left + 50f, displayWidth)
                                            val newBottom = (cropRect.bottom + dragAmount.y).coerceIn(cropRect.top + 50f, displayHeight)
                                            cropRect = androidx.compose.ui.geometry.Rect(
                                                left = cropRect.left,
                                                top = cropRect.top,
                                                right = newRight,
                                                bottom = newBottom
                                            )
                                        }
                                    },
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Crop,
                                    contentDescription = "Resize",
                                    tint = Color.Black,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                        }
                    }
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp)
                    .align(Alignment.TopStart),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(
                        onClick = {
                            pendingImageUri = null
                            captionText = ""
                        }
                    ) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Cancel", tint = Color.White)
                    }
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("Edit Photo", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                }

                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (drawPaths.isNotEmpty()) {
                        IconButton(onClick = { drawPaths.removeLast() }) {
                            Icon(Icons.Default.Undo, contentDescription = "Undo", tint = Color.White)
                        }
                    }

                    IconButton(
                        onClick = {
                            editBitmap?.let { bmp ->
                                editBitmap = rotateBitmap(bmp)
                                drawPaths.clear()
                            }
                        }
                    ) {
                        Icon(Icons.Default.RotateRight, contentDescription = "Rotate", tint = Color.White)
                    }

                    IconButton(
                        onClick = {
                            if (isCropMode) {
                                editBitmap?.let { bmp ->
                                    val left = (cropRect.left / displayWidth * bmp.width).coerceIn(0f, bmp.width.toFloat()).toInt()
                                    val top = (cropRect.top / displayHeight * bmp.height).coerceIn(0f, bmp.height.toFloat()).toInt()
                                    val width = (cropRect.width / displayWidth * bmp.width).coerceIn(10f, bmp.width - left.toFloat()).toInt()
                                    val height = (cropRect.height / displayHeight * bmp.height).coerceIn(10f, bmp.height - top.toFloat()).toInt()
                                    if (width > 0 && height > 0) {
                                        editBitmap = android.graphics.Bitmap.createBitmap(bmp, left, top, width, height)
                                        drawPaths.clear()
                                    }
                                }
                                isCropMode = false
                            } else {
                                isDrawingMode = false
                                isCropMode = true
                                cropRect = androidx.compose.ui.geometry.Rect(0f, 0f, displayWidth, displayHeight)
                            }
                        }
                    ) {
                        Icon(
                            imageVector = if (isCropMode) Icons.Default.Check else Icons.Default.Crop,
                            contentDescription = "Crop",
                            tint = if (isCropMode) VibrantOrange else Color.White
                        )
                    }

                    IconButton(
                        onClick = {
                            isCropMode = false
                            isDrawingMode = !isDrawingMode
                        }
                    ) {
                        Icon(
                            imageVector = Icons.Default.Brush,
                            contentDescription = "Draw",
                            tint = if (isDrawingMode) VibrantOrange else Color.White
                        )
                    }
                }
            }

            if (isDrawingMode) {
                Column(
                    modifier = Modifier
                        .align(Alignment.CenterEnd)
                        .padding(end = 16.dp)
                        .background(Color.Black.copy(alpha = 0.5f), RoundedCornerShape(8.dp))
                        .padding(8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    val colors = listOf(Color.Red, Color.Green, Color.Blue, Color.Yellow, Color.White, Color.Black)
                    colors.forEach { color ->
                        Box(
                            modifier = Modifier
                                .padding(vertical = 4.dp)
                                .size(24.dp)
                                .background(color, CircleShape)
                                .border(
                                    width = if (selectedColor == color) 2.dp else 0.dp,
                                    color = Color.White,
                                    shape = CircleShape
                                )
                                .clickable { selectedColor = color }
                        )
                    }
                    
                    Spacer(modifier = Modifier.height(16.dp))
                    
                    listOf(5f, 12f, 25f).forEach { widthValue ->
                        Box(
                            modifier = Modifier
                                .padding(vertical = 4.dp)
                                .size(if (widthValue == strokeWidth) 18.dp else 10.dp)
                                .background(Color.White, CircleShape)
                                .clickable { strokeWidth = widthValue }
                        )
                    }
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .align(Alignment.BottomCenter)
                    .background(Color.Black.copy(alpha = 0.6f))
                    .padding(16.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                OutlinedTextField(
                    value = captionText,
                    onValueChange = { captionText = it },
                    placeholder = { Text("Add a caption...", color = Color.White.copy(alpha = 0.6f)) },
                    modifier = Modifier
                        .weight(1f)
                        .padding(end = 12.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedTextColor = Color.White,
                        unfocusedTextColor = Color.White,
                        focusedBorderColor = Color.White.copy(alpha = 0.5f),
                        unfocusedBorderColor = Color.White.copy(alpha = 0.3f),
                        cursorColor = Color.White
                    ),
                    maxLines = 3
                )

                IconButton(
                    onClick = {
                        editBitmap?.let { bmp ->
                            try {
                                val tempBitmap = bmp.copy(android.graphics.Bitmap.Config.ARGB_8888, true)
                                val canvas = android.graphics.Canvas(tempBitmap)
                                val paint = android.graphics.Paint().apply {
                                    isAntiAlias = true
                                    style = android.graphics.Paint.Style.STROKE
                                    strokeCap = android.graphics.Paint.Cap.ROUND
                                    strokeJoin = android.graphics.Paint.Join.ROUND
                                }
                                
                                val scaleX = tempBitmap.width.toFloat() / displayWidth
                                val scaleY = tempBitmap.height.toFloat() / displayHeight
                                
                                drawPaths.forEach { stroke ->
                                    paint.color = stroke.color.toArgb()
                                    paint.strokeWidth = stroke.width * scaleX
                                    val androidPath = stroke.path.asAndroidPath()
                                    val scaledPath = android.graphics.Path()
                                    val matrix = android.graphics.Matrix().apply {
                                        setScale(scaleX, scaleY)
                                    }
                                    androidPath.transform(matrix, scaledPath)
                                    canvas.drawPath(scaledPath, paint)
                                }
                                
                                val tempUri = saveBitmapToTempFile(tempBitmap, context)
                                viewModel.uploadChatImage(tempUri, captionText, context.contentResolver)
                            } catch (e: java.lang.Exception) {
                                android.util.Log.e("ChatScreen", "Error saving drawn image", e)
                                viewModel.uploadChatImage(pendingImageUri!!, captionText, context.contentResolver)
                            }
                        } ?: run {
                            viewModel.uploadChatImage(pendingImageUri!!, captionText, context.contentResolver)
                        }
                        pendingImageUri = null
                        captionText = ""
                    },
                    colors = IconButtonDefaults.iconButtonColors(
                        containerColor = VibrantOrange,
                        contentColor = Color.White
                    ),
                    modifier = Modifier.size(48.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Send,
                        contentDescription = "Send Image with Caption",
                        modifier = Modifier.size(24.dp)
                    )
                }
            }
        }
    }

    if (showDeleteDialog && selectedMessageForDelete != null) {
        AlertDialog(
            onDismissRequest = {
                showDeleteDialog = false
                selectedMessageForDelete = null
            },
            title = { Text("Delete Message?") },
            text = { Text("Are you sure you want to delete this message for everyone?") },
            confirmButton = {
                TextButton(
                    onClick = {
                        selectedMessageForDelete?.let { msg ->
                            viewModel.deleteMessage(msg.id)
                        }
                        showDeleteDialog = false
                        selectedMessageForDelete = null
                    }
                ) {
                    Text("Delete", color = Color.Red)
                }
            },
            dismissButton = {
                TextButton(
                    onClick = {
                        showDeleteDialog = false
                        selectedMessageForDelete = null
                    }
                ) {
                    Text("Cancel")
                }
            }
        )
    }
}

@Composable
fun AudioPlayerBubble(audioUrl: String, textColor: Color) {
    var isPlaying by remember { mutableStateOf(false) }
    var currentPosition by remember { mutableStateOf(0f) }
    var duration by remember { mutableStateOf(0) }
    val mediaPlayer = remember { MediaPlayer() }

    LaunchedEffect(isPlaying) {
        if (isPlaying) {
            while (isPlaying) {
                try {
                    if (mediaPlayer.isPlaying) {
                        currentPosition = mediaPlayer.currentPosition.toFloat()
                    }
                } catch (_: Exception) {}
                kotlinx.coroutines.delay(200)
            }
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            try {
                mediaPlayer.release()
            } catch (_: Exception) {}
        }
    }

    val formatTimeLabel = { ms: Int ->
        val totalSecs = ms / 1000
        val minutes = totalSecs / 60
        val seconds = totalSecs % 60
        String.format("%d:%02d", minutes, seconds)
    }

    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier
            .padding(vertical = 4.dp)
            .fillMaxWidth()
    ) {
        IconButton(
            onClick = {
                try {
                    if (isPlaying) {
                        mediaPlayer.pause()
                        isPlaying = false
                    } else {
                        mediaPlayer.apply {
                            reset()
                            setDataSource(convertToDirectAudioLink(audioUrl))
                            setOnPreparedListener {
                                duration = it.duration
                                start()
                                isPlaying = true
                            }
                            setOnCompletionListener {
                                isPlaying = false
                                currentPosition = 0f
                            }
                            setOnErrorListener { _, what, extra ->
                                isPlaying = false
                                android.util.Log.e("AudioPlayerBubble", "MediaPlayer error: what=$what, extra=$extra")
                                true
                            }
                            prepareAsync()
                        }
                    }
                } catch (_: Exception) {
                    isPlaying = false
                }
            },
            modifier = Modifier.size(36.dp)
        ) {
            Icon(
                imageVector = if (isPlaying) Icons.Default.Pause else Icons.Default.PlayArrow,
                contentDescription = if (isPlaying) "Pause" else "Play",
                tint = textColor,
                modifier = Modifier.size(24.dp)
            )
        }
        
        Spacer(modifier = Modifier.width(8.dp))
        
        Column(modifier = Modifier.weight(1f)) {
            Slider(
                value = currentPosition,
                onValueChange = { newValue ->
                    if (isPlaying) {
                        mediaPlayer.seekTo(newValue.toInt())
                        currentPosition = newValue
                    }
                },
                valueRange = 0f..(if (duration > 0) duration.toFloat() else 100f),
                colors = SliderDefaults.colors(
                    thumbColor = textColor,
                    activeTrackColor = textColor,
                    inactiveTrackColor = textColor.copy(alpha = 0.3f)
                ),
                modifier = Modifier.height(18.dp)
            )
            
            Text(
                text = if (duration > 0) "${formatTimeLabel(currentPosition.toInt())} / ${formatTimeLabel(duration)}" else "0:00",
                color = textColor.copy(alpha = 0.7f),
                fontSize = 11.sp
            )
        }
    }
}

private fun formatTime(timestamp: Long): String {
    if (timestamp == 0L) return ""
    val sdf = SimpleDateFormat("hh:mm a", Locale.getDefault())
    return sdf.format(Date(timestamp))
}

fun rotateBitmap(source: android.graphics.Bitmap): android.graphics.Bitmap {
    val matrix = android.graphics.Matrix().apply { postRotate(90f) }
    return android.graphics.Bitmap.createBitmap(source, 0, 0, source.width, source.height, matrix, true)
}

fun saveBitmapToTempFile(bitmap: android.graphics.Bitmap, context: android.content.Context): Uri {
    val tempFile = java.io.File(context.cacheDir, "edit_temp_${System.currentTimeMillis()}.jpg")
    val outputStream = java.io.FileOutputStream(tempFile)
    bitmap.compress(android.graphics.Bitmap.CompressFormat.JPEG, 90, outputStream)
    outputStream.flush()
    outputStream.close()
    return Uri.fromFile(tempFile)
}

data class PathStroke(
    val path: androidx.compose.ui.graphics.Path,
    val color: Color,
    val width: Float
)

@Composable
fun TypingDots() {
    val infiniteTransition = rememberInfiniteTransition(label = "dots")
    val delayList = listOf(0, 200, 400)
    Row {
        delayList.forEach { delay ->
            val alpha by infiniteTransition.animateFloat(
                initialValue = 0.2f,
                targetValue = 1f,
                animationSpec = infiniteRepeatable(
                    animation = tween(600, delayMillis = delay, easing = LinearEasing),
                    repeatMode = RepeatMode.Reverse
                ),
                label = "dotAlpha"
            )
            Text(
                text = ".",
                color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = alpha),
                fontWeight = FontWeight.Bold,
                fontSize = 20.sp,
                modifier = Modifier.padding(horizontal = 1.dp)
            )
        }
    }
}

// For images — uses the thumbnail endpoint which is embeddable without CORS issues
fun convertToDirectLink(url: String?): String {
    if (url.isNullOrEmpty()) return ""
    if (url.contains("firebasestorage.googleapis.com")) return url

    val fileId = extractDriveFileId(url) ?: return url
    return "https://drive.google.com/thumbnail?id=$fileId&sz=s1600"
}

// For audio — needs raw file bytes, use export=view
fun convertToDirectAudioLink(url: String?): String {
    if (url.isNullOrEmpty()) return ""
    if (url.contains("firebasestorage.googleapis.com")) return url

    val fileId = extractDriveFileId(url) ?: return url
    return "https://docs.google.com/uc?export=view&id=$fileId"
}

private fun extractDriveFileId(url: String): String? {
    // https://drive.google.com/file/d/{ID}/view
    val fileMatch = Regex("drive\\.google\\.com/file/d/([a-zA-Z0-9_-]+)").find(url)
    if (fileMatch != null) return fileMatch.groupValues[1]
    // ?id={ID} or &id={ID}
    val idMatch = Regex("[?&]id=([a-zA-Z0-9_-]+)").find(url)
    return idMatch?.groupValues?.get(1)
}
