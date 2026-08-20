package com.example.expertclasses.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable

private val LightColorScheme = lightColorScheme(
    primary = DeepBlue,
    onPrimary = White,
    primaryContainer = LightBlueSoft,
    onPrimaryContainer = DeepBlueDark,
    secondary = VibrantOrange,
    onSecondary = White,
    secondaryContainer = VibrantOrangeLight,
    onSecondaryContainer = VibrantOrangeDark,
    tertiary = LightBlue,
    onTertiary = White,
    background = OffWhite,
    onBackground = NearBlack,
    surface = White,
    onSurface = NearBlack,
    surfaceVariant = LightGray,
    onSurfaceVariant = DarkGray,
    error = ErrorRed,
    onError = White,
    outline = MediumGray,
)

private val DarkColorScheme = darkColorScheme(
    primary = LightBlueSoft,
    onPrimary = DeepBlueDark,
    primaryContainer = DeepBlue,
    onPrimaryContainer = LightBlueSoft,
    secondary = VibrantOrangeLight,
    onSecondary = DeepBlueDark,
    secondaryContainer = VibrantOrangeDark,
    onSecondaryContainer = VibrantOrangeLight,
    tertiary = LightBlueSoft,
    onTertiary = DeepBlueDark,
    background = DarkBackground,
    onBackground = White,
    surface = DarkSurface,
    onSurface = White,
    surfaceVariant = DarkGray,
    onSurfaceVariant = LightGray,
    error = ErrorRed,
    onError = White,
    outline = MediumGray,
)

@Composable
fun ExpertClassesTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    val colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme
    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography,
        content = content,
    )
}
