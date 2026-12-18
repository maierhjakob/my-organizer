package at.jakob.myorganizer.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import androidx.core.widget.RemoteViewsCompat;
import at.jakob.myorganizer.MainActivity;
import at.jakob.myorganizer.R;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.temporal.IsoFields;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Home screen widget "this week": the open todos of the current week of one list.
 * Tap the list name to switch lists, the circle to tick a todo, a todo to open it, "+" to add one.
 * The todos are a scrollable list (RemoteCollectionItems).
 */
public class TodoWidgetProvider extends AppWidgetProvider {

    static final String ACTION_DONE = "at.jakob.myorganizer.widget.DONE";
    static final String ACTION_NEXT_LIST = "at.jakob.myorganizer.widget.NEXT_LIST";
    static final String EXTRA_TODO_ID = "todoId";


    /** Redraws every placed instance of the widget. */
    public static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, TodoWidgetProvider.class));
        for (int id : ids) update(context, manager, id);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] widgetIds) {
        for (int id : widgetIds) update(context, manager, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int widgetId, Bundle options) {
        update(context, manager, widgetId);
    }

    @Override
    public void onDeleted(Context context, int[] widgetIds) {
        for (int id : widgetIds) WidgetStore.forget(context, id);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (ACTION_DONE.equals(action)) {
            WidgetStore.markDone(context, intent.getStringExtra(EXTRA_TODO_ID));
            refreshAll(context);
        } else if (ACTION_NEXT_LIST.equals(action)) {
            int widgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
            if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
                selectNextList(context, widgetId);
                update(context, AppWidgetManager.getInstance(context), widgetId);
            }
        }
    }

    private static void selectNextList(Context context, int widgetId) {
        JSONObject snapshot = WidgetStore.snapshot(context);
        JSONArray lists = snapshot == null ? null : snapshot.optJSONArray("lists");
        if (lists == null || lists.length() == 0) return;
        int current = indexOfList(lists, WidgetStore.listFor(context, widgetId));
        JSONObject next = lists.optJSONObject((current + 1) % lists.length());
        if (next != null) WidgetStore.setListFor(context, widgetId, next.optString("id"));
    }

    private static int indexOfList(JSONArray lists, String listId) {
        for (int i = 0; i < lists.length(); i++) {
            JSONObject list = lists.optJSONObject(i);
            if (list != null && list.optString("id").equals(listId)) return i;
        }
        return 0;
    }

    static void update(Context context, AppWidgetManager manager, int widgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_todos);
        views.setViewVisibility(R.id.widget_empty, View.GONE);
        views.setViewVisibility(R.id.widget_list, View.VISIBLE);

        JSONObject snapshot = WidgetStore.snapshot(context);
        JSONArray lists = snapshot == null ? null : snapshot.optJSONArray("lists");
        if (lists == null || lists.length() == 0) {
            // The app has not run yet: invite the user to open it.
            views.setTextViewText(R.id.widget_list_name, context.getString(R.string.app_name));
            views.setTextViewText(R.id.widget_week, "");
            views.setViewVisibility(R.id.widget_empty, View.VISIBLE);
            views.setViewVisibility(R.id.widget_list, View.GONE);
            JSONObject noListStrings = snapshot == null ? null : snapshot.optJSONObject("strings");
            String noLists = noListStrings == null ? null : noListStrings.optString("noLists", null);
            views.setTextViewText(R.id.widget_empty, noLists != null ? noLists : context.getString(R.string.widget_open_app));
            PendingIntent open = openApp(context, "myorganizer://home");
            views.setOnClickPendingIntent(R.id.widget_root, open);
            views.setOnClickPendingIntent(R.id.widget_add, open);
            views.setOnClickPendingIntent(R.id.widget_open, open);
            manager.updateAppWidget(widgetId, views);
            return;
        }

        JSONObject strings = snapshot.optJSONObject("strings");
        if (strings == null) strings = new JSONObject();
        Locale locale = Locale.forLanguageTag(snapshot.optString("locale", "de"));
        JSONObject list = lists.optJSONObject(indexOfList(lists, WidgetStore.listFor(context, widgetId)));
        String listId = list.optString("id");
        int accent = parseColor(list.optString("color"), Color.parseColor("#3d5a99"));

        LocalDate today = LocalDate.now();
        LocalDate weekEnd = today.with(TemporalAdjusters.nextOrSame(DayOfWeek.SUNDAY));
        int weekNumber = today.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR);

        views.setTextViewText(R.id.widget_list_name, list.optString("name"));
        views.setTextViewText(R.id.widget_week, strings.optString("week", "{n}").replace("{n}", String.valueOf(weekNumber)));
        views.setInt(R.id.widget_list_dot, "setColorFilter", accent);
        views.setInt(R.id.widget_add_circle, "setColorFilter", accent);
        views.setViewVisibility(R.id.widget_list_switch, lists.length() > 1 ? View.VISIBLE : View.GONE);
        views.setOnClickPendingIntent(R.id.widget_list_toggle, nextList(context, widgetId));
        views.setOnClickPendingIntent(R.id.widget_add, openApp(context, "myorganizer://new?list=" + Uri.encode(listId)));
        views.setOnClickPendingIntent(R.id.widget_open, openApp(context, "myorganizer://list/" + Uri.encode(listId)));

        List<JSONObject> items = itemsFor(snapshot, listId, today, weekEnd, WidgetStore.pendingDone(context));
        DateTimeFormatter dayFormat = DateTimeFormatter.ofPattern("EEE d.M.", locale);
        int danger = context.getColor(R.color.widget_danger);

        // A scrollable list: every open todo of the week, however small the widget is.
        RemoteViewsCompat.RemoteCollectionItems.Builder rows = new RemoteViewsCompat.RemoteCollectionItems.Builder()
            .setHasStableIds(true)
            .setViewTypeCount(1);
        for (JSONObject todo : items) {
            String todoId = todo.optString("id");
            LocalDate date = LocalDate.parse(todo.optString("date"));
            RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_row);
            row.setTextViewText(R.id.row_title, todo.optString("title"));
            if (date.isBefore(today)) {
                row.setTextViewText(R.id.row_date, strings.optString("overdueSince", "{date}").replace("{date}", dayFormat.format(date)));
                row.setTextColor(R.id.row_date, danger);
            } else if (date.equals(today)) {
                row.setTextViewText(R.id.row_date, strings.optString("today", "Today"));
                row.setTextColor(R.id.row_date, accent);
            } else {
                row.setTextViewText(R.id.row_date, dayFormat.format(date));
            }
            String tagColor = todo.isNull("tagColor") ? null : todo.optString("tagColor");
            if (tagColor != null) {
                row.setViewVisibility(R.id.row_tag, View.VISIBLE);
                row.setInt(R.id.row_tag, "setColorFilter", parseColor(tagColor, accent));
            }
            row.setOnClickFillInIntent(R.id.row_check, new Intent()
                .putExtra(WidgetActionActivity.EXTRA_ACTION, WidgetActionActivity.ACTION_DONE)
                .putExtra(EXTRA_TODO_ID, todoId));
            row.setOnClickFillInIntent(R.id.row_body, new Intent()
                .putExtra(WidgetActionActivity.EXTRA_ACTION, WidgetActionActivity.ACTION_OPEN)
                .putExtra(WidgetActionActivity.EXTRA_URL, "myorganizer://todo/" + Uri.encode(todoId)));
            rows.addItem(stableId(todoId), row);
        }
        RemoteViewsCompat.setRemoteAdapter(context, views, widgetId, R.id.widget_list, rows.build());
        views.setPendingIntentTemplate(R.id.widget_list, rowActions(context));

        if (items.isEmpty()) {
            views.setViewVisibility(R.id.widget_list, View.GONE);
            views.setViewVisibility(R.id.widget_empty, View.VISIBLE);
            views.setTextViewText(R.id.widget_empty, strings.optString("empty", ""));
        }
        manager.updateAppWidget(widgetId, views);
    }

    /** Open todos of the list due this week (overdue first, oldest first), without pending ticks. */
    private static List<JSONObject> itemsFor(JSONObject snapshot, String listId, LocalDate today, LocalDate weekEnd, Set<String> pendingDone) {
        List<JSONObject> overdue = new ArrayList<>();
        List<JSONObject> current = new ArrayList<>();
        JSONArray todos = snapshot.optJSONArray("todos");
        if (todos == null) return current;
        for (int i = 0; i < todos.length(); i++) {
            JSONObject todo = todos.optJSONObject(i);
            if (todo == null || !listId.equals(todo.optString("listId")) || pendingDone.contains(todo.optString("id"))) continue;
            LocalDate date;
            try {
                date = LocalDate.parse(todo.optString("date"));
            } catch (DateTimeParseException e) {
                continue;
            }
            if (date.isAfter(weekEnd)) continue;
            (date.isBefore(today) ? overdue : current).add(todo);
        }
        overdue.sort((a, b) -> a.optString("date").compareTo(b.optString("date")));
        overdue.addAll(current);
        return overdue;
    }

    /** Stable 64-bit id from the todo's UUID, so the list keeps its scroll position on updates. */
    private static long stableId(String todoId) {
        long h = 1125899906842597L;
        for (int i = 0; i < todoId.length(); i++) h = 31 * h + todoId.charAt(i);
        return h;
    }

    private static int parseColor(String value, int fallback) {
        try {
            return Color.parseColor(value);
        } catch (IllegalArgumentException | NullPointerException e) {
            return fallback;
        }
    }

    private static PendingIntent openApp(Context context, String url) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url), context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, url.hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Template for all row taps; the rows add what to do (see WidgetActionActivity). Must be mutable. */
    private static PendingIntent rowActions(Context context) {
        Intent intent = new Intent(context, WidgetActionActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);
    }

    private static PendingIntent nextList(Context context, int widgetId) {
        Intent intent = new Intent(context, TodoWidgetProvider.class)
            .setAction(ACTION_NEXT_LIST)
            .setData(Uri.parse("myorganizer-widget://next/" + widgetId))
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
        return PendingIntent.getBroadcast(context, widgetId, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
