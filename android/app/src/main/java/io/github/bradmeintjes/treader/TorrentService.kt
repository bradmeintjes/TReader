package io.github.bradmeintjes.treader

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.IBinder
import androidx.core.app.NotificationCompat

/** Keeps torrent downloads alive in the background, with a progress notification. */
class TorrentService : Service() {
    companion object {
        const val CHANNEL = "downloads"
        const val NOTIFICATION_ID = 7

        fun ensureRunning(context: Context) {
            context.startForegroundService(Intent(context, TorrentService::class.java))
        }

        fun update(context: Context) {
            val manager = context.getSystemService(NotificationManager::class.java)
            manager.notify(NOTIFICATION_ID, build(context))
        }

        fun build(context: Context): Notification {
            val (title, pct) = TorrentEngine.progressSummary() ?: ("Downloading" to 0)
            val open = PendingIntent.getActivity(
                context, 0,
                Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE,
            )
            val more = TorrentEngine.activeCount - 1
            return NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_download)
                .setContentTitle(title)
                .setContentText(if (more > 0) "$pct% · $more more" else "$pct%")
                .setProgress(100, pct, pct == 0)
                .setOnlyAlertOnce(true)
                .setOngoing(true)
                .setContentIntent(open)
                .build()
        }
    }

    override fun onCreate() {
        super.onCreate()
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(CHANNEL, "Downloads", NotificationManager.IMPORTANCE_LOW),
        )
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForeground(NOTIFICATION_ID, build(this), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        if (TorrentEngine.activeCount == 0) stopSelf()
        return START_NOT_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
