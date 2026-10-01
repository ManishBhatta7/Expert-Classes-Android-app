package com.example.expertclasses.ui.tabs

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.automirrored.filled.TrendingUp
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Comment
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.HourglassTop
import androidx.compose.material.icons.filled.Leaderboard
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.School
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.example.expertclasses.R
import com.example.expertclasses.data.model.Test
import com.example.expertclasses.data.model.TestResult
import com.example.expertclasses.theme.*
import com.example.expertclasses.ui.quiz.LeaderboardScreen
import com.example.expertclasses.ui.report.WeeklyReportScreen

@Composable
fun ProgressScreen(
    results: List<TestResult> = emptyList(),
    tests: List<Test> = emptyList(),
    onStartTest: (Test, Boolean, List<String>) -> Unit = { _, _, _ -> }
) {
    var showWeeklyReport by remember { mutableStateOf(false) }
    var activeLeaderboardTest by remember { mutableStateOf<Pair<String, String>?>(null) }
    var selectedRevisionResult by remember { mutableStateOf<TestResult?>(null) }
    var selectedDetailResult by remember { mutableStateOf<TestResult?>(null) }

    if (showWeeklyReport) {
        WeeklyReportScreen(onBack = { showWeeklyReport = false })
        return
    }

    if (activeLeaderboardTest != null) {
        val (testId, testTitle) = activeLeaderboardTest!!
        LeaderboardScreen(
            testId = testId,
            testTitle = testTitle,
            onBack = { activeLeaderboardTest = null }
        )
        return
    }

    if (selectedRevisionResult != null) {
        val revResult = selectedRevisionResult!!
        val matchingTest = tests.find { it.id == revResult.testId } ?: Test(
            id = revResult.testId,
            title = revResult.testTitle,
            subject = revResult.subject,
            totalMarks = revResult.totalMarks
        )
        AlertDialog(
            onDismissRequest = { selectedRevisionResult = null },
            icon = {
                Icon(
                    Icons.Filled.Refresh,
                    contentDescription = null,
                    tint = VibrantOrange,
                    modifier = Modifier.size(32.dp)
                )
            },
            title = {
                Text(
                    text = stringResource(R.string.test_reattempt_dialog_title),
                    fontWeight = FontWeight.Bold
                )
            },
            text = {
                Column {
                    Text(
                        text = revResult.testTitle.ifBlank { "Test" },
                        fontWeight = FontWeight.SemiBold,
                        style = MaterialTheme.typography.bodyLarge,
                        color = MaterialTheme.colorScheme.primary
                    )
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = stringResource(R.string.test_reattempt_dialog_desc),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    if (revResult.wrongQuestionIds.isNotEmpty()) {
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(
                            text = "Targeting ${revResult.wrongQuestionIds.size} identified weak questions.",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = VibrantOrange
                        )
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val weakIds = revResult.wrongQuestionIds
                        selectedRevisionResult = null
                        onStartTest(matchingTest, true, weakIds)
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = VibrantOrange)
                ) {
                    Text(stringResource(R.string.test_reattempt_dialog_confirm))
                }
            },
            dismissButton = {
                TextButton(onClick = { selectedRevisionResult = null }) {
                    Text(stringResource(R.string.test_reattempt_dialog_cancel))
                }
            }
        )
    }

    val overallScore = if (results.isNotEmpty()) {
        val totalScoreSum = results.sumOf { it.score }
        val totalMarksSum = results.sumOf { it.totalMarks }
        if (totalMarksSum > 0) (totalScoreSum / totalMarksSum * 100).toInt() else 0
    } else 0

    val subjectStats = remember(results) {
        SubjectAnalyticsCalculator.calculateSubjectStats(results)
    }
    val radarAxes = remember(subjectStats) {
        SubjectAnalyticsCalculator.calculateRadarData(subjectStats)
    }
    val trajectory = remember(results) {
        SubjectAnalyticsCalculator.calculateTrajectory(results, 5)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp)
    ) {
        Text(
            text = "My Progress",
            style = MaterialTheme.typography.headlineMedium,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onBackground,
        )
        Text(
            text = "Track your learning journey & subject balance",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(top = 4.dp, bottom = 18.dp),
        )

        // Top Summary Cards
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            StatCard(
                title = "Overall",
                value = "$overallScore%",
                icon = Icons.AutoMirrored.Filled.TrendingUp,
                color = SuccessGreen,
                modifier = Modifier.weight(1f)
            )
            StatCard(
                title = "Tests",
                value = "${results.size}",
                icon = Icons.Filled.EmojiEvents,
                color = VibrantOrange,
                modifier = Modifier.weight(1f)
            )
        }

        Spacer(modifier = Modifier.height(14.dp))

        // Weekly Parent WhatsApp Progress Report Card Generator Entry
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .clickable { showWeeklyReport = true },
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(
                containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f)
            ),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .clip(CircleShape)
                            .background(Color(0xFF25D366).copy(alpha = 0.18f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Share,
                            contentDescription = null,
                            tint = Color(0xFF25D366),
                            modifier = Modifier.size(22.dp)
                        )
                    }
                    Column {
                        Text(
                            text = stringResource(R.string.report_title),
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = "Official 7-day report card & 1-tap WhatsApp share",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                Icon(
                    imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(18.dp)
                )
            }
        }

        Spacer(modifier = Modifier.height(18.dp))

        if (results.isEmpty()) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.3f))
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(24.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "Attempt tests to see your subject radar and analytics here!",
                        textAlign = TextAlign.Center,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium
                    )
                }
            }
        } else {
            // Subject Balance Radar Chart
            SubjectRadarChart(axes = radarAxes)

            Spacer(modifier = Modifier.height(18.dp))

            // Recent Test Trajectory Bar Chart
            if (trajectory.isNotEmpty()) {
                PerformanceTrajectoryChart(trajectory = trajectory)
                Spacer(modifier = Modifier.height(18.dp))
            }

            // Subject Mastery Breakdown
            Text(
                text = "Subject Mastery Breakdown",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.padding(bottom = 12.dp),
            )

            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                subjectStats.forEach { stat ->
                    SubjectMasteryCard(stat = stat)
                }
            }

            Spacer(modifier = Modifier.height(22.dp))

            // Past Test Attempts Section
            Text(
                text = "Past Tests (${results.size})",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.padding(bottom = 12.dp)
            )

            results.sortedByDescending { it.submittedAt }.forEach { result ->
                val percentage = if (result.totalMarks > 0) ((result.score / result.totalMarks) * 100).toInt() else 0
                val badgeColor = when {
                    percentage >= 80 -> SuccessGreen
                    percentage >= 60 -> VibrantOrange
                    else -> ErrorRed
                }
                val formattedDate = if (result.submittedAt > 0) {
                    val sdf = java.text.SimpleDateFormat("dd MMM yyyy", java.util.Locale.getDefault())
                    sdf.format(java.util.Date(result.submittedAt))
                } else "Recent"

                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 10.dp)
                        .clickable {
                            selectedDetailResult = result
                        },
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = result.testTitle.ifBlank { "Test" },
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Spacer(modifier = Modifier.height(2.dp))
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    text = result.subject.ifBlank { "General" },
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                Text(
                                    text = " • $formattedDate",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            if (result.subjectiveAnswers.isNotEmpty()) {
                                Spacer(modifier = Modifier.height(4.dp))
                                Surface(
                                    shape = RoundedCornerShape(8.dp),
                                    color = if (result.graded) SuccessGreen.copy(alpha = 0.12f) else WarningYellow.copy(alpha = 0.15f)
                                ) {
                                    Text(
                                        text = if (result.graded) stringResource(R.string.test_status_graded) else stringResource(R.string.test_status_pending_grading),
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = if (result.graded) SuccessGreen else VibrantOrange,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                            }
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            if (result.isRevision) {
                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = MaterialTheme.colorScheme.surfaceVariant
                                ) {
                                    Text(
                                        text = "Revision",
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                            } else if (percentage < 75 || result.wrongCount > 0) {
                                IconButton(
                                    onClick = { selectedRevisionResult = result },
                                    modifier = Modifier.size(32.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.Refresh,
                                        contentDescription = stringResource(R.string.test_reattempt_btn),
                                        tint = VibrantOrange,
                                        modifier = Modifier.size(20.dp)
                                    )
                                }
                            }

                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = badgeColor.copy(alpha = 0.15f)
                            ) {
                                Text(
                                    text = "$percentage%",
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = badgeColor,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                            IconButton(
                                onClick = {
                                    if (result.testId.isNotBlank()) {
                                        activeLeaderboardTest = Pair(result.testId, result.testTitle)
                                    }
                                },
                                modifier = Modifier.size(32.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Leaderboard,
                                    contentDescription = "Leaderboard",
                                    tint = VibrantOrange,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                    }
                }
            }
        }

        if (selectedDetailResult != null) {
            TestResultDetailDialog(
                result = selectedDetailResult!!,
                onDismiss = { selectedDetailResult = null },
                onViewLeaderboard = { testId, testTitle ->
                    selectedDetailResult = null
                    activeLeaderboardTest = Pair(testId, testTitle)
                },
                onReattempt = { r ->
                    selectedDetailResult = null
                    selectedRevisionResult = r
                }
            )
        }
    }
}

@Composable
private fun TestResultDetailDialog(
    result: TestResult,
    onDismiss: () -> Unit,
    onViewLeaderboard: (testId: String, testTitle: String) -> Unit,
    onReattempt: (TestResult) -> Unit
) {
    val percentage = if (result.totalMarks > 0) ((result.score / result.totalMarks) * 100).toInt() else 0
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = {
            Icon(
                Icons.Filled.School,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(32.dp)
            )
        },
        title = {
            Text(
                text = result.testTitle.ifBlank { "Test Result" },
                fontWeight = FontWeight.Bold,
                textAlign = TextAlign.Center
            )
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                // Score Summary Banner
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(
                            text = "${result.score.toInt()} / ${result.totalMarks}",
                            style = MaterialTheme.typography.headlineMedium,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary
                        )
                        Text(
                            text = "$percentage% Overall Score",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }

                // Breakdown section
                if (result.subjectiveAnswers.isNotEmpty()) {
                    Text(
                        text = stringResource(R.string.test_detail_score_breakdown),
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = MaterialTheme.colorScheme.surface,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f)),
                            modifier = Modifier.weight(1f)
                        ) {
                            Column(modifier = Modifier.padding(10.dp)) {
                                Text("MCQ Score", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text("${result.mcqScore.toInt()} marks", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold)
                            }
                        }
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = MaterialTheme.colorScheme.surface,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f)),
                            modifier = Modifier.weight(1f)
                        ) {
                            Column(modifier = Modifier.padding(10.dp)) {
                                Text("Subjective", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(
                                    if (result.graded) "${result.subjectiveScore.toInt()} marks" else "Pending",
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = if (result.graded) SuccessGreen else VibrantOrange
                                )
                            }
                        }
                    }
                }

                // Teacher Feedback Section
                if (result.subjectiveFeedbacks.isNotEmpty()) {
                    Text(
                        text = stringResource(R.string.test_detail_teacher_feedback),
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold
                    )
                    result.subjectiveFeedbacks.forEach { (qid, fb) ->
                        if (fb.isNotBlank()) {
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.25f),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.padding(10.dp),
                                    verticalAlignment = Alignment.Top
                                ) {
                                    Icon(
                                        Icons.Filled.Comment,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(16.dp).padding(top = 2.dp)
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(
                                        text = fb,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            if (result.testId.isNotBlank()) {
                TextButton(onClick = { onViewLeaderboard(result.testId, result.testTitle) }) {
                    Text("View Leaderboard")
                }
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(stringResource(R.string.test_detail_close))
            }
        }
    )
}

@Composable
private fun StatCard(
    title: String,
    value: String,
    icon: ImageVector,
    color: Color,
    modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier,
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(32.dp))
            Spacer(modifier = Modifier.height(8.dp))
            Text(
                text = value,
                style = MaterialTheme.typography.headlineMedium,
                fontWeight = FontWeight.Bold,
                color = color
            )
            Text(
                text = title,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}
