# Feuille de route

Un sujet vit dans une seule section. Une à trois lignes : quoi et pourquoi. Le détail des versions
publiées est dans les [releases](../../releases).

## À faire

- **Avertissements ESLint** : 48 à l'ajout de l'outil, à réduire peu à peu.

## Idées prioritaires

- **Icône près de l'horloge et démarrage avec Windows** : Lignée reste en arrière-plan et les notifications Windows des minuteurs arrivent même fenêtre fermée. Démarrage automatique désactivé par défaut, à cocher dans Paramètres.
- **Rappel avant la fin d'un enclos** : option « prévenir 10 min avant », sur Windows et sur Discord.

## Idées

### Enclos et notifications

- **Réglages favoris** : enregistrer une combinaison (ex. « Caresseur + Amour, 10 montures ») et l'appliquer à n'importe quel enclos.
- **Compte à rebours visible partout** : badge « 2 h 14 » sur l'onglet Enclos, minuteurs affichés dans le mode compagnon (vérifier ce qui existe déjà).
- **Relais : « Mes minuteurs programmés »** dans Paramètres, pour voir ce que le relais va envoyer, avec un bouton « Tout annuler ».

### Confort

- **Taille du texte** réglable dans Apparence (petits écrans, écrans 4K).
- **Indicateur cloud dans l'en-tête** : « ☁ copié il y a 3 min », alerte discrète si la copie échoue.

### Plus tard

- **Traduction en anglais.**

## Vérifications à faire en jeu

- **XP de la Mangeoire** : confirmer qu'une monture gagne autant d'XP que la jauge en perd (10 par tic de 10 s en T1, soit 600 en 10 minutes). Les durées de jauge, elles, correspondent au jeu (79 550 → 22 h 06).

## Refusé

Avec la raison, pour ne pas y revenir sans fait nouveau.

## Fait

- **Sauvegarde illisible** : le fichier abîmé n'est plus écrasé par une étable vide ; il est mis de côté et la dernière
  copie automatique lisible est proposée (prochaine version).
- **Écriture sûre** : sauvegarde et copies automatiques passent par un fichier temporaire, pour qu'une coupure de
  courant ne laisse pas un fichier tronqué (prochaine version).
- **Relancer un enclos en un clic** : bouton « ↻ Même réglage » (1.0.27).
- **Raccourcis clavier** : Ctrl+1 à Ctrl+7 pour les onglets, Ctrl+Z pour annuler (1.0.27).
