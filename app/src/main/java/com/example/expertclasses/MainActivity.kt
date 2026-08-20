package com.example.expertclasses

import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.lifecycleScope
import androidx.activity.result.contract.ActivityResultContracts
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.expertclasses.data.model.AppVersion
import com.example.expertclasses.data.model.Test
import com.example.expertclasses.data.repository.UpdateRepository
import com.example.expertclasses.theme.ExpertClassesTheme
import com.example.expertclasses.ui.auth.AuthViewModel
import com.example.expertclasses.ui.auth.LoginScreen
import com.example.expertclasses.ui.home.HomeScreen
import com.example.expertclasses.ui.quiz.QuizScreen
import com.example.expertclasses.ui.quiz.QuizViewModel
import com.example.expertclasses.ui.update.UpdateDialog
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.firestore
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.io.File

class MainActivity : ComponentActivity() {

    private val authViewModel: AuthViewModel by viewModels()
    private var keepSplash = true
    private val updateRepository = UpdateRepository()

    // Compose state for the update dialog
    private var pendingUpdate = mutableStateOf<AppVersion?>(null)
    private var isDownloading = mutableStateOf(false)
    private var downloadProgress = mutableStateOf(-1f)

    private var downloadId: Long = -1L
    private var downloadedApkFile: File? = null

    private val requestPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { _ -> }

    private fun askNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
                PackageManager.PERMISSION_GRANTED
            ) {
                requestPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        val splashScreen = installSplashScreen()
        super.onCreate(savedInstanceState)

        // Firestore offline persistence
        try {
            val db = Firebase.firestore
            val settings = com.google.firebase.firestore.firestoreSettings {
                setLocalCacheSettings(com.google.firebase.firestore.persistentCacheSettings {})
            }
            db.firestoreSettings = settings
        } catch (e: Exception) {
            android.util.Log.e("MainActivity", "Error setting Firestore settings", e)
        }

        askNotificationPermission()

        splashScreen.setKeepOnScreenCondition { keepSplash }
        lifecycleScope.launch {
            delay(1500)
            keepSplash = false
        }

        // Check for app updates in the background
        checkForUpdate()

        setContent {
            ExpertClassesTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background,
                ) {
                    val authState by authViewModel.state.collectAsState()
                    var activeTest by remember { mutableStateOf<Test?>(null) }
                    val update by pendingUpdate
                    val downloading by isDownloading
                    val progress by downloadProgress

                    if (activeTest != null) {
                        val quizViewModel: QuizViewModel = viewModel()
                        QuizScreen(
                            test = activeTest!!,
                            viewModel = quizViewModel,
                            onBack = { activeTest = null },
                        )
                    } else if (authState.isAuthenticated) {
                        LaunchedEffect(Unit) {
                            FirebaseMessaging.getInstance().subscribeToTopic("all")
                        }
                        var initialTab by remember { mutableStateOf(0) }
                        LaunchedEffect(intent) {
                            val target = intent.getStringExtra("target_tab")
                            if (target == "notice") initialTab = 4
                        }
                        HomeScreen(
                            onLogout = { authViewModel.onLogout() },
                            onStartTest = { test -> activeTest = test },
                            initialTab = initialTab,
                        )
                    } else {
                        LoginScreen(
                            state = authState,
                            onEmailChange = authViewModel::onEmailChange,
                            onPasswordChange = authViewModel::onPasswordChange,
                            onNameChange = authViewModel::onNameChange,
                            onPhoneChange = authViewModel::onPhoneChange,
                            onOtpCodeChange = authViewModel::onOtpCodeChange,
                            onLoginModeChange = authViewModel::onLoginModeChange,
                            onLoginClick = authViewModel::onLoginClick,
                            onSendOtpClick = authViewModel::sendOtp,
                            onVerifyOtpClick = authViewModel::verifyOtp,
                            onForgotPasswordClick = authViewModel::onForgotPasswordClick,
                        )
                    }

                    // Update dialog overlaid on top of everything
                    if (update != null) {
                        UpdateDialog(
                            appVersion = update!!,
                            isDownloading = downloading,
                            downloadProgress = progress,
                            onUpdateClick = { startApkDownload(update!!) },
                            onDismiss = { pendingUpdate.value = null },
                        )
                    }
                }
            }
        }
    }

    // ─── Update Logic ────────────────────────────────────────────────────────

    private fun checkForUpdate() {
        lifecycleScope.launch {
            try {
                val latest = updateRepository.getLatestVersion() ?: return@launch
                val currentCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    packageManager.getPackageInfo(packageName, 0).longVersionCode.toInt()
                } else {
                    @Suppress("DEPRECATION")
                    packageManager.getPackageInfo(packageName, 0).versionCode
                }
                if (latest.versionCode > currentCode) {
                    pendingUpdate.value = latest
                }
            } catch (e: Exception) {
                android.util.Log.e("OTA", "Update check failed", e)
            }
        }
    }

    private fun startApkDownload(version: AppVersion) {
        isDownloading.value = true
        downloadProgress.value = -1f // indeterminate to start

        // Clean up any previous download file
        downloadedApkFile?.delete()

        val apkFile = File(externalCacheDir, "update-${version.versionName}.apk")
        downloadedApkFile = apkFile
        apkFile.delete() // remove stale file

        val request = DownloadManager.Request(Uri.parse(version.apkUrl))
            .setTitle("Expert Classes Update v${version.versionName}")
            .setDescription("Downloading update…")
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
            .setDestinationUri(Uri.fromFile(apkFile))
            .setAllowedOverMetered(true)
            .setAllowedOverRoaming(true)

        val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        downloadId = dm.enqueue(request)

        // Poll progress
        lifecycleScope.launch {
            while (isDownloading.value) {
                val query = DownloadManager.Query().setFilterById(downloadId)
                val cursor = dm.query(query)
                if (cursor != null && cursor.moveToFirst()) {
                    val bytesDownloaded = cursor.getLong(
                        cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)
                    )
                    val bytesTotal = cursor.getLong(
                        cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)
                    )
                    if (bytesTotal > 0) {
                        downloadProgress.value = bytesDownloaded.toFloat() / bytesTotal.toFloat()
                    }
                    cursor.close()
                }
                delay(500)
            }
        }

        // Listen for completion
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(ctx: Context?, intent: Intent?) {
                val id = intent?.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1)
                if (id == downloadId) {
                    unregisterReceiver(this)
                    isDownloading.value = false
                    downloadProgress.value = 1f
                    installApk(apkFile)
                }
            }
        }
        registerReceiver(
            receiver,
            IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
            RECEIVER_NOT_EXPORTED,
        )
    }

    private fun installApk(apkFile: File) {
        val apkUri = FileProvider.getUriForFile(
            this,
            "${packageName}.fileprovider",
            apkFile,
        )
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(apkUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startActivity(installIntent)
    }
}
