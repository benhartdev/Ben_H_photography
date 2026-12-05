# Site de Benjamin Hoffelé — guide pratique

## Lancer le site
Les effets 3D ont besoin d'un petit serveur local. Dans Git Bash, à la racine du projet :

    python -m http.server 8000

Puis ouvre http://localhost:8000 dans Chrome ou Edge. Pour arrêter : Ctrl + C.

Après une modification, recharge avec **Ctrl + F5** (sinon le navigateur peut garder l'ancienne version).
Dans `index.html`, les fichiers sont appelés avec un numéro (`main.js?v=24`) : l'augmenter à chaque
publication oblige aussi les visiteurs à charger la nouvelle version.
Le même numéro est écrit à trois endroits, à changer ensemble : les `?v=` de `index.html`, la ligne
`var VERSION = …` en haut de `index.html`, et le fichier `version.txt`. Grâce à `version.txt`, un téléphone
qui aurait gardé l'ancienne page en mémoire se recharge tout seul sur la nouvelle.

## Organisation des fichiers
- `index.html` : textes de la page (à propos, e-mail, liens).
- `css/style.css` : l'apparence.
- `js/photos.js` : **les univers, chapitres et photos** (fichier à modifier).
- `js/main.js` : l'expérience 3D (normalement on n'y touche pas).
- `photos/` : tes originaux (gardés sur le PC, pas envoyés sur GitHub).
- `photos-web/` : copies allégées utilisées par le site ; `photos-web/objets/` pour l'univers Subrosa Studio.
- `son/` : ta bande son (`ambiance.mp3`), facultative.

## Ajouter une photo
1. Mets l'original dans `photos/` (ou `photos/objets/` pour un objet d'art).
2. Crée sa copie allégée dans `photos-web/` (ou `photos-web/objets/`) : même nom, en JPEG.
   Puis lance l'outil de protection, qui la réduit à 2000 px au plus et y inscrit ton copyright :
   `powershell -ExecutionPolicy Bypass -File outils/photos/proteger.ps1`
   (2000 px : belle à l'écran, mais trop petite pour faire un vrai tirage d'une copie volée).
3. Ajoute une ligne dans le bon chapitre de `js/photos.js` :
   `{ f: "ma-photo.jpg", titre: "Mon titre", lieu: "Paris", annee: 2025 },`

## Ajouter un univers
En bas de `js/photos.js`, la liste `UNIVERS` : chaque univers a un nom, une accroche,
un sous-titre, un style (`"couloir"` ou `"ecrin"`), un dossier de photos et ses chapitres.

## L'Atelier : tirages et intérieurs
- **Prix, formats, éditions** : bloc `TIRAGES` dans `js/photos.js`.
- **Ajouter un intérieur** (pièce où l'œuvre est accrochée) :
  1. mets l'original dans `photos/interieurs/` (photo prise bien de face, mur libre) ;
  2. dans `outils/interieurs/preparer.ps1`, ajoute une ligne à `$liste` (nom, fichier,
     zones à effacer s'il y a déjà un tableau au mur), puis lance :
     `powershell -ExecutionPolicy Bypass -File outils/interieurs/preparer.ps1`
     → la copie allégée arrive dans `photos-web/interieurs/` ;
  3. ajoute l'intérieur dans la liste `INTERIEURS` de `js/photos.js` (largeur réelle, position de l'œuvre).
- Pour un mur en marbre ou à moulures, retouche plutôt la photo sous Photoshop
  (remplissage d'après le contenu) et mets directement la version propre dans `photos/interieurs/`.

## Bande son
Dépose ton fichier dans `son/` sous le nom `ambiance.mp3` (ou change la ligne `MUSIQUE`
en haut de `js/photos.js`). Sans fichier, le site joue une ambiance générée.

## Enregistrer et publier tes modifications sur GitHub

    git add -A
    git commit -m "Description de ce que tu as changé"
    git push

## Titres 3D de Paysages urbains (police BankGothic Md BT)
Les grands titres 3D de l'univers Paysages urbains sont des images (`titres/perspectives/`),
dessinées avec la police BankGothic Md BT installée sur le PC. La police elle-même n'est
jamais publiée (licence). Après avoir renommé un chapitre dans `js/photos.js`, redessine-les :

    sh outils/titres/generer.sh

## Musiques originales
`son-originaux/` garde les versions complètes des musiques (non publiées sur GitHub).
Le site utilise les versions de `son/` (par exemple `perspectives-25min.mp3`, coupée à 25 min).
