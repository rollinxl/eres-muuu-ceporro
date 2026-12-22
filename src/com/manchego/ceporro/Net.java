package com.manchego.ceporro;

import android.content.Context;
import android.net.wifi.WifiManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.BufferedWriter;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Red local sencilla:
 *  - El anfitrión abre un servidor TCP (líneas JSON) y anuncia la sala por UDP broadcast cada segundo.
 *  - Los invitados escuchan los anuncios, eligen sala y se conectan por TCP.
 * Toda la lógica del juego vive en JavaScript; aquí solo se mueven mensajes.
 */
class Net {
    static final int TCP_PORT = 47800;
    static final int UDP_PORT = 47802;
    static final int WEB_PORT = 47801;   // juego por la wifi para iPhone (Safari)
    static final String MAGIC = "CEPORRO1";

    private final MainActivity act;
    private WifiManager.MulticastLock mlock;

    // --- anfitrión ---
    private volatile ServerSocket server;
    private volatile String roomName;
    private final Map<Integer, WebServer.Peer> clients = new ConcurrentHashMap<>();
    private volatile WebServer web;
    private final AtomicInteger nextId = new AtomicInteger(1);

    // --- invitado ---
    private volatile Conn hostConn;
    private volatile int connectGen = 0;

    // --- descubrimiento ---
    private volatile DatagramSocket discSock;

