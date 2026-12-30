/* =========================================================
   TES PHOTOS, RANGÉES PAR CHAPITRE
   ---------------------------------------------------------
   - DOSSIER_PHOTOS : le dossier où sont les images
   - chaque chapitre a un titre, un sous-titre et ses photos
   - pour chaque photo :
       f      : nom du fichier
       titre  : nom affiché (titres provisoires : change-les !)
       lieu, annee : facultatifs
       w, h   : largeur / hauteur en pixels (facultatif, évite un
                petit "saut" de format au chargement)
   L'ordre ici = l'ordre dans lequel on les découvre en avançant.
   ========================================================= */

const DOSSIER_PHOTOS = "photos-web/";   // copies allégées (les originaux restent dans photos/)

/* BANDE SON
   Chaque univers a sa propre musique : voir « musique » dans la liste UNIVERS en bas.
   Un seul morceau (joué en boucle) :  musique: "son/voyages.mp3"
   Plusieurs morceaux enchaînés :      musique: ["son/voyages-1.mp3", "son/voyages-2.mp3", "son/voyages-3.mp3"]
   MUSIQUE sert pour un univers qui n'a pas de musique à lui.
   Si un fichier est absent, le site joue une ambiance générée automatiquement. */
const MUSIQUE = "son/ambiance.mp3";

/* SON 3D : CHAQUE PHOTO A SON AMBIANCE
   En avançant, on entend l'ambiance du lieu de chaque photo : elle vient de son côté (gauche ou droite),
   monte quand on s'approche et passe derrière soi quand on la dépasse. Au casque, c'est le plus fort.
   - son: "metro" dans un chapitre    → toutes ses photos
   - son: "pluie" dans une photo      → cette photo seulement (prioritaire)
   - son: null dans une photo         → cette photo reste silencieuse
   Ambiances fabriquées par le site : "ville", "metro", "pluie", "vent", "eau", "usine", "oiseaux", "foule"
   Un vrai enregistrement marche aussi : son: "son/ambiances/pont.mp3"
   Réglages : volume des ambiances (1 = normal), baisse de la musique près d'une photo (0 à 1),
   portée = distance d'écoute (plus grand = on entend de plus loin).
   actif : false = ambiances coupées (essai du 05/12/2026 pas concluant : la musique seule rend mieux).
           Les réglages sont gardés pour une prochaine idée (intro sonore street : métro, gare, machinerie…). */
const SONS_3D = { actif: false, volume: 1, baisseMusique: 0.35, portee: 15 };

