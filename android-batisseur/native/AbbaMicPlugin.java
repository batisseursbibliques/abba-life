package org.batisseursbibliques.abba;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.Set;

/**
 * Dictée vocale (finances).
 * - demarrer / arreter : écoute CONTINUE. La reconnaissance est relancée toute seule après chaque pause ;
 *   elle ne s'arrête que lorsque la personne appuie sur « Terminer » (ou quitte l'application).
 *   Événements envoyés à la page : "texte" (morceau reconnu), "partiel" (ce qui se dit en ce moment), "etat", "erreur".
 * - dicter : ancien écran de dictée de Google (une seule phrase), gardé en secours.
 */
@CapacitorPlugin(name = "AbbaMic", permissions = { @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "micro") })
public class AbbaMicPlugin extends Plugin {

    private final Handler h = new Handler(Looper.getMainLooper());
    private SpeechRecognizer sr;
    private Intent intentEcoute;
    private boolean actif = false;
    private int erreursDeSuite = 0;
    private final Set<Integer> coupes = new HashSet<>();

    // ---------- écoute continue ----------

    @PluginMethod
    public void demarrer(PluginCall call) {
        if (getPermissionState("micro") != PermissionState.GRANTED) {
            requestPermissionForAlias("micro", call, "retourPermission");
            return;
        }
        lancerSession(call);
    }

    @PermissionCallback
    private void retourPermission(PluginCall call) {
        if (getPermissionState("micro") == PermissionState.GRANTED) lancerSession(call);
        else call.reject("permission");
    }

    private void lancerSession(final PluginCall call) {
        if (!SpeechRecognizer.isRecognitionAvailable(getContext())) { call.reject("indisponible"); return; }
        final String langue = call.getString("langue", "fr-FR");
        getActivity().runOnUiThread(new Runnable() {
            @Override public void run() {
                try {
                    detruire();
                    intentEcoute = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    intentEcoute.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                    intentEcoute.putExtra(RecognizerIntent.EXTRA_LANGUAGE, langue);
                    intentEcoute.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                    intentEcoute.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                    intentEcoute.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
                    // Pauses plus tolérantes (certains téléphones en tiennent compte)
                    intentEcoute.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 6000L);
                    intentEcoute.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 5000L);
                    intentEcoute.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 8000L);
                    actif = true; erreursDeSuite = 0;
                    couperSons(true);
                    ecouter();
                    call.resolve();
                } catch (Exception e) {
                    actif = false; couperSons(false);
                    call.reject("erreur");
                }
            }
        });
    }

    private void ecouter() {
        if (!actif) return;
        try {
            if (sr == null) {
                sr = SpeechRecognizer.createSpeechRecognizer(getContext());
                sr.setRecognitionListener(new RecognitionListener() {
                    @Override public void onReadyForSpeech(Bundle p) { }
                    @Override public void onBeginningOfSpeech() { erreursDeSuite = 0; }
                    @Override public void onRmsChanged(float rms) { }
                    @Override public void onBufferReceived(byte[] b) { }
                    @Override public void onEndOfSpeech() { }
                    @Override public void onEvent(int t, Bundle b) { }

                    @Override public void onPartialResults(Bundle b) {
                        ArrayList<String> r = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        if (r != null && !r.isEmpty()) {
                            JSObject o = new JSObject(); o.put("texte", r.get(0)); notifyListeners("partiel", o);
                        }
                    }

                    @Override public void onResults(Bundle b) {
                        ArrayList<String> r = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        if (r != null && !r.isEmpty() && r.get(0) != null && !r.get(0).trim().isEmpty()) {
                            JSObject o = new JSObject(); o.put("texte", r.get(0)); notifyListeners("texte", o);
                        }
                        relancer(80);   // la personne n'a pas fini : on réécoute tout de suite
                    }

                    @Override public void onError(int code) {
                        if (!actif) return;
                        if (code == SpeechRecognizer.ERROR_NO_MATCH || code == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) { relancer(80); return; }
                        if (code == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) { arretAvecErreur("permission"); return; }
                        if (code == SpeechRecognizer.ERROR_NETWORK || code == SpeechRecognizer.ERROR_NETWORK_TIMEOUT) {
                            erreursDeSuite++;
                            if (erreursDeSuite >= 3) { arretAvecErreur("reseau"); return; }
                            relancer(500); return;
                        }
                        erreursDeSuite++;
                        if (erreursDeSuite >= 6) { arretAvecErreur("micro"); return; }
                        try { if (sr != null) sr.cancel(); } catch (Exception ignore) { }
                        relancer(350);
                    }
                });
            }
            sr.startListening(intentEcoute);
        } catch (Exception e) {
            arretAvecErreur("micro");
        }
    }

    private void relancer(long ms) {
        if (!actif) return;
        h.postDelayed(new Runnable() { @Override public void run() { ecouter(); } }, ms);
    }

    private void arretAvecErreur(String type) {
        JSObject o = new JSObject(); o.put("type", type); notifyListeners("erreur", o);
        arreterTout();
    }

    @PluginMethod
    public void arreter(final PluginCall call) {
        getActivity().runOnUiThread(new Runnable() {
            @Override public void run() { arreterTout(); call.resolve(); }
        });
    }

    private void arreterTout() {
        boolean etait = actif;
        actif = false;
        h.removeCallbacksAndMessages(null);
        detruire();
        couperSons(false);
        if (etait) { JSObject o = new JSObject(); o.put("etat", "arret"); notifyListeners("etat", o); }
    }

    private void detruire() {
        try { if (sr != null) { sr.cancel(); sr.destroy(); } } catch (Exception ignore) { }
        sr = null;
    }

    // Les petits bips d'Android au début et à la fin de chaque écoute sont coupés pendant la dictée, puis rétablis
    private void couperSons(boolean couper) {
        try {
            AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            int[] flux = { AudioManager.STREAM_NOTIFICATION, AudioManager.STREAM_SYSTEM, AudioManager.STREAM_MUSIC };
            for (int s : flux) {
                if (couper) {
                    if (!am.isStreamMute(s)) { am.adjustStreamVolume(s, AudioManager.ADJUST_MUTE, 0); coupes.add(s); }
                } else if (coupes.contains(s)) {
                    am.adjustStreamVolume(s, AudioManager.ADJUST_UNMUTE, 0);
                }
            }
            if (!couper) coupes.clear();
        } catch (Exception ignore) { }
    }

    @Override
    protected void handleOnPause() {
        // L'application passe en arrière-plan : le micro ne reste jamais ouvert en cachette
        if (actif) arreterTout();
        super.handleOnPause();
    }

    @Override
    protected void handleOnDestroy() {
        arreterTout();
        super.handleOnDestroy();
    }

    // ---------- ancien écran de dictée (secours) ----------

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
