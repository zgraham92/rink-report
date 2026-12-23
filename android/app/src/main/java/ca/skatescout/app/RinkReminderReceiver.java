package ca.skatescout.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import com.google.android.gms.location.Geofence;
import com.google.android.gms.location.GeofencingEvent;

/** Woken by the phone when someone has stayed at a saved rink for 5 minutes. */
public class RinkReminderReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        GeofencingEvent event = GeofencingEvent.fromIntent(intent);
        if (event == null || event.hasError() || event.getTriggeringGeofences() == null) return;
        if (event.getGeofenceTransition() != Geofence.GEOFENCE_TRANSITION_DWELL) return;
        // Two saved rinks can share a site: one reminder is enough.
        if (!event.getTriggeringGeofences().isEmpty()) {
            RinkReminders.remind(context, event.getTriggeringGeofences().get(0).getRequestId());
        }
    }
}
