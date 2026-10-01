package com.example.expertclasses.ui.home

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Assignment
import androidx.compose.material.icons.automirrored.filled.TrendingUp
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.expertclasses.R
import com.example.expertclasses.data.model.Test as TestModel
import com.example.expertclasses.theme.*
import com.example.expertclasses.ui.tabs.*

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    onLogout: () -> Unit,
    onStartTest: (TestModel, Boolean, List<String>, List<com.example.expertclasses.data.model.Question>) -> Unit = { _, _, _, _ -> },
    viewModel: HomeViewModel = viewModel(),
    initialTab: Int = 0
) {
    val tests by viewModel.tests.collectAsState()
    val testResults by viewModel.testResults.collectAsState()
    val studyMaterials by viewModel.studyMaterials.collectAsState()
    val videos by viewModel.videos.collectAsState()
    val resources by viewModel.resources.collectAsState()
    val studyStreak by viewModel.studyStreak.collectAsState()

    val isOnline by viewModel.isOnline.collectAsState()
    val downloadedTestIds by viewModel.downloadedTestIds.collectAsState()
    val downloadingTestIds by viewModel.downloadingTestIds.collectAsState()
    val pendingCount by viewModel.pendingCount.collectAsState()
    val isSyncing by viewModel.isSyncing.collectAsState()

    val dailyQuestion by viewModel.dailyQuestion.collectAsState()
    val dailyAttempt by viewModel.dailyAttempt.collectAsState()
    val starredQuestionIds by viewModel.starredQuestionIds.collectAsState()

    var selectedTab by remember(initialTab) { mutableIntStateOf(initialTab) }
    var showProfileScreen by remember { mutableStateOf(false) }
    var showNoticesSheet by remember { mutableStateOf(false) }

    val tabs = listOf(
        Pair(R.string.tab_homework, Icons.AutoMirrored.Filled.Assignment),
        Pair(R.string.tab_revision, Icons.Filled.AutoAwesome),
        Pair(R.string.tab_progress, Icons.AutoMirrored.Filled.TrendingUp)
    )

    if (showProfileScreen) {
        com.example.expertclasses.ui.profile.ProfileScreen(
            onBack = { showProfileScreen = false },
            onLogout = onLogout
        )
    } else {
        Scaffold(
            topBar = {
                TopAppBar(
                    title = {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                stringResource(R.string.app_name),
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onPrimary
                            )
                            if (!isOnline) {
                                Spacer(modifier = Modifier.width(8.dp))
                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = MaterialTheme.colorScheme.error.copy(alpha = 0.85f)
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Icon(
                                            Icons.Filled.CloudOff,
                                            contentDescription = null,
                                            modifier = Modifier.size(12.dp),
                                            tint = White
                                        )
                                        Spacer(modifier = Modifier.width(3.dp))
                                        Text(
                                            "Offline",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = White,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }
                        }
                    },
                    actions = {
                        IconButton(onClick = { showNoticesSheet = true }) {
                            BadgedBox(
                                badge = {
                                    if (resources.isNotEmpty()) {
                                        Badge(
                                            containerColor = VibrantOrange,
                                            contentColor = White
                                        ) {
                                            Text("${resources.size}")
                                        }
                                    }
                                }
                            ) {
                                Icon(
                                    Icons.Filled.Notifications,
                                    contentDescription = "Announcements",
                                    tint = MaterialTheme.colorScheme.onPrimary
                                )
                            }
                        }
                        IconButton(onClick = { showProfileScreen = true }) {
                            Icon(
                                Icons.Filled.AccountCircle,
                                contentDescription = "Profile",
                                tint = MaterialTheme.colorScheme.onPrimary
                            )
                        }
                    },
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = MaterialTheme.colorScheme.primary,
                        titleContentColor = MaterialTheme.colorScheme.onPrimary,
                    )
                )
            },
            bottomBar = {
                NavigationBar(
                    containerColor = MaterialTheme.colorScheme.surface,
                    contentColor = MaterialTheme.colorScheme.onSurface
                ) {
                    tabs.forEachIndexed { index, tab ->
                        NavigationBarItem(
                            icon = { Icon(tab.second, contentDescription = stringResource(tab.first)) },
                            label = { Text(stringResource(tab.first)) },
                            selected = selectedTab == index,
                            onClick = { selectedTab = index },
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = MaterialTheme.colorScheme.primary,
                                selectedTextColor = MaterialTheme.colorScheme.primary,
                                unselectedIconColor = MaterialTheme.colorScheme.onSurfaceVariant,
                                unselectedTextColor = MaterialTheme.colorScheme.onSurfaceVariant,
                                indicatorColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.4f)
                            )
                        )
                    }
                }
            }
        ) { paddingValues ->
            Surface(
                modifier = Modifier.padding(paddingValues),
                color = MaterialTheme.colorScheme.background
            ) {
                when (selectedTab) {
                    0 -> TestsScreen(
                        tests = tests,
                        testResults = testResults,
                        studyStreak = studyStreak,
                        notices = resources,
                        dailyQuestion = dailyQuestion,
                        dailyAttempt = dailyAttempt,
                        isOnline = isOnline,
                        downloadedTestIds = downloadedTestIds,
                        downloadingTestIds = downloadingTestIds,
                        pendingCount = pendingCount,
                        isSyncing = isSyncing,
                        onDownloadTest = { test -> viewModel.downloadTest(test) },
                        onDeleteDownload = { testId -> viewModel.deleteDownloadedTest(testId) },
                        onSyncPending = { viewModel.syncPendingResults() },
                        onSubmitDailyAttempt = { q, opt -> viewModel.submitDailyAttempt(q, opt) },
                        starredQuestionIds = starredQuestionIds,
                        onToggleStarDaily = { q -> viewModel.toggleStarDailyQuestion(q) },
                        onViewAllNotices = { showNoticesSheet = true },
                        onStartTest = onStartTest
                    )
                    1 -> RevisionScreen(
                        studyMaterials = studyMaterials,
                        videos = videos,
                        resources = resources,
                        onStartTest = onStartTest
                    )
                    2 -> ProgressScreen(
                        results = testResults,
                        tests = tests,
                        onStartTest = { t, isRev, weakIds -> onStartTest(t, isRev, weakIds, emptyList()) }
                    )
                }
            }
        }

        if (showNoticesSheet) {
            AnnouncementsBottomSheet(
                notices = resources,
                tests = tests,
                onStartTest = { t -> onStartTest(t, false, emptyList(), emptyList()) },
                onDismiss = { showNoticesSheet = false }
            )
        }
    }
}
