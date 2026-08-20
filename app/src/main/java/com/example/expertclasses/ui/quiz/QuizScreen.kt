package com.example.expertclasses.ui.quiz

import androidx.activity.compose.rememberLauncherForActivityResult
import coil3.compose.AsyncImage
import androidx.activity.result.contract.ActivityResultContracts.GetContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.example.expertclasses.data.model.Test
import com.example.expertclasses.theme.*

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QuizScreen(
    test: Test,
    viewModel: QuizViewModel,
    onBack: () -> Unit
) {
    val state by viewModel.state.collectAsState()

    LaunchedEffect(test.id) {
        viewModel.loadTest(test)
    }

    when {
        state.isLoading -> {
            Box(
                modifier = Modifier.fillMaxSize(),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                    Spacer(modifier = Modifier.height(16.dp))
                    Text("Loading questions...", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
        state.error != null -> {
            Box(
                modifier = Modifier.fillMaxSize().padding(32.dp),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(state.error ?: "Error", style = MaterialTheme.typography.bodyLarge, textAlign = TextAlign.Center)
                    Spacer(modifier = Modifier.height(16.dp))
                    Button(onClick = onBack, colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary)) {
                        Text("Go Back")
                    }
                }
            }
        }
        state.isSubmitted -> {
            ResultScreen(state = state, onBack = onBack)
        }
        else -> {
            QuizContent(state = state, viewModel = viewModel, onBack = onBack)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun QuizContent(
    state: QuizUiState,
    viewModel: QuizViewModel,
    onBack: () -> Unit
) {
    val minutes = state.timeRemainingSeconds / 60
    val seconds = state.timeRemainingSeconds % 60
    val timerColor = if (state.timeRemainingSeconds < 60) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary
    val currentQuestion = state.questions[state.currentIndex]
    var showConfirmDialog by remember { mutableStateOf(false) }
    var showWarningDialog by remember { mutableStateOf(false) }

    val lifecycleOwner = androidx.lifecycle.compose.LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = androidx.lifecycle.LifecycleEventObserver { _, event ->
            if (event == androidx.lifecycle.Lifecycle.Event.ON_STOP && !state.isSubmitted && !state.isLoading) {
                viewModel.userLeftApp()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    LaunchedEffect(state.outOfAppCount) {
        if (state.outOfAppCount == 1) {
            showWarningDialog = true
        }
    }

    if (showWarningDialog) {
        AlertDialog(
            onDismissRequest = { showWarningDialog = false },
            title = { Text("Anti-Cheating Warning", color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.Bold) },
            text = { Text("You went outside the app! Leaving the app one more time will cancel your test immediately and submit it with 0 marks.") },
            confirmButton = {
                Button(
                    onClick = { showWarningDialog = false },
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary)
                ) { Text("I Understand") }
            }
        )
    }

    val context = androidx.compose.ui.platform.LocalContext.current
    val filePickerLauncher = rememberLauncherForActivityResult(
        contract = GetContent()
    ) { uri: android.net.Uri? ->
        if (uri != null) {
            viewModel.uploadAnswerFile(state.currentIndex, uri, context.contentResolver)
        }
    }

    if (showConfirmDialog) {
        AlertDialog(
            onDismissRequest = { showConfirmDialog = false },
            title = { Text("Submit Test?") },
            text = {
                val answeredMcq = state.answers.size
                val answeredSubjective = state.questions.indices.count { index ->
                    state.questions[index].type == "subjective" && (
                        !state.subjectiveAnswers[index].isNullOrBlank() || !state.uploadedAnswerSheets[index].isNullOrBlank()
                    )
                }
                val answered = answeredMcq + answeredSubjective
                val total = state.questions.size
                Text("You have answered $answered out of $total questions.\n\nAre you sure you want to submit?")
            },
            confirmButton = {
                Button(
                    onClick = { showConfirmDialog = false; viewModel.submitTest() },
                    colors = ButtonDefaults.buttonColors(containerColor = VibrantOrange)
                ) { Text("Submit") }
            },
            dismissButton = {
                TextButton(onClick = { showConfirmDialog = false }) { Text("Cancel") }
            }
        )
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(state.test.title, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onPrimary, maxLines = 1) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.Filled.ArrowBack, contentDescription = "Back", tint = MaterialTheme.colorScheme.onPrimary)
                    }
                },
                actions = {
                    val attemptsLeft = 3 - state.attemptCount
                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = VibrantOrange.copy(alpha = 0.15f),
                        modifier = Modifier.padding(end = 8.dp)
                    ) {
                        Text(
                            text = "Attempts left: $attemptsLeft",
                            color = VibrantOrange,
                            fontWeight = FontWeight.Bold,
                            fontSize = 12.sp,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                        )
                    }
                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = timerColor.copy(alpha = 0.15f),
                        modifier = Modifier.padding(end = 12.dp)
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Filled.Timer, contentDescription = null, tint = timerColor, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                text = "%02d:%02d".format(minutes, seconds),
                                color = timerColor,
                                fontWeight = FontWeight.Bold,
                                fontSize = 14.sp
                            )
                        }
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.primary)
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize()
        ) {
            // Question number navigator
            LazyRow(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(MaterialTheme.colorScheme.surfaceVariant)
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(state.questions.size) { index ->
                    val hasSubjectiveText = !state.subjectiveAnswers[index].isNullOrBlank()
                    val hasUploadedSheet = !state.uploadedAnswerSheets[index].isNullOrBlank()
                    val isAnswered = if (state.questions[index].type == "subjective") {
                        hasSubjectiveText || hasUploadedSheet
                    } else {
                        state.answers.containsKey(index)
                    }
                    val isCurrent = index == state.currentIndex
                    val isFlagged = state.flaggedQuestions.contains(index)
                    val bgColor = when {
                        isCurrent -> MaterialTheme.colorScheme.primary
                        isFlagged -> WarningYellow
                        isAnswered -> SuccessGreen
                        else -> MaterialTheme.colorScheme.surfaceVariant
                    }
                    val textColor = when {
                        isCurrent -> MaterialTheme.colorScheme.onPrimary
                        isFlagged -> NearBlack
                        isAnswered -> White
                        else -> MaterialTheme.colorScheme.onSurfaceVariant
                    }
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .clip(CircleShape)
                            .background(bgColor)
                            .clickable { viewModel.goToQuestion(index) },
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = "${index + 1}",
                            color = textColor,
                            fontWeight = FontWeight.Bold,
                            fontSize = 13.sp
                        )
                        if (isFlagged && isAnswered) {
                            Box(
                                modifier = Modifier
                                    .size(6.dp)
                                    .clip(CircleShape)
                                    .background(SuccessGreen)
                                    .align(Alignment.BottomCenter)
                            )
                        }
                    }
                }
            }

            // Question content
            Column(
                modifier = Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState())
                    .padding(20.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Question ${state.currentIndex + 1} of ${state.questions.size}",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    
                    val timeSpentSec = state.questionTimeSpent[state.currentIndex] ?: 0
                    val qMin = timeSpentSec / 60
                    val qSec = timeSpentSec % 60
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Filled.Timer,
                            contentDescription = null,
                            tint = VibrantOrange,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = "Time spent: %d:%02d".format(qMin, qSec),
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            fontWeight = FontWeight.Medium
                        )
                    }
                }
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = "${currentQuestion.marks} mark(s)",
                    style = MaterialTheme.typography.labelSmall,
                    color = VibrantOrange,
                    fontWeight = FontWeight.SemiBold
                )
                Spacer(modifier = Modifier.height(16.dp))
                if (currentQuestion.text.contains("$")) {
                    MathText(
                        text = "Q${state.currentIndex + 1}. ${currentQuestion.text}",
                        modifier = Modifier.fillMaxWidth()
                    )
                } else {
                    Text(
                        text = "Q${state.currentIndex + 1}. ${currentQuestion.text}",
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.SemiBold,
                        lineHeight = 28.sp
                    )
                }

                if (!currentQuestion.imageUrl.isNullOrBlank()) {
                    Spacer(modifier = Modifier.height(14.dp))
                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(max = 240.dp)
                            .clip(RoundedCornerShape(12.dp)),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                    ) {
                        AsyncImage(
                            model = currentQuestion.imageUrl,
                            contentDescription = "Question Figure",
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(8.dp),
                            contentScale = androidx.compose.ui.layout.ContentScale.Fit
                        )
                    }
                }
                Spacer(modifier = Modifier.height(24.dp))

                if (currentQuestion.type == "subjective") {
                    val textAnswer = state.subjectiveAnswers[state.currentIndex] ?: ""
                    val isUploading = state.uploadingQuestions.contains(state.currentIndex)
                    val uploadedUrl = state.uploadedAnswerSheets[state.currentIndex]

                    OutlinedTextField(
                        value = textAnswer,
                        onValueChange = { viewModel.enterSubjectiveAnswer(state.currentIndex, it) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(180.dp),
                        placeholder = { Text("Type your answer here or use voice typing...") },
                        shape = RoundedCornerShape(12.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = MaterialTheme.colorScheme.primary,
                            unfocusedBorderColor = MaterialTheme.colorScheme.outline,
                            focusedContainerColor = MaterialTheme.colorScheme.surface,
                            unfocusedContainerColor = MaterialTheme.colorScheme.surface
                        )
                    )
                    Spacer(modifier = Modifier.height(12.dp))
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(MaterialTheme.colorScheme.surfaceVariant, shape = RoundedCornerShape(8.dp))
                            .padding(10.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Mic,
                            contentDescription = null,
                            tint = VibrantOrange,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = "Tip: Tap the mic icon on your keyboard to speak/dictate your answer.",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }

                    Spacer(modifier = Modifier.height(16.dp))
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(MaterialTheme.colorScheme.surfaceVariant, shape = RoundedCornerShape(12.dp))
                            .padding(16.dp)
                    ) {
                        Text(
                            text = "Or Upload Answer Sheet",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary
                        )
                        Spacer(modifier = Modifier.height(8.dp))

                        if (isUploading) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                CircularProgressIndicator(color = VibrantOrange, modifier = Modifier.size(24.dp))
                                Spacer(modifier = Modifier.width(12.dp))
                                Text("Uploading answer sheet...", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        } else if (!uploadedUrl.isNullOrBlank()) {
                            Column(modifier = Modifier.fillMaxWidth()) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.Check,
                                        contentDescription = null,
                                        tint = SuccessGreen,
                                        modifier = Modifier.size(20.dp)
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(
                                        text = "Answer sheet uploaded successfully!",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = SuccessGreen,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                                Spacer(modifier = Modifier.height(12.dp))
                                Card(
                                    modifier = Modifier
                                        .size(120.dp)
                                        .clip(RoundedCornerShape(8.dp)),
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                                ) {
                                    AsyncImage(
                                        model = uploadedUrl,
                                        contentDescription = "Uploaded answer sheet preview",
                                        modifier = Modifier.fillMaxSize(),
                                        contentScale = androidx.compose.ui.layout.ContentScale.Crop
                                    )
                                }
                                Spacer(modifier = Modifier.height(8.dp))
                                OutlinedButton(
                                    onClick = { filePickerLauncher.launch("image/*") },
                                    shape = RoundedCornerShape(8.dp),
                                    colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.primary)
                                ) {
                                    Text("Change Uploaded Sheet")
                                }
                            }
                        } else {
                             Button(
                                onClick = { filePickerLauncher.launch("image/*") },
                                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary),
                                shape = RoundedCornerShape(8.dp)
                            ) {
                                Text("Select Photo / File")
                            }
                        }
                        
                        if (state.uploadError != null) {
                            Spacer(modifier = Modifier.height(8.dp))
                            Text(
                                text = state.uploadError,
                                color = MaterialTheme.colorScheme.error,
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }
                } else {
                    // Options
                    currentQuestion.options.forEachIndexed { optionIndex, optionText ->
                        val isSelected = state.answers[state.currentIndex] == optionIndex
                        val borderColor by animateColorAsState(
                            if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline, label = "border"
                        )
                        val containerColor by animateColorAsState(
                            if (isSelected) MaterialTheme.colorScheme.primary.copy(alpha = 0.08f) else MaterialTheme.colorScheme.surface, label = "bg"
                        )
                        val optionLabel = ('A' + optionIndex).toString()

                        Card(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 4.dp),
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(if (isSelected) 2.dp else 1.dp, borderColor),
                            colors = CardDefaults.cardColors(containerColor = containerColor),
                            onClick = { viewModel.selectAnswer(state.currentIndex, optionIndex) }
                        ) {
                            Row(
                                modifier = Modifier.padding(16.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                 Surface(
                                    shape = CircleShape,
                                    color = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceVariant,
                                    modifier = Modifier.size(32.dp)
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                         Text(
                                            text = optionLabel,
                                            color = if (isSelected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 14.sp
                                        )
                                    }
                                }
                                Spacer(modifier = Modifier.width(12.dp))
                                Text(
                                    text = optionText,
                                    style = MaterialTheme.typography.bodyLarge,
                                     color = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface
                                )
                            }
                        }
                    }
                }
            }

            // Bottom navigation bar
            Surface(
                shadowElevation = 8.dp,
                color = MaterialTheme.colorScheme.surface
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedButton(
                        onClick = { viewModel.previousQuestion() },
                        enabled = state.currentIndex > 0,
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Text("Previous")
                    }

                    val isFlagged = state.flaggedQuestions.contains(state.currentIndex)
                    OutlinedButton(
                        onClick = { viewModel.toggleFlagQuestion(state.currentIndex) },
                        colors = ButtonDefaults.outlinedButtonColors(
                            contentColor = if (isFlagged) VibrantOrange else MaterialTheme.colorScheme.primary
                        ),
                        border = BorderStroke(
                            1.dp,
                            if (isFlagged) VibrantOrange else MaterialTheme.colorScheme.outline
                        ),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Text(if (isFlagged) "Unmark Review" else "Mark for Review")
                    }

                    if (state.currentIndex < state.questions.size - 1) {
                        Button(
                            onClick = { viewModel.nextQuestion() },
                            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Text("Next")
                        }
                    } else {
                        Button(
                            onClick = { showConfirmDialog = true },
                            colors = ButtonDefaults.buttonColors(containerColor = VibrantOrange),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Text("Submit Test")
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ResultScreen(
    state: QuizUiState,
    onBack: () -> Unit
) {
    val result = state.result ?: return
    val percentage = if (result.totalMarks > 0) (result.score / result.totalMarks * 100).toInt() else 0
    val scrollState = rememberScrollState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(scrollState)
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Spacer(modifier = Modifier.height(32.dp))

        if (result.cheated) {
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.errorContainer,
                border = BorderStroke(2.dp, MaterialTheme.colorScheme.error),
                modifier = Modifier.fillMaxWidth().padding(vertical = 16.dp)
            ) {
                Column(
                    modifier = Modifier.padding(24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        text = "⚠️ TEST CANCELLED",
                        style = MaterialTheme.typography.headlineMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onErrorContainer
                    )
                    Spacer(modifier = Modifier.height(16.dp))
                    Text(
                        text = "Multiple app exits detected! To ensure test integrity, this attempt has been auto-submitted with 0 marks and flagged for cheating.",
                        style = MaterialTheme.typography.bodyMedium,
                        textAlign = TextAlign.Center,
                        color = MaterialTheme.colorScheme.onErrorContainer
                    )
                }
            }

            Spacer(modifier = Modifier.height(32.dp))

            Button(
                onClick = onBack,
                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Exit Test Review", modifier = Modifier.padding(vertical = 4.dp))
            }
        } else {

        // Score circle
        Surface(
            shape = CircleShape,
            color = if (percentage >= 50) SuccessGreen.copy(alpha = 0.1f) else ErrorRed.copy(alpha = 0.1f),
            modifier = Modifier.size(140.dp)
        ) {
            Box(contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = "${percentage}%",
                        fontSize = 36.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (percentage >= 50) SuccessGreen else ErrorRed
                    )
                    Text(
                        text = "${result.score.toInt()}/${result.totalMarks}",
                        fontSize = 14.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(24.dp))
        Text(
            text = if (percentage >= 75) "Excellent!" else if (percentage >= 50) "Good Job!" else "Keep Practicing!",
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.primary
        )
        Text(
            text = state.test.title,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )

        Spacer(modifier = Modifier.height(32.dp))

        // Stats row
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceEvenly
        ) {
            StatBox(label = "Correct", value = "${result.correctCount}", color = SuccessGreen)
            StatBox(label = "Wrong", value = "${result.wrongCount}", color = ErrorRed)
            StatBox(label = "Skipped", value = "${result.unansweredCount}", color = WarningYellow)
        }

        Spacer(modifier = Modifier.height(32.dp))

        // Review answers
        Text(
            text = "Answer Review",
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.align(Alignment.Start)
        )
        Spacer(modifier = Modifier.height(12.dp))

        state.questions.forEachIndexed { index, question ->
            if (question.type == "subjective") {
                val subjectiveAnswer = result.subjectiveAnswers[index.toString()]
                val wasAnswered = !subjectiveAnswer.isNullOrBlank()

                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 4.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = CardDefaults.cardColors(
                        containerColor = if (wasAnswered) MaterialTheme.colorScheme.primary.copy(alpha = 0.05f) else WarningYellow.copy(alpha = 0.05f)
                    ),
                    border = BorderStroke(
                        1.dp,
                        if (wasAnswered) MaterialTheme.colorScheme.primary.copy(alpha = 0.3f) else WarningYellow.copy(alpha = 0.3f)
                    )
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = "Q${index + 1}. [Subjective] ",
                                fontWeight = FontWeight.Bold,
                                style = MaterialTheme.typography.bodyMedium,
                                color = VibrantOrange
                            )
                            Text(
                                text = question.text,
                                style = MaterialTheme.typography.bodyMedium,
                                modifier = Modifier.weight(1f)
                            )
                        }
                        Spacer(modifier = Modifier.height(12.dp))
                        Text(
                            text = if (wasAnswered) "Your answer: \"$subjectiveAnswer\"" else "Your answer: [No answer submitted]",
                            style = MaterialTheme.typography.bodySmall,
                            color = if (wasAnswered) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.error,
                            fontWeight = if (wasAnswered) FontWeight.Normal else FontWeight.SemiBold
                        )
                        
                        val sheetUrl = result.answerSheets[index.toString()]
                        if (!sheetUrl.isNullOrBlank()) {
                            Spacer(modifier = Modifier.height(12.dp))
                            Text(
                                text = "Uploaded Answer Sheet:",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Spacer(modifier = Modifier.height(6.dp))
                             Card(
                                modifier = Modifier
                                    .size(100.dp)
                                    .clip(RoundedCornerShape(8.dp)),
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                            ) {
                                AsyncImage(
                                    model = sheetUrl,
                                    contentDescription = "Handwritten answer sheet",
                                    modifier = Modifier.fillMaxSize(),
                                    contentScale = androidx.compose.ui.layout.ContentScale.Crop
                                )
                            }
                        }

                        if (!question.modelAnswer.isNullOrBlank()) {
                            Spacer(modifier = Modifier.height(12.dp))
                            Text(
                                text = "Model Answer Key:",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = question.modelAnswer,
                                style = MaterialTheme.typography.bodySmall,
                                color = SuccessGreen,
                                fontWeight = FontWeight.SemiBold
                            )
                        }

                        Spacer(modifier = Modifier.height(8.dp))
                        Surface(
                            shape = RoundedCornerShape(4.dp),
                            color = if (wasAnswered) MaterialTheme.colorScheme.primary.copy(alpha = 0.1f) else WarningYellow.copy(alpha = 0.1f),
                            modifier = Modifier.padding(top = 4.dp)
                        ) {
                            Text(
                                text = if (wasAnswered) "✓ Answered (Pending grading)" else "⚠ Unanswered",
                                style = MaterialTheme.typography.labelSmall,
                                color = if (wasAnswered) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                }
            } else {
                val selectedAnswer = state.answers[index]
                val isCorrect = selectedAnswer == question.correctAnswer
                val wasAnswered = selectedAnswer != null

                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 4.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = CardDefaults.cardColors(
                        containerColor = when {
                            !wasAnswered -> WarningYellow.copy(alpha = 0.05f)
                            isCorrect -> SuccessGreen.copy(alpha = 0.05f)
                            else -> ErrorRed.copy(alpha = 0.05f)
                        }
                    ),
                    border = BorderStroke(
                        1.dp,
                        when {
                            !wasAnswered -> WarningYellow.copy(alpha = 0.3f)
                            isCorrect -> SuccessGreen.copy(alpha = 0.3f)
                            else -> ErrorRed.copy(alpha = 0.3f)
                        }
                    )
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = "Q${index + 1}. ",
                                fontWeight = FontWeight.Bold,
                                style = MaterialTheme.typography.bodyMedium
                            )
                            Text(
                                text = question.text,
                                style = MaterialTheme.typography.bodyMedium,
                                modifier = Modifier.weight(1f)
                            )
                            if (wasAnswered) {
                                Icon(
                                    if (isCorrect) Icons.Filled.Check else Icons.Filled.Close,
                                    contentDescription = null,
                                    tint = if (isCorrect) SuccessGreen else ErrorRed,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                        }
                        Spacer(modifier = Modifier.height(8.dp))
                        
                        val correctLetter = ('A' + question.correctAnswer).toString()
                        if (wasAnswered && !isCorrect) {
                            val yourLetter = ('A' + selectedAnswer!!).toString()
                            Text(
                                text = "Your answer: $yourLetter) ${question.options[selectedAnswer]}",
                                style = MaterialTheme.typography.bodySmall,
                                color = ErrorRed
                            )
                        }
                        Text(
                            text = "Correct: $correctLetter) ${question.options[question.correctAnswer]}",
                            style = MaterialTheme.typography.bodySmall,
                            color = SuccessGreen,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(24.dp))
        Button(
            onClick = onBack,
            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary),
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Back to Tests", modifier = Modifier.padding(vertical = 4.dp))
        }
        Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

@Composable
private fun StatBox(label: String, value: String, color: androidx.compose.ui.graphics.Color) {
    Card(
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = color.copy(alpha = 0.1f)),
        modifier = Modifier.width(100.dp)
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(text = value, fontSize = 24.sp, fontWeight = FontWeight.Bold, color = color)
            Text(text = label, fontSize = 12.sp, color = color)
        }
    }
}

@Composable
fun MathText(
    text: String,
    modifier: Modifier = Modifier
) {
    val encodedHtml = remember(text) {
        val htmlContent = """
            <!DOCTYPE html>
            <html>
            <head>
                <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
                <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.10/dist/katex.min.css">
                <script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.10/dist/katex.min.css"></script>
                <script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.10/dist/katex.min.js"></script>
                <script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.10/dist/contrib/auto-render.min.js"
                        onload="renderMathInElement(document.body, {delimiters: [{left: '$$', right: '$$', display: true},{left: '$', right: '$', display: false}]});"></script>
                <style>
                    body {
                        background-color: transparent;
                        color: #E2E8F0;
                        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                        font-size: 17px;
                        line-height: 1.5;
                        margin: 0;
                        padding: 0;
                    }
                    .katex { font-size: 1.1em; color: #38BDF8; }
                </style>
            </head>
            <body>
                ${text.replace("<", "&lt;").replace(">", "&gt;")}
            </body>
            </html>
        """.trimIndent()
        android.util.Base64.encodeToString(htmlContent.toByteArray(), android.util.Base64.NO_PADDING)
    }

    AndroidView(
        modifier = modifier.heightIn(min = 40.dp, max = 280.dp),
        factory = { context ->
            android.webkit.WebView(context).apply {
                setBackgroundColor(0) // Transparent background
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                loadData(encodedHtml, "text/html; charset=utf-8", "base64")
            }
        },
        update = { webView ->
            webView.loadData(encodedHtml, "text/html; charset=utf-8", "base64")
        }
    )
}