const CHAPITRES = [
  {
    titre: "Bir-Hakeim",
    son: "metro",
    sousTitre: "Le viaduc, la nuit",
    photos: [
      { f: "Bir Hakeim le mastodonte.jpg", titre: "Le mastodonte", lieu: "Paris", w: 5906, h: 3795 },
      { f: "BENH8111-Modifier.jpg", titre: "Perspective", lieu: "Paris", w: 5609, h: 2626 },
      { f: "BENH9926-Modifier.jpg", titre: "Symétrie", lieu: "Paris", w: 3840, h: 5120 },
      { f: "BENH9921-Modifier-Modifier.jpg", titre: "Colonnade", lieu: "Paris", w: 5699, h: 2533 },
      { f: "BENH9920-Modifier.jpg", titre: "Pilier de nuit", lieu: "Paris", w: 5346, h: 3564 },
      { f: "bir-hakeim-light_300dpi_180_79_98.jpg", titre: "Lumières", lieu: "Paris", w: 21260, h: 9447 },
      { f: "ben-H7041_clean.jpg", titre: "L'arche", lieu: "Paris", w: 5577, h: 3584 },
      { f: "BENH7331_300dpi_180cm.jpg", son: "eau", titre: "Rive droite", lieu: "Paris", w: 21260, h: 9338 }
    ]
  },
  {
    titre: "Architecture",
    son: "vent",
    sousTitre: "Lignes, courbes et vertiges",
    photos: [
      { f: "Sans-titre-H--1.jpg", titre: "Sans titre", w: 5716, h: 2858 },
      { f: "ben H.ben H.BENH7258 - Mod - Mod.jpg", titre: "Grande Arche", lieu: "La Défense", w: 3936, h: 5906 },
      { f: "248A0730-3.jpg", titre: "Alvéoles", w: 2971, h: 2971 },
      { f: "ben H_dsc_0596_2.jpg", titre: "Dentelle de fer", lieu: "Tour Eiffel", w: 2848, h: 4288 },
      { f: "Benjamin Hoffelé Zaragoza 2015 Pasarela del voluntariado dos .jpg", titre: "Pasarela del Voluntariado", lieu: "Saragosse", annee: 2015, w: 4227, h: 2378 },
      { f: "ben H.BENH7270 - Mod-Modifier-Modifier-2.JPG", titre: "Reflet de l'Arche", lieu: "La Défense", w: 9358, h: 14082 },
      { f: "BENH0106-Modifier.jpg", titre: "Spirale", w: 7178, h: 5022 },
      { f: "BENH7140-Modifier.jpg", titre: "Courbes", lieu: "La Défense", w: 16304, h: 23622 },
      { f: "wipeout_100_100_300dpi_web.jpg", titre: "Wipeout", w: 11811, h: 11811 },
      { f: "Jardin-des-plantes-300dpi_75_100_web.jpg", son: "oiseaux", titre: "Grandes serres", lieu: "Jardin des Plantes", w: 8858, h: 11816 },
      { f: "ben H.ben H.BENH3507 - Mod-4 - Mod.jpg", titre: "Structure", w: 3840, h: 2503 },
      { f: "prison_300dpi_100_150_web.jpg", titre: "Prison", w: 11811, h: 17715 },
      { f: "IMG_6181-Modifier.jpg", titre: "Fenêtre", w: 3029, h: 4512 }
    ]
  },
  {
    titre: "Ville & nuit",
    son: "ville",
    sousTitre: "Quand la ville s'allume",
    photos: [
      { f: "eiffel-4.jpg", titre: "Dame de fer", lieu: "Paris", w: 4011, h: 2665 },
      { f: "248A5242-Modifier.jpg", titre: "Traînées de lumière", w: 5760, h: 3840 },
      { f: "BENH7159-Modifier-Modifier.jpg", titre: "Descente", w: 5739, h: 2660 },
      { f: "Arbre-300dpi_60_90_web.jpg", son: "vent", titre: "L'arbre", w: 7087, h: 10630 },
      { f: "248A3444-catalogue_srvb.jpg", son: "pluie", titre: "Ruelle", w: 5379, h: 3026 },
      { f: "BENH8589.jpg", son: "eau", titre: "Quai", w: 5734, h: 2867 }
    ]
  },
  {
    titre: "Industrie",
    son: "usine",
    sousTitre: "La beauté des machines",
    photos: [
      { f: "BENH4884-Modifier.jpg", titre: "Le colosse", w: 15748, h: 10499 },
      { f: "Autoportrait-300dpi_80_53_34.jpg", titre: "Autoportrait", w: 9449, h: 6300 },
      { f: "BENH4950-Modifier-Modifier.jpg", titre: "Coursive", w: 5401, h: 2480 },
      { f: "BENH6644-Modifier.jpg", titre: "Souterrain", w: 5626, h: 2491 },
      { f: "BENH0708-Modifier.jpg", son: "eau", titre: "Chantier naval", w: 5760, h: 2880 },
      { f: "BENH2182-Modifier-Modifier.jpg", son: "metro", titre: "Locomotive", w: 5749, h: 3234 },
      { f: "BENH2188-Modifier.jpg", son: "metro", titre: "En gare", w: 5724, h: 2544 }
    ]
  },
  {
    titre: "Nature",
    son: "oiseaux",
    sousTitre: "Le vivant, en plein vol",
    photos: [
      { f: "248A9205-Modifier.jpg", titre: "Atterrissage", w: 5760, h: 3240 },
      { f: "248A9156-Modifier.jpg", titre: "Envol", w: 5134, h: 2888 },
      { f: "248A9161.jpg", titre: "Le chasseur", w: 5760, h: 3840 },
      { f: "ETREUTAT.jpg", son: "eau", titre: "La chapelle", lieu: "Étretat", w: 5760, h: 3240 },
      { f: "Au-petit-reveil_300dpi_130_70_web.jpg", titre: "Au petit réveil", w: 15354, h: 8267 },
      { f: "BENH1491-Modifier.jpg", titre: "La passerelle", w: 4754, h: 2377 }
    ]
  }
];

