package org.batisseursbibliques.abba;

import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final String PREFS = "abba_pannes";
    private static long dernierArret = 0;
    private static int arretsRapproches = 0;
    private static boolean journalPose = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        poserJournal();
        registerPlugin(AbbaVoixPlugin.class);
        super.onCreate(savedInstanceState);
        getBridge().addWebViewListener(new WebViewListener() {
            // Android coupe le moteur d'affichage (mémoire pleine, plantage) : sans ceci, toute l'application se ferme.
            @Override
            public boolean onRenderProcessGone(WebView vue, RenderProcessGoneDetail detail) {
                boolean plantage = Build.VERSION.SDK_INT >= 26 && detail.didCrash();
                noter((plantage ? "moteur d'affichage plante" : "moteur d'affichage coupe par Android (memoire)") + " | page : " + adresse(vue));
                long maintenant = System.currentTimeMillis();
                arretsRapproches = maintenant - dernierArret < 60000 ? arretsRapproches + 1 : 1;
                dernierArret = maintenant;
                if (arretsRapproches > 3) finish();   // jamais de boucle sans fin
                else recreate();                      // l'application revient à l'accueil au lieu de se fermer
                return true;
            }

            @Override
            public void onPageLoaded(WebView vue) { montrer(vue); }
        });
    }

    private String adresse(WebView vue) {
        try { return String.valueOf(vue.getUrl()); } catch (Exception e) { return "?"; }
    }

    private void noter(String texte) {
        try {
            String info = texte + " | Android " + Build.VERSION.RELEASE + " | " + Build.MANUFACTURER + " " + Build.MODEL;
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("panne", info).commit();
        } catch (Exception ignore) { }
    }

    // Toute autre panne de l'application est aussi notée, pour être affichée au prochain lancement.
    private void poserJournal() {
        if (journalPose) return;
        journalPose = true;
        final Thread.UncaughtExceptionHandler suite = Thread.getDefaultUncaughtExceptionHandler();
        final android.content.Context appli = getApplicationContext();
        Thread.setDefaultUncaughtExceptionHandler((fil, erreur) -> {
            try {
                String trace = Log.getStackTraceString(erreur);
                if (trace.length() > 900) trace = trace.substring(0, 900);
                appli.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("panne", trace + " | Android " + Build.VERSION.RELEASE + " | " + Build.MODEL).commit();
            } catch (Exception ignore) { }
            if (suite != null) suite.uncaughtException(fil, erreur);
        });
    }

    private void montrer(WebView vue) {
        try {
            SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
            String info = p.getString("panne", null);
            if (info == null) return;
            p.edit().remove("panne").apply();
            vue.evaluateJavascript("(function(t){var b=document.createElement('div');b.style.cssText='position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483647;background:#14246b;color:#fff;border:2px solid #e8b93c;border-radius:12px;padding:12px;font:13px/1.4 system-ui;max-height:45vh;overflow:auto';" +
                "b.textContent='L\\u2019application a red\\u00e9marr\\u00e9 apr\\u00e8s un arr\\u00eat. Fais une capture de ce message et envoie-la : '+t;" +
                "var x=document.createElement('button');x.textContent='Fermer';x.style.cssText='display:block;margin-top:8px;padding:8px 16px';x.onclick=function(){b.remove()};b.appendChild(x);document.body.appendChild(b)})(" + JSONObject.quote(info) + ")", null);
        } catch (Exception ignore) { }
    }

    // La page continue de tourner (événements de lecture, passage au chapitre suivant) même écran éteint.
    @Override
    public void onPause() {
        super.onPause();
        try { getBridge().getWebView().resumeTimers(); } catch (Exception ignore) { }
    }

    @Override
    public void onStop() {
        super.onStop();
        try { getBridge().getWebView().resumeTimers(); } catch (Exception ignore) { }
    }
}
