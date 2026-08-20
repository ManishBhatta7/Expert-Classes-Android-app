package com.example.expertclasses.ui.tv

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Backspace
import androidx.compose.material.icons.filled.School
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.expertclasses.theme.DeepBlue
import com.example.expertclasses.theme.VibrantOrange

/**
 * TV PIN entry screen — navigable entirely via D-pad / arrow keys.
 *
 * Layout:
 *  - App logo + title at top
 *  - 4 PIN indicator dots
 *  - 3×4 numeric keypad (like an ATM pad)
 *  - Error message (if any)
 *
 * D-pad navigation: arrow keys move focus between numpad buttons.
 * OK / DPAD_CENTER / ENTER on a button triggers its action.
 */
@Composable
fun TvPinScreen(
    state: TvAuthState,
    onDigit: (Int) -> Unit,
    onDelete: () -> Unit,
) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.radialGradient(
                    colors = listOf(Color(0xFF151D2E), Color(0xFF0D0F14)),
                    radius = 1200f,
                )
            ),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(32.dp),
        ) {
            // ─── Logo + title ────────────────────────────────────────────
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Surface(
                    shape = RoundedCornerShape(20.dp),
                    color = DeepBlue,
                    modifier = Modifier.size(80.dp),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = Icons.Filled.School,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(48.dp),
                        )
                    }
                }
                Spacer(modifier = Modifier.height(16.dp))
                Text(
                    text = "Expert Classes Rourkela",
                    style = MaterialTheme.typography.headlineMedium,
                    fontWeight = FontWeight.Bold,
                    color = Color.White,
                    textAlign = TextAlign.Center,
                )
                Text(
                    text = "Enter classroom PIN to continue",
                    style = MaterialTheme.typography.bodyLarge,
                    color = Color(0xFF8899BB),
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(top = 8.dp),
                )
            }

            // ─── PIN dot indicators ──────────────────────────────────────
            Row(
                horizontalArrangement = Arrangement.spacedBy(20.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                repeat(4) { index ->
                    val filled = index < state.enteredPin.length
                    Box(
                        modifier = Modifier
                            .size(20.dp)
                            .clip(CircleShape)
                            .background(
                                if (filled) VibrantOrange
                                else Color(0xFF2E3A50)
                            )
                            .border(
                                width = 2.dp,
                                color = if (filled) VibrantOrange else Color(0xFF4A5568),
                                shape = CircleShape,
                            ),
                    )
                }
            }

            // ─── Error message ───────────────────────────────────────────
            AnimatedVisibility(
                visible = state.error != null,
                enter = fadeIn(),
                exit = fadeOut(),
            ) {
                Text(
                    text = state.error ?: "",
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodyMedium,
                    textAlign = TextAlign.Center,
                )
            }

            // ─── Loading indicator ───────────────────────────────────────
            if (state.isLoading) {
                CircularProgressIndicator(color = VibrantOrange, modifier = Modifier.size(36.dp))
            }

            // ─── Numeric keypad ──────────────────────────────────────────
            // Rows: [1 2 3] [4 5 6] [7 8 9] [⌫ 0 OK]
            val rows = listOf(
                listOf(1, 2, 3),
                listOf(4, 5, 6),
                listOf(7, 8, 9),
            )
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                rows.forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        row.forEach { digit ->
                            PinKeyButton(label = digit.toString()) { onDigit(digit) }
                        }
                    }
                }
                // Bottom row: delete, 0, (nothing)
                Row(
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.align(Alignment.CenterHorizontally),
                ) {
                    PinKeyButton(icon = true, label = "⌫") { onDelete() }
                    PinKeyButton(label = "0") { onDigit(0) }
                }
            }
        }
    }
}

@Composable
private fun PinKeyButton(
    label: String,
    icon: Boolean = false,
    onClick: () -> Unit,
) {
    var isFocused by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(
        targetValue = if (isFocused) 1.12f else 1f,
        animationSpec = spring(),
        label = "scale",
    )

    Surface(
        onClick = onClick,
        modifier = Modifier
            .size(88.dp)
            .scale(scale)
            .onFocusChanged { isFocused = it.isFocused }
            .border(
                width = if (isFocused) 3.dp else 1.dp,
                color = if (isFocused) VibrantOrange else Color(0xFF2E3A50),
                shape = RoundedCornerShape(16.dp),
            ),
        shape = RoundedCornerShape(16.dp),
        color = if (isFocused) Color(0xFF1A2B45) else Color(0xFF161B26),
        tonalElevation = if (isFocused) 8.dp else 2.dp,
    ) {
        Box(contentAlignment = Alignment.Center) {
            if (icon) {
                Icon(
                    imageVector = Icons.Filled.Backspace,
                    contentDescription = "Delete",
                    tint = if (isFocused) VibrantOrange else Color(0xFF8899BB),
                    modifier = Modifier.size(30.dp),
                )
            } else {
                Text(
                    text = label,
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                    color = if (isFocused) Color.White else Color(0xFFCDD5E0),
                    textAlign = TextAlign.Center,
                )
            }
        }
    }
}