/* =========================================================
   UNIVERS « SUBROSA STUDIO » — MISE EN VALEUR D'OBJETS D'ART
   (copies allégées dans photos-web/objets/)
   ========================================================= */
/* Subrosa : les photos de tableaux ENTIERS (tirage: false) ne sont pas vendues en tirage photo :
   c'est le tableau original qui se vend (à brancher : PNG détouré fourni par Benjamin, dimensions réelles, prix).
   Les gros plans (détails) restent proposés en tirage photo. */
const CHAPITRES_OBJETS = [
  {
    titre: "L'Œil",
    sousTitre: "Une fente de lumière dans la matière",
    photos: [
      /* toile originale détourée (remplace la photo 37.jpg) : pièce unique.
         ⚠ PROVISOIRE : diamètre (grandCote, en cm) et prix (0 = « sur demande ») à donner par Benjamin */
      { f: "ferite-oeil.png", titre: "Iris", rond: true, unique: { grandCote: 80, prix: 0, support: "toile" }, w: 1600, h: 1598 },
      { f: "38.jpg", titre: "Regard", w: 2560, h: 1440 },
      { f: "42.jpg", cadre: [0.0312, 0.053, 0.0312, 0.053], titre: "Fêlure", w: 2560, h: 1510 },
      { f: "43.jpg", cadre: [0.2148, 0.0467, 0.2148, 0.0467], titre: "Lisière", w: 2560, h: 1502 }
    ]
  },
  {
    titre: "Indigo",
    sousTitre: "Matières profondes",
    photos: [
      { f: "BENH1397-Edit-Edit.jpg", tirage: false, titre: "Lune bleue", w: 2560, h: 2560 },
      { f: "BENH1403-Edit.jpg", cadre: [0.0352, 0.0592, 0.0352, 0.0592], titre: "Sédiments", w: 2560, h: 1517 },
      { f: "BENH1405-Edit.jpg", cadre: [0.0508, 0.0839, 0.0508, 0.0839], titre: "Glacier", w: 2560, h: 1552 }
    ]
  },
  {
    titre: "Plumes",
    sousTitre: "Le souffle et le fil",
    photos: [
      { f: "BENH1868-Edit-Edit.jpg", tirage: false, titre: "Envolée", w: 2560, h: 2560 },
      { f: "BENH1877-Edit-Edit - Copie-tif.jpg", titre: "Tourbillon", w: 2560, h: 2560 },
      { f: "BENH1898-Edit - Copie-tif.jpg", titre: "Nid", w: 2560, h: 1707 },
      { f: "BENH1901-Edit.jpg", cadre: [0.0273, 0.0467, 0.0273, 0.0467], titre: "Duvet", w: 2560, h: 1499 }
    ]
  },
  {
    titre: "Dentelle",
    sousTitre: "L'or sur la nuit",
    photos: [
      { f: "BENH1945-Edit.jpg", tirage: false, titre: "Médaillon", w: 2560, h: 2560 },
      { f: "BENH1972-Edit ok - Copie-tif.jpg", titre: "Broderie", w: 1920, h: 2560 },
      { f: "BENH1973-Edit.jpg", cadre: [0.0312, 0.053, 0.0312, 0.053], titre: "Fil d'or", w: 2560, h: 1509 }
    ]
  },
  {
    titre: "Constellation",
    sousTitre: "L'ensemble",
    photos: [
      { f: "compo-tableau-cat.jpg", tirage: false, titre: "La constellation", w: 2560, h: 1606 }
    ]
  },
  {
    titre: "Ferite",
    sousTitre: "Les fils et la blessure",
    photos: [
      /* toile originale détourée (remplace Ferite_4.jpg) : pièce unique — ⚠ diamètre et prix PROVISOIRES */
      { f: "ferite-4.png", titre: "Ferite IV", rond: true, unique: { grandCote: 80, prix: 0, support: "toile" }, w: 1600, h: 1562 },
      { f: "Ferite_4_zoom_1.jpg", titre: "Ferite IV — la faille", w: 2000, h: 1125 },
      { f: "Ferite_4_zoom_2.jpg", titre: "Ferite IV — le filet", w: 2000, h: 1125 },
      { f: "Ferite_4_zoom_3.jpg", titre: "Ferite IV — la suture", w: 2000, h: 1129 }
    ]
  },
  {
    titre: "Le vase",
    sousTitre: "Bleu profond, veines d'or",
    photos: [
      { f: "BENH4721-Modifier.jpg", tirage: false, titre: "Le vase bleu", w: 2000, h: 2000 },
      { f: "BENH4722-Modifier.jpg", titre: "Feuille d'or", w: 1500, h: 2000 },
      { f: "BENH4733-Modifier.jpg", titre: "Courbe", w: 1500, h: 2000 }
    ]
  },
  {
    titre: "Liaison",
    sousTitre: "L'or et le fil",
    photos: [
      /* le tableau original, détouré (PNG transparent) : vendu comme pièce unique.
         ⚠ PROVISOIRE : diamètre (grandCote, en cm) et prix (0 = « sur demande ») à donner par Benjamin */
      { f: "liaison.png", titre: "Liaison", rond: true, unique: { grandCote: 80, prix: 0, support: "toile" }, w: 1586, h: 1600 },
      { f: "LIAISON 2.jpg", cadre: [0.0586, 0.0778, 0.0586, 0.0778], titre: "Liaison — l'or", w: 2000, h: 1406 },
      { f: "LIAISON 3.jpg", cadre: [0.0547, 0.0778, 0.0547, 0.0778], titre: "Liaison — le cœur", w: 2000, h: 1406 }
    ]
  }
];
/* Doublons laissés de côté : BENH1403-Edit-tif.jpg (version TIFF de BENH1403-Edit.jpg),
   BENH1921-Edit-Edit.jpg (quasi identique à 38.jpg) */

