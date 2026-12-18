package at.jakob.myorganizer;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import at.jakob.myorganizer.sync.GoogleAuthPlugin;
import at.jakob.myorganizer.widget.WidgetBridgePlugin;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // App-local plugin for the home screen widget (must be registered before super.onCreate).
        registerPlugin(WidgetBridgePlugin.class);
        registerPlugin(GoogleAuthPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
