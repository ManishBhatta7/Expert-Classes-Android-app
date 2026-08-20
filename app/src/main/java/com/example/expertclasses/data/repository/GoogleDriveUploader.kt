package com.example.expertclasses.data.repository

import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

object GoogleDriveUploader {
    // Default URL to be replaced by the user after deployment
    var UPLOAD_URL = "https://script.google.com/macros/s/AKfycbzKkRrIdQNwvMhFXU7IzXsWxkji3_D6ceqhuqvOluPi9dzNB1aWY6xouWW1a-SbkSWXMQ/exec"

    suspend fun uploadBytes(
        bytes: ByteArray,
        fileName: String,
        mimeType: String,
        studentName: String,
        subject: String
    ): String = withContext(Dispatchers.IO) {
        val base64Data = Base64.encodeToString(bytes, Base64.NO_WRAP)

        val jsonObject = JSONObject().apply {
            put("fileBase64", base64Data)
            put("fileName", fileName)
            put("mimeType", mimeType)
            put("studentName", studentName)
            put("subject", subject)
        }

        var connection = URL(UPLOAD_URL).openConnection() as HttpURLConnection
        connection.requestMethod = "POST"
        connection.doOutput = true
        connection.doInput = true
        connection.instanceFollowRedirects = false // Follow redirect manually for Apps Script
        connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")

        connection.outputStream.use { os ->
            os.write(jsonObject.toString().toByteArray(Charsets.UTF_8))
        }

        var responseCode = connection.responseCode
        
        // Google Apps Script redirects (302) the POST output to a temporary URL which must be requested with GET
        if (responseCode == HttpURLConnection.HTTP_MOVED_TEMP || responseCode == HttpURLConnection.HTTP_MOVED_PERM || responseCode == 307) {
            val redirectUrl = connection.getHeaderField("Location")
            connection.disconnect()

            val redirectConn = URL(redirectUrl).openConnection() as HttpURLConnection
            redirectConn.requestMethod = "GET"
            responseCode = redirectConn.responseCode
            
            if (responseCode == HttpURLConnection.HTTP_OK) {
                val responseText = redirectConn.inputStream.bufferedReader().use { it.readText() }
                val responseJson = JSONObject(responseText)
                if (responseJson.optBoolean("success", false)) {
                    return@withContext responseJson.getString("url")
                } else {
                    throw Exception(responseJson.optString("error", "Unknown error from Apps Script"))
                }
            } else {
                throw Exception("HTTP redirect failed with code: $responseCode")
            }
        } else if (responseCode == HttpURLConnection.HTTP_OK) {
            val responseText = connection.inputStream.bufferedReader().use { it.readText() }
            val responseJson = JSONObject(responseText)
            if (responseJson.optBoolean("success", false)) {
                return@withContext responseJson.getString("url")
            } else {
                throw Exception(responseJson.optString("error", "Unknown error from Apps Script"))
            }
        } else {
            throw Exception("HTTP upload failed with code: $responseCode")
        }
    }
}
