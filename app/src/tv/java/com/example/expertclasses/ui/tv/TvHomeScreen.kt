package com.example.expertclasses.ui.tv

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.expertclasses.data.model.Resource
import com.example.expertclasses.data.model.StudyMaterial
import com.example.expertclasses.data.model.Test
import com.example.expertclasses.data.model.Video
import com.example.expertclasses.theme.DeepBlue
import com.example.expertclasses.theme.VibrantOrange
import java.text.SimpleDateFormat
import java.util.*

private data class TvNavItem(
    val label: String,
    val icon: ImageVector,
)

private val navItems = listOf(
    TvNavItem("Videos",  Icons.Filled.PlayCircle),
    TvNavItem("Study",   Icons.Filled.Book),
    TvNavItem("Notices", Icons.Filled.Info),
    TvNavItem("Tests",   Icons.Filled.Assignment),
)

/**
 * TV Home Screen — two-column layout with a fixed left navigation rail
 * and a content pane on the right.
 *
 *  ┌──────────────────────────────────────────────────────┐
 *  │  🎓 Expert Classes Rourkela         12:45 PM          │
 *  ├──────────┬───────────────────────────────────────────┤
 *  │ ▶ Videos │                                           │
 *  │   Study  │       (selected section content)          │
 *  │  Notices │                                           │
 *  │   Tests  │                                           │
 *  └──────────┴───────────────────────────────────────────┘
 */
@Composable
fun TvHomeScreen(
    videos: List<Video>         = emptyList(),
    studyMaterials: List<StudyMaterial> = emptyList(),
    resources: List<Resource>   = emptyList(),
    tests: List<Test>           = emptyList(),
) {
    var selectedIndex by remember { mutableIntStateOf(0) }

    Column(modifier = Modifier.fillMaxSize()) {
        // ─── Top header bar ──────────────────────────────────────────────
        TvHeader()

        // ─── Body: side rail + content ───────────────────────────────────
        Row(modifier = Modifier.fillMaxSize()) {
            // Left side navigation rail
            TvSideRail(
                items = navItems,
                selectedIndex = selectedIndex,
                onSelect = { selectedIndex = it },
            )

            // Divider
            Box(
                modifier = Modifier
                    .width(1.dp)
                    .fillMaxHeight()
                    .background(MaterialTheme.colorScheme.outline.copy(alpha = 0.15f)),
            )

            // Content pane
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight()
                    .background(MaterialTheme.colorScheme.background),
            ) {
                when (selectedIndex) {
                    0 -> TvVideosScreen(videos)
                    1 -> TvStudyScreen(studyMaterials)
                    2 -> TvResourcesScreen(resources)
                    3 -> TvTestsScreen(tests)
                }
            }
        }
    }
}

@Composable
private fun TvHeader() {
    val now by produceState(initialValue = "") {
        while (true) {
            value = SimpleDateFormat("hh:mm a", Locale.getDefault()).format(Date())
            kotlinx.coroutines.delay(30_000)
        }
    }

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(72.dp)
            .background(
                Brush.horizontalGradient(
                    colors = listOf(DeepBlue, Color(0xFF1E4A8A)),
                )
            )
            .padding(horizontal = 28.dp),
        contentAlignment = Alignment.CenterStart,
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(
                Icons.Filled.School,
                contentDescription = null,
                tint = Color.White,
                modifier = Modifier.size(32.dp),
            )
            Spacer(modifier = Modifier.width(12.dp))
            Text(
                text = "Expert Classes Rourkela",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
                color = Color.White,
            )
            Spacer(modifier = Modifier.weight(1f))
            if (now.isNotEmpty()) {
                Text(
                    text = now,
                    style = MaterialTheme.typography.titleMedium,
                    color = Color.White.copy(alpha = 0.8f),
                )
            }
        }
    }
}

@Composable
private fun TvSideRail(
    items: List<TvNavItem>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
) {
    Column(
        modifier = Modifier
            .width(200.dp)
            .fillMaxHeight()
            .background(MaterialTheme.colorScheme.surface)
            .padding(vertical = 20.dp, horizontal = 12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        items.forEachIndexed { index, item ->
            TvRailItem(
                item = item,
                isSelected = selectedIndex == index,
                onClick = { onSelect(index) },
            )
        }
    }
}

@Composable
private fun TvRailItem(
    item: TvNavItem,
    isSelected: Boolean,
    onClick: () -> Unit,
) {
    var isFocused by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(
        targetValue = if (isFocused || isSelected) 1.05f else 1f,
        animationSpec = spring(),
        label = "railScale",
    )

    Surface(
        onClick = onClick,
        modifier = Modifier
            .fillMaxWidth()
            .scale(scale)
            .onFocusChanged { isFocused = it.isFocused }
            .border(
                width = if (isFocused) 2.dp else 0.dp,
                color = if (isFocused) VibrantOrange else Color.Transparent,
                shape = RoundedCornerShape(12.dp),
            ),
        shape = RoundedCornerShape(12.dp),
        color = when {
            isSelected -> DeepBlue
            isFocused  -> MaterialTheme.colorScheme.surfaceVariant
            else       -> Color.Transparent
        },
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(
                imageVector = item.icon,
                contentDescription = item.label,
                tint = when {
                    isSelected -> Color.White
                    isFocused  -> VibrantOrange
                    else       -> MaterialTheme.colorScheme.onSurfaceVariant
                },
                modifier = Modifier.size(24.dp),
            )
            Spacer(modifier = Modifier.width(10.dp))
            Text(
                text = item.label,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                color = when {
                    isSelected -> Color.White
                    isFocused  -> VibrantOrange
                    else       -> MaterialTheme.colorScheme.onSurfaceVariant
                },
            )
        }
    }
}
