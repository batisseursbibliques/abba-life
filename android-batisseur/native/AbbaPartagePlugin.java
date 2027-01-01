package org.batisseursbibliques.abba;

import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;

import androidx.core.content.FileProvider;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;

/* Envoie un fichier (image ou PDF d'une facture) par le partage du téléphone. Toute erreur est renvoyée à la page. */
@CapacitorPlugin(name = "AbbaPartage")
public class AbbaPartagePlugin extends Plugin {

    @PluginMethod
    public void partager(PluginCall call) {
        try {
            String nom = call.getString("nom", "document");
            String type = call.getString("type", "application/octet-stream");
            String donnees = call.getString("donnees");
            if (donnees == null || donnees.isEmpty()) { call.reject("fichier vide"); return; }
            File dossier = new File(getContext().getCacheDir(), "partage");
            if (!dossier.exists() && !dossier.mkdirs()) { call.reject("dossier impossible"); return; }
            File fichier = new File(dossier, nom.replaceAll("[^A-Za-z0-9._-]", "_"));
            try (FileOutputStream sortie = new FileOutputStream(fichier)) {
                sortie.write(Base64.decode(donnees, Base64.DEFAULT));
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", fichier);
            Intent envoi = new Intent(Intent.ACTION_SEND);
            envoi.setType(type);
            envoi.putExtra(Intent.EXTRA_STREAM, uri);
            envoi.setClipData(ClipData.newRawUri("", uri));
            envoi.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(envoi, null));
            call.resolve();
        } catch (Exception e) {
            call.reject("partage : " + e.getMessage());
        }
    }
}