/* =========================================================
   UNIVERS « VOYAGES »
   (copies allégées dans photos-web/voyages/ ; les mises en page d'impression
   ont été recadrées sur la photo seule)
   ========================================================= */
const CHAPITRES_VOYAGES = [
  {
    titre: "Visages",
    son: "foule",
    sousTitre: "Le monde dans un regard",
    photos: [
      { f: "BENH0208-Modifier-Modifier.jpg", titre: "Le turban", w: 2560, h: 1707 },
      { f: "BENH0101.jpg", titre: "Le sage", w: 2560, h: 1138 },
      { f: "BENH0102-Edit.jpg", titre: "Barbe blanche", w: 1920, h: 2560 },
      { f: "BENH2096.jpg", cadre: [0.2539, 0.0486, 0.2539, 0.0486], titre: "Le sadhu", w: 2560, h: 1440 },
      { f: "BENH1486-Modifier.jpg", titre: "Le bonnet", w: 2560, h: 1440 },
      { f: "BENH1150-Modifier-2.jpg", titre: "La grand-mère", w: 2560, h: 1707 },
      { f: "BENH1153-Modifier.jpg", titre: "Les lunettes", w: 2560, h: 1707 },
      { f: "BENH2059-Modifier.jpg", titre: "Le marchand", w: 2560, h: 1707 },
      { f: "BENH2101-Modifier.jpg", titre: "La main levée", w: 1920, h: 2560 },
      { f: "BENH2272-Modifier.jpg", son: "metro", titre: "Sur les rails", w: 2560, h: 1920 },
      { f: "BENH2386-Modifier.jpg", titre: "Le porteur", w: 2560, h: 1440 },
      { f: "BENH2768.jpg", titre: "Le voile rouge", w: 1270, h: 953 },
      { f: "BENH2902.jpg", titre: "Dans la foule", w: 2560, h: 1707 },
      { f: "BENH9963-Modifier.jpg", titre: "Le regard", w: 2560, h: 1707 },
      { f: "BENH1488-Modifier-2.jpg", titre: "Le gardien", w: 1707, h: 2560 },
      { f: "Portrait_Manu_300dpi_40_53_3.jpg", titre: "Manu", w: 1499, h: 2000 }
    ]
  },
  {
    titre: "Enfances",
    son: "foule",
    sousTitre: "Rires et poussière",
    photos: [
      { f: "BENH0275.jpg", titre: "Le salut", w: 2560, h: 1440 },
      { f: "BENH0232.jpg", titre: "Le petit", w: 2560, h: 1707 },
      { f: "BENH0293.jpg", titre: "Le sourire", w: 2560, h: 1600 },
      { f: "BENH1050.jpg", titre: "Les mains sur les hanches", w: 2560, h: 1707 },
      { f: "BENH1051.jpg", son: "eau", titre: "Éclaboussures", w: 2560, h: 1707 },
      { f: "BENH1052.jpg", titre: "La joie", w: 2560, h: 1440 },
      { f: "BENH1054.jpg", titre: "Les frères", w: 2560, h: 1440 },
      { f: "BENH1063-Modifier.jpg", titre: "La bande", w: 2560, h: 1707 },
      { f: "BENH1200.jpg", titre: "Les décombres", w: 2560, h: 1707 },
      { f: "IMG_6013.jpg", titre: "Dans les bras", w: 2278, h: 1708 },
      { f: "IMG_6018-Modifier.jpg", son: "eau", titre: "Le bain", w: 2560, h: 1707 },
      { f: "Portrait-enfant-boeuf_300dpi_54_30.jpg", titre: "L'enfant et le buffle", annee: 2009, w: 2560, h: 1422 },
      { f: "My soul.jpg", titre: "My soul", w: 1200, h: 900 },
      { f: "Troller.jpg", titre: "Troller", w: 1200, h: 1800 }
    ]
  },
  {
    titre: "Rencontres",
    son: "foule",
    sousTitre: "Sur la route",
    photos: [
      { f: "BENH3202.jpg", titre: "Les voyageuses", w: 1953, h: 1300 },
      { f: "BENH3205-Modifier.jpg", titre: "Les masques", w: 1953, h: 1300 },
      { f: "BENH0936.jpg", titre: "Sur le seuil", w: 1940, h: 2560 },
      { f: "BENH1999-Modifier2.jpg", titre: "La marche", annee: 2016, w: 2560, h: 1440 },
      { f: "BENH8805-Modifier.jpg", titre: "L'atelier", w: 1952, h: 1300 },
      { f: "BENH8830-Modifier.jpg", titre: "Le cordonnier", w: 1952, h: 1300 },
      { f: "DSC_0025-2.jpg", titre: "Uniformes", w: 2560, h: 1700 },
      { f: "BENH1180-2.jpg", titre: "La sieste", annee: 2016, w: 2560, h: 1707 },
      { f: "Portrait-bangkok-moi_300dpi_40_22_5-Modifier.jpg", titre: "Bangkok", lieu: "Thaïlande", w: 2560, h: 1440 },
      { f: "BENH1935.jpg", titre: "Les bracelets", w: 2000, h: 1125 },
      { f: "0H7A9301-Modifier-2.jpg", titre: "Le veilleur", w: 1643, h: 2000 }
    ]
  },
  {
    titre: "Horizons",
    son: "vent",
    sousTitre: "Lumières lointaines",
    photos: [
      { f: "BENH3079-Modifier.jpg", titre: "Le désert", w: 1952, h: 1096 },
      { f: "BENH3086-Modifier.jpg", titre: "Le chamelier", w: 1876, h: 1053 },
      { f: "BENH3179-Modifier.jpg", titre: "Le sable", w: 2078, h: 1154 },
      { f: "DSC_0089.jpg", son: "eau", titre: "Le lac", w: 1364, h: 1819 },
      { f: "IMG_5321.jpg", son: "eau", titre: "Face à l'eau", w: 2560, h: 1707 },
      { f: "BENH1949-2.jpg", titre: "Le passage", w: 1707, h: 2560 },
      { f: "BENH0861.jpg", titre: "La sortie", w: 1920, h: 2560 }
    ]
  }
];
/* Doublon laissé de côté : BENH3206-Modifier.jpg (très proche de BENH3205-Modifier.jpg) */

