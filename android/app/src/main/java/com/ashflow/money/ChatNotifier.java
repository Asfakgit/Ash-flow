package com.ashflow.money;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.service.notification.StatusBarNotification;
import androidx.core.app.NotificationCompat;
import java.lang.reflect.Field;
import java.lang.reflect.Method;

/**
 * Builds Ash Flow's chat notifications on the phone, so the unread count can be
 * attached in every way launchers read it:
 *  - Notification.number (Samsung, OnePlus, most Android launchers)
 *  - MIUI / HyperOS message count (Xiaomi, Redmi, POCO)
 *  - vendor badge APIs (Huawei, Honor, Vivo, Oppo, older Samsung)
 * Stock Pixel launchers show a dot only; that is Android's design.
 */
public final class ChatNotifier {

    static final String CHANNEL_ID = "chat_messages";
    static final String TAG_PREFIX = "chat_";
    // Same id Firebase uses for its own notifications (tag + id 0), so ours replace theirs instead of duplicating.
    static final int NOTIFICATION_ID = 0;

    private ChatNotifier() {}

    /** Posts (or replaces) the notification for one chat. silent = no sound/vibration (badge only). */
    static void show(Context context, String chatId, String title, String body, int count, boolean silent) {
        if (chatId == null || chatId.isEmpty()) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        ensureChannel(nm);

        // Tapping opens the app the same way a Firebase notification tap does, so the
        // existing "open this chat" handling (pushNotificationActionPerformed) runs.
        // Its own action: an intent identical to the launcher's would only bring the
        // running app to the front, and Android would never deliver it (no onNewIntent).
        Intent open = new Intent(context, MainActivity.class);
        open.setAction("com.ashflow.money.OPEN_CHAT");
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        open.putExtra("google.message_id", "ashflow_" + System.currentTimeMillis());
        open.putExtra("type", "chat_message");
        open.putExtra("chatId", chatId);
        PendingIntent tap = PendingIntent.getActivity(
            context,
            chatId.hashCode(),
            open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        int safeCount = Math.max(1, count);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(context.getApplicationInfo().icon)
            .setContentTitle(title == null || title.isEmpty() ? "Ash Flow" : title)
            .setContentText(body == null ? "" : body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body == null ? "" : body))
            .setNumber(safeCount)
            .setBadgeIconType(NotificationCompat.BADGE_ICON_SMALL)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPriority(silent ? NotificationCompat.PRIORITY_LOW : NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(tap);
        if (silent) builder.setSilent(true);
        else builder.setDefaults(NotificationCompat.DEFAULT_ALL);

        Notification notification = builder.build();
        setMiuiMessageCount(notification, safeCount);
        try {
            nm.notify(TAG_PREFIX + chatId, NOTIFICATION_ID, notification);
        } catch (SecurityException ignored) {
            // Notification permission withdrawn
        }
    }

    /** True if a notification for this chat is already in the tray. */
    static boolean isShowing(Context context, String chatId) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return false;
        String tag = TAG_PREFIX + chatId;
        for (StatusBarNotification sbn : nm.getActiveNotifications()) {
            if (tag.equals(sbn.getTag())) return true;
        }
        return false;
    }

    private static void ensureChannel(NotificationManager nm) {
        if (nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Chat messages", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("New messages from your Ash Flow chats");
        channel.setShowBadge(true);
        channel.enableVibration(true);
        nm.createNotificationChannel(channel);
    }

    /** Xiaomi / Redmi / POCO launchers read the count from MIUI's extraNotification. */
    private static void setMiuiMessageCount(Notification notification, int count) {
        try {
            Field field = notification.getClass().getDeclaredField("extraNotification");
            Object extra = field.get(notification);
            if (extra == null) return;
            Method method = extra.getClass().getDeclaredMethod("setMessageCount", int.class);
            method.invoke(extra, count);
        } catch (Throwable ignored) {
            // Not a MIUI / HyperOS phone
        }
    }

    /**
     * Sets the number on the app icon for launchers that take it directly
     * rather than from notifications. 0 clears it. Every call is best effort.
     */
    static void applyLauncherBadge(Context context, int count) {
        String pkg = context.getPackageName();
        ComponentName launcher = launcherComponent(context);
        String cls = launcher != null ? launcher.getClassName() : MainActivity.class.getName();
        int value = Math.max(0, count);

        // Huawei / Honor (EMUI, MagicOS)
        callBadgeProvider(context, "content://com.huawei.android.launcher.settings/badge/", pkg, cls, value);
        callBadgeProvider(context, "content://com.hihonor.android.launcher.settings/badge/", pkg, cls, value);

        // Vivo (Funtouch OS / OriginOS)
        try {
            Intent vivo = new Intent("launcher.action.CHANGE_APPLICATION_NOTIFICATION_NUM");
            vivo.putExtra("packageName", pkg);
            vivo.putExtra("className", cls);
            vivo.putExtra("notificationNum", value);
            context.sendBroadcast(vivo);
        } catch (Throwable ignored) {}

        // Oppo (older ColorOS)
        try {
            Bundle extras = new Bundle();
            extras.putInt("app_badge_count", value);
            context.getContentResolver().call(Uri.parse("content://com.android.badge/badge"), "setAppBadgeCount", null, extras);
        } catch (Throwable ignored) {}

        // Samsung (older One UI / TouchWiz) and other launchers that listen for this broadcast
        try {
            Intent samsung = new Intent("android.intent.action.BADGE_COUNT_UPDATE");
            samsung.putExtra("badge_count", value);
            samsung.putExtra("badge_count_package_name", pkg);
            samsung.putExtra("badge_count_class_name", cls);
            context.sendBroadcast(samsung);
        } catch (Throwable ignored) {}
    }

    private static void callBadgeProvider(Context context, String uri, String pkg, String cls, int count) {
        try {
            Bundle extras = new Bundle();
            extras.putString("package", pkg);
            extras.putString("class", cls);
            extras.putInt("badgenumber", count);
            ContentResolver resolver = context.getContentResolver();
            resolver.call(Uri.parse(uri), "change_badge", null, extras);
        } catch (Throwable ignored) {
            // Not this phone's launcher
        }
    }

    private static ComponentName launcherComponent(Context context) {
        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        return launch != null ? launch.getComponent() : null;
    }

    /** Parses a data-message number, with a fallback for missing or bad values. */
    static int parseInt(String value, int fallback) {
        try {
            return Integer.parseInt(value);
        } catch (Exception e) {
            return fallback;
        }
    }
}
