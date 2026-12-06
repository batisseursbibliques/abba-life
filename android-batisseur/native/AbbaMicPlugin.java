package org.batisseursbibliques.abba;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.speech.RecognizerIntent;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;

/**
 * Dictée vocale (finances) : ouvre la reconnaissance vocale du téléphone (celle de Google) et rend le texte dicté.
 * L'écran de dictée est celui d'Android : l'application n'a donc pas besoin de la permission « micro ».
 */
@CapacitorPlugin(name = "AbbaMic")
public class AbbaMicPlugin extends Plugin {

    @PluginMethod
    public void dicter(PluginCall call) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, call.getString("langue", "fr-FR"));
        i.putExtra(RecognizerIntent.EXTRA_PROMPT, call.getString("invite", "Parle…"));
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        try {
            startActivityForResult(call, i, "resultat");
        } catch (ActivityNotFoundException e) {
            call.reject("indisponible");
        } catch (Exception e) {
            call.reject("erreur");
        }
    }

    @ActivityCallback
    private void resultat(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject o = new JSObject();
        String texte = "";
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            ArrayList<String> r = result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (r != null && !r.isEmpty()) texte = r.get(0);
        } else {
            o.put("annule", true);
        }
        o.put("texte", texte);
        call.resolve(o);
    }
}
