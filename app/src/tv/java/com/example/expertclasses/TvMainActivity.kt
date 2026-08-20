package com.example.expertclasses

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import com.example.expertclasses.theme.TvTheme
import com.example.expertclasses.ui.home.HomeViewModel
import com.example.expertclasses.ui.tv.TvAuthViewModel
import com.example.expertclasses.ui.tv.TvHomeScreen
import com.example.expertclasses.ui.tv.TvPinScreen
import com.google.firebase.Firebase
import com.google.firebase.firestore.firestore
import com.google.firebase.firestore.firestoreSettings
import com.google.firebase.firestore.persistentCacheSettings

/**
 * Entry point for the Android TV flavor of Expert Classes.
 *
 * On first launch the user sees a 4-digit PIN screen navigable via
 * D-pad. After a valid PIN is entered (matched against Firestore
 * config/tvAccess.pin) the app signs in anonymously and shows the
 * TV home screen.
 */
class TvMainActivity : ComponentActivity() {

    private val authViewModel: TvAuthViewModel by viewModels()
    private val homeViewModel: HomeViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Enable Firestore offline persistence (same as mobile)
        try {
            val db = Firebase.firestore
            db.firestoreSettings = firestoreSettings {
                setLocalCacheSettings(persistentCacheSettings {})
            }
        } catch (_: Exception) {}

        setContent {
            TvTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background,
                ) {
                    val authState by authViewModel.state.collectAsState()

                    if (authState.isAuthenticated) {
                        // Collect live data from the same HomeViewModel used by mobile
                        val videos        by homeViewModel.videos.collectAsState()
                        val studyMaterials by homeViewModel.studyMaterials.collectAsState()
                        val resources     by homeViewModel.resources.collectAsState()
                        val tests         by homeViewModel.tests.collectAsState()

                        TvHomeScreen(
                            videos         = videos,
                            studyMaterials = studyMaterials,
                            resources      = resources,
                            tests          = tests,
                        )
                    } else {
                        TvPinScreen(
                            state    = authState,
                            onDigit  = authViewModel::appendDigit,
                            onDelete = authViewModel::deleteLastDigit,
                        )
                    }
                }
            }
        }
    }
}
