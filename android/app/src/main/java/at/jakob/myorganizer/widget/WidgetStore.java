package at.jakob.myorganizer.widget;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.LinkedHashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Widget data shared between the web app (via {@link WidgetBridgePlugin}) and the widget.
 *
 * <ul>
 *   <li>snapshot: JSON written by the web app (lists, open todos, UI strings)</li>
 *   <li>pending_done: todo ids ticked in the widget, applied by the app on its next start/resume</li>
 *   <li>list_&lt;widgetId&gt;: the list a widget instance shows</li>
 * </ul>
 */
final class WidgetStore {

    private static final String PREFS = "myorganizer_widget";
    private static final String KEY_SNAPSHOT = "snapshot";
    private static final String KEY_PENDING_DONE = "pending_done";
    private static final String KEY_LIST_PREFIX = "list_";

    private WidgetStore() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** The last snapshot from the app, or null if the app never ran. */
    static JSONObject snapshot(Context context) {
        String json = prefs(context).getString(KEY_SNAPSHOT, null);
        if (json == null) return null;
        try {
            return new JSONObject(json);
        } catch (JSONException e) {
            return null;
        }
    }

    static void saveSnapshot(Context context, String json) {
        prefs(context).edit().putString(KEY_SNAPSHOT, json).apply();
    }

    static synchronized Set<String> pendingDone(Context context) {
        Set<String> ids = new LinkedHashSet<>();
        try {
            JSONArray array = new JSONArray(prefs(context).getString(KEY_PENDING_DONE, "[]"));
            for (int i = 0; i < array.length(); i++) ids.add(array.getString(i));
        } catch (JSONException ignored) {
            // Corrupt data: start over.
        }
        return ids;
    }

    static synchronized void markDone(Context context, String todoId) {
        if (todoId == null) return;
        Set<String> ids = pendingDone(context);
        ids.add(todoId);
        prefs(context).edit().putString(KEY_PENDING_DONE, new JSONArray(ids).toString()).commit();
    }

    /** Returns the pending ticks and clears them. */
    static synchronized Set<String> consumePendingDone(Context context) {
        Set<String> ids = pendingDone(context);
        prefs(context).edit().remove(KEY_PENDING_DONE).commit();
        return ids;
    }

    static String listFor(Context context, int widgetId) {
        return prefs(context).getString(KEY_LIST_PREFIX + widgetId, null);
    }

    static void setListFor(Context context, int widgetId, String listId) {
        prefs(context).edit().putString(KEY_LIST_PREFIX + widgetId, listId).apply();
    }

    static void forget(Context context, int widgetId) {
        prefs(context).edit().remove(KEY_LIST_PREFIX + widgetId).apply();
    }
}
