package com.example.expertclasses.data.reminder

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.example.expertclasses.MainActivity
import com.example.expertclasses.R
import com.example.expertclasses.data.local.LocalDatabaseHelper
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

object ReminderManager {

    const val CHANNEL_ID = "revision_daily_reminders"
    private const val PREFS_NAME = "expert_classes_reminders"
    private const val KEY_ENABLED = "reminder_enabled"
    private const val KEY_HOUR = "reminder_hour"
    private const val KEY_MINUTE = "reminder_minute"
    private const val KEY_CACHED_DUE_COUNT = "cached_due_count"
    private const val KEY_CACHED_STREAK_PENDING = "cached_streak_pending"
    private const val KEY_LAST_FIRED_DATE = "last_fired_date"

    private const val REQUEST_CODE_ALARM = 4001
    private const val REQUEST_CODE_NOTIF = 4002
    private const val NOTIFICATION_ID = 5001

    fun createNotificationChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val name = context.getString(R.string.reminder_notif_channel_name)
            val descriptionText = context.getString(R.string.reminder_notif_channel_desc)
            val importance = NotificationManager.IMPORTANCE_HIGH
            val channel = NotificationChannel(CHANNEL_ID, name, importance).apply {
                description = descriptionText
                enableVibration(true)
            }
            val notificationManager: NotificationManager =
                context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            notificationManager.createNotificationChannel(channel)
        }
    }

    fun isReminderEnabled(context: Context): Boolean {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getBoolean(KEY_ENABLED, true)
    }

    fun setReminderEnabled(context: Context, enabled: Boolean) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putBoolean(KEY_ENABLED, enabled).apply()
        if (enabled) {
            scheduleDailyReminder(context)
        } else {
            cancelReminder(context)
        }
    }

    fun getReminderTime(context: Context): Pair<Int, Int> {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val hour = prefs.getInt(KEY_HOUR, 19) // 7:00 PM default
        val minute = prefs.getInt(KEY_MINUTE, 0)
        return Pair(hour, minute)
    }

    fun setReminderTime(context: Context, hour: Int, minute: Int) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit()
            .putInt(KEY_HOUR, hour.coerceIn(0, 23))
            .putInt(KEY_MINUTE, minute.coerceIn(0, 59))
            .apply()

        if (isReminderEnabled(context)) {
            scheduleDailyReminder(context)
        }
    }

    fun updateCachedStats(context: Context, dueCardsCount: Int, streakPending: Boolean) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit()
            .putInt(KEY_CACHED_DUE_COUNT, dueCardsCount.coerceAtLeast(0))
            .putBoolean(KEY_CACHED_STREAK_PENDING, streakPending)
            .apply()
    }

    fun getCachedStats(context: Context): Pair<Int, Boolean> {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val dueCount = prefs.getInt(KEY_CACHED_DUE_COUNT, 0)
        val streakPending = prefs.getBoolean(KEY_CACHED_STREAK_PENDING, true)
        return Pair(dueCount, streakPending)
    }

    fun formatTime(hour: Int, minute: Int): String {
        val cal = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, minute)
        }
        val format = SimpleDateFormat("hh:mm a", Locale.getDefault())
        return format.format(cal.time)
    }

    fun calculateNextTriggerMillis(hour: Int, minute: Int, nowMillis: Long = System.currentTimeMillis()): Long {
        val cal = Calendar.getInstance().apply {
            timeInMillis = nowMillis
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        if (cal.timeInMillis <= nowMillis) {
            cal.add(Calendar.DAY_OF_YEAR, 1)
        }
        return cal.timeInMillis
    }

    fun scheduleDailyReminder(context: Context) {
        if (!isReminderEnabled(context)) return

        val (hour, minute) = getReminderTime(context)
        val triggerAtMillis = calculateNextTriggerMillis(hour, minute)

        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val intent = Intent(context, RevisionReminderReceiver::class.java)
        val pendingIntent = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_ALARM,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent)
            } else {
                alarmManager.setExact(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent)
            }
        } catch (e: SecurityException) {
            // Fallback for devices restricting exact alarms
            alarmManager.set(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent)
        }
    }

    fun cancelReminder(context: Context) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val intent = Intent(context, RevisionReminderReceiver::class.java)
        val pendingIntent = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_ALARM,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        alarmManager.cancel(pendingIntent)
    }

    fun fireDailyReminder(context: Context, isTest: Boolean = false) {
        if (!isTest && !isReminderEnabled(context)) return

        // Permission check for Android 13+
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
            ) {
                return
            }
        }

        val todayDate = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

        // Deduplicate non-test fires on the same day
        if (!isTest) {
            val lastFired = prefs.getString(KEY_LAST_FIRED_DATE, "")
            if (lastFired == todayDate) return
        }

        // Check local database for today's daily streak attempt
        val hasAttemptedDaily = try {
            LocalDatabaseHelper.getInstance(context).hasAttemptedToday(todayDate)
        } catch (e: Exception) {
            false
        }

        val (cachedDueCount, cachedStreakPending) = getCachedStats(context)
        val streakPending = if (hasAttemptedDaily) false else cachedStreakPending
        val dueCardsCount = cachedDueCount

        val targetTab: Int
        val title: String
        val body: String

        when {
            dueCardsCount > 0 && streakPending -> {
                title = context.getString(R.string.reminder_notif_title_streak_and_cards)
                body = context.getString(R.string.reminder_notif_body_streak_and_cards, dueCardsCount)
                targetTab = 1 // Revision tab
            }
            dueCardsCount > 0 && !streakPending -> {
                title = context.getString(R.string.reminder_notif_title_cards_only)
                body = context.getString(R.string.reminder_notif_body_cards_only, dueCardsCount)
                targetTab = 1 // Revision tab
            }
            dueCardsCount == 0 && streakPending -> {
                title = context.getString(R.string.reminder_notif_title_streak_only)
                body = context.getString(R.string.reminder_notif_body_streak_only)
                targetTab = 0 // Homework tab (Daily question)
            }
            else -> {
                title = context.getString(R.string.reminder_notif_title_all_done)
                body = context.getString(R.string.reminder_notif_body_all_done)
                targetTab = 1 // Revision tab
            }
        }

        val launchIntent = Intent(context, MainActivity::class.java).apply {
            putExtra("target_tab", targetTab)
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }

        val pendingIntent = PendingIntent.getActivity(
            context,
            REQUEST_CODE_NOTIF,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        createNotificationChannel(context)

        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setColor(0xFF1A3C6E.toInt()) // Brand DeepBlue
            .setContentIntent(pendingIntent)
            .setAutoCancel(true)

        val notificationManager = NotificationManagerCompat.from(context)
        try {
            notificationManager.notify(NOTIFICATION_ID, builder.build())
            if (!isTest) {
                prefs.edit().putString(KEY_LAST_FIRED_DATE, todayDate).apply()
            }
        } catch (e: SecurityException) {
            // Notifications blocked
        }
    }
}
