package `in`.silentkey.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable

private val SilentKeyDarkColorScheme = darkColorScheme(
    primary = SilentKeyPrimary,
    secondary = SilentKeyAccent,
    tertiary = Pink80,
    background = SilentKeyBg,
    surface = SilentKeySurface,
    onPrimary = SilentKeyBg,
    onBackground = SilentKeyText,
    onSurface = SilentKeyText
)

@Composable
fun SilentKeyTheme(
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = SilentKeyDarkColorScheme,
        typography = Typography,
        content = content
    )
}
