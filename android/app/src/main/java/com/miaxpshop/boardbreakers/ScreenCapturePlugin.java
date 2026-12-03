package com.miaxpshop.boardbreakers;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Base64;
import android.view.PixelCopy;
import android.view.View;
import android.view.Window;
import androidx.annotation.RequiresApi;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;

/**
 * Local Capacitor 8 plugin that captures real in-app WebView frames via Android PixelCopy (API 26+).
 * Zero extra Gradle dependencies, no MediaProjection permission dialog, strict API 26 guard for minSdk 24,
 * single reused HandlerThread torn down in handleOnDestroy(), and guaranteed Bitmap.recycle() in try/finally.
 */
@CapacitorPlugin(name = "ScreenCapture")
public class ScreenCapturePlugin extends Plugin {

    private final Object threadLock = new Object();
    private HandlerThread captureThread;
    private Handler captureHandler;

    private Handler getOrCreateCaptureHandler() {
        synchronized (threadLock) {
            if (captureThread == null || !captureThread.isAlive()) {
                captureThread = new HandlerThread("BoardBreakersPixelCopy");
                captureThread.start();
                captureHandler = new Handler(captureThread.getLooper());
            }
            return captureHandler;
        }
    }

    @Override
    protected void handleOnDestroy() {
        synchronized (threadLock) {
            if (captureThread != null) {
                captureThread.quitSafely();
                captureThread = null;
                captureHandler = null;
            }
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void isSupported(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("supported", Build.VERSION.SDK_INT >= Build.VERSION_CODES.O);
        call.resolve(ret);
    }

    @PluginMethod
    public void captureFrame(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            call.reject("PixelCopy requires Android 8.0 (API 26) or newer.");
            return;
        }

        final Activity activity = getActivity();
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
            call.reject("Activity is not available for screen capture.");
            return;
        }

        final int maxWidth = clampInt(call.getInt("maxWidth", 480), 240, 720);
        final int quality = clampInt(call.getInt("quality", 72), 40, 90);

        activity.runOnUiThread(() -> {
            if (activity.isFinishing() || activity.isDestroyed()) {
                call.reject("Activity destroyed before capture.");
                return;
            }

            final Window window = activity.getWindow();
            if (window == null) {
                call.reject("Window is null.");
                return;
            }

            final View decorView = window.getDecorView();
            if (decorView == null) {
                call.reject("DecorView is null.");
                return;
            }

            final int viewW = decorView.getWidth();
            final int viewH = decorView.getHeight();
            if (viewW <= 0 || viewH <= 0) {
                call.reject("DecorView has invalid dimensions.");
                return;
            }

            final float scale = viewW > maxWidth ? ((float) maxWidth / (float) viewW) : 1.0f;
            final int targetW = Math.max(1, Math.round(viewW * scale));
            final int targetH = Math.max(1, Math.round(viewH * scale));
            final Rect srcRect = new Rect(0, 0, viewW, viewH);

            captureFrameApi26(window, srcRect, targetW, targetH, quality, call);
        });
    }

    @RequiresApi(api = Build.VERSION_CODES.O)
    private void captureFrameApi26(
        Window window,
        Rect srcRect,
        int targetW,
        int targetH,
        int quality,
        PluginCall call
    ) {
        Bitmap bitmap = null;
        try {
            bitmap = Bitmap.createBitmap(targetW, targetH, Bitmap.Config.ARGB_8888);
            final Bitmap finalBitmap = bitmap;
            final Handler handler = getOrCreateCaptureHandler();

            PixelCopy.request(
                window,
                srcRect,
                finalBitmap,
                (int copyResult) -> {
                    try {
                        if (copyResult != PixelCopy.SUCCESS) {
                            call.reject("PixelCopy failed with code: " + copyResult);
                            return;
                        }
                        ByteArrayOutputStream baos = new ByteArrayOutputStream(32 * 1024);
                        boolean ok = finalBitmap.compress(Bitmap.CompressFormat.JPEG, quality, baos);
                        if (!ok) {
                            call.reject("JPEG compression failed.");
                            return;
                        }
                        String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                        JSObject ret = new JSObject();
                        ret.put("dataUrl", "data:image/jpeg;base64," + b64);
                        ret.put("width", targetW);
                        ret.put("height", targetH);
                        call.resolve(ret);
                    } catch (Throwable err) {
                        call.reject("Frame encoding failed: " + err.getMessage());
                    } finally {
                        if (!finalBitmap.isRecycled()) {
                            finalBitmap.recycle();
                        }
                    }
                },
                handler
            );
        } catch (Throwable err) {
            if (bitmap != null && !bitmap.isRecycled()) {
                bitmap.recycle();
            }
            call.reject("PixelCopy request threw: " + err.getMessage());
        }
    }

    private static int clampInt(Integer value, int min, int max) {
        if (value == null) return min;
        return Math.max(min, Math.min(max, value));
    }
}
