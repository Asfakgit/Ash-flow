package com.ashflow.money;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Lets the app check whether Android may hold back its notifications while it
 * is closed (battery optimisation), and open the setting that allows them.
 * Many phones stop push delivery to "optimised" apps once they're swiped away.
 */
@CapacitorPlugin(name = "AshFlowBackground")
public class BackgroundPlugin extends Plugin {

    @PluginMethod
    public void status(PluginCall call) {
        Context context = getContext();
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        boolean unrestricted = pm != null && pm.isIgnoringBatteryOptimizations(context.getPackageName());
        JSObject result = new JSObject();
        result.put("unrestricted", unrestricted);
        result.put("manufacturer", Build.MANUFACTURER == null ? "" : Build.MANUFACTURER);
        call.resolve(result);
    }

    /** Shows Android's "Let Ash Flow run in the background?" dialog (falls back to App info). */
    @PluginMethod
    public void requestUnrestricted(PluginCall call) {
        Context context = getContext();
        try {
            Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
            intent.setData(Uri.parse("package:" + context.getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        } catch (Exception e) {
            openAppDetails(context);
        }
        call.resolve();
    }

    /** Opens Ash Flow's App info page (battery, notifications, autostart on some phones). */
    @PluginMethod
    public void openAppSettings(PluginCall call) {
        openAppDetails(getContext());
        call.resolve();
    }

    private void openAppDetails(Context context) {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.parse("package:" + context.getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        } catch (Exception ignored) {
            // No settings app: nothing to open
        }
    }
}
