package com.example.expertclasses.ui.tabs

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Assignment
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.CloudDownload
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.expertclasses.R
import com.example.expertclasses.data.model.DailyQuestion
import com.example.expertclasses.data.model.DailyQuestionAttempt
import com.example.expertclasses.data.model.Question
import com.example.expertclasses.data.model.Resource
import com.example.expertclasses.data.model.StudyStreak
import com.example.expertclasses.data.model.Test
import com.example.expertclasses.data.model.TestResult
import com.example.expertclasses.theme.*
import com.example.expertclasses.ui.home.AnnouncementBannerCard
import com.example.expertclasses.ui.home.DailyQuestionCard
import com.example.expertclasses.ui.home.ExamIqDrillCard
import com.example.expertclasses.ui.home.StudyStreakCard

@Composable
fun TestsScreen(
    tests: List<Test> = emptyList(),
    testResults: List<TestResult> = emptyList(),
    studyStreak: StudyStreak = StudyStreak(),
    notices: List<Resource> = emptyList(),
    dailyQuestion: DailyQuestion? = null,
    dailyAttempt: DailyQuestionAttempt? = null,
    isOnline: Boolean = true,
    downloadedTestIds: Set<String> = emptySet(),
    downloadingTestIds: Set<String> = emptySet(),
    pendingCount: Int = 0,
    isSyncing: Boolean = false,
    onDownloadTest: (Test) -> Unit = {},
    onDeleteDownload: (String) -> Unit = {},
    onSyncPending: () -> Unit = {},
    onSubmitDailyAttempt: (DailyQuestion, Int) -> Unit = { _, _ -> },
    starredQuestionIds: Set<String> = emptySet(),
    onToggleStarDaily: (DailyQuestion) -> Unit = {},
    onViewAllNotices: () -> Unit = {},
    onStartTest: (Test, Boolean, List<String>, List<Question>) -> Unit = { _, _, _, _ -> }
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp)
    ) {
        Text(
            text = "My Tests",
            style = MaterialTheme.typography.headlineMedium,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onBackground,
        )
        Text(
            text = "Attempt tests assigned by your teacher",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(top = 4.dp, bottom = 14.dp),
        )

        // Offline Network Status Banner
        if (!isOnline) {
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.85f),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 12.dp)
            ) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        Icons.Filled.CloudOff,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onErrorContainer,
                        modifier = Modifier.size(24.dp)
                    )
                    Spacer(modifier = Modifier.width(12.dp))
                    Column {
                        Text(
                            text = stringResource(R.string.offline_banner_title),
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onErrorContainer
                        )
                        Text(
                            text = stringResource(R.string.offline_banner_desc),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onErrorContainer
                        )
                    }
                }
            }
        }

        // Pending Submissions Queue Banner
        if (pendingCount > 0) {
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = VibrantOrange.copy(alpha = 0.15f),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 12.dp)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    if (isSyncing) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            color = VibrantOrange,
                            strokeWidth = 2.dp
                        )
                    } else {
                        Icon(
                            Icons.Filled.Sync,
                            contentDescription = null,
                            tint = VibrantOrange,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                    Spacer(modifier = Modifier.width(10.dp))
                    Text(
                        text = if (isSyncing) {
                            stringResource(R.string.offline_syncing)
                        } else {
                            stringResource(R.string.offline_pending_sync, pendingCount)
                        },
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = VibrantOrange,
                        modifier = Modifier.weight(1f)
                    )
                    if (!isSyncing && isOnline) {
                        TextButton(onClick = onSyncPending) {
                            Text("Sync Now", fontWeight = FontWeight.Bold, color = VibrantOrange)
                        }
                    }
                }
            }
        }

        // Pinned Teacher Announcement or Homework Reminder
        val pinnedNotice = notices.firstOrNull()
        if (pinnedNotice != null) {
            AnnouncementBannerCard(
                notice = pinnedNotice,
                totalNoticesCount = notices.size,
                tests = tests,
                onStartTest = { t -> onStartTest(t, false, emptyList(), emptyList()) },
                onViewAll = onViewAllNotices
            )
            Spacer(modifier = Modifier.height(14.dp))
        }

        // Gamified Study Streak & Daily Practice Goal
        StudyStreakCard(streak = studyStreak)
        Spacer(modifier = Modifier.height(16.dp))

        // Daily Practice Challenge (Question of the Day)
        if (dailyQuestion != null) {
            DailyQuestionCard(
                question = dailyQuestion,
                attempt = dailyAttempt,
                onSubmitAnswer = { optionIndex ->
                    onSubmitDailyAttempt(dailyQuestion, optionIndex)
                },
                isStarred = starredQuestionIds.contains(dailyQuestion.id.ifBlank { "daily_${dailyQuestion.date}" }),
                onToggleStar = { onToggleStarDaily(dailyQuestion) }
            )
            Spacer(modifier = Modifier.height(16.dp))
        }

        // Exam IQ Drill Mode (High-Yield Topic & Sprint Drills)
        ExamIqDrillCard(
            onStartDrill = { drillTest, questions ->
                onStartTest(drillTest, true, emptyList(), questions)
            }
        )
        Spacer(modifier = Modifier.height(16.dp))

        LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (tests.isEmpty()) {
                item {
                    Text(
                        text = "No tests available right now.",
                        modifier = Modifier.padding(16.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
            items(tests.size) { index ->
                val test = tests[index]
                val isDownloaded = downloadedTestIds.contains(test.id)
                val isDownloading = downloadingTestIds.contains(test.id)

                val pastAttempt = testResults.filter { it.testId == test.id && !it.isRevision }.maxByOrNull { it.submittedAt }
                val pastPercent = if (pastAttempt != null && pastAttempt.totalMarks > 0) {
                    ((pastAttempt.score / pastAttempt.totalMarks) * 100).toInt()
                } else null
                val canRevise = pastPercent != null && (pastPercent < 75 || (pastAttempt?.wrongCount ?: 0) > 0)

                val statusColor = when (test.status) {
                    "upcoming" -> VibrantOrange
                    "completed" -> SuccessGreen
                    else -> LightBlue
                }

                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                    onClick = { onStartTest(test, false, emptyList(), emptyList()) }
                ) {
                    Row(
                        modifier = Modifier.padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = MaterialTheme.colorScheme.primary.copy(alpha = 0.1f),
                            modifier = Modifier.size(48.dp),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    Icons.AutoMirrored.Filled.Assignment,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(24.dp)
                                )
                            }
                        }
                        Spacer(modifier = Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = test.title,
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(
                                text = test.subject,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.padding(top = 4.dp)
                            ) {
                                Icon(
                                    Icons.Filled.Timer,
                                    contentDescription = null,
                                    modifier = Modifier.size(14.dp),
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                Text(
                                    text = " ${test.duration} min",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )

                                if (isDownloaded) {
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Surface(
                                        shape = RoundedCornerShape(8.dp),
                                        color = SuccessGreen.copy(alpha = 0.15f)
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Icon(
                                                Icons.Filled.CheckCircle,
                                                contentDescription = null,
                                                modifier = Modifier.size(10.dp),
                                                tint = SuccessGreen
                                            )
                                            Spacer(modifier = Modifier.width(3.dp))
                                            Text(
                                                text = stringResource(R.string.offline_ready_badge),
                                                style = MaterialTheme.typography.labelSmall,
                                                color = SuccessGreen,
                                                fontWeight = FontWeight.Bold
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        // Right actions: Download/Downloaded actions & Status Badge
                        Column(
                            horizontalAlignment = Alignment.End,
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Surface(
                                shape = RoundedCornerShape(20.dp),
                                color = statusColor.copy(alpha = 0.15f)
                            ) {
                                Text(
                                    text = test.status.replaceFirstChar { it.uppercase() },
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 3.dp),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = statusColor,
                                    fontWeight = FontWeight.SemiBold,
                                )
                            }

                            if (canRevise) {
                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = VibrantOrange.copy(alpha = 0.15f),
                                    modifier = Modifier.clickable {
                                        onStartTest(test, true, pastAttempt?.wrongQuestionIds ?: emptyList(), emptyList())
                                    }
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Icon(
                                            Icons.Filled.Refresh,
                                            contentDescription = null,
                                            tint = VibrantOrange,
                                            modifier = Modifier.size(12.dp)
                                        )
                                        Spacer(modifier = Modifier.width(3.dp))
                                        Text(
                                            text = "Revise",
                                            color = VibrantOrange,
                                            style = MaterialTheme.typography.labelSmall,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }

                            // Download / Offline Action
                            if (isDownloading) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(20.dp),
                                    color = MaterialTheme.colorScheme.primary,
                                    strokeWidth = 2.dp
                                )
                            } else if (isDownloaded) {
                                IconButton(
                                    onClick = { onDeleteDownload(test.id) },
                                    modifier = Modifier.size(28.dp)
                                ) {
                                    Icon(
                                        Icons.Filled.DeleteOutline,
                                        contentDescription = stringResource(R.string.offline_delete_download),
                                        modifier = Modifier.size(18.dp),
                                        tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f)
                                    )
                                }
                            } else if (isOnline) {
                                IconButton(
                                    onClick = { onDownloadTest(test) },
                                    modifier = Modifier.size(28.dp)
                                ) {
                                    Icon(
                                        Icons.Filled.CloudDownload,
                                        contentDescription = stringResource(R.string.offline_download_btn),
                                        modifier = Modifier.size(20.dp),
                                        tint = MaterialTheme.colorScheme.primary
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
