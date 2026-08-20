package com.example.expertclasses.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.Assignment
import androidx.compose.material.icons.filled.Book
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.PlayCircle
import androidx.compose.material.icons.filled.TrendingUp
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.expertclasses.R
import com.example.expertclasses.theme.*
import com.example.expertclasses.ui.chat.ChatScreen
import com.example.expertclasses.ui.chat.ChatViewModel
import com.example.expertclasses.ui.tabs.*

import com.example.expertclasses.data.model.Test as TestModel

import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.compose.runtime.collectAsState

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    onLogout: () -> Unit,
    onStartTest: (TestModel) -> Unit = {},
    viewModel: HomeViewModel = viewModel(),
    initialTab: Int = 0
) {
    val tests by viewModel.tests.collectAsState()
    val studyMaterials by viewModel.studyMaterials.collectAsState()
    val videos by viewModel.videos.collectAsState()
    val resources by viewModel.resources.collectAsState()
    val testResults by viewModel.testResults.collectAsState()

    var selectedTab by remember(initialTab) { mutableIntStateOf(initialTab) }
    var showChatScreen by remember { mutableStateOf(false) }
    var showPracticeGenerator by remember { mutableStateOf(false) }
    var showProfileScreen by remember { mutableStateOf(false) }
    
    val tabs = listOf(
        Pair(R.string.tab_tests, Icons.Filled.Assignment),
        Pair(R.string.tab_study, Icons.Filled.Book),
        Pair(R.string.tab_videos, Icons.Filled.PlayCircle),
        Pair(R.string.tab_progress, Icons.Filled.TrendingUp),
        Pair(R.string.tab_resources, Icons.Filled.Info)
    )

    if (showProfileScreen) {
        com.example.expertclasses.ui.profile.ProfileScreen(
            onBack = { showProfileScreen = false },
            onLogout = onLogout
        )
    } else if (showChatScreen) {
        ChatScreen(onBack = { showChatScreen = false })
    } else if (showPracticeGenerator) {
        PracticeGeneratorScreen(onBack = { showPracticeGenerator = false })
    } else {
        Scaffold(
            topBar = {
                TopAppBar(
                    title = { 
                        Text(
                            stringResource(R.string.app_name),
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onPrimary
                        ) 
                    },
                    actions = {
                        val chatViewModel: ChatViewModel = viewModel()
                        val chatState by chatViewModel.state.collectAsState()
                        
                        Box(modifier = Modifier.padding(end = 4.dp)) {
                            IconButton(onClick = { showChatScreen = true }) {
                                Icon(Icons.Filled.Chat, contentDescription = "Chat", tint = MaterialTheme.colorScheme.onPrimary)
                            }
                            if (chatState.unreadByStudent) {
                                Box(
                                    modifier = Modifier
                                        .size(10.dp)
                                        .clip(CircleShape)
                                        .background(VibrantOrange)
                                        .align(Alignment.TopEnd)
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
                        onStartTest = onStartTest,
                        onOpenPracticeGenerator = { showPracticeGenerator = true }
                    )
                    1 -> StudyScreen(studyMaterials)
                    2 -> VideosScreen(videos)
                    3 -> ProgressScreen(testResults)
                    4 -> ResourcesScreen(resources)
                }
            }
        }
    }
}