/* =========================================================
   TIRAGES — L'ATELIER
   ⚠ Tailles et prix PROVISOIRES : à remplacer par les vrais.
   - Chaque œuvre est éditée à 30 exemplaires au total, répartis entre les formats
     (20 petits + 8 moyens + 2 grands), signés et numérotés.
   - grandCote : longueur du plus grand côté, en cm (l'autre côté suit la forme de la photo).
   - supports : prix en euros pour chaque support possible dans ce format.
   Pour une photo précise, on peut ajouter dans sa ligne (en haut du fichier) :
       vendus: { petit: 3, moyen: 1 }            → exemplaires déjà vendus
       unique: { grandCote: 150, prix: 3500 }    → pièce unique (un seul tirage, grand plexiglas)
       tirage: false                             → pas en vente
       cadre: [g, h, d, b]                       → cadre noir dans le fichier (fractions), retiré du tirage
   ========================================================= */
const TIRAGES = {
  provisoire: true,   /* true = affiche « prix indicatifs » dans l'Atelier */
  /* true = Atelier CACHÉ : le bouton « Acquérir un tirage » n'apparaît que si on ouvre le site
     avec ?atelier à la fin de l'adresse (ex. …/Ben_H_photography/?atelier). L'appareil s'en souvient ensuite ;
     ?atelier=off le recache. Mettre false le jour de l'ouverture de la boutique. */
  cache: true,
  formats: [
    { id: "petit", nom: "Petit", grandCote: 45, edition: 20, supports: { papier: 90 } },
    { id: "moyen", nom: "Moyen", grandCote: 90, edition: 8, supports: { plexi: 690, plexiAR: 790, papier: 290 } },
    { id: "grand", nom: "Grand", grandCote: 150, edition: 2, supports: { plexi: 2900, plexiAR: 3200 } }
  ],
  supports: {
    /* reflet : brillance du plexiglas dans l'Atelier (1 = brillant, 0 = aucun reflet) */
    /* finition : petit texte sous le nom, sur le bouton */
    plexi: { nom: "Plexi-Dark", finition: "Brillant", detail: "Plexi-Dark 5 mm, finition brillante : profondeur et éclat.", reflet: 1 },
    plexiAR: { nom: "Plexi-Dark", finition: "Anti-reflet", detail: "Plexi-Dark 5 mm, finition anti-reflet : se regarde sans reflet, même face à une fenêtre.", reflet: 0.12 },
    /* tableau original (Subrosa) : un seul exemplaire */
    toile: { nom: "Toile originale", finition: "Pièce unique", detail: "Peinture originale sur toile, signée : un seul exemplaire au monde." },
    papier: { nom: "Tirage d'art", detail: "Papier fine art mat, imprimé à fond perdu (sans marge)." }
  },
  mentions: "Signé et numéroté · certificat d'authenticité · livraison en France métropolitaine"
};

