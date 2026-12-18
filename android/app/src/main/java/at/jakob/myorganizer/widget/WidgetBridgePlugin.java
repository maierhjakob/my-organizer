package at.jakob.myorganizer.widget;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Bridge for the web app: see src/platform/widgetSync.ts. */
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {

    /** Stores a new snapshot and redraws all widgets. */
    @PluginMethod
    public void update(PluginCall call) {
        String snapshot = call.getString("snapshot");
        if (snapshot == null) {
            call.reject("snapshot is required");
            return;
        }
        WidgetStore.saveSnapshot(getContext(), snapshot);
        TodoWidgetProvider.refreshAll(getContext());
        call.resolve();
    }

    /** Returns (and clears) the todos ticked as done in the widget. */
    @PluginMethod
    public void consumeActions(PluginCall call) {
        JSArray actions = new JSArray();
        for (String todoId : WidgetStore.consumePendingDone(getContext())) {
            JSObject action = new JSObject();
            action.put("type", "toggleDone");
            action.put("todoId", todoId);
            actions.put(action);
        }
        JSObject result = new JSObject();
        result.put("actions", actions);
        call.resolve(result);
    }
}
