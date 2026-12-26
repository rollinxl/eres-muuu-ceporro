package com.manchego.ceporro;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.view.DisplayCutout;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONObject;

public class MainActivity extends Activity {
    private WebView web;
    private Net net;
    private Updater updater;
    // Modo dos pantallas: «arriba» enseña la pregunta y el marcador; «web», abajo, lleva el juego
    private FrameLayout raiz;
    private WebView arriba;
    private boolean arribaLista, partido, medio;
    private int pliegueArriba, pliegueAbajo, ancho, alto;
    private int muescaT, muescaI, muescaD;   // lo que tapa la cámara, en píxeles
    private String ultimo;
    private final Pliegue pliegue = new Pliegue();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_FULLSCREEN);   // sin barra de notificaciones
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
        updater = new Updater(this);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.loadUrl("file:///android_asset/index.html");
        raiz = new FrameLayout(this);
        raiz.setBackgroundColor(0xFF2B1B0E);
        raiz.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(raiz);
        hastaElBorde();
        raiz.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> {
            int w = r - l, h = b - t;
            if (w == ancho && h <= alto && h > alto * 0.4 && web.hasFocus() && tecladoAbierto()) return;   // solo ha salido el teclado
            if (w == ancho && h == alto) return;
            ancho = w; alto = h;
            raiz.post(this::pantallaCambia);
        });
        pliegue.empieza(this, (m, a, d) -> runOnUiThread(() -> { medio = m; pliegueArriba = a; pliegueAbajo = d; pantallaCambia(); }));
    }

    /**
     * Sin esto, Android deja una franja negra a la altura de la cámara cuando se quita la barra de notificaciones.
     * El juego se mete debajo y aquí se le dice cuánto tapa; la barra de navegación y el teclado sí se respetan.
     */
    private void hastaElBorde() {
        if (Build.VERSION.SDK_INT < 28) return;
        WindowManager.LayoutParams a = getWindow().getAttributes();
        a.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        getWindow().setAttributes(a);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        raiz.setOnApplyWindowInsetsListener((v, in) -> {
            DisplayCutout c = in.getDisplayCutout();
            int i, d, b;
            WindowInsets resto = in;
            if (Build.VERSION.SDK_INT >= 30) {
                Insets n = in.getInsets(WindowInsets.Type.navigationBars() | WindowInsets.Type.ime());
                i = n.left; d = n.right; b = n.bottom;
                resto = new WindowInsets.Builder(in).setInsets(WindowInsets.Type.navigationBars(), Insets.NONE)
                        .setInsets(WindowInsets.Type.ime(), Insets.NONE).build();   // que el WebView no los descuente otra vez
            } else {
                int ci = c == null ? 0 : c.getSafeInsetLeft(), cd = c == null ? 0 : c.getSafeInsetRight();
                i = in.getSystemWindowInsetLeft() > ci ? in.getSystemWindowInsetLeft() : 0;
                d = in.getSystemWindowInsetRight() > cd ? in.getSystemWindowInsetRight() : 0;
                b = in.getSystemWindowInsetBottom();
            }
            v.setPadding(i, 0, d, b);
            muescaT = c == null ? 0 : c.getSafeInsetTop();
            muescaI = c == null ? 0 : Math.max(0, c.getSafeInsetLeft() - i);
            muescaD = c == null ? 0 : Math.max(0, c.getSafeInsetRight() - d);
            avisaMuesca();
            return resto;
        });
    }

    private String muesca() {
        float d = getResources().getDisplayMetrics().density;
        try {   // partido en dos, la cámara cae en la mitad de arriba
            return new JSONObject().put("t", partido ? 0 : muescaT / d).put("l", muescaI / d).put("r", muescaD / d).toString();
        } catch (Exception e) { return "null"; }
    }

    private void avisaMuesca() {
        try { emit(new JSONObject().put("type", "muesca").put("p", new JSONObject(muesca()))); } catch (Exception ignored) { }
        if (arriba != null && arribaLista) arriba.evaluateJavascript("document.documentElement.style.setProperty('--nt','"
                + muescaT / getResources().getDisplayMetrics().density + "px')", null);
    }

    private boolean tecladoAbierto() {
        android.graphics.Rect r = new android.graphics.Rect();
        raiz.getWindowVisibleDisplayFrame(r);
        return raiz.getRootView().getHeight() - r.bottom > raiz.getRootView().getHeight() * 0.15;
    }

    private int corteArriba() { return medio && pliegueArriba < alto ? pliegueArriba : alto / 2; }
    private int corteAbajo() { return medio && pliegueArriba < alto ? pliegueAbajo : alto / 2; }

    private String pantalla() {
        float d = getResources().getDisplayMetrics().density;
        try {
            return new JSONObject().put("medio", medio).put("w", ancho / d).put("h", alto / d)
                    .put("top", corteArriba() / d).put("bottom", corteAbajo() / d).toString();
        } catch (Exception e) { return "null"; }
    }

    /** Ha girado, se ha plegado o desplegado: se recoloca y se avisa al juego, que decide si partir. */
    private void pantallaCambia() {
        if (web == null) return;
        coloca();
        try { emit(new JSONObject().put("type", "pantalla").put("p", new JSONObject(pantalla()))); } catch (Exception ignored) { }
    }

    private void partir(boolean si) {
        if (web == null) return;
        partido = si;
        if (si && arriba == null) {
            arriba = new WebView(this);
            arriba.getSettings().setJavaScriptEnabled(true);
            arriba.getSettings().setTextZoom(100);
            arriba.setOverScrollMode(View.OVER_SCROLL_NEVER);
            arriba.setFocusable(false);
            arriba.setWebViewClient(new WebViewClient() {
                @Override public void onPageFinished(WebView v, String url) { arribaLista = true; avisaMuesca(); pinta(ultimo); }
            });
            raiz.addView(arriba, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0));
            arriba.loadUrl("file:///android_asset/arriba.html");
        }
        coloca();
        avisaMuesca();
    }

    private void coloca() {
        FrameLayout.LayoutParams j = (FrameLayout.LayoutParams) web.getLayoutParams();
        j.topMargin = partido ? corteAbajo() : 0;
        web.setLayoutParams(j);
        if (arriba == null) return;
        arriba.setVisibility(partido ? View.VISIBLE : View.GONE);
        arriba.getLayoutParams().height = corteArriba();
        arriba.requestLayout();
    }

    private void pinta(String json) {
        ultimo = json;
        if (arriba != null && arribaLista && json != null) arriba.evaluateJavascript("pinta(JSON.parse(" + JSONObject.quote(json) + "))", null);
    }

    /** Envía un evento (JSON) a la parte web. Seguro desde cualquier hilo. */
    void emit(JSONObject ev) {
        final String js = "window.onNative&&window.onNative(" + JSONObject.quote(ev.toString()) + ")";
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent != null && Updater.ACTION_STATUS.equals(intent.getAction())) updater.onStatus(intent);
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
        pliegue.acaba();
        if (arriba != null) { arriba.destroy(); arriba = null; }
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    class Bridge {
        @JavascriptInterface public void startHost(String room) { net.startHost(room); }
        @JavascriptInterface public void setRoom(String room) { net.setRoom(room); }
        @JavascriptInterface public void stopHost() { net.stopHost(); }
        @JavascriptInterface public void sendTo(int cid, String data) { net.sendTo(cid, data); }
        @JavascriptInterface public void broadcast(String data) { net.broadcast(data); }
        @JavascriptInterface public void startDiscovery() { net.startDiscovery(); }
        @JavascriptInterface public void stopDiscovery() { net.stopDiscovery(); }
        @JavascriptInterface public void connect(String ip, int port) { net.connect(ip, port); }
        @JavascriptInterface public void sendToHost(String data) { net.sendToHost(data); }
        @JavascriptInterface public void disconnect() { net.disconnect(); }
        @JavascriptInterface public String localIps() { return net.localIps(); }
        @JavascriptInterface public String appVersion() { return updater.currentVersion(); }
        @JavascriptInterface public void checkUpdate(boolean manual) { updater.check(manual); }
        @JavascriptInterface public void installUpdate(String url) { updater.install(url); }
        @JavascriptInterface public void openUrl(String url) {
            if (url == null || !url.startsWith("https://github.com/" + Updater.REPO)) return; // solo nuestro repositorio
            runOnUiThread(() -> { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) {} });
        }
        /** Compartir el enlace del alboroque por WhatsApp o lo que haya. */
        @JavascriptInterface public void share(String text) {
            if (text == null || text.length() > 500) return;
            Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
            runOnUiThread(() -> { try { startActivity(Intent.createChooser(i, "Mandar el convite")); } catch (Exception ignored) {} });
        }
        @JavascriptInterface public String muesca() { return MainActivity.this.muesca(); }
        @JavascriptInterface public String pantalla() { return MainActivity.this.pantalla(); }
        @JavascriptInterface public void partir(boolean si) { runOnUiThread(() -> MainActivity.this.partir(si)); }
        @JavascriptInterface public void arriba(String json) { runOnUiThread(() -> pinta(json)); }
        /** Minijuegos que solo se juegan de pie: mientras están abiertos la pantalla no gira. */
        @JavascriptInterface public void vertical(boolean si) {
            runOnUiThread(() -> setRequestedOrientation(si ? android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT : android.content.pm.ActivityInfo.SCREEN_ORIENTATION_FULL_USER));
        }
        /** Lo mismo, pero tumbao (tiro de reja): vale para los dos lados. */
        @JavascriptInterface public void horizontal(boolean si) {
            runOnUiThread(() -> setRequestedOrientation(si ? android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : android.content.pm.ActivityInfo.SCREEN_ORIENTATION_FULL_USER));
        }
        @JavascriptInterface public void exitApp() { runOnUiThread(MainActivity.this::finish); }
    }
}
