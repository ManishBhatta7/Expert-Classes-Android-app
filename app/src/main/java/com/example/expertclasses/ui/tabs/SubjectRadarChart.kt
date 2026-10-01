package com.example.expertclasses.ui.tabs

import android.graphics.Paint
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.expertclasses.theme.*
import kotlin.math.cos
import kotlin.math.sin

@Composable
fun SubjectRadarChart(
    axes: List<RadarAxis>,
    modifier: Modifier = Modifier
) {
    if (axes.isEmpty()) return

    Card(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "🎯 Subject Balance Radar",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = "Goal: 75%+",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.SemiBold
                )
            }

            Spacer(modifier = Modifier.height(10.dp))

            val primaryColor = MaterialTheme.colorScheme.primary
            val gridColor = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.45f)
            val textColor = MaterialTheme.colorScheme.onSurface.toArgb()
            val accentColor = VibrantOrange.toArgb()

            Canvas(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(230.dp)
            ) {
                val center = Offset(size.width / 2f, size.height / 2f)
                val maxRadius = (minOf(size.width, size.height) / 2f) - 34.dp.toPx()
                val n = axes.size

                // 1. Draw Concentric Polygon Rings (25%, 50%, 75%, 100%)
                val ringFractions = listOf(0.25f, 0.5f, 0.75f, 1.0f)
                for (fraction in ringFractions) {
                    val ringRadius = maxRadius * fraction
                    val ringPath = Path()
                    for (i in 0 until n) {
                        val angle = -Math.PI / 2.0 + (2.0 * Math.PI * i / n)
                        val x = center.x + (ringRadius * cos(angle)).toFloat()
                        val y = center.y + (ringRadius * sin(angle)).toFloat()
                        if (i == 0) ringPath.moveTo(x, y) else ringPath.lineTo(x, y)
                    }
                    ringPath.close()

                    drawPath(
                        path = ringPath,
                        color = if (fraction == 0.75f) primaryColor.copy(alpha = 0.35f) else gridColor,
                        style = Stroke(width = if (fraction == 0.75f) 1.5f else 1.0f)
                    )
                }

                // 2. Draw Spoke Lines radiating from center
                for (i in 0 until n) {
                    val angle = -Math.PI / 2.0 + (2.0 * Math.PI * i / n)
                    val spokeEnd = Offset(
                        (center.x + (maxRadius * cos(angle)).toFloat()),
                        (center.y + (maxRadius * sin(angle)).toFloat())
                    )
                    drawLine(
                        color = gridColor,
                        start = center,
                        end = spokeEnd,
                        strokeWidth = 1f
                    )
                }

                // 3. Draw Data Polygon
                val dataPath = Path()
                val points = mutableListOf<Offset>()

                for (i in 0 until n) {
                    val ratio = (axes[i].valuePercent / 100f).coerceIn(0.08f, 1.0f)
                    val r = maxRadius * ratio
                    val angle = -Math.PI / 2.0 + (2.0 * Math.PI * i / n)
                    val pt = Offset(
                        (center.x + (r * cos(angle)).toFloat()),
                        (center.y + (r * sin(angle)).toFloat())
                    )
                    points.add(pt)
                    if (i == 0) dataPath.moveTo(pt.x, pt.y) else dataPath.lineTo(pt.x, pt.y)
                }
                dataPath.close()

                // Filled semi-transparent polygon
                drawPath(
                    path = dataPath,
                    color = primaryColor.copy(alpha = 0.32f)
                )
                // Border line
                drawPath(
                    path = dataPath,
                    color = primaryColor,
                    style = Stroke(width = 3.dp.toPx())
                )

                // 4. Draw Vertex Dots
                for (pt in points) {
                    drawCircle(
                        color = Color.White,
                        radius = 4.5.dp.toPx(),
                        center = pt
                    )
                    drawCircle(
                        color = primaryColor,
                        radius = 3.dp.toPx(),
                        center = pt
                    )
                }

                // 5. Native Text Labels on Spoke Ends
                val textPaint = Paint().apply {
                    color = textColor
                    textSize = 12.dp.toPx()
                    isFakeBoldText = true
                    textAlign = Paint.Align.CENTER
                    isAntiAlias = true
                }
                val subTextPaint = Paint().apply {
                    color = accentColor
                    textSize = 10.dp.toPx()
                    isFakeBoldText = true
                    textAlign = Paint.Align.CENTER
                    isAntiAlias = true
                }

                for (i in 0 until n) {
                    val angle = -Math.PI / 2.0 + (2.0 * Math.PI * i / n)
                    val labelRadius = maxRadius + 18.dp.toPx()
                    val lx = center.x + (labelRadius * cos(angle)).toFloat()
                    val ly = center.y + (labelRadius * sin(angle)).toFloat()

                    drawContext.canvas.nativeCanvas.drawText(
                        axes[i].subject,
                        lx,
                        ly - 2.dp.toPx(),
                        textPaint
                    )
                    drawContext.canvas.nativeCanvas.drawText(
                        "${axes[i].valuePercent.toInt()}%",
                        lx,
                        ly + 11.dp.toPx(),
                        subTextPaint
                    )
                }
            }
        }
    }
}
