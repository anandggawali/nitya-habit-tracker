package app.nitya.habittracker;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.widget.Toast;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class NotificationActionReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        int notifId = intent.getIntExtra("notif_id", -1);
        String habitId = intent.getStringExtra("habit_id");
        String schedTime = intent.getStringExtra("scheduled_time");
        String action = intent.getStringExtra("action");
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        boolean isCritical = intent.getBooleanExtra("is_critical", false);

        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && notifId >= 0) nm.cancel(notifId);

        if ("snooze".equals(action)) {
            try {
                JSONObject snoozeItem = new JSONObject();
                snoozeItem.put("id", "snz_" + System.currentTimeMillis());
                snoozeItem.put("habitId", habitId);
                snoozeItem.put("title", "Snoozed: " + (title != null ? title : "NityaM"));
                snoozeItem.put("body", body != null ? body : "Reminder check-in");
                snoozeItem.put("stage", "post");
                snoozeItem.put("scheduledTime", schedTime);
                snoozeItem.put("isCritical", isCritical);
                snoozeItem.put("oneShot", true);
                AlarmScheduler.scheduleOne(
                        ctx,
                        900_000 + (int) (System.currentTimeMillis() % 50_000),
                        System.currentTimeMillis() + 10L * 60L * 1000L,
                        snoozeItem
                );
            } catch (Exception ignored) {
            }
            Toast.makeText(ctx, "Snoozed for 10 min", Toast.LENGTH_SHORT).show();
            return;
        }

        // Save Done / Not Done action directly so it syncs into the app automatically — no need to open now!
        try {
            String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            JSONObject rec = new JSONObject();
            rec.put("habitId", habitId);
            rec.put("scheduledTime", schedTime != null ? schedTime : "08:00");
            rec.put("logDate", today);
            rec.put("status", "not_done".equals(action) ? "not_done" : "done");
            rec.put("source", "notification");
            AlarmStorage.appendPendingAction(ctx, rec);
        } catch (Exception ignored) {
        }
        String label = "not_done".equals(action) ? "Not Done" : "Done";
        Toast.makeText(ctx, "NityaM: Logged " + label + " ✓", Toast.LENGTH_SHORT).show();
    }
}
