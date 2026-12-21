package com.manchego.ceporro;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/**
 * Servidor web mínimo para el modo mixto: el móvil Android que monta el alboroque
 * sirve el juego por la wifi (HTTP) y los iPhone juegan desde Safari por WebSocket.
 * Java puro, sin dependencias de Android, para poder probarlo también en el PC.
 */
class WebServer {
    /** De dónde salen los archivos del juego (en Android, la carpeta assets de la APK). */
    interface Assets { InputStream open(String path) throws IOException; }

    /** Lo que pasa con los jugadores web. join() devuelve el id de cliente asignado. */
    interface Listener {
        int join(Peer p);
        void message(int id, String text);
        void leave(int id);
    }

    /** Una conexión con un jugador: se le puede escribir y cerrar. */
    interface Peer {
        void send(String text);
        void close();
    }

    static final int MAX_MSG = 4 * 1024 * 1024;   // los dibujos van como PNG en base64
    private static final String WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

    final int port;
    private final Assets assets;
    private final Listener lis;
    private volatile ServerSocket ss;
    /** Solo para pruebas en el PC: escuchar únicamente en esta dirección (null = todas). */
    String bindHost;

    WebServer(int port, Assets assets, Listener lis) {
        this.port = port; this.assets = assets; this.lis = lis;
    }

    void start() throws IOException {
        ServerSocket s = new ServerSocket();
        s.setReuseAddress(true);
        s.bind(bindHost == null ? new InetSocketAddress(port) : new InetSocketAddress(bindHost, port));
        ss = s;
        Thread acc = new Thread(() -> {
            while (!s.isClosed()) {
                try {
                    Socket c = s.accept();
                    Thread t = new Thread(() -> handle(c), "http");
                    t.setDaemon(true);
                    t.start();
                } catch (Exception e) { if (s.isClosed()) break; }
            }
        }, "http-accept");
        acc.setDaemon(true);
        acc.start();
    }

    void stop() {
        ServerSocket s = ss;
        ss = null;
        if (s != null) try { s.close(); } catch (Exception ignored) { }
    }

    // ================= HTTP =================

    private void handle(Socket s) {
        boolean keep = false;
        try {
            s.setSoTimeout(15000);
            s.setTcpNoDelay(true);
            InputStream in = new BufferedInputStream(s.getInputStream());
            OutputStream out = new BufferedOutputStream(s.getOutputStream());
            String head = readHead(in);
            if (head == null) return;
            String[] lines = head.split("\r\n");
            String[] rl = lines[0].split(" ");
            if (rl.length < 2) return;
            String method = rl[0];
            Map<String, String> h = new HashMap<>();
            for (int i = 1; i < lines.length; i++) {
                int k = lines[i].indexOf(':');
                if (k > 0) h.put(lines[i].substring(0, k).trim().toLowerCase(), lines[i].substring(k + 1).trim());
            }
            String path = rl[1];
            int q = path.indexOf('?');
            if (q >= 0) path = path.substring(0, q);
            path = URLDecoder.decode(path, "UTF-8");

            if ("/ws".equals(path) && "websocket".equalsIgnoreCase(h.get("upgrade"))) {
                keep = true;
                websocket(s, in, out, h.get("sec-websocket-key"));
                return;
            }
            if (!"GET".equals(method) && !"HEAD".equals(method)) { simple(out, 405, "Method Not Allowed"); return; }
            if (path.equals("/")) path = "/index.html";
            String rel = path.substring(1);
            if (rel.isEmpty() || rel.contains("..") || rel.contains("\\") || rel.startsWith("/")) { simple(out, 404, "Not Found"); return; }
            byte[] body;
            try (InputStream a = assets.open(rel)) {
                ByteArrayOutputStream b = new ByteArrayOutputStream();
                byte[] buf = new byte[16384]; int n;
                while ((n = a.read(buf)) > 0) b.write(buf, 0, n);
                body = b.toByteArray();
            } catch (IOException e) { simple(out, 404, "Not Found"); return; }
            String type = mime(rel);
            boolean img = type.startsWith("image/");
            String resp = "HTTP/1.1 200 OK\r\nContent-Type: " + type + "\r\nContent-Length: " + body.length
                    + "\r\nCache-Control: " + (img ? "max-age=3600" : "no-cache")
                    + "\r\nConnection: close\r\n\r\n";
            out.write(resp.getBytes(StandardCharsets.ISO_8859_1));
            if ("GET".equals(method)) out.write(body);
            out.flush();
        } catch (Exception ignored) {
        } finally {
            if (!keep) try { s.close(); } catch (Exception ignored) { }
        }
    }

    private static void simple(OutputStream out, int code, String msg) throws IOException {
        byte[] b = msg.getBytes(StandardCharsets.UTF_8);
        out.write(("HTTP/1.1 " + code + " " + msg + "\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: "
                + b.length + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.ISO_8859_1));
        out.write(b);
        out.flush();
    }

    /** Lee la cabecera HTTP hasta la línea en blanco (máx. 16 KB). */
    private static String readHead(InputStream in) throws IOException {
        byte[] b = new byte[16384];
        int n = 0, c;
        while ((c = in.read()) != -1) {
            if (n == b.length) return null;
            b[n++] = (byte) c;
            if (n >= 4 && b[n - 4] == '\r' && b[n - 3] == '\n' && b[n - 2] == '\r' && b[n - 1] == '\n')
                return new String(b, 0, n - 4, StandardCharsets.ISO_8859_1);
        }
        return null;
    }

