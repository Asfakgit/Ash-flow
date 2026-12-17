package com.ashflow.money;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    // Read by AshFlowMessagingService: no chat notification while the app is on screen.
    private static volatile boolean inForeground = false;
    // Android rebuilt this screen, so its link was already used.
    private boolean restored = false;

    static boolean isInForeground() {
        return inForeground;
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // App-local plugins must be registered before the bridge starts.
        registerPlugin(BackgroundPlugin.class);
        restored = savedInstanceState != null;
        super.onCreate(savedInstanceState); // also calls onNewIntent with the link that started the app
        restored = false;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (!restored) openFromAshMaal(intent);
    }

    /** Hands the one-time code in ashflow://open?ashmaal=… to the web app, which signs the member in (App.jsx). */
    private void openFromAshMaal(Intent intent) {
        Uri link = intent == null ? null : intent.getData();
        if (link == null || !"ashflow".equals(link.getScheme()) || getBridge() == null) return;
        // Reopened from the recent apps list: the same old link again.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        String code = link.getQueryParameter("ashmaal");
        if (code == null || !code.matches("[0-9a-f]{64}")) return;
        getBridge().getWebView().loadUrl(getBridge().getLocalUrl() + "/#ashmaal=" + code);
    }

    @Override
    public void onResume() {
        super.onResume();
        inForeground = true;
    }

    @Override
    public void onPause() {
        inForeground = false;
        super.onPause();
    }
}
