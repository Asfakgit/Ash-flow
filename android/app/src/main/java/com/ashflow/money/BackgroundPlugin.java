package com.ashflow.money;

import android.content.Context;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

/**
 * Native helpers for Ash Flow's notifications: reports what this build can do,
 * posts quiet notifications for unread chats, and sets the app icon number.
 * It never asks the user for anything.
 */
@CapacitorPlugin(name = "AshFlowBackground")
public class BackgroundPlugin extends Plugin {

    @PluginMethod
    public void status(PluginCall call) {
        JSObject result = new JSObject();
        // This build builds chat notifications itself (the server then sends chat pushes as data).
        result.put("chatNotifications", true);
        call.resolve(result);
    }

    /**
     * Posts quiet notifications for unread chats that have none in the tray, so
     * the app icon badge matches what's unread after you leave the app.
     * items: [{ chatId, title, body, count }]
     */
    @PluginMethod
    public void showUnreadChats(PluginCall call) {
        JSArray items = call.getArray("items", new JSArray());
        Context context = getContext();
        int posted = 0;
        try {
            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.getJSONObject(i);
                String chatId = item.optString("chatId", "");
                if (chatId.isEmpty() || ChatNotifier.isShowing(context, chatId)) continue;
                ChatNotifier.show(context, chatId, item.optString("title", "Ash Flow"), item.optString("body", ""), item.optInt("count", 1), true);
                posted++;
            }
        } catch (Exception e) {
            call.reject("Couldn't show unread chats: " + e.getMessage());
            return;
        }
        JSObject result = new JSObject();
        result.put("posted", posted);
        call.resolve(result);
    }

    /** Sets the number on the app icon for launchers that take it directly (0 clears). */
    @PluginMethod
    public void setBadgeCount(PluginCall call) {
        ChatNotifier.applyLauncherBadge(getContext(), call.getInt("count", 0));
        call.resolve();
    }
}
