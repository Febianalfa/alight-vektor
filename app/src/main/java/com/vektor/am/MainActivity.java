package com.vektor.am;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.widget.Toast;
import java.io.OutputStream;

public class MainActivity extends Activity {
    private static final int PICK = 1, SAVE = 2;
    private ValueCallback<Uri[]> chooser;
    private byte[] pending;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        WebView web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
                startActivityForResult(i, PICK);
                return true;
            }
        });
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    class Bridge {
        @JavascriptInterface public void save(final String name, final String data) {
            ask(name, "application/octet-stream", data.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        }
        @JavascriptInterface public void saveImage(final String name, final String base64) {
            ask(name, "image/png", android.util.Base64.decode(base64, android.util.Base64.DEFAULT));
        }
        private void ask(final String name, final String type, final byte[] bytes) {
            runOnUiThread(() -> {
                pending = bytes;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType(type).putExtra(Intent.EXTRA_TITLE, name);
                startActivityForResult(i, SAVE);
            });
        }
    }

    @Override protected void onActivityResult(int req, int res, Intent d) {
        Uri uri = (res == RESULT_OK && d != null) ? d.getData() : null;
        if (req == PICK && chooser != null) {
            chooser.onReceiveValue(uri == null ? null : new Uri[]{uri});
            chooser = null;
        } else if (req == SAVE && uri != null && pending != null) {
            try (OutputStream o = getContentResolver().openOutputStream(uri)) {
                o.write(pending);
                Toast.makeText(this, "Tersimpan", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "Gagal menyimpan: " + e.getMessage(), Toast.LENGTH_LONG).show();
            }
        }
    }
}
