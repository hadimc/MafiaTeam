package com.codaze.app.mafia;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;
import java.lang.reflect.Method;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Before the bridge creates the WebView, so Android 14 and earlier
        // get the same system-bar insets as Android 15.
        enableEdgeToEdge();
        super.onCreate(savedInstanceState);
        ViewCompat.requestApplyInsets(getWindow().getDecorView());
    }

    /**
     * Edge-to-edge without the window color calls Android 15 deprecated.
     * Those calls remain only for older releases, where the bars are otherwise opaque.
     */
    private void enableEdgeToEdge() {
        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowManager.LayoutParams attrs = window.getAttributes();
            attrs.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
            window.setAttributes(attrs);
        }
        if (Build.VERSION.SDK_INT < 35) {
            // Reflect so the release dex does not reference the Android 15
            // deprecated Window color methods. Android 15 keeps the bars transparent.
            setBarColor(window, "setStatusBarColor");
            setBarColor(window, "setNavigationBarColor");
        }
    }

    private static void setBarColor(Window window, String methodName) {
        try {
            Method method = Window.class.getMethod(methodName, int.class);
            method.invoke(window, Color.TRANSPARENT);
        } catch (ReflectiveOperationException ignored) {
            // Older window colors are a best effort. Edge-to-edge still applies.
        }
    }
}
