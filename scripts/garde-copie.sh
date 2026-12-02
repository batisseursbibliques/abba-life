#!/usr/bin/env bash
# Garde-fou de publication : à lancer DANS le clone d'abba-gestion, avec le dossier de l'application en argument.
# Refuse de publier si la copie publiée a été modifiée directement dans Gestion depuis la dernière publication
# automatique : publier effacerait ces modifications. Il faut d'abord les reporter dans le dépôt de l'application.
set -u
D="${1:?dossier manquant, exemple public/abba-life}"
LAST_AUTO=$(git log -1 --format=%H --grep='publication automatique' -- "$D" 2>/dev/null || true)
if [ -z "$LAST_AUTO" ]; then
  echo "Garde : aucune publication automatique précédente pour $D (première publication) — rien à comparer."
  exit 0
fi
MANUAL=$(git log "$LAST_AUTO..HEAD" --format='  %h  %an : %s' -- "$D" 2>/dev/null || true)
if [ -n "$MANUAL" ]; then
  echo "::error title=Publication arrêtée par sécurité::La copie $D dans abba-gestion a été modifiée directement, hors publication automatique. Publier maintenant effacerait ces modifications. Reporte-les d’abord dans le dépôt de l’application, puis relance la publication."
  echo "Modifications directes trouvées :"
  echo "$MANUAL"
  exit 1
fi
SHORT=$(git rev-parse --short "$LAST_AUTO")
echo "Garde : la copie $D est restée intacte depuis la dernière publication automatique (${SHORT})."
exit 0
