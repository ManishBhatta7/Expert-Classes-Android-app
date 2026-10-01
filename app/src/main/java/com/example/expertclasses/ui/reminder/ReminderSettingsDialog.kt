package com.example.expertclasses.ui.reminder

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.example.expertclasses.R
import com.example.expertclasses.data.reminder.ReminderManager
import com.example.expertclasses.theme.DeepBlue
import com.example.expertclasses.theme.VibrantOrange

@Composable
fun ReminderSettingsDialog(
    onDismiss: () -> Unit,
    dueCardsCount: Int = 0,
    isStreakPending: Boolean = true
) {
    val context = LocalContext.current
    var isEnabled by remember { mutableStateOf(ReminderManager.isReminderEnabled(context)) }
    val initialTime = remember { ReminderManager.getReminderTime(context) }
    var selectedHour by remember { mutableIntStateOf(initialTime.first) }
    var selectedMinute by remember { mutableIntStateOf(initialTime.second) }

    // Launcher for Android 13+ POST_NOTIFICATIONS permission
    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { isGranted ->
        if (isGranted) {
            ReminderManager.fireDailyReminder(context, isTest = true)
            Toast.makeText(context, context.getString(R.string.reminder_test_sent_toast), Toast.LENGTH_SHORT).show()
        } else {
            Toast.makeText(context, context.getString(R.string.reminder_permission_rationale), Toast.LENGTH_LONG).show()
        }
    }

    val requestTestNotification = {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val permissionStatus = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            )
            if (permissionStatus == PackageManager.PERMISSION_GRANTED) {
                ReminderManager.fireDailyReminder(context, isTest = true)
                Toast.makeText(context, context.getString(R.string.reminder_test_sent_toast), Toast.LENGTH_SHORT).show()
            } else {
                permissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        } else {
            ReminderManager.fireDailyReminder(context, isTest = true)
            Toast.makeText(context, context.getString(R.string.reminder_test_sent_toast), Toast.LENGTH_SHORT).show()
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(36.dp)
                        .clip(CircleShape)
                        .background(VibrantOrange.copy(alpha = 0.15f)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Filled.NotificationsActive,
                        contentDescription = null,
                        tint = VibrantOrange,
                        modifier = Modifier.size(20.dp)
                    )
                }
                Text(
                    text = stringResource(R.string.reminder_dialog_title),
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                // Enable / Disable Switch Row
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
                    modifier = Modifier.fillMaxWidth()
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
                                text = stringResource(R.string.reminder_enable_label),
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = if (isEnabled) {
                                    stringResource(R.string.reminder_status_summary, ReminderManager.formatTime(selectedHour, selectedMinute))
                                } else {
                                    stringResource(R.string.reminder_status_disabled)
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Switch(
                            checked = isEnabled,
                            onCheckedChange = { isEnabled = it },
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = Color.White,
                                checkedTrackColor = VibrantOrange
                            )
                        )
                    }
                }

                if (isEnabled) {
                    // Time Selector Container
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Text(
                                text = stringResource(R.string.reminder_time_label),
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )

                            Spacer(modifier = Modifier.height(8.dp))

                            // Large Time Display & Stepper
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.Center,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                FilledTonalIconButton(
                                    onClick = {
                                        if (selectedHour == 0) selectedHour = 23 else selectedHour--
                                    },
                                    modifier = Modifier.size(40.dp)
                                ) {
                                    Icon(Icons.Filled.Remove, contentDescription = "Decrease Hour")
                                }

                                Text(
                                    text = ReminderManager.formatTime(selectedHour, selectedMinute),
                                    fontSize = 24.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = DeepBlue,
                                    modifier = Modifier.padding(horizontal = 16.dp)
                                )

                                FilledTonalIconButton(
                                    onClick = {
                                        if (selectedHour == 23) selectedHour = 0 else selectedHour++
                                    },
                                    modifier = Modifier.size(40.dp)
                                ) {
                                    Icon(Icons.Filled.Add, contentDescription = "Increase Hour")
                                }
                            }

                            Spacer(modifier = Modifier.height(14.dp))

                            // Preset Chips Grid
                            Text(
                                text = "Quick Presets:",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.align(Alignment.Start)
                            )
                            Spacer(modifier = Modifier.height(6.dp))

                            val presets = listOf(
                                Pair(stringResource(R.string.reminder_preset_morning), Pair(7, 0)),
                                Pair(stringResource(R.string.reminder_preset_afternoon), Pair(14, 0)),
                                Pair(stringResource(R.string.reminder_preset_evening), Pair(19, 0)),
                                Pair(stringResource(R.string.reminder_preset_night), Pair(21, 0))
                            )

                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                presets.chunked(2).forEach { rowPresets ->
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        rowPresets.forEach { (label, time) ->
                                            val isSelected = selectedHour == time.first && selectedMinute == time.second
                                            FilterChip(
                                                selected = isSelected,
                                                onClick = {
                                                    selectedHour = time.first
                                                    selectedMinute = time.second
                                                },
                                                label = {
                                                    Text(
                                                        text = label,
                                                        fontSize = 11.sp,
                                                        maxLines = 1,
                                                        textAlign = TextAlign.Center
                                                    )
                                                },
                                                modifier = Modifier.weight(1f),
                                                colors = FilterChipDefaults.filterChipColors(
                                                    selectedContainerColor = VibrantOrange.copy(alpha = 0.2f),
                                                    selectedLabelColor = VibrantOrange
                                                )
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Live Status Cards
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        // Due cards status
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.35f),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.School,
                                    contentDescription = null,
                                    tint = if (dueCardsCount > 0) VibrantOrange else MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = stringResource(R.string.reminder_due_cards_notice, dueCardsCount),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                        }

                        // Daily Streak status
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = if (isStreakPending) {
                                VibrantOrange.copy(alpha = 0.1f)
                            } else {
                                Color(0xFF2E7D32).copy(alpha = 0.1f)
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = if (isStreakPending) Icons.Filled.HourglassTop else Icons.Filled.CheckCircle,
                                    contentDescription = null,
                                    tint = if (isStreakPending) VibrantOrange else Color(0xFF2E7D32),
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = if (isStreakPending) {
                                        stringResource(R.string.reminder_streak_pending)
                                    } else {
                                        stringResource(R.string.reminder_streak_safe)
                                    },
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                        }
                    }

                    // Test Reminder Button
                    OutlinedButton(
                        onClick = requestTestNotification,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Notifications,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = stringResource(R.string.reminder_test_button),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium
                        )
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    ReminderManager.setReminderTime(context, selectedHour, selectedMinute)
                    ReminderManager.setReminderEnabled(context, isEnabled)
                    onDismiss()
                },
                colors = ButtonDefaults.buttonColors(containerColor = VibrantOrange),
                shape = RoundedCornerShape(8.dp)
            ) {
                Text(
                    text = stringResource(R.string.reminder_save_button),
                    color = Color.White,
                    fontWeight = FontWeight.Bold
                )
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(
                    text = stringResource(R.string.reminder_cancel_button),
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    )
}
