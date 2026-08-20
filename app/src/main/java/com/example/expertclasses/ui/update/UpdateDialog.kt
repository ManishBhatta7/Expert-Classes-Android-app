package com.example.expertclasses.ui.update

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.scaleIn
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.expertclasses.data.model.AppVersion
import com.example.expertclasses.theme.DeepBlue
import com.example.expertclasses.theme.VibrantOrange

@Composable
fun UpdateDialog(
    appVersion: AppVersion,
    isDownloading: Boolean,
    downloadProgress: Float,         // 0f–1f; -1f means indeterminate
    onUpdateClick: () -> Unit,
    onDismiss: () -> Unit,
) {
    Dialog(
        onDismissRequest = { if (!appVersion.forceUpdate) onDismiss() },
        properties = DialogProperties(
            dismissOnBackPress = !appVersion.forceUpdate,
            dismissOnClickOutside = !appVersion.forceUpdate,
        ),
    ) {
        AnimatedVisibility(
            visible = true,
            enter = fadeIn() + scaleIn(initialScale = 0.9f),
        ) {
            Surface(
                shape = RoundedCornerShape(24.dp),
                color = Color.White,
                tonalElevation = 8.dp,
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(28.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    // Icon
                    Box(
                        modifier = Modifier
                            .size(64.dp)
                            .background(
                                color = VibrantOrange.copy(alpha = 0.12f),
                                shape = RoundedCornerShape(16.dp),
                            ),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = Icons.Filled.SystemUpdate,
                            contentDescription = null,
                            tint = VibrantOrange,
                            modifier = Modifier.size(36.dp),
                        )
                    }

                    Spacer(modifier = Modifier.height(16.dp))

                    Text(
                        text = "Update Available",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = DeepBlue,
                    )

                    Text(
                        text = "v${appVersion.versionName}",
                        style = MaterialTheme.typography.labelMedium,
                        color = VibrantOrange,
                        modifier = Modifier.padding(top = 2.dp),
                    )

                    if (appVersion.releaseNotes.isNotBlank()) {
                        Spacer(modifier = Modifier.height(12.dp))
                        Text(
                            text = appVersion.releaseNotes,
                            style = MaterialTheme.typography.bodyMedium,
                            color = Color.DarkGray,
                            textAlign = TextAlign.Center,
                        )
                    }

                    Spacer(modifier = Modifier.height(24.dp))

                    // Download progress
                    if (isDownloading) {
                        if (downloadProgress >= 0f) {
                            LinearProgressIndicator(
                                progress = { downloadProgress },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(6.dp),
                                color = VibrantOrange,
                                trackColor = VibrantOrange.copy(alpha = 0.2f),
                            )
                            Text(
                                text = "Downloading… ${(downloadProgress * 100).toInt()}%",
                                style = MaterialTheme.typography.labelSmall,
                                color = Color.Gray,
                                modifier = Modifier.padding(top = 6.dp),
                            )
                        } else {
                            LinearProgressIndicator(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(6.dp),
                                color = VibrantOrange,
                                trackColor = VibrantOrange.copy(alpha = 0.2f),
                            )
                            Text(
                                text = "Downloading…",
                                style = MaterialTheme.typography.labelSmall,
                                color = Color.Gray,
                                modifier = Modifier.padding(top = 6.dp),
                            )
                        }
                        Spacer(modifier = Modifier.height(16.dp))
                    }

                    // Buttons
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        // "Later" — hidden when force update or downloading
                        if (!appVersion.forceUpdate && !isDownloading) {
                            OutlinedButton(
                                onClick = onDismiss,
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp),
                            ) {
                                Text("Later", color = DeepBlue)
                            }
                        }

                        Button(
                            onClick = onUpdateClick,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = VibrantOrange,
                                contentColor = Color.White,
                            ),
                            enabled = !isDownloading,
                        ) {
                            Text("Update Now", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}
