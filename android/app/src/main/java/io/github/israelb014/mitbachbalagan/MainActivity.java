package io.github.israelb014.mitbachbalagan;

import android.app.UiModeManager;
import android.content.Context;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.os.Bundle;
import android.view.InputDevice;
import android.view.KeyEvent;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(TvRemotePlugin.class);
        super.onCreate(savedInstanceState);
        if (isTv(this)) {
            // Android TV: landscape only, full screen (no status / navigation bars)
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            hideSystemBars();
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && isTv(this)) hideSystemBars();
    }

    private void hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.hide(WindowInsetsCompat.Type.systemBars());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }

    static boolean isTv(Context ctx) {
        UiModeManager ui = (UiModeManager) ctx.getSystemService(Context.UI_MODE_SERVICE);
        if (ui != null && ui.getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION) return true;
        PackageManager pm = ctx.getPackageManager();
        return pm.hasSystemFeature(PackageManager.FEATURE_LEANBACK) || pm.hasSystemFeature("android.software.leanback_only");
    }

    /** Remote keys are the TV remote's D-pad, OK and Back. Gamepads and real (alphabetic) keyboards are not remotes. */
    static String remoteKeyName(KeyEvent ev) {
        String name;
        switch (ev.getKeyCode()) {
            case KeyEvent.KEYCODE_DPAD_UP: name = "up"; break;
            case KeyEvent.KEYCODE_DPAD_DOWN: name = "down"; break;
            case KeyEvent.KEYCODE_DPAD_LEFT: name = "left"; break;
            case KeyEvent.KEYCODE_DPAD_RIGHT: name = "right"; break;
            case KeyEvent.KEYCODE_DPAD_CENTER: name = "ok"; break;
            case KeyEvent.KEYCODE_ENTER: name = "ok"; break;
            case KeyEvent.KEYCODE_BACK: name = "back"; break;
            default: return null;
        }
        if (fromGamepad(ev)) return null;
        InputDevice d = ev.getDevice();
        // a real keyboard keeps its normal path (arrows / Enter reach the web page as keyboard keys)
        if (d != null && !d.isVirtual() && d.getKeyboardType() == InputDevice.KEYBOARD_TYPE_ALPHABETIC && ev.getKeyCode() != KeyEvent.KEYCODE_BACK) return null;
        return name;
    }

    static boolean fromGamepad(KeyEvent ev) {
        int src = ev.getSource();
        if ((src & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD || (src & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK) return true;
        InputDevice d = ev.getDevice();
        return d != null && (d.supportsSource(InputDevice.SOURCE_GAMEPAD) || d.supportsSource(InputDevice.SOURCE_JOYSTICK));
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent ev) {
        // A gamepad's B / Circle falls back to BACK when nothing used it: swallow that, so a controller
        // button never closes the game (the button itself already reached the page's Gamepad API).
        if (ev.getKeyCode() == KeyEvent.KEYCODE_BACK && fromGamepad(ev)) return true;
        String name = remoteKeyName(ev);
        if (name == null) return super.dispatchKeyEvent(ev); // gamepads, keyboards, everything else: untouched
        int action = ev.getAction();
        if ((action == KeyEvent.ACTION_DOWN || action == KeyEvent.ACTION_UP) && getBridge() != null) {
            String act = action == KeyEvent.ACTION_DOWN ? "down" : "up";
            getBridge().triggerWindowJSEvent("tvremote", "{\"key\":\"" + name + "\",\"action\":\"" + act + "\",\"repeat\":" + ev.getRepeatCount() + "}");
        }
        return true; // consumed: the default Back (exit) and the WebView's own D-pad handling never run
    }
}
