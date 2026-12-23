package com.manchego.ceporro;

import android.app.Activity;
import android.graphics.Rect;

import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.List;
import java.util.function.Consumer;

/**
 * Avisa de cuándo un plegable está a medio abrir y por dónde se dobla.
 * Usa la biblioteca del fabricante (androidx.window.extensions) por reflexión, porque la APK se compila
 * sin Gradle ni AndroidX. Si el móvil no la trae, sencillamente no avisa de nada.
 */
final class Pliegue {
    interface Oyente { void cambia(boolean medio, int arriba, int abajo); }

    private static final String P = "androidx.window.extensions.";
    private static final int HALF_OPENED = 2;
    private Object componente, consumidor;
    private Method quitar;

    void empieza(Activity act, Oyente oyente) {
        try {
            ClassLoader cl = act.getClassLoader();
            Object ext = Class.forName(P + "WindowExtensionsProvider", true, cl).getMethod("getWindowExtensions").invoke(null);
            if (ext == null) return;
            Object comp = Class.forName(P + "WindowExtensions", true, cl).getMethod("getWindowLayoutComponent").invoke(ext);
            if (comp == null) return;
            Class<?> tipo = Class.forName(P + "layout.WindowLayoutComponent", true, cl);
            Method poner = null;
            for (Method m : tipo.getMethods()) {
                Class<?>[] a = m.getParameterTypes();
                if (!m.getName().equals("addWindowLayoutInfoListener") || a.length != 2 || !a[0].isInstance(act)) continue;
                if (poner == null || a[1] == Consumer.class) poner = m;   // la de java.util está en todas las versiones
            }
            if (poner == null) return;
            Class<?> cons = poner.getParameterTypes()[1];
            Object c;
            if (cons == Consumer.class) c = (Consumer<Object>) info -> lee(info, cl, oyente);
            else c = Proxy.newProxyInstance(cl, new Class<?>[]{cons}, (yo, m, args) -> {
                switch (m.getName()) {
                    case "accept": lee(args[0], cl, oyente); return null;
                    case "equals": return yo == args[0];
                    case "hashCode": return System.identityHashCode(yo);
                    case "toString": return "Pliegue";
                    default: return null;
                }
            });
            poner.invoke(comp, act, c);
            componente = comp; consumidor = c;
            quitar = tipo.getMethod("removeWindowLayoutInfoListener", cons);
        } catch (Throwable ignored) { }   // móvil sin pliegue o biblioteca distinta
    }

    void acaba() {
        try { if (quitar != null) quitar.invoke(componente, consumidor); } catch (Throwable ignored) { }
        quitar = null;
    }

    /** Solo cuenta el doblez horizontal a medio abrir: una mitad arriba y otra abajo. */
    private static void lee(Object info, ClassLoader cl, Oyente oyente) {
        try {
            Class<?> fold = Class.forName(P + "layout.FoldingFeature", true, cl);
            List<?> rasgos = (List<?>) Class.forName(P + "layout.WindowLayoutInfo", true, cl).getMethod("getDisplayFeatures").invoke(info);
            for (Object f : rasgos) {
                if (!fold.isInstance(f)) continue;
                Rect r = (Rect) fold.getMethod("getBounds").invoke(f);
                int estado = (Integer) fold.getMethod("getState").invoke(f);
                if (estado == HALF_OPENED && r.right - r.left > r.bottom - r.top && r.top > 0) { oyente.cambia(true, r.top, r.bottom); return; }
            }
            oyente.cambia(false, 0, 0);
        } catch (Throwable ignored) { }
    }
}
