package ca.rinkreport.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** True while the app is on screen. The app then asks for a report by itself, so no notification is needed. */
    static volatile boolean onScreen = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RinkRemindersPlugin.class);
        super.onCreate(savedInstanceState);
    }

    @Override
    public void onResume() {
        super.onResume();
        onScreen = true;
    }

    @Override
    public void onPause() {
        onScreen = false;
        super.onPause();
    }
}
