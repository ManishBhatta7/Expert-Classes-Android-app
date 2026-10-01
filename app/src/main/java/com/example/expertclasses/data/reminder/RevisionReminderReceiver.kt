package com.example.expertclasses.data.reminder

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class RevisionReminderReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action
        if (action == Intent.ACTION_BOOT_COMPLETED || action == Intent.ACTION_MY_PACKAGE_REPLACED) {
            // Restore alarm schedule after system restart or app update
            if (ReminderManager.isReminderEnabled(context)) {
                ReminderManager.scheduleDailyReminder(context)
            }
        } else {
            // Alarm trigger event
            if (ReminderManager.isReminderEnabled(context)) {
                ReminderManager.fireDailyReminder(context)
                // Schedule the next day's alarm
                ReminderManager.scheduleDailyReminder(context)
            }
        }
    }
}
