package app.nitya.habittracker;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

public class AlarmScheduler {
    public static final String CHANNEL_STANDARD = "nityam_reminders";
    public static final String CHANNEL_CRITICAL = "nityam_critical_medicines";
    private static final String KEY_COUNT_PREFS = "nityam_req_codes";
    private static final String KEY_LAST_CODES = "codes_json";

    public static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();

        NotificationChannel std = new NotificationChannel(
                CHANNEL_STANDARD,
                "Habit & Routine Reminders",
                NotificationManager.IMPORTANCE_HIGH
        );
        std.setDescription("Exact-time habit and routine reminders with Done/Not Done/Snooze actions");
        std.enableVibration(true);
        std.setVibrationPattern(new long[]{0, 250, 120, 250});
        std.setSound(soundUri, attrs);
        std.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(std);

        Uri alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (alarmUri == null) alarmUri = soundUri;
        AudioAttributes alarmAttrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();

        NotificationChannel crit = new NotificationChannel(
                CHANNEL_CRITICAL,
                "Critical Medicine Alerts",
                NotificationManager.IMPORTANCE_HIGH
        );
        crit.setDescription("High-priority essential medicine reminders");
        crit.enableVibration(true);
        crit.setVibrationPattern(new long[]{0, 400, 150, 400, 150, 400});
        crit.setSound(alarmUri, alarmAttrs);
        crit.setBypassDnd(true);
        crit.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(crit);
    }

    public static void cancelAll(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        String raw = ctx.getSharedPreferences(KEY_COUNT_PREFS, Context.MODE_PRIVATE)
                .getString(KEY_LAST_CODES, "[]");
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                int code = arr.getInt(i);
                Intent intent = new Intent(ctx, AlarmReceiver.class);
                PendingIntent pi = PendingIntent.getBroadcast(
                        ctx, code, intent,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                am.cancel(pi);
            }
        } catch (Exception ignored) {
        }
        ctx.getSharedPreferences(KEY_COUNT_PREFS, Context.MODE_PRIVATE)
                .edit().putString(KEY_LAST_CODES, "[]").apply();
    }

    public static void syncAllAlarms(Context ctx, String alarmsJson) {
        ensureChannels(ctx);
        AlarmStorage.saveAlarms(ctx, alarmsJson);
        cancelAll(ctx);

        JSONArray scheduledCodes = new JSONArray();
        try {
            JSONArray arr = new JSONArray(alarmsJson);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.getJSONObject(i);
                long triggerAt = computeNextTriggerMs(item);
                if (triggerAt <= 0) continue;
                int reqCode = Math.abs(item.optString("id", "a" + i).hashCode() % 1_000_000) + 1000;
                scheduleOne(ctx, reqCode, triggerAt, item);
                scheduledCodes.put(reqCode);
            }
        } catch (Exception ignored) {
        }
        ctx.getSharedPreferences(KEY_COUNT_PREFS, Context.MODE_PRIVATE)
                .edit().putString(KEY_LAST_CODES, scheduledCodes.toString()).apply();
    }

    public static void scheduleOne(Context ctx, int reqCode, long triggerAtMs, JSONObject item) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        Intent intent = new Intent(ctx, AlarmReceiver.class);
        intent.putExtra("alarm_json", item.toString());
        intent.putExtra("req_code", reqCode);

        PendingIntent pi = PendingIntent.getBroadcast(
                ctx, reqCode, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (am.canScheduleExactAlarms()) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            }
        } catch (SecurityException se) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
        }
    }

    public static long computeNextTriggerMs(JSONObject item) {
        int hour = item.optInt("hour", 8);
        int minute = item.optInt("minute", 0);
        int offsetMin = item.optInt("offsetMin", 0);
        String freq = item.optString("frequency", "daily");
        JSONArray daysArr = item.optJSONArray("daysOfWeek");
        int dayOfMonth = item.optInt("dayOfMonth", 1);

        Calendar now = Calendar.getInstance();
        long nowMs = now.getTimeInMillis();

        for (int dayDelta = 0; dayDelta <= 32; dayDelta++) {
            Calendar cand = (Calendar) now.clone();
            cand.add(Calendar.DAY_OF_MONTH, dayDelta);
            cand.set(Calendar.HOUR_OF_DAY, hour);
            cand.set(Calendar.MINUTE, minute);
            cand.set(Calendar.SECOND, 0);
            cand.set(Calendar.MILLISECOND, 0);
            cand.add(Calendar.MINUTE, offsetMin);

            if (cand.getTimeInMillis() <= nowMs + 1500) continue;

            if ("monthly".equals(freq)) {
                int maxDay = cand.getActualMaximum(Calendar.DAY_OF_MONTH);
                if (cand.get(Calendar.DAY_OF_MONTH) != Math.min(dayOfMonth, maxDay)) continue;
            } else if ("weekly".equals(freq) || "custom".equals(freq)) {
                int jsDow = cand.get(Calendar.DAY_OF_WEEK) - 1; // 0=Sun..6=Sat
                boolean ok = daysArr == null || daysArr.length() == 0;
                if (!ok) {
                    for (int k = 0; k < daysArr.length(); k++) {
                        if (daysArr.optInt(k, -1) == jsDow) {
                            ok = true;
                            break;
                        }
                    }
                }
                if (!ok) continue;
            }
            return cand.getTimeInMillis();
        }
        return -1;
    }

    public static void rescheduleFromStorage(Context ctx) {
        String raw = AlarmStorage.loadAlarms(ctx);
        syncAllAlarms(ctx, raw);
    }
}
