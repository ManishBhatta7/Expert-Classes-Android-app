package com.example.expertclasses

import android.app.Application

class ExpertClassesApp : Application() {

    companion object {
        lateinit var instance: ExpertClassesApp
            private set
    }

    override fun onCreate() {
        super.onCreate()
        instance = this

        // Initialize Revision & Daily Study Reminder Notification Channel & Schedule
        com.example.expertclasses.data.reminder.ReminderManager.createNotificationChannel(this)
        if (com.example.expertclasses.data.reminder.ReminderManager.isReminderEnabled(this)) {
            com.example.expertclasses.data.reminder.ReminderManager.scheduleDailyReminder(this)
        }
    }
}