/* =========================================================
   INTÉRIEURS — l'œuvre accrochée dans une vraie pièce (Atelier)
   Photos prises bien de face, tableaux existants effacés
   (originaux dans photos/interieurs/, copies via outils/interieurs/preparer.ps1).
   - largeur : largeur réelle (en mètres) que couvre toute la photo, au niveau du mur.
     Se calcule avec un objet connu : ex. canapé de 2,60 m qui occupe 47 % de la photo → 2,60 / 0,47 = 5,5
   - x, y    : centre de l'œuvre, en fraction de la photo (0 = gauche/haut, 1 = droite/bas)
   - basMax  : l'œuvre ne descend jamais plus bas que cette ligne (haut du canapé, de la console…)
   - vue     : hauteur (fraction) mise au centre de l'écran, pour voir l'œuvre ET les meubles
   - clair   : mur clair → cotes écrites en sombre
   - lumiere : luminosité de l'œuvre pour coller à l'éclairage de la pièce (1 = normale)
   - eviter  : (facultatif) objets que l'œuvre ne doit jamais recouvrir, en rectangles
               [gauche, haut, droite, bas] (fractions de la photo) : l'œuvre se décale sur le côté
   - oeuvres : (facultatif) liste de fichiers : la pièce n'est proposée que pour ces œuvres-là
   - sauf    : (facultatif) liste de fichiers : la pièce n'est PAS proposée pour ces œuvres-là
   - telle   : true = la photo de la pièce est montrée telle quelle (l'œuvre y est déjà accrochée)
   - carre   : true = proposée seulement pour les photos carrées
   - ouverture : [gauche, haut, droite, bas] = l'intérieur d'un cadre déjà au mur : la photo y est placée exactement
   - source  : (facultatif) d'où vient la lumière [x, y] (fractions de la photo ; y négatif = au-dessus) :
               l'ombre portée de l'œuvre part à l'opposé
   - monter  : (facultatif) remonter un format, en mètres réels. Ex. { grand: 0.15 } = grand format 15 cm plus haut
               (formats : petit, moyen, grand)
   La « Galerie » (mur sombre en 3D) est toujours proposée en plus.
   ========================================================= */
