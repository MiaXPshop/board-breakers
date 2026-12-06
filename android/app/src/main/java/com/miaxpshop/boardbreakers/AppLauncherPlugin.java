package com.miaxpshop.boardbreakers;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Local Capacitor 8 plugin for launching external Android packages (e.g. com.allnote.app)
 * with FLAG_ACTIVITY_NEW_TASK and minSdk 24 compatibility.
 * Requires matching <queries><package android:name="..." /></queries> in AndroidManifest.xml for Android 11+ (API 30+).
 */
@CapacitorPlugin(name = "AppLauncher")
public class AppLauncherPlugin extends Plugin {

    @PluginMethod
    public void isAppInstalled(PluginCall call) {
        String packageName = call.getString("packageName");
        if (packageName == null || packageName.trim().isEmpty()) {
            call.reject("packageName is required");
            return;
        }
        Context context = getContext();
        if (context == null) {
            JSObject ret = new JSObject();
            ret.put("installed", false);
            call.resolve(ret);
            return;
        }
        PackageManager pm = context.getPackageManager();
        Intent launchIntent = pm.getLaunchIntentForPackage(packageName.trim());
        JSObject ret = new JSObject();
        ret.put("installed", launchIntent != null);
        call.resolve(ret);
    }

    @PluginMethod
    public void launchApp(PluginCall call) {
        String packageName = call.getString("packageName");
        if (packageName == null || packageName.trim().isEmpty()) {
            call.reject("packageName is required");
            return;
        }

        Context context = getContext();
        JSObject ret = new JSObject();
        if (context == null) {
            ret.put("launched", false);
            ret.put("reason", "context_unavailable");
            call.resolve(ret);
            return;
        }

        PackageManager pm = context.getPackageManager();
        Intent launchIntent = pm.getLaunchIntentForPackage(packageName.trim());
        if (launchIntent == null) {
            ret.put("launched", false);
            ret.put("reason", "not_found");
            call.resolve(ret);
            return;
        }

        try {
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(launchIntent);
            ret.put("launched", true);
            call.resolve(ret);
        } catch (ActivityNotFoundException | SecurityException err) {
            ret.put("launched", false);
            ret.put("reason", "launch_failed");
            call.resolve(ret);
        }
    }
}
