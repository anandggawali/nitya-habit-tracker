package app.nitya.habittracker;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;

public class AlarmStorage {
    private static final String PREFS = "nityam_alarms_prefs";
    private static final String KEY_ALARMS = "alarms_json";
    private static final String KEY_ACTIONS = "pending_actions_json";

    public static void saveAlarms(Context ctx, String alarmsJson) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_ALARMS, alarmsJson)
                .apply();
    }

    public static String loadAlarms(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getString(KEY_ALARMS, "[]");
    }

    public static void appendPendingAction(Context ctx, JSONObject actionObj) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            JSONArray arr = new JSONArray(sp.getString(KEY_ACTIONS, "[]"));
            arr.put(actionObj);
            sp.edit().putString(KEY_ACTIONS, arr.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    public static String popPendingActions(Context ctx) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String current = sp.getString(KEY_ACTIONS, "[]");
        sp.edit().putString(KEY_ACTIONS, "[]").apply();
        return current;
    }
}
