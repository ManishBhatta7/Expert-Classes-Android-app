package com.example.expertclasses.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

/**
 * 10-foot UI color scheme optimised for projector display.
 * Higher-contrast dark background, same brand colours (Deep Blue + Orange).
 */
private val TvDarkColorScheme = darkColorScheme(
    primary        = DeepBlue,
    onPrimary      = Color.White,
    primaryContainer = Color(0xFF1E4A8A),
    onPrimaryContainer = Color.White,
    secondary      = VibrantOrange,
    onSecondary    = Color.White,
    background     = Color(0xFF0D0F14),   // Near-black — best for projectors
    onBackground   = Color(0xFFF0F4FF),
    surface        = Color(0xFF161B26),
    onSurface      = Color(0xFFE8EDF8),
    surfaceVariant = Color(0xFF1E2535),
    onSurfaceVariant = Color(0xFFADB8CC),
    outline        = Color(0xFF2E3A50),
    error          = Color(0xFFFF6B6B),
    onError        = Color.White,
)

/**
 * Wraps the TV app's entire Compose tree.
 * Typography is scaled up ~1.2x from the mobile theme for comfortable
 * reading at projector viewing distance (~2–4 metres).
 */
@Composable
fun TvTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = TvDarkColorScheme,
        typography   = TvTypography,
        content      = content,
    )
}