    Net(MainActivity act) {
        this.act = act;
        try {
            WifiManager wm = (WifiManager) act.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) { mlock = wm.createMulticastLock("ceporro"); mlock.setReferenceCounted(false); }
        } catch (Exception ignored) { }
    }

    private void ev(String type, Object... kv) {
        try {
            JSONObject o = new JSONObject();
            o.put("type", type);
            for (int i = 0; i + 1 < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]);
            act.emit(o);
        } catch (Exception ignored) { }
    }

    /** Una conexión TCP con hilo lector y cola de escritura propia. */
    private class Conn implements WebServer.Peer {
        final Socket s;
        final int id;
        final LinkedBlockingQueue<String> q = new LinkedBlockingQueue<>();
        volatile boolean open = true;
        BufferedWriter w;

        Conn(Socket s, int id) { this.s = s; this.id = id; }

        void start(final boolean asHost) {
            try {
                s.setTcpNoDelay(true);
                s.setKeepAlive(true);
                w = new BufferedWriter(new OutputStreamWriter(s.getOutputStream(), StandardCharsets.UTF_8));
            } catch (Exception e) { close(); return; }
            Thread writer = new Thread(() -> {
                try {
                    while (open) {
                        String line = q.take();
                        if (!open) break;
                        w.write(line);
                        w.write('\n');
                        if (q.isEmpty()) w.flush();
                    }
                } catch (Exception e) { close(); }
            }, "w" + id);
            writer.setDaemon(true);
            writer.start();
            Thread reader = new Thread(() -> {
                try {
                    BufferedReader r = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.UTF_8), 65536);
                    String line;
                    while (open && (line = r.readLine()) != null) {
                        if (line.isEmpty()) continue;
                        if (asHost) ev("clientMsg", "cid", id, "data", line);
                        else ev("msg", "data", line);
                    }
                } catch (Exception ignored) { }
                close();
            }, "r" + id);
            reader.setDaemon(true);
            reader.start();
        }

        @Override public void send(String line) { if (open) q.offer(line); }

        @Override public void close() {
            boolean was;
            synchronized (this) { was = open; open = false; }
            q.offer("");
            try { s.close(); } catch (Exception ignored) { }
            if (!was) return;
            if (clients.remove(id) != null) ev("clientLeave", "cid", id);
            if (hostConn == this) { hostConn = null; ev("disconnected"); }
        }
    }

    // ================= ANFITRIÓN =================

    /** Cambia el nombre que se anuncia por la wifi sin echar a nadie. */
    void setRoom(String room) { roomName = room; }

    synchronized void startHost(String room) {
        stopHost();
        roomName = room;
        try {
            ServerSocket ss = new ServerSocket();
            ss.setReuseAddress(true);
            ss.bind(new InetSocketAddress(TCP_PORT));
            server = ss;
        } catch (Exception e) {
            ev("hostError", "error", String.valueOf(e.getMessage()));
            return;
        }
        final ServerSocket ss = server;
        Thread acc = new Thread(() -> {
            while (!ss.isClosed()) {
                try {
                    Socket s = ss.accept();
                    int id = nextId.getAndIncrement();
                    Conn c = new Conn(s, id);
                    clients.put(id, c);
                    c.start(true);
                    ev("clientJoin", "cid", id);
                } catch (Exception e) { if (ss.isClosed()) break; }
            }
        }, "accept");
        acc.setDaemon(true);
        acc.start();

        // servidor web para los iPhone: sirve el juego y habla por WebSocket
        WebServer ws = new WebServer(WEB_PORT, path -> act.getAssets().open(path), new WebServer.Listener() {
            @Override public int join(WebServer.Peer p) {
                int id = nextId.getAndIncrement();
                clients.put(id, p);
                ev("clientJoin", "cid", id);
                return id;
            }
            @Override public void message(int id, String text) { ev("clientMsg", "cid", id, "data", text); }
            @Override public void leave(int id) { if (clients.remove(id) != null) ev("clientLeave", "cid", id); }
        });
        try { ws.start(); web = ws; } catch (Exception e) { web = null; } // sin web, los Android siguen pudiendo jugar

        if (mlock != null) try { mlock.acquire(); } catch (Exception ignored) { }
        Thread beacon = new Thread(() -> {
            DatagramSocket ds = null;
            try {
                ds = new DatagramSocket();
                ds.setBroadcast(true);
                while (server == ss && !ss.isClosed()) {
                    byte[] b = (MAGIC + "|" + TCP_PORT + "|" + roomName).getBytes(StandardCharsets.UTF_8);
                    for (InetAddress a : broadcastAddrs()) {
                        try { ds.send(new DatagramPacket(b, b.length, a, UDP_PORT)); } catch (Exception ignored) { }
                    }
                    Thread.sleep(1000);
                }
            } catch (Exception ignored) {
            } finally { if (ds != null) ds.close(); }
        }, "beacon");
        beacon.setDaemon(true);
        beacon.start();

        ev("hosting", "ips", localIps(), "port", TCP_PORT, "webPort", web != null ? WEB_PORT : 0);
    }

    synchronized void stopHost() {
        ServerSocket ss = server;
        server = null;
        if (ss != null) try { ss.close(); } catch (Exception ignored) { }
        WebServer ws = web;
        web = null;
        if (ws != null) ws.stop();
        for (WebServer.Peer c : new ArrayList<>(clients.values())) c.close();
        clients.clear();
    }

    void sendTo(int cid, String data) {
        WebServer.Peer c = clients.get(cid);
        if (c != null) c.send(data);
    }

    void broadcast(String data) {
        for (WebServer.Peer c : clients.values()) c.send(data);
    }

    // ================= INVITADO =================

    void connect(final String ip, final int port) {
        disconnect();
        final int gen = ++connectGen;
        new Thread(() -> {
            try {
                Socket s = new Socket();
                s.connect(new InetSocketAddress(ip, port > 0 ? port : TCP_PORT), 5000);
                if (gen != connectGen) { s.close(); return; }
                Conn c = new Conn(s, 0);
                hostConn = c;
                c.start(false);
                ev("connected", "ip", ip, "port", port > 0 ? port : TCP_PORT);
            } catch (Exception e) {
                if (gen == connectGen) ev("connectError", "error", String.valueOf(e.getMessage()));
            }
        }, "connect").start();
    }

    void sendToHost(String data) {
        Conn c = hostConn;
        if (c != null) c.send(data);
    }

    void disconnect() {
        connectGen++;
        Conn c = hostConn;
        hostConn = null;
        if (c != null) { c.open = false; try { c.s.close(); } catch (Exception ignored) { } }
    }

    // ================= DESCUBRIMIENTO =================

    synchronized void startDiscovery() {
        stopDiscovery();
        if (mlock != null) try { mlock.acquire(); } catch (Exception ignored) { }
        final DatagramSocket ds;
        try {
            ds = new DatagramSocket(null);
            ds.setReuseAddress(true);
            ds.setBroadcast(true);
            ds.bind(new InetSocketAddress(UDP_PORT));
            ds.setSoTimeout(1000);
            discSock = ds;
        } catch (Exception e) {
            ev("rooms", "list", new JSONArray(), "error", String.valueOf(e.getMessage()));
            return;
        }
        Thread t = new Thread(() -> {
            Map<String, Object[]> rooms = new HashMap<>(); // ip -> {name, port, seenMillis}
            byte[] buf = new byte[1024];
            long lastEmit = 0;
            while (discSock == ds && !ds.isClosed()) {
                try {
                    DatagramPacket p = new DatagramPacket(buf, buf.length);
                    ds.receive(p);
                    String msg = new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8);
                    String[] parts = msg.split("\\|", 3);
                    if (parts.length == 3 && MAGIC.equals(parts[0])) {
                        String ip = p.getAddress().getHostAddress();
                        rooms.put(ip, new Object[]{parts[2], Integer.parseInt(parts[1]), System.currentTimeMillis()});
                    }
                } catch (SocketTimeoutException ignored) {
                } catch (Exception e) { if (ds.isClosed()) break; }
                long now = System.currentTimeMillis();
                if (now - lastEmit > 800) {
                    lastEmit = now;
                    JSONArray arr = new JSONArray();
                    Iterator<Map.Entry<String, Object[]>> it = rooms.entrySet().iterator();
                    while (it.hasNext()) {
                        Map.Entry<String, Object[]> e = it.next();
                        if (now - (Long) e.getValue()[2] > 4000) { it.remove(); continue; }
                        try {
                            JSONObject o = new JSONObject();
                            o.put("ip", e.getKey());
                            o.put("name", e.getValue()[0]);
                            o.put("port", e.getValue()[1]);
                            arr.put(o);
                        } catch (Exception ignored) { }
                    }
                    ev("rooms", "list", arr);
                }
            }
        }, "discovery");
        t.setDaemon(true);
        t.start();
    }

    synchronized void stopDiscovery() {
        DatagramSocket ds = discSock;
        discSock = null;
        if (ds != null) ds.close();
    }

    // ================= UTILIDADES =================

    private List<InetAddress> broadcastAddrs() {
        List<InetAddress> out = new ArrayList<>();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InterfaceAddress ia : ni.getInterfaceAddresses()) {
                    InetAddress b = ia.getBroadcast();
                    if (b != null && !out.contains(b)) out.add(b);
                }
            }
        } catch (Exception ignored) { }
        try { out.add(InetAddress.getByName("255.255.255.255")); } catch (Exception ignored) { }
        return out;
    }

    String localIps() {
        StringBuilder sb = new StringBuilder();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                String n = ni.getName();
                if (n.startsWith("rmnet") || n.startsWith("dummy") || n.startsWith("tun")) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (a instanceof Inet4Address && !a.isLoopbackAddress()) {
                        if (sb.length() > 0) sb.append(", ");
                        sb.append(a.getHostAddress());
                    }
                }
            }
        } catch (Exception ignored) { }
        return sb.toString();
    }

    void shutdown() {
        stopDiscovery();
        stopHost();
        disconnect();
        if (mlock != null) try { mlock.release(); } catch (Exception ignored) { }
    }
}
