package com.manchego.ceporro;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;

import org.json.JSONObject;

public class MainActivity extends Activity {
    private WebView web;
    private Net net;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setWebChromeClient(new WebChromeClient());
        net = new Net(this);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.loadUrl("file:///android_asset/index.html");
        setContentView(web);
    }

    /** Envía un evento (JSON) a la parte web. Seguro desde cualquier hilo. */
    void emit(JSONObject ev) {
        final String js = "window.onNative&&window.onNative(" + JSONObject.quote(ev.toString()) + ")";
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.onBack?window.onBack():'exit'", v -> {
            if ("\"exit\"".equals(v)) finish();
        });
    }

    @Override
    protected void onDestroy() {
        net.shutdown();
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    class Bridge {
        @JavascriptInterface public void startHost(String room) { net.startHost(room); }
        @JavascriptInterface public void stopHost() { net.stopHost(); }
        @JavascriptInterface public void sendTo(int cid, String data) { net.sendTo(cid, data); }
        @JavascriptInterface public void broadcast(String data) { net.broadcast(data); }
        @JavascriptInterface public void startDiscovery() { net.startDiscovery(); }
        @JavascriptInterface public void stopDiscovery() { net.stopDiscovery(); }
        @JavascriptInterface public void connect(String ip, int port) { net.connect(ip, port); }
        @JavascriptInterface public void sendToHost(String data) { net.sendToHost(data); }
        @JavascriptInterface public void disconnect() { net.disconnect(); }
        @JavascriptInterface public String localIps() { return net.localIps(); }
        @JavascriptInterface public void exitApp() { runOnUiThread(MainActivity.this::finish); }
    }
}
