package app.mafiabazi.shell;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.media.MediaRecorder;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;

@CapacitorPlugin(
    name = "MafiaShell",
    permissions = { @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "microphone") }
)
public class MafiaShellPlugin extends Plugin {
    private static final String PREFS = "mafia_shell_secure";
    private static final String TOKEN_KEY = "refresh-token";
    private static final long MAX_MS = 24_000;

    private SharedPreferences securePrefs;
    private MediaRecorder recorder;
    private File file;
    private long startedAt;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable meter = new Runnable() {
        @Override
        public void run() {
            MediaRecorder current = recorder;
            if (current == null) return;
            if (System.currentTimeMillis() - startedAt >= MAX_MS) {
                handler.removeCallbacks(this);
                try {
                    current.stop();
                } catch (RuntimeException ignored) {
                    // The clip can already be stopped when the page calls stop at the same moment.
                }
                return;
            }
            int amp = current.getMaxAmplitude();
            double db = amp <= 0 ? -160d : 20d * Math.log10(amp / 32767d);
            JSObject data = new JSObject();
            data.put("db", db);
            notifyListeners("level", data);
            handler.postDelayed(this, 100);
        }
    };

    @PluginMethod
    public void storeRefreshToken(PluginCall call) {
        String token = call.getString("token", "");
        if (token == null || token.isEmpty()) {
            call.reject("Missing token");
            return;
        }
        try {
            prefs().edit().putString(TOKEN_KEY, token).apply();
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not store the session");
        }
    }

    @PluginMethod
    public void readRefreshToken(PluginCall call) {
        JSObject result = new JSObject();
        try {
            result.put("token", prefs().getString(TOKEN_KEY, ""));
        } catch (Exception error) {
            result.put("token", "");
        }
        call.resolve(result);
    }

    @PluginMethod
    public void clearRefreshToken(PluginCall call) {
        try {
            prefs().edit().remove(TOKEN_KEY).apply();
        } catch (Exception ignored) {
            // A missing store still counts as logged out.
        }
        call.resolve();
    }

    @PluginMethod
    public void startRecording(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "micPermissionCallback");
            return;
        }
        startRecorder(call);
    }

    @PermissionCallback
    private void micPermissionCallback(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            startRecorder(call);
        } else {
            call.reject("Microphone permission denied");
        }
    }

    @PluginMethod
    public void stopRecording(PluginCall call) {
        call.resolve(finishRecording());
    }

    private void startRecorder(PluginCall call) {
        handler.removeCallbacks(meter);
        releaseRecorder();
        try {
            File next = new File(getContext().getCacheDir(), "mafia-speech-" + System.currentTimeMillis() + ".m4a");
            if (next.exists() && !next.delete()) {
                call.reject("Could not start the microphone");
                return;
            }
            MediaRecorder created = new MediaRecorder();
            created.setAudioSource(MediaRecorder.AudioSource.MIC);
            created.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            created.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            created.setAudioSamplingRate(44100);
            created.setAudioChannels(1);
            created.setAudioEncodingBitRate(64000);
            created.setOutputFile(next.getAbsolutePath());
            created.prepare();
            created.start();
            recorder = created;
            file = next;
            startedAt = System.currentTimeMillis();
            handler.postDelayed(meter, 100);
            call.resolve();
        } catch (Exception error) {
            releaseRecorder();
            call.reject("Could not start the microphone");
        }
    }

    private JSObject finishRecording() {
        handler.removeCallbacks(meter);
        MediaRecorder current = recorder;
        File currentFile = file;
        recorder = null;
        file = null;
        if (current != null) {
            try {
                current.stop();
            } catch (RuntimeException ignored) {
                // stop() throws when the clip is too short to contain a frame.
            }
            current.release();
        }
        JSObject result = new JSObject();
        result.put("mime", "audio/mp4");
        result.put("base64", currentFile == null ? "" : readBase64(currentFile));
        if (currentFile != null) currentFile.delete();
        return result;
    }

    private void releaseRecorder() {
        if (recorder != null) {
            try {
                recorder.release();
            } catch (Exception ignored) {
                // already released
            }
            recorder = null;
        }
        if (file != null) {
            file.delete();
            file = null;
        }
    }

    private String readBase64(File source) {
        try (FileInputStream input = new FileInputStream(source)) {
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int read;
            while ((read = input.read(buffer)) != -1) output.write(buffer, 0, read);
            return Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP);
        } catch (IOException error) {
            return "";
        }
    }

    private SharedPreferences prefs() throws Exception {
        if (securePrefs != null) return securePrefs;
        Context context = getContext();
        MasterKey masterKey = new MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build();
        securePrefs = EncryptedSharedPreferences.create(
            context,
            PREFS,
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        );
        return securePrefs;
    }
}
