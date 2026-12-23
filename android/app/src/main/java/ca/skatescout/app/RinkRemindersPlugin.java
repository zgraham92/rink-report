package ca.skatescout.app;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Lets site/app.js use RinkReminders. The iPhone version, with the same methods, is in RinkReminders.swift. */
@CapacitorPlugin(
    name = "RinkReminders",
    permissions = {
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION }),
        @Permission(alias = "background", strings = { Manifest.permission.ACCESS_BACKGROUND_LOCATION }),
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class RinkRemindersPlugin extends Plugin {

    private JSObject current() {
        String location;
        if (RinkReminders.canWatch(getContext())) location = "always";
        else if (RinkReminders.has(getContext(), Manifest.permission.ACCESS_FINE_LOCATION)) location = "whenInUse";
        else if (RinkReminders.has(getContext(), Manifest.permission.ACCESS_COARSE_LOCATION)) location = "approx";
        else location = getPermissionState("location") == PermissionState.DENIED ? "denied" : "prompt";
        String notes;
        if (NotificationManagerCompat.from(getContext()).areNotificationsEnabled()) notes = "granted";
        else if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.DENIED) notes = "prompt";
        else notes = "denied";
        JSObject out = new JSObject();
        out.put("location", location);
        out.put("notifications", notes);
        return out;
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(current());
    }

    /** Asks for location while using the app, then all the time, then notifications: one question after another, as Android expects. */
    @PluginMethod
    public void ask(PluginCall call) {
        if (RinkReminders.has(getContext(), Manifest.permission.ACCESS_FINE_LOCATION)) askBackground(call);
        else requestPermissionForAlias("location", call, "afterLocation");
    }

    @PermissionCallback
    private void afterLocation(PluginCall call) {
        if (RinkReminders.has(getContext(), Manifest.permission.ACCESS_FINE_LOCATION)) askBackground(call);
        else call.resolve(current());
    }

    private void askBackground(PluginCall call) {
        if (RinkReminders.canWatch(getContext())) askNotifications(call);
        else requestPermissionForAlias("background", call, "afterBackground");
    }

    @PermissionCallback
    private void afterBackground(PluginCall call) {
        askNotifications(call);
    }

    private void askNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && !RinkReminders.has(getContext(), Manifest.permission.POST_NOTIFICATIONS)) {
            requestPermissionForAlias("notifications", call, "afterNotifications");
        } else {
            call.resolve(current());
        }
    }

    @PermissionCallback
    private void afterNotifications(PluginCall call) {
        call.resolve(current());
    }

    @PluginMethod
    public void setRinks(PluginCall call) {
        JSArray rinks = call.getArray("rinks", new JSArray());
        RinkReminders.setRinks(getContext().getApplicationContext(), rinks);
        call.resolve();
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
        getActivity().startActivity(intent);
        call.resolve();
    }

    /** The rink whose reminder opened the app, if one did. Handed over once. */
    @PluginMethod
    public void takeTapped(PluginCall call) {
        JSObject out = new JSObject();
        Intent intent = getActivity().getIntent();
        // Reopened from the recent apps list: that tap was handled long ago.
        boolean old = intent != null && (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        String id = old ? null : take(intent);
        if (id != null) out.put("rinkId", id);
        call.resolve(out);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        String id = take(intent);
        if (id == null) return;
        JSObject data = new JSObject();
        data.put("rinkId", id);
        notifyListeners("reminderTap", data, true);
    }

    private String take(Intent intent) {
        if (intent == null) return null;
        String id = intent.getStringExtra(RinkReminders.EXTRA_RINK);
        intent.removeExtra(RinkReminders.EXTRA_RINK);
        return id;
    }
}