const INTERIEURS = [
  /* lofts (planche « Galerie d'intérieurs loft contemporains », découpée par outils/interieurs/preparer.ps1).
     L'œuvre n'est pas centrée sur le meuble : elle est posée au nombre d'or de sa largeur (38 % ou 62 %). */
  { nom: "Loft cuir", image: "photos-web/interieurs/loft-cuir.jpg", largeur: 4.3, x: 0.608, y: 0.46, basMax: 0.563, vue: 0.5, clair: true, lumiere: 0.92,
    source: [0.25, 0.30],                    /* lampe arc et fenêtre à gauche : l'ombre part vers la droite */
    eviter: [[0.27, 0.26, 0.385, 0.40]] },   /* l'abat-jour de la lampe */
  { nom: "Loft sombre", image: "photos-web/interieurs/loft-sombre.jpg", largeur: 4.7, x: 0.40, y: 0.44, basMax: 0.585, vue: 0.5, clair: false, lumiere: 0.8,
    source: [0.37, -0.05],                   /* spots au plafond : l'ombre tombe vers le bas */
    eviter: [[0.79, 0, 0.83, 0.36], [0.04, 0.33, 0.12, 0.66]] },   /* suspension, sculpture */
  { nom: "Brique", image: "photos-web/interieurs/loft-brique.jpg", largeur: 4.6, x: 0.612, y: 0.36, basMax: 0.515, vue: 0.5, clair: true, lumiere: 0.98,
    source: [0.20, 0.15],                    /* suspension et verrière à gauche */
    eviter: [[0.24, 0, 0.365, 0.23], [0.05, 0.22, 0.335, 0.60]] },  /* suspension, palmier */
  { nom: "Noir & or", image: "photos-web/interieurs/salon-noir-or.jpg", largeur: 4.75, x: 0.51, y: 0.40, basMax: 0.60, vue: 0.52, clair: true, lumiere: 0.96,
    source: [0.5, -0.05], sauf: ["liaison.png"] },   /* Liaison a sa propre version (la vraie photo, ci-dessous) */
  /* la même pièce, avec la toile « Liaison » vraiment accrochée : montrée telle quelle, pour ce tableau seulement */
  { nom: "Noir & or", image: "photos-web/interieurs/noir-or-toile.jpg", largeur: 4.75, x: 0.51, y: 0.40, basMax: 0.60, vue: 0.52, clair: true,
    oeuvres: ["liaison.png"], telle: true },
  /* salon classique avec un cadre doré : les photos CARRÉES seulement, placées dans le cadre */
  { nom: "George V", image: "photos-web/interieurs/georges-v.jpg", largeur: 3.6, x: 0.4493, y: 0.4116, vue: 0.42, clair: true, lumiere: 0.97,
    carre: true, ouverture: [0.306, 0.2968, 0.5925, 0.5264] },
  { nom: "Buffet", image: "photos-web/interieurs/loft-console.jpg", largeur: 4.0, x: 0.528, y: 0.42, basMax: 0.525, vue: 0.5, clair: true, lumiere: 0.88,
    source: [0.53, -0.10],                   /* spots au-dessus du buffet */
    eviter: [[0.215, 0.415, 0.335, 0.66]],   /* la lampe champignon */
    sansFormats: ["grand"] }                 /* un tirage de 150 cm ne tient pas entre le buffet et le haut de la photo */
];
/* Anciens fonds (intérieurs de luxe), gardés de côté : pour les réutiliser, recopier ces lignes dans INTERIEURS.
  { nom: "Salon", image: "photos-web/interieurs/salon-luxe.jpg", largeur: 14, x: 0.5185, y: 0.45, basMax: 0.598, vue: 0.45, clair: true, lumiere: 0.95 },
  { nom: "Noir & or", image: "photos-web/interieurs/salon-noir-or.jpg", largeur: 4.75, x: 0.51, y: 0.40, basMax: 0.60, vue: 0.52, clair: true, lumiere: 0.96 },
  { nom: "Console", image: "photos-web/interieurs/console-bois.jpg?v=2", largeur: 2.7, x: 0.43, y: 0.515, basMax: 0.738, vue: 0.655, clair: true, lumiere: 1,
    monter: { grand: 0.15 }, eviter: [[0.025, 0.703, 0.215, 0.883], [0.92, 0.593, 1, 1]] }
*/

