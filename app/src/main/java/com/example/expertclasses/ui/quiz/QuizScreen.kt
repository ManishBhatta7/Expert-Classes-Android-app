package com.example.expertclasses.ui.quiz

import android.content.Context
import android.content.Intent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import coil3.compose.AsyncImage
import com.example.expertclasses.R
import com.example.expertclasses.data.model.Question
import com.example.expertclasses.data.model.Test
import com.example.expertclasses.data.model.TestResult
import com.example.expertclasses.theme.*

enum class ResultFilter {
    ALL, MISTAKES, CORRECT, SKIPPED, STARRED
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QuizScreen(
    test: Test,
    viewModel: QuizViewModel,
    isRevisionMode: Boolean = false,
    targetQuestionIds: List<String> = emptyList(),
    customQuestions: List<Question> = emptyList(),
    onBack: () -> Unit
) {
    val state by viewModel.state.collectAsState()

    LaunchedEffect(test.id, isRevisionMode, targetQuestionIds, customQuestions) {
        viewModel.loadTest(test, isRevisionMode, targetQuestionIds, customQuestions)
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
                    Text(
                        text = "Loading questions...",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
        state.error != null -> {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(32.dp),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(
                        imageVector = Icons.Filled.Warning,
                        contentDescription = null,
                        tint = ErrorRed,
                        modifier = Modifier.size(48.dp)
                    )
                    Spacer(modifier = Modifier.height(16.dp))
                    Text(
                        text = state.error ?: "Error",
                        style = MaterialTheme.typography.titleMedium,
                        textAlign = TextAlign.Center
                    )
                    Spacer(modifier = Modifier.height(24.dp))
                    Button(
                        onClick = onBack,
                        colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Text("Go Back")
                    }
                }
            }
        }
        state.isSubmitted -> {
            ResultScreen(
                state = state,
                viewModel = viewModel,
                onBack = onBack,
                onToggleStar = { qIndex -> viewModel.toggleStarQuestion(qIndex) }
            )
        }
        else -> {
            QuizContent(
                state = state,
                viewModel = viewModel,
                onBack = onBack
            )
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
    val context = LocalContext.current
    val minutes = state.timeRemainingSeconds / 60
    val seconds = state.timeRemainingSeconds % 60

    // Timer urgency phases: Normal (>5min) → Warning (1-5min) → Critical (<1min) → Pulse (<30s)
    val timerColor = when {
        state.timeRemainingSeconds <= 30 -> ErrorRed
        state.timeRemainingSeconds <= 60 -> ErrorRed
        state.timeRemainingSeconds <= 300 -> VibrantOrange
        else -> MaterialTheme.colorScheme.primary
    }
    val isTimerCritical = state.timeRemainingSeconds <= 60
    val isTimerPulsing = state.timeRemainingSeconds in 1..30

    // Pulsing animation for critical timer (<30s)
    val infiniteTransition = rememberInfiniteTransition(label = "timerPulse")
    val pulseAlpha by infiniteTransition.animateFloat(
        initialValue = 1f,
        targetValue = 0.3f,
        animationSpec = infiniteRepeatable(
            animation = tween(500, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "pulseAlpha"
    )

    val currentQuestion = state.questions[state.currentIndex]
    var showConfirmDialog by remember { mutableStateOf(false) }
    var showWarningDialog by remember { mutableStateOf(false) }
    var showQuestionPalette by remember { mutableStateOf(false) }
    val paletteSheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    // Play warning tick sound when 60 seconds remain
    LaunchedEffect(state.tickSoundPlayed) {
        if (state.tickSoundPlayed) {
            try {
                val toneGen = android.media.ToneGenerator(
                    android.media.AudioManager.STREAM_NOTIFICATION, 80
                )
                repeat(3) {
                    toneGen.startTone(android.media.ToneGenerator.TONE_PROP_BEEP, 150)
                    kotlinx.coroutines.delay(300)
                }
                toneGen.release()
            } catch (_: Exception) {
                // Device may not support ToneGenerator — fail silently
            }
        }
    }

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

    // Show tab-switch warning on every app exit
    LaunchedEffect(state.outOfAppCount) {
        if (state.outOfAppCount >= 1) {
            showWarningDialog = true
        }
    }

    if (showWarningDialog) {
        AlertDialog(
            onDismissRequest = { showWarningDialog = false },
            icon = {
                Icon(
                    imageVector = Icons.Filled.Warning,
                    contentDescription = null,
                    tint = if (state.outOfAppCount >= 2) ErrorRed else VibrantOrange,
                    modifier = Modifier.size(32.dp)
                )
            },
            title = {
                Text(
                    text = if (state.outOfAppCount >= 2) "⚠️ Final Warning!" else "Anti-Cheating Notice",
                    color = if (state.outOfAppCount >= 2) ErrorRed else MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.Bold
                )
            },
            text = {
                Column {
                    Text("You left the app during your test. All app exits are tracked and reported to your teacher.")
                    Spacer(modifier = Modifier.height(12.dp))
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = ErrorRed.copy(alpha = 0.1f),
                        border = BorderStroke(1.dp, ErrorRed.copy(alpha = 0.3f))
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "${state.outOfAppCount}",
                                fontSize = 20.sp,
                                fontWeight = FontWeight.Bold,
                                color = ErrorRed
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "exit${if (state.outOfAppCount != 1) "s" else ""} recorded. Your test will be auto-submitted with a cheating flag after 3 exits.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = { showWarningDialog = false },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (state.outOfAppCount >= 2) ErrorRed else MaterialTheme.colorScheme.primary
                    )
                ) { Text("Resume Test") }
            }
        )
    }

    // Submit Assessment Confirmation Dialog with full summary
    if (showConfirmDialog) {
        val answeredMcq = state.answers.size
        val answeredSubjective = state.questions.indices.count { index ->
            state.questions[index].type == "subjective" && !state.subjectiveAnswers[index].isNullOrBlank()
        }
        val answeredCount = answeredMcq + answeredSubjective
        val markedCount = state.flaggedQuestions.size
        val totalCount = state.questions.size
        val unansweredCount = maxOf(0, totalCount - answeredCount)

        AlertDialog(
            onDismissRequest = { showConfirmDialog = false },
            title = {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        imageVector = Icons.Filled.Assessment,
                        contentDescription = null,
                        tint = VibrantOrange,
                        modifier = Modifier.size(24.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = stringResource(R.string.quiz_submit_confirm_title),
                        fontWeight = FontWeight.Bold,
                        style = MaterialTheme.typography.titleMedium
                    )
                }
            },
            text = {
                Column {
                    Text(
                        text = stringResource(R.string.quiz_submit_confirm_body),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Spacer(modifier = Modifier.height(14.dp))
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(12.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = "Total Questions",
                                    style = MaterialTheme.typography.bodySmall
                                )
                                Text(
                                    text = "$totalCount",
                                    fontWeight = FontWeight.Bold,
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                            Spacer(modifier = Modifier.height(6.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = "🟢 Answered",
                                    color = SuccessGreen,
                                    fontWeight = FontWeight.SemiBold,
                                    style = MaterialTheme.typography.bodySmall
                                )
                                Text(
                                    text = "$answeredCount",
                                    color = SuccessGreen,
                                    fontWeight = FontWeight.Bold,
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                            Spacer(modifier = Modifier.height(6.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = "🟡 Marked for Review",
                                    color = WarningYellow,
                                    fontWeight = FontWeight.SemiBold,
                                    style = MaterialTheme.typography.bodySmall
                                )
                                Text(
                                    text = "$markedCount",
                                    color = WarningYellow,
                                    fontWeight = FontWeight.Bold,
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                            Spacer(modifier = Modifier.height(6.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = "⚪ Unanswered",
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    style = MaterialTheme.typography.bodySmall
                                )
                                Text(
                                    text = "$unansweredCount",
                                    fontWeight = FontWeight.Bold,
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                        }
                    }

                    if (unansweredCount > 0) {
                        Spacer(modifier = Modifier.height(10.dp))
                        Text(
                            text = "⚠️ You have $unansweredCount unanswered question(s).",
                            color = WarningYellow,
                            fontWeight = FontWeight.SemiBold,
                            style = MaterialTheme.typography.labelSmall
                        )
                    }

                    if (state.timeRemainingSeconds > 0) {
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = stringResource(R.string.quiz_time_left_warning, minutes, seconds),
                            color = VibrantOrange,
                            fontWeight = FontWeight.Medium,
                            style = MaterialTheme.typography.labelSmall
                        )
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        showConfirmDialog = false
                        viewModel.submitTest()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = VibrantOrange),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text(stringResource(R.string.quiz_submit_finish_now), fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                OutlinedButton(
                    onClick = { showConfirmDialog = false },
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text(stringResource(R.string.quiz_submit_keep_testing))
                }
            }
        )
    }

    // Question Palette Modal Bottom Sheet
    if (showQuestionPalette) {
        val answeredCount = state.questions.indices.count { idx ->
            if (state.questions[idx].type == "subjective") {
                !state.subjectiveAnswers[idx].isNullOrBlank()
            } else {
                state.answers.containsKey(idx)
            }
        }
        val flaggedCount = state.flaggedQuestions.size
        val unansweredCount = maxOf(0, state.questions.size - answeredCount)

        ModalBottomSheet(
            onDismissRequest = { showQuestionPalette = false },
            sheetState = paletteSheetState,
            containerColor = MaterialTheme.colorScheme.surface
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 8.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            text = stringResource(R.string.quiz_palette_title),
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = stringResource(R.string.quiz_palette_subtitle),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    IconButton(onClick = { showQuestionPalette = false }) {
                        Icon(Icons.Filled.Close, contentDescription = "Close palette")
                    }
                }

                Spacer(modifier = Modifier.height(14.dp))

                // Status Pills
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = SuccessGreen.copy(alpha = 0.15f),
                        border = BorderStroke(1.dp, SuccessGreen.copy(alpha = 0.3f)),
                        modifier = Modifier.weight(1f)
                    ) {
                        Column(
                            modifier = Modifier.padding(vertical = 8.dp, horizontal = 4.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Text(
                                text = "$answeredCount",
                                fontWeight = FontWeight.Bold,
                                color = SuccessGreen,
                                fontSize = 16.sp
                            )
                            Text(
                                text = stringResource(R.string.quiz_palette_answered),
                                fontSize = 11.sp,
                                color = SuccessGreen,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }

                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = WarningYellow.copy(alpha = 0.15f),
                        border = BorderStroke(1.dp, WarningYellow.copy(alpha = 0.3f)),
                        modifier = Modifier.weight(1f)
                    ) {
                        Column(
                            modifier = Modifier.padding(vertical = 8.dp, horizontal = 4.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Text(
                                text = "$flaggedCount",
                                fontWeight = FontWeight.Bold,
                                color = WarningYellow,
                                fontSize = 16.sp
                            )
                            Text(
                                text = stringResource(R.string.quiz_palette_review),
                                fontSize = 11.sp,
                                color = WarningYellow,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }

                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        modifier = Modifier.weight(1f)
                    ) {
                        Column(
                            modifier = Modifier.padding(vertical = 8.dp, horizontal = 4.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Text(
                                text = "$unansweredCount",
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                fontSize = 16.sp
                            )
                            Text(
                                text = stringResource(R.string.quiz_palette_not_answered),
                                fontSize = 11.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))

                // Questions Grid
                LazyVerticalGrid(
                    columns = GridCells.Adaptive(minSize = 52.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 340.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    contentPadding = PaddingValues(bottom = 20.dp)
                ) {
                    items(state.questions.indices.toList()) { index ->
                        val isAnswered = if (state.questions[index].type == "subjective") {
                            !state.subjectiveAnswers[index].isNullOrBlank()
                        } else {
                            state.answers.containsKey(index)
                        }
                        val isCurrent = index == state.currentIndex
                        val isFlagged = state.flaggedQuestions.contains(index)

                        val tileColor = when {
                            isFlagged -> WarningYellow
                            isAnswered -> SuccessGreen
                            else -> MaterialTheme.colorScheme.surfaceVariant
                        }

                        val textColor = when {
                            isFlagged -> NearBlack
                            isAnswered -> White
                            else -> MaterialTheme.colorScheme.onSurfaceVariant
                        }

                        Box(
                            modifier = Modifier
                                .size(50.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(tileColor)
                                .border(
                                    width = if (isCurrent) 2.5.dp else 0.dp,
                                    color = if (isCurrent) MaterialTheme.colorScheme.primary else Color.Transparent,
                                    shape = RoundedCornerShape(12.dp)
                                )
                                .clickable {
                                    viewModel.goToQuestion(index)
                                    showQuestionPalette = false
                                },
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "${index + 1}",
                                color = textColor,
                                fontWeight = if (isCurrent) FontWeight.ExtraBold else FontWeight.Bold,
                                fontSize = 15.sp
                            )
                            if (isFlagged && isAnswered) {
                                Box(
                                    modifier = Modifier
                                        .size(7.dp)
                                        .clip(CircleShape)
                                        .background(SuccessGreen)
                                        .align(Alignment.BottomCenter)
                                        .padding(bottom = 2.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = state.test.title,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onPrimary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            style = MaterialTheme.typography.titleMedium
                        )
                        if (state.test.subject.isNotBlank()) {
                            Text(
                                text = state.test.subject,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.8f)
                            )
                        }
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(
                            Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = "Back",
                            tint = MaterialTheme.colorScheme.onPrimary
                        )
                    }
                },
                actions = {
                    // Question Palette toggle icon
                    IconButton(onClick = { showQuestionPalette = true }) {
                        Icon(
                            imageVector = Icons.Filled.GridView,
                            contentDescription = stringResource(R.string.quiz_palette_title),
                            tint = MaterialTheme.colorScheme.onPrimary
                        )
                    }

                    // Timer Pill
                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = timerColor.copy(alpha = 0.18f),
                        border = BorderStroke(1.dp, timerColor.copy(alpha = 0.4f)),
                        modifier = Modifier
                            .padding(end = 6.dp)
                            .graphicsLayer { alpha = if (isTimerPulsing) pulseAlpha else 1f }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                Icons.Filled.Timer,
                                contentDescription = null,
                                tint = timerColor,
                                modifier = Modifier.size(15.dp)
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                text = "%02d:%02d".format(minutes, seconds),
                                color = timerColor,
                                fontWeight = FontWeight.Bold,
                                fontSize = 13.sp
                            )
                        }
                    }

                    // Direct Submit Action
                    TextButton(
                        onClick = { showConfirmDialog = true },
                        colors = ButtonDefaults.textButtonColors(contentColor = VibrantOrange)
                    ) {
                        Text(
                            text = "Submit",
                            fontWeight = FontWeight.Bold,
                            fontSize = 13.sp
                        )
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
            // Timer progress bar — shows elapsed test duration
            if (state.totalDurationSeconds > 0) {
                val progress = state.timeRemainingSeconds.toFloat() / state.totalDurationSeconds.toFloat()
                val progressBarColor by animateColorAsState(
                    targetValue = timerColor,
                    label = "progressBarColor"
                )
                LinearProgressIndicator(
                    progress = { progress },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(3.dp),
                    color = progressBarColor,
                    trackColor = MaterialTheme.colorScheme.surfaceVariant
                )
            }

            // Critical time banner — under 60 seconds
            if (isTimerCritical && state.timeRemainingSeconds > 0) {
                Surface(
                    color = ErrorRed.copy(alpha = if (isTimerPulsing) pulseAlpha * 0.15f else 0.1f),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center
                    ) {
                        Icon(
                            Icons.Filled.Timer,
                            contentDescription = null,
                            tint = ErrorRed,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = if (state.timeRemainingSeconds <= 30) "⚠️ Less than 30 seconds remaining!" else "⏰ Less than 1 minute remaining!",
                            color = ErrorRed,
                            fontWeight = FontWeight.Bold,
                            fontSize = 12.sp
                        )
                    }
                }
            }

            // Revision mode drill banner
            if (state.isRevisionMode) {
                Surface(
                    color = VibrantOrange.copy(alpha = 0.12f),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(text = "🎯", fontSize = 13.sp)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = stringResource(R.string.quiz_revision_banner),
                            color = VibrantOrange,
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 11.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }

            // Question number quick row + palette button
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f))
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                LazyRow(
                    modifier = Modifier.weight(1f),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(state.questions.size) { index ->
                        val isAnswered = if (state.questions[index].type == "subjective") {
                            !state.subjectiveAnswers[index].isNullOrBlank()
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
                                .size(34.dp)
                                .clip(CircleShape)
                                .background(bgColor)
                                .clickable { viewModel.goToQuestion(index) },
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "${index + 1}",
                                color = textColor,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp
                            )
                            if (isFlagged && isAnswered) {
                                Box(
                                    modifier = Modifier
                                        .size(5.dp)
                                        .clip(CircleShape)
                                        .background(SuccessGreen)
                                        .align(Alignment.BottomCenter)
                                )
                            }
                        }
                    }
                }

                Spacer(modifier = Modifier.width(6.dp))

                // Palette launcher chip
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.3f)),
                    modifier = Modifier.clickable { showQuestionPalette = true }
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Filled.GridView,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(13.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = stringResource(R.string.quiz_palette_btn),
                            color = MaterialTheme.colorScheme.primary,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }

            // Question content area
            Column(
                modifier = Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 18.dp, vertical = 14.dp)
            ) {
                // Header with marks & badges
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            text = "Question ${state.currentIndex + 1} of ${state.questions.size}",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Spacer(modifier = Modifier.height(3.dp))
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = "+${currentQuestion.marks} / -${currentQuestion.negativeMarks}",
                                style = MaterialTheme.typography.labelSmall,
                                color = VibrantOrange,
                                fontWeight = FontWeight.Bold
                            )
                            if (currentQuestion.isHighYield) {
                                Surface(
                                    shape = RoundedCornerShape(4.dp),
                                    color = VibrantOrange.copy(alpha = 0.15f)
                                ) {
                                    Text(
                                        text = stringResource(R.string.exam_iq_badge_high_yield),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = VibrantOrange,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp)
                                    )
                                }
                            }
                            if (currentQuestion.pyqYear.isNotBlank()) {
                                Surface(
                                    shape = RoundedCornerShape(4.dp),
                                    color = MaterialTheme.colorScheme.primary.copy(alpha = 0.15f)
                                ) {
                                    Text(
                                        text = currentQuestion.pyqYear,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.primary,
                                        fontWeight = FontWeight.SemiBold,
                                        modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp)
                                    )
                                }
                            }
                        }
                    }

                    Row(verticalAlignment = Alignment.CenterVertically) {
                        val timeSpentSec = state.questionTimeSpent[state.currentIndex] ?: 0
                        val qMin = timeSpentSec / 60
                        val qSec = timeSpentSec % 60
                        Icon(
                            imageVector = Icons.Filled.Timer,
                            contentDescription = null,
                            tint = VibrantOrange,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(3.dp))
                        Text(
                            text = "%d:%02d".format(qMin, qSec),
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            fontWeight = FontWeight.Medium
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        val isStarred = state.starredQuestionIds.contains(currentQuestion.id.ifBlank { "q_${state.currentIndex}" })
                        IconButton(
                            onClick = { viewModel.toggleStarQuestion(state.currentIndex) },
                            modifier = Modifier.size(34.dp)
                        ) {
                            Icon(
                                imageVector = if (isStarred) Icons.Filled.Star else Icons.Filled.StarBorder,
                                contentDescription = if (isStarred) stringResource(R.string.starred_vault_unstar_action) else stringResource(R.string.starred_vault_star_action),
                                tint = if (isStarred) WarningYellow else MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(22.dp)
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(14.dp))

                // Question Text (with KaTeX math detection)
                if (currentQuestion.text.contains("$")) {
                    MathText(
                        text = "Q${state.currentIndex + 1}. ${currentQuestion.text}",
                        modifier = Modifier.fillMaxWidth()
                    )
                } else {
                    Text(
                        text = "Q${state.currentIndex + 1}. ${currentQuestion.text}",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                        lineHeight = 24.sp
                    )
                }

                if (!currentQuestion.imageUrl.isNullOrBlank()) {
                    Spacer(modifier = Modifier.height(12.dp))
                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(max = 220.dp)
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

                Spacer(modifier = Modifier.height(18.dp))

                if (currentQuestion.type == "subjective") {
                    val textAnswer = state.subjectiveAnswers[state.currentIndex] ?: ""

                    OutlinedTextField(
                        value = textAnswer,
                        onValueChange = { viewModel.enterSubjectiveAnswer(state.currentIndex, it) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(160.dp),
                        placeholder = { Text("Type your answer here or use voice typing...") },
                        shape = RoundedCornerShape(12.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = MaterialTheme.colorScheme.primary,
                            unfocusedBorderColor = MaterialTheme.colorScheme.outline,
                            focusedContainerColor = MaterialTheme.colorScheme.surface,
                            unfocusedContainerColor = MaterialTheme.colorScheme.surface
                        )
                    )
                    Spacer(modifier = Modifier.height(10.dp))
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
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = "Tip: Tap the mic icon on your keyboard to speak/dictate your answer.",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                } else {
                    // MCQ Options
                    currentQuestion.options.forEachIndexed { optionIndex, optionText ->
                        val isSelected = state.answers[state.currentIndex] == optionIndex
                        val borderColor by animateColorAsState(
                            if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline.copy(alpha = 0.4f),
                            label = "border"
                        )
                        val containerColor by animateColorAsState(
                            if (isSelected) MaterialTheme.colorScheme.primary.copy(alpha = 0.1f) else MaterialTheme.colorScheme.surface,
                            label = "bg"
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
                                modifier = Modifier.padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Surface(
                                    shape = CircleShape,
                                    color = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceVariant,
                                    modifier = Modifier.size(32.dp)
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        if (isSelected) {
                                            Icon(
                                                imageVector = Icons.Filled.Check,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.onPrimary,
                                                modifier = Modifier.size(16.dp)
                                            )
                                        } else {
                                            Text(
                                                text = optionLabel,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                fontWeight = FontWeight.Bold,
                                                fontSize = 13.sp
                                            )
                                        }
                                    }
                                }
                                Spacer(modifier = Modifier.width(12.dp))
                                if (optionText.contains("$")) {
                                    MathText(
                                        text = optionText,
                                        modifier = Modifier.weight(1f)
                                    )
                                } else {
                                    Text(
                                        text = optionText,
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                                        fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Normal,
                                        modifier = Modifier.weight(1f)
                                    )
                                }
                            }
                        }
                    }

                    // Clear Selection button if an option is picked
                    if (state.answers.containsKey(state.currentIndex)) {
                        Spacer(modifier = Modifier.height(4.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.End
                        ) {
                            TextButton(
                                onClick = { viewModel.clearAnswer(state.currentIndex) },
                                colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.onSurfaceVariant)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Clear,
                                    contentDescription = null,
                                    modifier = Modifier.size(14.dp)
                                )
                                Spacer(modifier = Modifier.width(4.dp))
                                Text(
                                    text = stringResource(R.string.quiz_clear_selection),
                                    style = MaterialTheme.typography.labelSmall
                                )
                            }
                        }
                    }
                }
            }

            // Bottom Navigation Bar
            Surface(
                shadowElevation = 8.dp,
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedButton(
                        onClick = { viewModel.previousQuestion() },
                        enabled = state.currentIndex > 0,
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                    ) {
                        Text(stringResource(R.string.quiz_prev_btn))
                    }

                    val isFlagged = state.flaggedQuestions.contains(state.currentIndex)
                    OutlinedButton(
                        onClick = { viewModel.toggleFlagQuestion(state.currentIndex) },
                        colors = ButtonDefaults.outlinedButtonColors(
                            contentColor = if (isFlagged) WarningYellow else MaterialTheme.colorScheme.primary
                        ),
                        border = BorderStroke(
                            1.dp,
                            if (isFlagged) WarningYellow else MaterialTheme.colorScheme.outline
                        ),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                    ) {
                        Text(if (isFlagged) stringResource(R.string.quiz_unmark_review_btn) else stringResource(R.string.quiz_mark_review_btn))
                    }

                    if (state.currentIndex < state.questions.size - 1) {
                        Button(
                            onClick = { viewModel.nextQuestion() },
                            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary),
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp)
                        ) {
                            Text(stringResource(R.string.quiz_next_btn))
                        }
                    } else {
                        Button(
                            onClick = { showConfirmDialog = true },
                            colors = ButtonDefaults.buttonColors(containerColor = VibrantOrange),
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp)
                        ) {
                            Text(stringResource(R.string.quiz_submit_btn), fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ResultScreen(
    state: QuizUiState,
    viewModel: QuizViewModel,
    onBack: () -> Unit,
    onToggleStar: (Int) -> Unit = {}
) {
    val result = state.result ?: return
    val context = LocalContext.current
    val percentage = if (result.totalMarks > 0) (result.score / result.totalMarks * 100).toInt() else 0
    val attemptedCount = result.correctCount + result.wrongCount
    val accuracy = if (attemptedCount > 0) (result.correctCount.toFloat() / attemptedCount * 100).toInt() else 0
    val totalTimeSpentSec = state.questionTimeSpent.values.sum()
    val timeMin = totalTimeSpentSec / 60
    val timeSec = totalTimeSpentSec % 60
    val avgSpeedSec = if (attemptedCount > 0) totalTimeSpentSec / attemptedCount else 0
    val wrongPenalty = state.questions.filterIndexed { idx, q ->
        state.answers[idx] != null && state.answers[idx] != q.correctAnswer
    }.sumOf { it.negativeMarks }

    var selectedFilter by remember { mutableStateOf(ResultFilter.ALL) }
    var showLeaderboard by remember { mutableStateOf(false) }

    if (showLeaderboard) {
        LeaderboardScreen(
            testId = state.test.id,
            testTitle = state.test.title,
            onBack = { showLeaderboard = false }
        )
        return
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = stringResource(R.string.result_screen_title),
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onPrimary
                    )
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(
                            imageVector = Icons.Filled.Close,
                            contentDescription = "Close",
                            tint = MaterialTheme.colorScheme.onPrimary
                        )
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
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            if (result.cheated) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.errorContainer,
                    border = BorderStroke(2.dp, MaterialTheme.colorScheme.error),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 12.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(20.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(
                            text = "⚠️ TEST CANCELLED",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onErrorContainer
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        Text(
                            text = "Multiple app exits detected! To ensure test integrity, this attempt has been auto-submitted with 0 marks and flagged for cheating.",
                            style = MaterialTheme.typography.bodyMedium,
                            textAlign = TextAlign.Center,
                            color = MaterialTheme.colorScheme.onErrorContainer
                        )
                    }
                }

                Spacer(modifier = Modifier.height(24.dp))
                Button(
                    onClick = onBack,
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Exit Test Review")
                }
                return@Column
            }

            // Auto-submit alert
            if (state.isAutoSubmitted) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = VibrantOrange.copy(alpha = 0.1f),
                    border = BorderStroke(1.dp, VibrantOrange.copy(alpha = 0.4f)),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 12.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(text = "⏰", fontSize = 22.sp)
                        Spacer(modifier = Modifier.width(10.dp))
                        Column {
                            Text(
                                text = "Time's Up — Auto-Submitted",
                                fontWeight = FontWeight.Bold,
                                color = VibrantOrange,
                                style = MaterialTheme.typography.bodyMedium
                            )
                            Text(
                                text = "Your test was automatically submitted because the timer expired.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }

            // Revision mode completion banner
            if (state.isRevisionMode || result.isRevision) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = VibrantOrange.copy(alpha = 0.12f),
                    border = BorderStroke(1.dp, VibrantOrange.copy(alpha = 0.4f)),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 12.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(text = "🎯", fontSize = 22.sp)
                        Spacer(modifier = Modifier.width(10.dp))
                        Column {
                            Text(
                                text = stringResource(R.string.quiz_revision_result_title),
                                fontWeight = FontWeight.Bold,
                                color = VibrantOrange,
                                style = MaterialTheme.typography.titleSmall
                            )
                            Spacer(modifier = Modifier.height(2.dp))
                            Text(
                                text = stringResource(R.string.quiz_revision_result_desc),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }

            // Executive Hero Score Card
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    // Circular Progress Dial
                    Surface(
                        shape = CircleShape,
                        color = if (percentage >= 50) SuccessGreen.copy(alpha = 0.1f) else ErrorRed.copy(alpha = 0.1f),
                        border = BorderStroke(
                            3.dp,
                            if (percentage >= 50) SuccessGreen.copy(alpha = 0.5f) else ErrorRed.copy(alpha = 0.5f)
                        ),
                        modifier = Modifier.size(130.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text(
                                    text = "${percentage}%",
                                    fontSize = 32.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = if (percentage >= 50) SuccessGreen else ErrorRed
                                )
                                Text(
                                    text = "${result.score.toInt()} / ${result.totalMarks} Marks",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    val tierText = when {
                        percentage >= 80 -> stringResource(R.string.result_tier_mastery)
                        percentage >= 60 -> stringResource(R.string.result_tier_strong)
                        percentage >= 40 -> stringResource(R.string.result_tier_average)
                        else -> stringResource(R.string.result_tier_needs_work)
                    }

                    val tierColor = when {
                        percentage >= 80 -> SuccessGreen
                        percentage >= 60 -> VibrantOrange
                        percentage >= 40 -> WarningYellow
                        else -> ErrorRed
                    }

                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = tierColor.copy(alpha = 0.12f),
                        border = BorderStroke(1.dp, tierColor.copy(alpha = 0.3f))
                    ) {
                        Text(
                            text = tierText,
                            color = tierColor,
                            fontWeight = FontWeight.Bold,
                            fontSize = 13.sp,
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp)
                        )
                    }

                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = state.test.title,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        fontWeight = FontWeight.Medium
                    )
                }
            }

            Spacer(modifier = Modifier.height(14.dp))

            // 4 Analytical Metric Boxes
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                MetricCard(
                    modifier = Modifier.weight(1f),
                    title = stringResource(R.string.result_stat_accuracy),
                    value = "${accuracy}%",
                    color = if (accuracy >= 75) SuccessGreen else if (accuracy >= 50) VibrantOrange else ErrorRed
                )
                MetricCard(
                    modifier = Modifier.weight(1f),
                    title = stringResource(R.string.result_stat_speed),
                    value = if (avgSpeedSec >= 60) "${avgSpeedSec / 60}m ${avgSpeedSec % 60}s" else "${avgSpeedSec}s/Q",
                    color = MaterialTheme.colorScheme.primary
                )
                MetricCard(
                    modifier = Modifier.weight(1f),
                    title = stringResource(R.string.result_stat_time_taken),
                    value = "${timeMin}m ${timeSec}s",
                    color = MaterialTheme.colorScheme.onSurface
                )
                MetricCard(
                    modifier = Modifier.weight(1f),
                    title = stringResource(R.string.result_stat_negative_marks),
                    value = if (wrongPenalty > 0) "-${wrongPenalty.toInt()}" else "0",
                    color = if (wrongPenalty > 0) ErrorRed else SuccessGreen
                )
            }

            Spacer(modifier = Modifier.height(14.dp))

            // Topic Performance Breakdown (if topic metadata exists)
            val topicGroups = state.questions.filter { it.topic.isNotBlank() }.groupBy { it.topic }
            if (topicGroups.isNotEmpty()) {
                Card(
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(
                            text = stringResource(R.string.result_topic_breakdown_title),
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        topicGroups.forEach { (topic, questions) ->
                            val totalInTopic = questions.size
                            val correctInTopic = questions.indices.count { idx ->
                                val origIdx = state.questions.indexOf(questions[idx])
                                state.answers[origIdx] == questions[idx].correctAnswer
                            }
                            val ratio = if (totalInTopic > 0) correctInTopic.toFloat() / totalInTopic else 0f

                            Column(modifier = Modifier.padding(vertical = 4.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(
                                        text = topic,
                                        style = MaterialTheme.typography.bodySmall,
                                        fontWeight = FontWeight.Medium
                                    )
                                    Text(
                                        text = "$correctInTopic / $totalInTopic (${(ratio * 100).toInt()}%)",
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = if (ratio >= 0.7f) SuccessGreen else if (ratio >= 0.4f) VibrantOrange else ErrorRed
                                    )
                                }
                                Spacer(modifier = Modifier.height(4.dp))
                                LinearProgressIndicator(
                                    progress = { ratio },
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(6.dp)
                                        .clip(RoundedCornerShape(3.dp)),
                                    color = if (ratio >= 0.7f) SuccessGreen else if (ratio >= 0.4f) VibrantOrange else ErrorRed,
                                    trackColor = MaterialTheme.colorScheme.surfaceVariant
                                )
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(14.dp))
            }

            // Action Buttons
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                // Practice Mistakes CTA
                if (result.wrongCount > 0 && result.wrongQuestionIds.isNotEmpty()) {
                    Button(
                        onClick = {
                            viewModel.loadTest(
                                test = state.test,
                                isRevisionMode = true,
                                targetQuestionIds = result.wrongQuestionIds
                            )
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = VibrantOrange),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Refresh,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = stringResource(R.string.result_drill_mistakes_btn),
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(vertical = 3.dp)
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedButton(
                        onClick = { showLeaderboard = true },
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(
                            text = stringResource(R.string.leaderboard_btn_view),
                            fontWeight = FontWeight.Bold,
                            fontSize = 12.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    Button(
                        onClick = { shareTestResultOnWhatsApp(context, state, result) },
                        colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Share,
                            contentDescription = null,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = "WhatsApp",
                            fontWeight = FontWeight.Bold,
                            fontSize = 12.sp
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(20.dp))

            // Interactive Filter Chips for Answer Review
            val correctCount = result.correctCount
            val wrongCount = result.wrongCount
            val skippedCount = result.unansweredCount
            val starredCount = state.starredQuestionIds.size

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Answer Review",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = "${state.questions.size} Questions",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            Spacer(modifier = Modifier.height(8.dp))

            LazyRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                item {
                    FilterChip(
                        selected = selectedFilter == ResultFilter.ALL,
                        onClick = { selectedFilter = ResultFilter.ALL },
                        label = { Text(stringResource(R.string.result_filter_all, state.questions.size)) }
                    )
                }
                if (wrongCount > 0) {
                    item {
                        FilterChip(
                            selected = selectedFilter == ResultFilter.MISTAKES,
                            onClick = { selectedFilter = ResultFilter.MISTAKES },
                            label = { Text(stringResource(R.string.result_filter_mistakes, wrongCount)) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = ErrorRed.copy(alpha = 0.2f),
                                selectedLabelColor = ErrorRed
                            )
                        )
                    }
                }
                if (correctCount > 0) {
                    item {
                        FilterChip(
                            selected = selectedFilter == ResultFilter.CORRECT,
                            onClick = { selectedFilter = ResultFilter.CORRECT },
                            label = { Text(stringResource(R.string.result_filter_correct, correctCount)) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = SuccessGreen.copy(alpha = 0.2f),
                                selectedLabelColor = SuccessGreen
                            )
                        )
                    }
                }
                if (skippedCount > 0) {
                    item {
                        FilterChip(
                            selected = selectedFilter == ResultFilter.SKIPPED,
                            onClick = { selectedFilter = ResultFilter.SKIPPED },
                            label = { Text(stringResource(R.string.result_filter_skipped, skippedCount)) }
                        )
                    }
                }
                if (starredCount > 0) {
                    item {
                        FilterChip(
                            selected = selectedFilter == ResultFilter.STARRED,
                            onClick = { selectedFilter = ResultFilter.STARRED },
                            label = { Text(stringResource(R.string.result_filter_starred, starredCount)) }
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            // Filtered Questions Review List
            val filteredIndexedQuestions = state.questions.mapIndexed { idx, q -> Pair(idx, q) }.filter { (index, question) ->
                when (selectedFilter) {
                    ResultFilter.ALL -> true
                    ResultFilter.MISTAKES -> {
                        val selected = state.answers[index]
                        selected != null && selected != question.correctAnswer
                    }
                    ResultFilter.CORRECT -> {
                        val selected = state.answers[index]
                        selected == question.correctAnswer
                    }
                    ResultFilter.SKIPPED -> {
                        if (question.type == "subjective") {
                            result.subjectiveAnswers[index.toString()].isNullOrBlank()
                        } else {
                            !state.answers.containsKey(index)
                        }
                    }
                    ResultFilter.STARRED -> {
                        state.starredQuestionIds.contains(question.id.ifBlank { "q_$index" })
                    }
                }
            }

            if (filteredIndexedQuestions.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(32.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = stringResource(R.string.result_empty_filter),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            } else {
                filteredIndexedQuestions.forEach { (index, question) ->
                    if (question.type == "subjective") {
                        val subjectiveAnswer = result.subjectiveAnswers[index.toString()]
                        val wasAnswered = !subjectiveAnswer.isNullOrBlank()

                        Card(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 5.dp),
                            shape = RoundedCornerShape(14.dp),
                            colors = CardDefaults.cardColors(
                                containerColor = if (wasAnswered) MaterialTheme.colorScheme.primary.copy(alpha = 0.05f) else WarningYellow.copy(alpha = 0.05f)
                            ),
                            border = BorderStroke(
                                1.dp,
                                if (wasAnswered) MaterialTheme.colorScheme.primary.copy(alpha = 0.25f) else WarningYellow.copy(alpha = 0.3f)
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
                                    val isStarred = state.starredQuestionIds.contains(question.id.ifBlank { "q_$index" })
                                    IconButton(
                                        onClick = { onToggleStar(index) },
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Icon(
                                            imageVector = if (isStarred) Icons.Filled.Star else Icons.Filled.StarBorder,
                                            contentDescription = null,
                                            tint = if (isStarred) WarningYellow else MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.size(20.dp)
                                        )
                                    }
                                }
                                Spacer(modifier = Modifier.height(10.dp))
                                Text(
                                    text = if (wasAnswered) "Your answer: \"$subjectiveAnswer\"" else "Your answer: [No answer submitted]",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = if (wasAnswered) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.error,
                                    fontWeight = if (wasAnswered) FontWeight.Normal else FontWeight.SemiBold
                                )

                                val sheetUrl = result.answerSheets[index.toString()]
                                if (!sheetUrl.isNullOrBlank()) {
                                    Spacer(modifier = Modifier.height(10.dp))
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
                                    Spacer(modifier = Modifier.height(10.dp))
                                    Text(
                                        text = stringResource(R.string.result_model_answer_title),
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

                                if (question.examIqTip.isNotBlank()) {
                                    Spacer(modifier = Modifier.height(10.dp))
                                    ExamIqTipCallout(tip = question.examIqTip)
                                }
                            }
                        }
                    } else {
                        val selectedAnswer = state.answers[index]
                        val isCorrect = selectedAnswer == question.correctAnswer
                        val wasAnswered = selectedAnswer != null
                        val timeSpentSec = state.questionTimeSpent[index] ?: 0

                        Card(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 5.dp),
                            shape = RoundedCornerShape(14.dp),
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
                                    Surface(
                                        shape = RoundedCornerShape(6.dp),
                                        color = when {
                                            !wasAnswered -> WarningYellow.copy(alpha = 0.15f)
                                            isCorrect -> SuccessGreen.copy(alpha = 0.15f)
                                            else -> ErrorRed.copy(alpha = 0.15f)
                                        }
                                    ) {
                                        Text(
                                            text = when {
                                                !wasAnswered -> "SKIPPED"
                                                isCorrect -> "+${question.marks} MARKS"
                                                else -> "-${question.negativeMarks} MARKS"
                                            },
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = when {
                                                !wasAnswered -> WarningYellow
                                                isCorrect -> SuccessGreen
                                                else -> ErrorRed
                                            },
                                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                        )
                                    }

                                    if (timeSpentSec > 0) {
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(
                                            text = if (timeSpentSec >= 60) "${timeSpentSec / 60}m ${timeSpentSec % 60}s" else "${timeSpentSec}s",
                                            fontSize = 11.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }

                                    Spacer(modifier = Modifier.weight(1f))

                                    val isStarred = state.starredQuestionIds.contains(question.id.ifBlank { "q_$index" })
                                    IconButton(
                                        onClick = { onToggleStar(index) },
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Icon(
                                            imageVector = if (isStarred) Icons.Filled.Star else Icons.Filled.StarBorder,
                                            contentDescription = null,
                                            tint = if (isStarred) WarningYellow else MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.size(20.dp)
                                        )
                                    }
                                }

                                Spacer(modifier = Modifier.height(8.dp))

                                if (question.text.contains("$")) {
                                    MathText(
                                        text = "Q${index + 1}. ${question.text}",
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                } else {
                                    Text(
                                        text = "Q${index + 1}. ${question.text}",
                                        fontWeight = FontWeight.SemiBold,
                                        style = MaterialTheme.typography.bodyMedium
                                    )
                                }

                                Spacer(modifier = Modifier.height(10.dp))

                                // Options Breakdown
                                question.options.forEachIndexed { optIdx, optText ->
                                    val isThisCorrect = optIdx == question.correctAnswer
                                    val isThisSelected = wasAnswered && selectedAnswer == optIdx
                                    val optLetter = ('A' + optIdx).toString()

                                    val optBg = when {
                                        isThisCorrect -> SuccessGreen.copy(alpha = 0.12f)
                                        isThisSelected -> ErrorRed.copy(alpha = 0.12f)
                                        else -> MaterialTheme.colorScheme.surface.copy(alpha = 0.5f)
                                    }

                                    val optBorder = when {
                                        isThisCorrect -> SuccessGreen
                                        isThisSelected -> ErrorRed
                                        else -> MaterialTheme.colorScheme.outlineVariant
                                    }

                                    Surface(
                                        shape = RoundedCornerShape(8.dp),
                                        color = optBg,
                                        border = BorderStroke(1.dp, optBorder),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(vertical = 3.dp)
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = "$optLetter)",
                                                fontWeight = FontWeight.Bold,
                                                fontSize = 12.sp,
                                                color = when {
                                                    isThisCorrect -> SuccessGreen
                                                    isThisSelected -> ErrorRed
                                                    else -> MaterialTheme.colorScheme.onSurfaceVariant
                                                }
                                            )
                                            Spacer(modifier = Modifier.width(8.dp))
                                            Text(
                                                text = optText,
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurface,
                                                modifier = Modifier.weight(1f)
                                            )
                                            if (isThisCorrect) {
                                                Text(
                                                    text = "✓ Correct",
                                                    color = SuccessGreen,
                                                    fontWeight = FontWeight.Bold,
                                                    fontSize = 11.sp
                                                )
                                            } else if (isThisSelected) {
                                                Text(
                                                    text = "❌ Your Choice",
                                                    color = ErrorRed,
                                                    fontWeight = FontWeight.Bold,
                                                    fontSize = 11.sp
                                                )
                                            }
                                        }
                                    }
                                }

                                if (!question.modelAnswer.isNullOrBlank()) {
                                    Spacer(modifier = Modifier.height(10.dp))
                                    Text(
                                        text = stringResource(R.string.result_model_answer_title),
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                    Spacer(modifier = Modifier.height(3.dp))
                                    Text(
                                        text = question.modelAnswer,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                }

                                if (question.examIqTip.isNotBlank()) {
                                    Spacer(modifier = Modifier.height(10.dp))
                                    ExamIqTipCallout(tip = question.examIqTip)
                                }
                            }
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(20.dp))
            OutlinedButton(
                onClick = onBack,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Back to Tests", modifier = Modifier.padding(vertical = 4.dp))
            }
            Spacer(modifier = Modifier.height(20.dp))
        }
    }
}

@Composable
private fun ExamIqTipCallout(tip: String) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = VibrantOrange.copy(alpha = 0.08f),
        border = BorderStroke(1.dp, VibrantOrange.copy(alpha = 0.3f)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    imageVector = Icons.Filled.Lightbulb,
                    contentDescription = null,
                    tint = VibrantOrange,
                    modifier = Modifier.size(16.dp)
                )
                Spacer(modifier = Modifier.width(6.dp))
                Text(
                    text = stringResource(R.string.exam_iq_tip_header),
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.Bold,
                    color = VibrantOrange
                )
            }
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = tip,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurface,
                lineHeight = 18.sp
            )
        }
    }
}

@Composable
private fun MetricCard(
    modifier: Modifier = Modifier,
    title: String,
    value: String,
    color: Color
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 6.dp, vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = value,
                fontSize = 15.sp,
                fontWeight = FontWeight.ExtraBold,
                color = color
            )
            Spacer(modifier = Modifier.height(2.dp))
            Text(
                text = title,
                fontSize = 10.sp,
                fontWeight = FontWeight.Medium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

fun shareTestResultOnWhatsApp(context: Context, state: QuizUiState, result: TestResult) {
    val percentage = if (result.totalMarks > 0) (result.score / result.totalMarks * 100).toInt() else 0
    val attempted = result.correctCount + result.wrongCount
    val accuracy = if (attempted > 0) (result.correctCount.toFloat() / attempted * 100).toInt() else 0
    val totalTimeSec = state.questionTimeSpent.values.sum()
    val timeMin = totalTimeSec / 60
    val timeSec = totalTimeSec % 60

    val message = buildString {
        append("🏆 *EXPERT CLASSES ROURKELA*\n")
        append("📊 *Test Performance Report*\n")
        append("------------------------------------\n")
        append("📝 *Test:* ${result.testTitle.ifBlank { state.test.title }}\n")
        if (state.test.subject.isNotBlank()) {
            append("📚 *Subject:* ${state.test.subject}\n")
        }
        append("🎯 *Score:* ${result.score.toInt()} / ${result.totalMarks} (${percentage}%)\n")
        append("🎯 *Accuracy:* ${accuracy}%\n")
        append("⏱ *Time Taken:* ${timeMin}m ${timeSec}s\n")
        append("------------------------------------\n")
        append("✅ Correct: ${result.correctCount}\n")
        append("❌ Incorrect: ${result.wrongCount}\n")
        append("⚠️ Skipped: ${result.unansweredCount}\n")
        append("------------------------------------\n")
        val tier = when {
            percentage >= 80 -> "🌟 Outstanding Mastery! Exam Ready."
            percentage >= 60 -> "⚡ Strong & Consistent. Keep practicing weak spots."
            percentage >= 40 -> "📈 Steady Effort. Needs targeted formula revision."
            else -> "⚠️ Needs Dedicated Revision & Faculty Doubt Session."
        }
        append("*Faculty Assessment:* $tier\n\n")
        append("_Learn Today. Lead Tomorrow._")
    }

    val sendIntent = Intent().apply {
        action = Intent.ACTION_SEND
        putExtra(Intent.EXTRA_TEXT, message)
        type = "text/plain"
        `package` = "com.whatsapp"
    }

    try {
        context.startActivity(sendIntent)
    } catch (_: Exception) {
        val chooser = Intent.createChooser(Intent().apply {
            action = Intent.ACTION_SEND
            putExtra(Intent.EXTRA_TEXT, message)
            type = "text/plain"
        }, "Share Performance Report")
        context.startActivity(chooser)
    }
}

@Composable
fun MathText(
    text: String,
    modifier: Modifier = Modifier
) {
    val isDark = MaterialTheme.colorScheme.surface.luminance() < 0.5f
    val textColorHex = if (isDark) "#E2E8F0" else "#0F172A"
    val katexColorHex = if (isDark) "#38BDF8" else "#1A3C6E"

    val encodedHtml = remember(text, isDark) {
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
                        color: $textColorHex;
                        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                        font-size: 15px;
                        line-height: 1.45;
                        margin: 0;
                        padding: 0;
                    }
                    .katex { font-size: 1.1em; color: $katexColorHex; }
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
        modifier = modifier.heightIn(min = 36.dp, max = 280.dp),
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
