package com.manchego.ceporro;

import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Actualizaciones OTA desde las Releases de GitHub:
 * consulta la última versión publicada, descarga la APK y se la pasa al instalador de Android.
 * Android solo acepta la actualización si va firmada con la misma clave que la app instalada.
 */
class Updater {
    static final String REPO = "rollinxl/eres-muuu-ceporro";
    static final String ACTION_STATUS = "com.manchego.ceporro.INSTALL_STATUS";

    private final MainActivity act;
    private volatile boolean busy;

    Updater(MainActivity act) { this.act = act; }

    String currentVersion() {
        try { return act.getPackageManager().getPackageInfo(act.getPackageName(), 0).versionName; }
        catch (Exception e) { return "0"; }
    }

    /** Compara "1.10" con "1.9" por partes numéricas. */
    static int compare(String a, String b) {
        String[] x = a.replaceAll("[^0-9.]", "").split("\\."), y = b.replaceAll("[^0-9.]", "").split("\\.");
        for (int i = 0; i < Math.max(x.length, y.length); i++) {
            int p = i < x.length && !x[i].isEmpty() ? Integer.parseInt(x[i]) : 0;
            int q = i < y.length && !y[i].isEmpty() ? Integer.parseInt(y[i]) : 0;
            if (p != q) return Integer.compare(p, q);
        }
        return 0;
    }

    private static HttpURLConnection open(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(15000);
        c.setInstanceFollowRedirects(true);
        c.setRequestProperty("User-Agent", "EresMuCeporro-App");
        return c;
    }

    void check(final boolean manual) {
        new Thread(() -> {
            JSONObject ev = new JSONObject();
            try {
                ev.put("type", "update");
                ev.put("manual", manual);
                String cur = currentVersion();
                ev.put("current", cur);
                HttpURLConnection c = open("https://api.github.com/repos/" + REPO + "/releases/latest");
                c.setRequestProperty("Accept", "application/vnd.github+json");
                if (c.getResponseCode() != 200) throw new Exception("GitHub respondió " + c.getResponseCode());
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                try (InputStream in = c.getInputStream()) {
                    byte[] b = new byte[8192]; int n;
                    while ((n = in.read(b)) > 0) buf.write(b, 0, n);
                }
                JSONObject rel = new JSONObject(buf.toString("UTF-8"));
                String latest = rel.optString("tag_name", "0");
                String url = null; long size = 0;
                JSONArray assets = rel.optJSONArray("assets");
                for (int i = 0; assets != null && i < assets.length(); i++) {
                    JSONObject a = assets.getJSONObject(i);
                    if (a.optString("name").toLowerCase().endsWith(".apk")) {
                        url = a.optString("browser_download_url"); size = a.optLong("size"); break;
                    }
                }
                ev.put("latest", latest.replaceFirst("^[vV]", ""));
                ev.put("notes", rel.optString("body", ""));
                ev.put("url", url == null ? "" : url);
                ev.put("size", size);
                ev.put("page", rel.optString("html_url", ""));
                ev.put("available", url != null && compare(latest, cur) > 0);
            } catch (Exception e) {
                try { ev.put("type", "updateError"); ev.put("manual", manual); ev.put("error", String.valueOf(e.getMessage())); } catch (Exception ignored) {}
            }
            act.emit(ev);
        }, "update-check").start();
    }

    /** true si Android ya permite que esta app instale APKs; si no, abre el ajuste para concederlo. */
    boolean ensurePermission() {
        if (Build.VERSION.SDK_INT >= 26 && !act.getPackageManager().canRequestPackageInstalls()) {
            act.runOnUiThread(() -> {
                try {
                    act.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.getPackageName())));
                } catch (Exception e) { /* algunos móviles no tienen esta pantalla */ }
            });
            return false;
        }
        return true;
    }

    void install(final String url) {
        if (busy) return;
        if (!ensurePermission()) { emit("updNeedPerm", null); return; }
        busy = true;
        new Thread(() -> {
            File apk = new File(act.getCacheDir(), "update.apk");
            try {
                HttpURLConnection c = open(url);
                c.setReadTimeout(30000);
                if (c.getResponseCode() != 200) throw new Exception("Descarga: código " + c.getResponseCode());
                long total = c.getContentLengthLong();
                long done = 0; int lastPct = -1;
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(apk)) {
                    byte[] b = new byte[64 * 1024]; int n;
                    while ((n = in.read(b)) > 0) {
                        out.write(b, 0, n); done += n;
                        int pct = total > 0 ? (int) (done * 100 / total) : -1;
                        if (pct != lastPct) { lastPct = pct; JSONObject p = new JSONObject(); p.put("type", "updProgress"); p.put("pct", pct); act.emit(p); }
                    }
                }
                PackageInstaller pi = act.getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                params.setAppPackageName(act.getPackageName());
                params.setSize(apk.length());
                int id = pi.createSession(params);
                try (PackageInstaller.Session s = pi.openSession(id)) {
                    try (InputStream in = new FileInputStream(apk); OutputStream out = s.openWrite("base.apk", 0, apk.length())) {
                        byte[] b = new byte[64 * 1024]; int n;
                        while ((n = in.read(b)) > 0) out.write(b, 0, n);
                        s.fsync(out);
                    }
                    Intent i = new Intent(act, MainActivity.class).setAction(ACTION_STATUS);
                    int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                    if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
                    PendingIntent pend = PendingIntent.getActivity(act, 7, i, flags);
                    s.commit(pend.getIntentSender());
                }
                emit("updInstalling", null);
            } catch (Exception e) {
                emit("updFailed", String.valueOf(e.getMessage()));
            } finally {
                busy = false;
            }
        }, "update-download").start();
    }

    /** Respuesta del instalador de Android (llega a MainActivity.onNewIntent). */
    void onStatus(Intent intent) {
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) { confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); act.startActivity(confirm); }
        } else if (status == PackageInstaller.STATUS_SUCCESS) {
            emit("updDone", null);
        } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) {
            emit("updCancelled", null);
        } else {
            emit("updFailed", intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
        }
    }

    private void emit(String type, String error) {
        try { JSONObject o = new JSONObject(); o.put("type", type); if (error != null) o.put("error", error); act.emit(o); }
        catch (Exception ignored) {}
    }
}
