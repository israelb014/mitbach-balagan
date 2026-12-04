package io.github.israelb014.mitbachbalagan;

import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Tells the page whether it runs on Android TV. The remote keys themselves arrive as window "tvremote" events (see MainActivity). */
@CapacitorPlugin(name = "TvRemote")
public class TvRemotePlugin extends Plugin {
    @PluginMethod
    public void getInfo(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("tv", MainActivity.isTv(getContext()));
        call.resolve(ret);
    }

    /** TV-mode progress lines ("screen map", "focus ...") for the Android TV emulator test (adb logcat -s MitbachTV). */
    @PluginMethod
    public void log(PluginCall call) {
        Log.i("MitbachTV", call.getString("msg", ""));
        call.resolve();
    }
}