/* =========================================================
   LES UNIVERS (l'ordre = l'ordre dans le menu « Univers »)
   style : "couloir" (galerie noire), "ecrin" (objets sous projecteur) ou "voyage" (couloir aux tons chauds)
   rendu : "pur" = dans l'Atelier, l'œuvre est montrée telle quelle (pas d'adoucissement du contraste ni de la lumière)
   ========================================================= */
const UNIVERS = [
  { nom: "Paysages urbains", accroche: "Photographies", sousTitre: "Une traversée en noir et blanc", style: "couloir", dossier: DOSSIER_PHOTOS, chapitres: CHAPITRES, titresImages: "titres/perspectives/", musique: "son/perspectives-25min.mp3" },
  { nom: "Subrosa Studio", accroche: "Mise en valeur d'objets d'art", sousTitre: "La matière sous la lumière", style: "ecrin", dossier: "photos-web/objets/", chapitres: CHAPITRES_OBJETS, rendu: "pur", musique: "son/subrosa-studio.mp3" },
  { nom: "Voyages", accroche: "Portraits du monde", sousTitre: "Visages et chemins d'ailleurs", style: "voyage", dossier: "photos-web/voyages/", chapitres: CHAPITRES_VOYAGES, rendu: "pur", musique: ["son/voyages-1.mp3", "son/voyages-2.mp3"] }
];

/* Doublons laissés de côté (même image que d'autres fichiers) :
   BENH4968-Modifier-Modifier.jpg, cemex_pano_300dpi_130_70_web.jpg,
   bir hakeim 8111_400dpi_agran_150cm.jpg, bir-hakeim-pont-massif-120_77_12_300dpi_web.jpg */
