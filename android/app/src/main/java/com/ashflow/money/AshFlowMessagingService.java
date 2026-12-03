package com.ashflow.money;

import androidx.annotation.NonNull;
import com.capacitorjs.plugins.pushnotifications.PushNotificationsPlugin;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * Replaces the Capacitor plugin's messaging service (see AndroidManifest.xml).
 *
 * Chat messages arrive as data-only pushes, so this service runs even while
 * Ash Flow is closed and builds the notification itself with the unread count
 * (ChatNotifier). Everything else (the daily reminder, token updates, pushes
 * while the app is on screen) is handed to the Capacitor plugin as before.
 */
public class AshFlowMessagingService extends FirebaseMessagingService {

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);
        Map<String, String> data = remoteMessage.getData();
        boolean chatData = "chat_message".equals(data.get("type")) && remoteMessage.getNotification() == null;

        if (chatData && !MainActivity.isInForeground()) {
            ChatNotifier.show(
                getApplicationContext(),
                data.get("chatId"),
                data.get("title"),
                data.get("body"),
                ChatNotifier.parseInt(data.get("chatUnread"), 1),
                false
            );
            ChatNotifier.applyLauncherBadge(getApplicationContext(), ChatNotifier.parseInt(data.get("badge"), 0));
            return;
        }
        // On screen (the message already shows live in the app) or not a chat push.
        PushNotificationsPlugin.sendRemoteMessage(remoteMessage);
    }

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        PushNotificationsPlugin.onNewToken(token);
    }
}