    static String mime(String p) {
        String l = p.toLowerCase();
        if (l.endsWith(".html")) return "text/html; charset=utf-8";
        if (l.endsWith(".js")) return "application/javascript; charset=utf-8";
        if (l.endsWith(".css")) return "text/css; charset=utf-8";
        if (l.endsWith(".json")) return "application/json; charset=utf-8";
        if (l.endsWith(".webp")) return "image/webp";
        if (l.endsWith(".png")) return "image/png";
        if (l.endsWith(".jpg") || l.endsWith(".jpeg")) return "image/jpeg";
        if (l.endsWith(".svg")) return "image/svg+xml";
        return "application/octet-stream";
    }

    // ================= WEBSOCKET =================

    private void websocket(Socket s, InputStream in, OutputStream out, String key) throws Exception {
        if (key == null) { simple(out, 400, "Bad Request"); s.close(); return; }
        MessageDigest sha = MessageDigest.getInstance("SHA-1");
        String accept = base64(sha.digest((key + WS_GUID).getBytes(StandardCharsets.ISO_8859_1)));
        out.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: "
                + accept + "\r\n\r\n").getBytes(StandardCharsets.ISO_8859_1));
        out.flush();
        s.setSoTimeout(75000); // el escritor manda un ping cada 20 s; si no llega nada en 75 s, se da por perdido

        WsPeer p = new WsPeer(s, out);
        p.startWriter();
        int id = lis.join(p);
        try {
            ByteArrayOutputStream msg = new ByteArrayOutputStream();
            int msgOp = 0;
            while (true) {
                int b0 = in.read();
                if (b0 < 0) break;
                int b1 = readByte(in);
                boolean fin = (b0 & 0x80) != 0;
                int op = b0 & 0x0F;
                long len = b1 & 0x7F;
                if (len == 126) len = (readByte(in) << 8) | readByte(in);
                else if (len == 127) { len = 0; for (int i = 0; i < 8; i++) len = (len << 8) | readByte(in); }
                if (len < 0 || len > MAX_MSG || msg.size() + len > MAX_MSG) break;
                byte[] mask = null;
                if ((b1 & 0x80) != 0) { mask = new byte[4]; readFully(in, mask); }
                byte[] data = new byte[(int) len];
                readFully(in, data);
                if (mask != null) for (int i = 0; i < data.length; i++) data[i] ^= mask[i & 3];

                if (op == 0x8) { p.sendFrame(0x8, new byte[0]); break; }          // cierre
                if (op == 0x9) { p.sendFrame(0xA, data); continue; }               // ping -> pong
                if (op == 0xA) continue;                                           // pong
                if (op == 0x1 || op == 0x2) { msg.reset(); msgOp = op; }
                else if (op != 0x0) break;                                         // opcode desconocido
                msg.write(data);
                if (fin) {
                    if (msgOp == 0x1) lis.message(id, new String(msg.toByteArray(), StandardCharsets.UTF_8));
                    msg.reset();
                }
            }
        } catch (Exception ignored) {
        } finally {
            p.close();
            lis.leave(id);
        }
    }

    private static int readByte(InputStream in) throws IOException {
        int b = in.read();
        if (b < 0) throw new EOFException();
        return b;
    }

    private static void readFully(InputStream in, byte[] b) throws IOException {
        int o = 0;
        while (o < b.length) {
            int n = in.read(b, o, b.length - o);
            if (n < 0) throw new EOFException();
            o += n;
        }
    }

    static byte[] frame(int op, byte[] p) {
        ByteArrayOutputStream b = new ByteArrayOutputStream(p.length + 10);
        b.write(0x80 | op);
        int n = p.length;
        if (n < 126) b.write(n);
        else if (n < 65536) { b.write(126); b.write(n >> 8); b.write(n); }
        else { b.write(127); for (int i = 7; i >= 0; i--) b.write((int) ((long) n >> (8 * i))); }
        b.write(p, 0, n);
        return b.toByteArray();
    }

    /** Conexión WebSocket con su propia cola de escritura (solo escribe el hilo escritor). */
    private static class WsPeer implements Peer {
        private final Socket s;
        private final OutputStream out;
        private final LinkedBlockingQueue<byte[]> q = new LinkedBlockingQueue<>();
        private static final byte[] STOP = new byte[0];
        private volatile boolean open = true;

        WsPeer(Socket s, OutputStream out) { this.s = s; this.out = out; }

        void startWriter() {
            Thread w = new Thread(() -> {
                try {
                    while (open) {
                        byte[] f = q.poll(20, TimeUnit.SECONDS);
                        if (!open || f == STOP) break;
                        if (f == null) f = frame(0x9, new byte[0]);   // ping para que el iPhone no corte
                        out.write(f);
                        if (q.isEmpty()) out.flush();
                    }
                } catch (Exception ignored) { }
                close();
            }, "ws-w");
            w.setDaemon(true);
            w.start();
        }

        void sendFrame(int op, byte[] data) { if (open) q.offer(frame(op, data)); }

        @Override public void send(String text) { sendFrame(0x1, text.getBytes(StandardCharsets.UTF_8)); }

        @Override public void close() {
            if (!open) return;
            open = false;
            q.offer(STOP);
            try { s.close(); } catch (Exception ignored) { }
        }
    }

    // ================= BASE64 (sin depender de la versión de Android) =================

    private static final char[] B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".toCharArray();

    static String base64(byte[] d) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < d.length; i += 3) {
            int b = (d[i] & 0xFF) << 16 | (i + 1 < d.length ? (d[i + 1] & 0xFF) << 8 : 0) | (i + 2 < d.length ? d[i + 2] & 0xFF : 0);
            sb.append(B64[b >> 18 & 63]).append(B64[b >> 12 & 63]);
            sb.append(i + 1 < d.length ? B64[b >> 6 & 63] : '=');
            sb.append(i + 2 < d.length ? B64[b & 63] : '=');
        }
        return sb.toString();
    }
}
