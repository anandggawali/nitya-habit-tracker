package app.nitya.habittracker;

import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;

import org.json.JSONObject;

public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        AlarmScheduler.ensureChannels(ctx);

        // Briefly hold a wake lock so the notification posts reliably when screen is off
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wl = null;
        if (pm != null) {
            wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "NityaM:AlarmWake");
            wl.acquire(10_000L);
        }

        try {
            String raw = intent.getStringExtra("alarm_json");
            int reqCode = intent.getIntExtra("req_code", (int) (System.currentTimeMillis() % 100000));
            if (raw == null || raw.isEmpty()) return;

            JSONObject item = new JSONObject(raw);
            String habitId = item.optString("habitId", "");
            String title = item.optString("title", "NityaM Reminder");
            String body = item.optString("body", "Time for your scheduled habit!");
            String stage = item.optString("stage", "pre");
            String schedTime = item.optString("scheduledTime", "08:00");
            boolean isCritical = item.optBoolean("isCritical", false);
            boolean isOneShot = item.optBoolean("oneShot", false);

            String channelId = isCritical ? AlarmScheduler.CHANNEL_CRITICAL : AlarmScheduler.CHANNEL_STANDARD;
            int notifId = Math.abs((habitId + stage + schedTime).hashCode() % 100_000) + 10;

            Intent openIntent = new Intent(ctx, MainActivity.class);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent contentPi = PendingIntent.getActivity(
                    ctx, notifId, openIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, channelId)
                    .setSmallIcon(R.drawable.ic_launcher)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setCategory(isCritical ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_REMINDER)
                    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                    .setAutoCancel(true)
                    .setContentIntent(contentPi);

            if (!habitId.isEmpty()) {
                b.addAction(0, "✓ Done", makeActionPi(ctx, notifId * 10 + 1, notifId, habitId, schedTime, title, body, "done", isCritical));
                b.addAction(0, "✕ Not Done", makeActionPi(ctx, notifId * 10 + 2, notifId, habitId, schedTime, title, body, "not_done", isCritical));
                b.addAction(0, "⏱ Snooze 10m", makeActionPi(ctx, notifId * 10 + 3, notifId, habitId, schedTime, title, body, "snooze", isCritical));
            }

            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(notifId, b.build());

            // Schedule the next recurring occurrence automatically!
            if (!isOneShot) {
                long nextMs = AlarmScheduler.computeNextTriggerMs(item);
                if (nextMs > 0) {
                    AlarmScheduler.scheduleOne(ctx, reqCode, nextMs, item);
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (wl != null && wl.isHeld()) wl.release();
        }
    }

    private PendingIntent makeActionPi(
            Context ctx, int piCode, int notifId, String habitId, String schedTime,
            String title, String body, String action, boolean isCritical
    ) {
        Intent i = new Intent(ctx, NotificationActionReceiver.class);
        i.putExtra("notif_id", notifId);
        i.putExtra("habit_id", habitId);
        i.putExtra("scheduled_time", schedTime);
        i.putExtra("title", title);
        i.putExtra("body", body);
        i.putExtra("action", action);
        i.putExtra("is_critical", isCritical);
        return PendingIntent.getBroadcast(
                ctx, piCode, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }
}
