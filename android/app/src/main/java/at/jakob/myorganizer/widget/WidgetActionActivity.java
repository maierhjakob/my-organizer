package at.jakob.myorganizer.widget;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import at.jakob.myorganizer.MainActivity;

/**
 * Invisible trampoline for taps inside the widget's scrollable list. A list only allows one
 * PendingIntent template, but rows have two actions: tick a todo (stay on the home screen)
 * or open it in the app.
 */
public class WidgetActionActivity extends Activity {

    static final String EXTRA_ACTION = "widgetAction";
    static final String EXTRA_URL = "url";
    static final String ACTION_DONE = "done";
    static final String ACTION_OPEN = "open";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Intent intent = getIntent();
        String action = intent.getStringExtra(EXTRA_ACTION);
        if (ACTION_DONE.equals(action)) {
            WidgetStore.markDone(this, intent.getStringExtra(TodoWidgetProvider.EXTRA_TODO_ID));
            TodoWidgetProvider.refreshAll(this);
        } else if (ACTION_OPEN.equals(action)) {
            String url = intent.getStringExtra(EXTRA_URL);
            if (url != null) {
                Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(url), this, MainActivity.class);
                open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                startActivity(open);
            }
        }
        finish();
        overridePendingTransition(0, 0);
    }
}
