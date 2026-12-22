package ca.rinkreport.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.google.android.gms.location.Geofence;
import com.google.android.gms.location.GeofencingClient;
import com.google.android.gms.location.GeofencingRequest;
import com.google.android.gms.location.LocationServices;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Report reminders that work with the app closed (the owner asked for this).
 * The phone watches a circle around each saved rink (geofences, light on battery) and wakes RinkReminderReceiver once
 * someone has stayed inside one for 5 minutes. Location never leaves the phone. At most one reminder per rink a day.
 */
final class RinkReminders {

    static final String EXTRA_RINK = "rinkId";
    private static final String PREFS = "rink-reminders";
    private static final String CHANNEL = "report-reminders";
    private static final float RADIUS_M = 100f;
    private static final int STAY_MS = 5 * 60 * 1000;
    private static final int MAX_RINKS = 50; // Android allows 100 per app

    private RinkReminders() {}

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static boolean has(Context c, String permission) {
        return ContextCompat.checkSelfPermission(c, permission) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean canWatch(Context c) {
        return (
            has(c, Manifest.permission.ACCESS_FINE_LOCATION) &&
            (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || has(c, Manifest.permission.ACCESS_BACKGROUND_LOCATION))
        );
    }

    private static PendingIntent geofenceIntent(Context c) {
        // Location services fill in which rink it was, so this one has to be mutable.
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0);
        return PendingIntent.getBroadcast(c, 0, new Intent(c, RinkReminderReceiver.class), flags);
    }

    /** Remembers the rinks, so they can be watched again after a restart, and starts watching them. */
    static void setRinks(Context c, JSONArray rinks) {
        prefs(c).edit().putString("rinks", rinks.toString()).apply();
        watch(c);
    }

    /** Phones forget geofences on restart or app update, so RinkBootReceiver calls this too. */
    @SuppressLint("MissingPermission")
    static void watch(Context c) {
        List<Geofence> fences = new ArrayList<>();
        try {
            JSONArray rinks = new JSONArray(prefs(c).getString("rinks", "[]"));
            for (int i = 0; i < rinks.length() && fences.size() < MAX_RINKS; i++) {
                JSONObject r = rinks.getJSONObject(i);
                fences.add(
                    new Geofence.Builder()
                        .setRequestId(r.getString("id"))
                        .setCircularRegion(r.getDouble("lat"), r.getDouble("lng"), RADIUS_M)
                        .setExpirationDuration(Geofence.NEVER_EXPIRE)
                        .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_DWELL)
                        .setLoiteringDelay(STAY_MS)
                        .build()
                );
            }
        } catch (JSONException e) {
            fences.clear();
        }
        GeofencingClient client = LocationServices.getGeofencingClient(c);
        PendingIntent intent = geofenceIntent(c);
        boolean start = !fences.isEmpty() && canWatch(c);
        client
            .removeGeofences(intent)
            .addOnCompleteListener(done -> {
                if (!start) return;
                GeofencingRequest request = new GeofencingRequest.Builder()
                    .setInitialTrigger(GeofencingRequest.INITIAL_TRIGGER_DWELL)
                    .addGeofences(fences)
                    .build();
                try {
                    client.addGeofences(request, intent);
                } catch (SecurityException e) {
                    // Location was turned off in between: nothing to watch.
                }
            });
    }

    @SuppressLint("MissingPermission")
    static void remind(Context c, String rinkId) {
        if (MainActivity.onScreen || !NotificationManagerCompat.from(c).areNotificationsEnabled()) return;
        SharedPreferences p = prefs(c);
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        if (today.equals(p.getString("sent-" + rinkId, null))) return;
        String name = null;
        try {
            JSONArray rinks = new JSONArray(p.getString("rinks", "[]"));
            for (int i = 0; i < rinks.length(); i++) {
                JSONObject r = rinks.getJSONObject(i);
                if (rinkId.equals(r.getString("id"))) name = r.optString("name", "the rink");
            }
        } catch (JSONException e) {
            return;
        }
        if (name == null) return; // no longer saved
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Report reminders", NotificationManager.IMPORTANCE_DEFAULT);
            c.getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
        Intent open = new Intent(c, MainActivity.class)
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(EXTRA_RINK, rinkId);
        int id = rinkId.hashCode();
        PendingIntent tap = PendingIntent.getActivity(c, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String body = "Send a quick rink report so other skaters know what the ice is like.";
        NotificationCompat.Builder note = new NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_rink)
            .setColor(0xFF14213D)
            .setContentTitle("At " + name + "?")
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(tap)
            .setAutoCancel(true);
        try {
            NotificationManagerCompat.from(c).notify(id, note.build());
            p.edit().putString("sent-" + rinkId, today).apply();
        } catch (SecurityException e) {
            // Notifications were turned off in between.
        }
    }
}
