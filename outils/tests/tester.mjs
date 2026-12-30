// =====================================================================
//  BATTERIE DE TESTS AUTOMATIQUES — site de Benjamin Hoffelé
//  Lancement (depuis la racine du projet, dans Git Bash) :
//      node outils/tests/tester.mjs            → tout (long : plus d'une heure)
//      node outils/tests/tester.mjs --rapide   → un échantillon (une dizaine de minutes)
//      node outils/tests/tester.mjs --ecran telephone   → un seul écran (ordinateur, telephone, paysage, tel-ordi)
//  Résultat : outils/tests/resultats/rapport.md (+ captures des problèmes)
//
//  Ce qui est vérifié :
//   1. Configurateur : chaque œuvre en vente × chaque pièce permise × chaque format :
//      proportions, taille réelle par rapport au mur, œuvre dans la pièce, au-dessus du meuble,
//      hors des objets à éviter, pas cachée par le panneau ni le menu, cotes visibles, image stable.
//   2. Parcours et retours en arrière : photo ouverte → Acquérir → couloir → Revenir ; fin du couloir →
//      configurateur → récapitulatif → Modifier ; flèches ; Index depuis l'Atelier ; Retour à l'œuvre ; Échap ;
//      « Choisir ce tirage » depuis une vue du couloir.
//   3. Erreurs du programme (exceptions JavaScript).
// =====================================================================
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";

const ICI = dirname(fileURLToPath(import.meta.url));
const RACINE = join(ICI, "..", "..");
const SORTIE = join(ICI, "resultats");
const CAPTURES = join(SORTIE, "captures");
const ARGS = process.argv.slice(2);
const RAPIDE = ARGS.includes("--rapide");
const ECRAN = ARGS.includes("--ecran") ? ARGS[ARGS.indexOf("--ecran") + 1] : null;
const PORT = 8791;
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

const ECRANS = [
  { nom: "ordinateur", w: 1600, h: 900, dpr: 1, mobile: false },
  { nom: "telephone", w: 390, h: 844, dpr: 3, mobile: true },
  { nom: "paysage", w: 844, h: 390, dpr: 3, mobile: true },
  { nom: "tel-ordi", w: 980, h: 1900, dpr: 1, mobile: false, tactile: true }   /* téléphone en « version pour ordinateur » */
].filter((e) => !ECRAN || e.nom === ECRAN);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const duree = () => { const s = Math.round((Date.now() - t0) / 1000); return `${Math.floor(s / 60)} min ${s % 60} s`; };
const log = (...a) => console.log(`[${duree()}]`, ...a);

if (existsSync(SORTIE)) rmSync(SORTIE, { recursive: true, force: true });
mkdirSync(CAPTURES, { recursive: true });

/* ---------- serveur local ---------- */
const serveur = spawn("python", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: RACINE, stdio: "ignore" });
for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${PORT}/`); break; } catch { await sleep(200); } }

/* ---------- navigateur invisible (carte graphique, priorité basse) ---------- */
const port = 9600 + Math.floor(Math.random() * 300);
const profil = join(os.tmpdir(), `bh-tests-${port}`);
const edge = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profil}`, "--hide-scrollbars",
  "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required", "--window-size=1600,900", "about:blank"], { stdio: "ignore" });
try { os.setPriority(edge.pid, 19); os.setPriority(process.pid, 10); } catch {}
let cibles;
for (let i = 0; i < 150; i++) { try { cibles = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (cibles.find((t) => t.type === "page")) break; } catch {} await sleep(200); }
const page = cibles.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const attente = new Map(); let erreursJS = []; let charge = false;
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && attente.has(m.id)) { attente.get(m.id)(m); attente.delete(m.id); }
  if (m.method === "Runtime.exceptionThrown") erreursJS.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === "Page.loadEventFired") charge = true;
});
const cmd = (method, params = {}) => new Promise((r) => { const i = ++id; attente.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (expr) => {
  const r = await Promise.race([cmd("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }), sleep(30000).then(() => ({ timeout: true }))]);
  if (r.timeout) throw new Error("délai dépassé : " + expr.slice(0, 80));
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
  return r.result?.result?.value;
};
await cmd("Runtime.enable"); await cmd("Page.enable");

/* attend qu'une condition (expression JS) soit vraie */
async function quand(expr, max = 12000, pas = 150) {
  const fin = Date.now() + max;
  while (Date.now() < fin) { try { if (await js(expr)) return true; } catch {} await sleep(pas); }
  return false;
}

/* ---------- rapport ---------- */
const problemes = [];
let nCaptures = 0, nVerifs = 0;
async function probleme(ecran, ou, quoi) {
  let capture = null;
  if (nCaptures < 150) {
    nCaptures++;
    const nom = `${String(nCaptures).padStart(3, "0")}-${ecran}.png`;
    const r = await cmd("Page.captureScreenshot", { format: "png" });
    if (r.result) { writeFileSync(join(CAPTURES, nom), Buffer.from(r.result.data, "base64")); capture = nom; }
  }
  problemes.push({ ecran, ou, quoi, capture });
  log("  ✗", ecran, "|", ou, "|", quoi);
}
function erreursDepuis(ecran, ou) {
  if (!erreursJS.length) return [];
  const e = erreursJS; erreursJS = [];
  return e.map((x) => probleme(ecran, ou, "erreur du programme : " + String(x).split("\n")[0]));
}

/* ---------- vérification du configurateur (exécutée dans la page) ---------- */
const VERIF = `window.__verif = () => {
  const P = [], st = __perspectives.test.etat(), vw = innerWidth, vh = innerHeight;
  const R = (el) => el.getBoundingClientRect();
  const panel = R(document.querySelector('.atelier__panel')), dessous = panel.width > vw * 0.8;
  const zone = dessous ? { l: 0, t: 0, r: vw, b: panel.top } : { l: 0, t: 0, r: panel.left, b: vh };
  const menuBas = R(document.querySelector('.brand')).bottom;
  const sc = st.pieces[st.sc], fmt = st.offre && st.offre[st.fi];
  if (!sc) return { P: ['aucune pièce affichée (sc=' + st.sc + ')'], st };
  if (!fmt) return { P: ['aucun format sélectionné'], st };
  if (!sc.ok) P.push('pièce « ' + sc.nom + ' » affichée alors qu\\'elle n\\'est pas permise pour cette œuvre');
  const pct = (a, b) => Math.abs(a / b - 1) * 100;
  const dedans = (r, z, m) => r.left >= z.l - m && r.top >= z.t - m && r.right <= z.r + m && r.bottom <= z.b + m;
  let ar = null;
  if (sc.image) {
    const bg = R(document.querySelector('#atBg')), art = document.querySelector('#atArt');
    ar = R(art);
    if (!document.querySelector('#atRoom').classList.contains('is-on')) P.push('la photo de la pièce n\\'est pas affichée');
    if (!sc.telle) {
      if (ar.width < 8 || ar.height < 8) P.push('œuvre invisible (' + Math.round(ar.width) + '×' + Math.round(ar.height) + ' px)');
      else {
        const ratioAtt = sc.ouverture ? ((sc.ouverture[2] - sc.ouverture[0]) * bg.width) / ((sc.ouverture[3] - sc.ouverture[1]) * bg.height) : fmt.dims[0] / fmt.dims[1];
        const ratio = ar.width / ar.height;
        if (pct(ratio, ratioAtt) > 3 && Math.abs(ar.width - ar.height * ratioAtt) > 3) P.push('proportions fausses : ' + ratio.toFixed(3) + ' au lieu de ' + ratioAtt.toFixed(3));
        if (!sc.ouverture) {
          const ech = ar.width / bg.width, att = (fmt.dims[0] / 100) / sc.largeur;
          if (pct(ech, att) > 4) P.push('taille fausse par rapport au mur : ' + (ech * sc.largeur * 100).toFixed(0) + ' cm affichés au lieu de ' + fmt.dims[0] + ' cm');
          if (sc.basMax && ar.bottom > bg.top + sc.basMax * bg.height + 2) P.push('œuvre trop basse : elle descend sur le meuble (' + Math.round(ar.bottom - (bg.top + sc.basMax * bg.height)) + ' px)');
          for (const z of (sc.eviter || [])) {
            const zx0 = bg.left + z[0] * bg.width, zy0 = bg.top + z[1] * bg.height, zx1 = bg.left + z[2] * bg.width, zy1 = bg.top + z[3] * bg.height;
            const ix = Math.min(ar.right, zx1) - Math.max(ar.left, zx0), iy = Math.min(ar.bottom, zy1) - Math.max(ar.top, zy0);
            if (ix > 2 && iy > 2) P.push('œuvre posée sur un objet à éviter (' + Math.round(ix) + '×' + Math.round(iy) + ' px)');
          }
        } else {
          const ox = bg.left + sc.ouverture[0] * bg.width, oy = bg.top + sc.ouverture[1] * bg.height;
          if (Math.abs(ar.left - ox) > 2 || Math.abs(ar.top - oy) > 2) P.push('photo mal placée dans le cadre (' + Math.round(ar.left - ox) + ', ' + Math.round(ar.top - oy) + ' px)');
        }
        if (!dedans(ar, { l: bg.left, t: bg.top, r: bg.right, b: bg.bottom }, 2)) P.push('œuvre qui sort de la photo de la pièce');
        if (!dedans(ar, zone, 1)) P.push('œuvre coupée par le bord de l\\'écran ou cachée sous le panneau');
        if (ar.top < menuBas - 4) P.push('œuvre sous le menu du haut');
      }
    } else if (getComputedStyle(document.querySelector('#atArt')).visibility !== 'hidden') P.push('œuvre affichée en double sur une pièce où elle est déjà accrochée');
  } else {
    ar = __perspectives.test.rect3D();
    if (!ar || ar.w < 8) P.push('œuvre invisible en galerie');
    else {
      ar = { left: ar.x, top: ar.y, right: ar.x + ar.w, bottom: ar.y + ar.h, width: ar.w, height: ar.h };
      if (!dedans(ar, zone, 1)) P.push('œuvre coupée ou cachée sous le panneau (galerie)');
      if (ar.top < menuBas - 4) P.push('œuvre sous le menu du haut (galerie)');
    }
  }
  const dimsBox = document.querySelector('.atelier__dims');
  if (getComputedStyle(dimsBox).visibility !== 'hidden' && !(sc.telle || sc.ouverture)) {
    const dW = document.querySelector('#dimW'), dH = document.querySelector('#dimH');
    const tW = dW.querySelector('b').textContent;
    if (!tW.includes(String(fmt.dims[0]))) P.push('cote de largeur fausse : « ' + tW + ' » au lieu de ' + fmt.dims[0] + ' cm');
    for (const d of [dW, dH]) {
      if (getComputedStyle(d).display === 'none') continue;
      const r = R(d.querySelector('b'));
      if (r.width && !dedans(r, zone, 2)) P.push('cote « ' + d.querySelector('b').textContent + ' » hors de l\\'écran ou sous le panneau');
      if (r.width && ar && ar.width > 8) {
        const ix = Math.min(ar.right, r.right) - Math.max(ar.left, r.left), iy = Math.min(ar.bottom, r.bottom) - Math.max(ar.top, r.top);
        if (ix > 3 && iy > 3) P.push('cote « ' + d.querySelector('b').textContent + ' » posée sur l\\'œuvre');
      }
    }
  }
  if (!document.querySelector('#atPrice').textContent.trim()) P.push('prix vide');
  return { P, st, ar: ar ? [Math.round(ar.left), Math.round(ar.top), Math.round(ar.width), Math.round(ar.height)] : null };
};`;

/* ---------- ouverture du site sur un écran ---------- */
async function ouvrir(e) {
  await cmd("Emulation.setDeviceMetricsOverride", { width: e.w, height: e.h, deviceScaleFactor: e.dpr, mobile: e.mobile });
  await cmd("Emulation.setTouchEmulationEnabled", { enabled: !!(e.mobile || e.tactile), maxTouchPoints: e.mobile || e.tactile ? 5 : 0 });
  charge = false; erreursJS = [];
  await cmd("Page.navigate", { url: `http://127.0.0.1:${PORT}/?atelier&t=${Date.now()}` });
  for (let i = 0; i < 300 && !charge; i++) await sleep(100);
  if (!(await quand("document.querySelector('#loader').classList.contains('is-ready')", 45000))) await probleme(e.nom, "ouverture", "l'écran d'accueil ne se termine pas (45 s)");
  await js("__perspectives.enter(); true");
  await sleep(1500);
  await js(VERIF);
}

/* ---------- 1. configurateur ---------- */
async function testerConfigurateur(e) {
  const mondes = await js("__perspectives.test.mondes()");
  for (const m of mondes) {
    let oeuvres = (await js(`__perspectives.test.oeuvres(${m.i})`)).filter((o) => o.vente);
    if (RAPIDE) oeuvres = oeuvres.filter((o, k) => k % 6 === 0 || o.rond);
    log(`${e.nom} · configurateur · ${m.nom} : ${oeuvres.length} œuvres`);
    for (const o of oeuvres) {
      const ou0 = `${m.nom} / ${o.titre}`;
      if (!(await js(`__perspectives.test.configurer(${m.i}, ${o.i})`))) { await probleme(e.nom, ou0, "le configurateur ne s'ouvre pas"); continue; }
      if (!(await quand(`(() => { const s = __perspectives.test.etat(); return s.mode === 'atelier' && s.oeuvre === ${JSON.stringify(o.titre)}; })()`, 8000))) { await probleme(e.nom, ou0, "le configurateur n'affiche pas la bonne œuvre"); continue; }
      const st = await js("__perspectives.test.etat()");
      let pieces = st.pieces.filter((p) => p.okOeuvre);
      if (RAPIDE) pieces = pieces.filter((p, k) => k < 3 || p.ouverture || p.telle || p.sansFormats);
      for (const p of pieces) {
        /* on repart du premier format : certaines pièces refusent le Grand (sansFormats) */
        await js(`__perspectives.test.format(0); true`); await sleep(150);
        await js(`__perspectives.test.piece(${p.i})`);
        const pret = p.image
          ? await quand(`(() => { const s = __perspectives.test.etat(); return s.sc === ${p.i} && s.want < 0 && s.imagePiece && decodeURI(s.imagePiece.src).includes(${JSON.stringify(p.image.split("?")[0])}) && document.querySelector('#atRoom').classList.contains('is-on'); })()`, 10000)
          : await quand(`__perspectives.test.etat().sc === ${p.i}`, 5000);
        if (!pret) { await probleme(e.nom, `${ou0} / ${p.nom}`, "la pièce ne s'affiche pas (délai dépassé)"); continue; }
        const nf = st.offre.length;
        for (let f = 0; f < nf; f++) {
          if (p.sansFormats && p.sansFormats.includes(st.offre[f].id)) {
            /* format refusé par cette pièce : le site doit passer tout seul sur une autre pièce */
            await js(`__perspectives.test.format(${f}); true`);
            const ok = await quand(`(() => { const s = __perspectives.test.etat(); const c = s.want >= 0 ? s.want : s.sc; return c !== ${p.i} && s.pieces[c] && s.pieces[c].ok; })()`, 4000);
            if (!ok) await probleme(e.nom, `${ou0} / ${p.nom} / ${st.offre[f].id}`, "format refusé par la pièce, mais le site ne change pas de pièce");
            nVerifs++;
            break;
          }
          await js(`__perspectives.test.format(${f}); __perspectives.test.sauter(6); true`);
          await sleep(p.image ? 260 : 420);
          const a = await js("__verif()");
          await sleep(220);
          const b = await js("__verif()");
          nVerifs++;
          const ou = `${ou0} / ${p.nom} / ${st.offre[f].id}`;
          for (const x of b.P) await probleme(e.nom, ou, x);
          if (a.ar && b.ar && a.ar.some((v, k) => Math.abs(v - b.ar[k]) > 2)) await probleme(e.nom, ou, `l'œuvre bouge encore alors qu'on ne touche à rien (${a.ar} → ${b.ar})`);
          await Promise.all(erreursDepuis(e.nom, ou));
        }
      }
    }
    await js("(() => { const s = __perspectives.test.etat(); if (s.mode === 'atelier') document.querySelector('#atClose').click(); return true; })()");
    await sleep(800);
  }
}

/* ---------- 2. parcours et retours en arrière ---------- */
const etat = () => js("__perspectives.test.etat()");
const clic = (sel) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.click(); return true; })()`);
const touche = (k) => js(`dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(k)} })); true`);
const calme = (max = 15000) => quand("(() => { const s = __perspectives.test.etat(); return !s.enMouvement; })()", max);

async function verifier(e, ou, cond, quoi, max = 12000) {
  const ok = await quand(cond, max);
  if (!ok) { const s = await etat().catch(() => ({})); await probleme(e.nom, ou, `${quoi} — état : mode=${s.mode}, univers=${s.monde}, photo=${s.focus}, œuvre=${s.oeuvre}`); }
  await Promise.all(erreursDepuis(e.nom, ou));
  return ok;
}

async function testerParcours(e) {
  const mondes = await js("__perspectives.test.mondes()");
  const choix = [];
  for (const m of mondes) {
    const oeuvres = (await js(`__perspectives.test.oeuvres(${m.i})`)).filter((o) => o.vente);
    if (!oeuvres.length) continue;
    choix.push({ m, o: oeuvres[0] });
    const rond = oeuvres.find((o) => o.rond); if (rond && rond !== oeuvres[0]) choix.push({ m, o: rond });
    const carre = oeuvres.find((o) => Math.abs(o.ratio - 1) < 0.02 && !o.rond); if (carre && !RAPIDE) choix.push({ m, o: carre });
  }
  for (const { m, o } of choix) {
    const nom = `${m.nom} / ${o.titre}`, T = JSON.stringify(o.titre), M = JSON.stringify(m.nom);
    log(`${e.nom} · parcours · ${nom}`);
    await js("(() => { const s = __perspectives.test.etat(); if (s.mode === 'atelier') document.querySelector('#atClose').click(); return true; })()");
    await sleep(700);
    await js(`(() => { __perspectives.world(${m.i}); __perspectives.jump(__perspectives.items[${o.i}].s); __perspectives.focus(${o.i}); return true; })()`);
    if (!(await verifier(e, `${nom} · ouvrir la photo`, `__perspectives.test.etat().focus === ${T}`, "la photo ne s'ouvre pas"))) continue;
    // Acquérir → couloir de l'Atelier
    await sleep(800); await clic("#focusBuy");
    if (!(await verifier(e, `${nom} · Acquérir`, `(() => { const s = __perspectives.test.etat(); return s.couloir && !s.enMouvement && s.mode === 'travel'; })()`, "le couloir de l'Atelier ne s'ouvre pas", 20000))) continue;
    const nVues = await js("__perspectives.items.length");
    if (!nVues) await probleme(e.nom, `${nom} · couloir`, "le couloir de l'Atelier est vide");
    await sleep(1200);   /* le bouton apparaît en fondu */
    const btnVisible = await js("getComputedStyle(document.querySelector('#shopBack')).opacity > 0.5");
    { /* le bouton ne doit pas chevaucher le menu ni sortir de l'écran */
      const chev = await js("(() => { const b = document.querySelector('#shopBack').getBoundingClientRect(); const out = b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight; const hit = [...document.querySelectorAll('.menu button, .brand')].some((m) => { const r = m.getBoundingClientRect(); return r.width && Math.min(b.right, r.right) - Math.max(b.left, r.left) > 2 && Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top) > 2; }); return { out, hit, lignes: Math.round(b.height) }; })()");
      if (chev.hit) await probleme(e.nom, `${nom} · couloir`, "le bouton « Revenir à l'œuvre » chevauche le menu");
      if (chev.out) await probleme(e.nom, `${nom} · couloir`, "le bouton « Revenir à l'œuvre » sort de l'écran");
    }
    if (!btnVisible) await probleme(e.nom, `${nom} · couloir`, "le bouton « Revenir à l'œuvre » n'est pas visible");
    // Revenir à l'œuvre (bouton)
    await clic("#shopBack");
    await verifier(e, `${nom} · Revenir à l'œuvre (couloir)`, `(() => { const s = __perspectives.test.etat(); return !s.enMouvement && s.monde === ${M} && s.mode === 'focus' && s.focus === ${T}; })()`, "le retour depuis le couloir ne ramène pas devant la photo", 25000);
    // Acquérir → Échap dans le couloir
    await sleep(600); await clic("#focusBuy"); await calme(20000); await sleep(600);
    await touche("Escape");
    await verifier(e, `${nom} · Échap dans le couloir`, `(() => { const s = __perspectives.test.etat(); return !s.enMouvement && s.monde === ${M} && s.focus === ${T}; })()`, "Échap dans le couloir ne ramène pas devant la photo", 25000);
    // Acquérir → fin du couloir → Configurer
    await sleep(600); await clic("#focusBuy"); await calme(20000); await sleep(500);
    await js("__perspectives.go(1e9); true");
    if (!(await verifier(e, `${nom} · fin du couloir`, "document.body.classList.contains('is-shopend')", "l'écran de fin du couloir n'apparaît pas", 20000))) continue;
    await clic("#shopEndConfig");
    if (!(await verifier(e, `${nom} · Configurer mon tirage`, `(() => { const s = __perspectives.test.etat(); return s.mode === 'atelier' && s.oeuvre === ${T}; })()`, "le configurateur ne s'ouvre pas sur la bonne œuvre", 15000))) continue;
    await sleep(1200);
    { const v = await js("__verif()"); for (const x of v.P) await probleme(e.nom, `${nom} · configurateur (arrivée)`, x); }
    // Acquérir cette œuvre → récapitulatif → Modifier
    await clic("#atBuy");
    await verifier(e, `${nom} · Acquérir cette œuvre`, "document.querySelector('#atConfirm').classList.contains('is-on')", "le récapitulatif ne s'affiche pas", 4000);
    const recap = await js("document.querySelector('#atRecap').textContent");
    if (!recap.includes(o.titre)) await probleme(e.nom, `${nom} · récapitulatif`, `le récapitulatif ne cite pas l'œuvre : « ${recap.slice(0, 80)} »`);
    const mail = await js("document.querySelector('#atMail').getAttribute('href') || ''");
    if (!mail.startsWith("mailto:")) await probleme(e.nom, `${nom} · récapitulatif`, "le bouton « Réserver par e-mail » n'a pas de lien e-mail");
    await clic("#atBack");
    await verifier(e, `${nom} · Modifier ma sélection`, "!document.querySelector('#atConfirm').classList.contains('is-on')", "« Modifier ma sélection » ne referme pas le récapitulatif", 4000);
    // flèches : œuvre suivante puis précédente
    await touche("ArrowRight"); await sleep(900);
    const apres = (await etat()).oeuvre;
    if (apres === o.titre) await probleme(e.nom, `${nom} · flèche droite`, "la flèche droite ne change pas d'œuvre");
    else { const v = await js("__verif()"); for (const x of v.P) await probleme(e.nom, `${nom} · après flèche droite (${apres})`, x); }
    await touche("ArrowLeft"); await sleep(900);
    await verifier(e, `${nom} · flèche gauche`, `__perspectives.test.etat().oeuvre === ${T}`, "la flèche gauche ne revient pas à l'œuvre de départ", 4000);
    // Index depuis l'Atelier : choisir une autre œuvre
    await clic("#btnIndex");
    if (await verifier(e, `${nom} · Index depuis l'Atelier`, "__perspectives.test.etat().mode === 'index'", "l'Index ne s'ouvre pas depuis l'Atelier", 4000)) {
      const autre = await js("(() => { const b = [...document.querySelectorAll('.index__item')].find((x) => !x.classList.contains('is-off') && !x.classList.contains('is-current')); if (!b) return null; const t = b.querySelector('span').textContent; b.click(); return t; })()");
      if (autre) {
        await verifier(e, `${nom} · Index → ${autre}`, `(() => { const s = __perspectives.test.etat(); return s.mode === 'atelier' && s.oeuvre === ${JSON.stringify(autre)}; })()`, "choisir une œuvre dans l'Index ne la met pas au mur", 6000);
        await sleep(1000);
        const v = await js("__verif()"); for (const x of v.P) await probleme(e.nom, `${nom} · après Index (${autre})`, x);
        // Retour à l'œuvre → devant la nouvelle œuvre
        await clic("#atClose");
        await verifier(e, `${nom} · Retour à l'œuvre (après Index)`, `(() => { const s = __perspectives.test.etat(); return s.mode === 'focus' && s.focus === ${JSON.stringify(autre)} && s.monde === ${M}; })()`, "« Retour à l'œuvre » ne ramène pas devant l'œuvre choisie", 8000);
      }
    }
    // Échap : on ressort de la photo
    await sleep(500); await touche("Escape");
    await verifier(e, `${nom} · Échap (photo ouverte)`, "__perspectives.test.etat().mode === 'travel'", "Échap ne referme pas la photo", 4000);
    // « Choisir ce tirage » depuis une vue du couloir
    await js(`(() => { __perspectives.jump(__perspectives.items[${o.i}].s); __perspectives.focus(${o.i}); return true; })()`);
    await quand(`__perspectives.test.etat().focus === ${T}`, 6000); await sleep(700);
    await clic("#focusBuy"); await calme(20000); await sleep(800);
    await js("(() => { __perspectives.jump(__perspectives.items[0].s); __perspectives.focus(0); return true; })()");
    if (await verifier(e, `${nom} · vue du couloir`, "(() => { const s = __perspectives.test.etat(); return s.mode === 'focus' && s.couloir; })()", "une vue du couloir ne s'ouvre pas", 8000)) {
      const lib = await js("document.querySelector('#focusBuy').textContent");
      if (!/Choisir/.test(lib)) await probleme(e.nom, `${nom} · vue du couloir`, `le bouton s'appelle « ${lib} » au lieu de « Choisir… »`);
      await sleep(600); await clic("#focusBuy");
      if (await verifier(e, `${nom} · Choisir ce tirage`, `(() => { const s = __perspectives.test.etat(); return s.mode === 'atelier' && s.oeuvre === ${T} && !s.enMouvement; })()`, "« Choisir ce tirage » n'ouvre pas le configurateur sur la bonne œuvre", 15000)) {
        await sleep(1300);
        const v = await js("__verif()"); for (const x of v.P) await probleme(e.nom, `${nom} · configurateur depuis le couloir`, x);
        await touche("Escape");
        await verifier(e, `${nom} · Échap (configurateur)`, `(() => { const s = __perspectives.test.etat(); return s.mode === 'focus' && s.focus === ${T} && s.monde === ${M}; })()`, "Échap dans le configurateur ne ramène pas devant l'œuvre", 8000);
      }
    }
    await touche("Escape"); await sleep(400);
  }
}

/* ---------- déroulement ---------- */
try {
  for (const e of ECRANS) {
    log(`=== écran ${e.nom} (${e.w}×${e.h}) ===`);
    await ouvrir(e);
    await testerParcours(e);
    await testerConfigurateur(e);
  }
} catch (err) {
  problemes.push({ ecran: "—", ou: "programme de test", quoi: "le test s'est arrêté : " + err.message, capture: null });
  log("ARRÊT :", err.message);
} finally {
  /* rapport */
  const parEcran = {};
  for (const p of problemes) (parEcran[p.ecran] ||= []).push(p);
  const lignes = [
    `# Rapport des tests automatiques`, ``,
    `- Date : ${new Date().toLocaleString("fr-FR")}`,
    `- Durée : ${duree()}${RAPIDE ? " (mode rapide : échantillon)" : ""}`,
    `- Vérifications du configurateur : ${nVerifs}`,
    `- Problèmes trouvés : **${problemes.length}**`, ``
  ];
  for (const [ec, liste] of Object.entries(parEcran)) {
    lignes.push(`## Écran : ${ec} (${liste.length})`, ``);
    /* regroupe les problèmes identiques */
    const groupes = new Map();
    for (const p of liste) { const k = p.quoi.replace(/[-\d.]+/g, "#"); if (!groupes.has(k)) groupes.set(k, []); groupes.get(k).push(p); }
    for (const [, g] of groupes) {
      lignes.push(`### ${g[0].quoi}${g.length > 1 ? ` (× ${g.length})` : ""}`);
      for (const p of g.slice(0, 12)) lignes.push(`- ${p.ou}${p.capture ? ` — capture : captures/${p.capture}` : ""}${g.length > 1 && p.quoi !== g[0].quoi ? ` — ${p.quoi}` : ""}`);
      if (g.length > 12) lignes.push(`- … et ${g.length - 12} autres`);
      lignes.push("");
    }
  }
  if (!problemes.length) lignes.push("Aucun problème trouvé.");
  writeFileSync(join(SORTIE, "rapport.md"), lignes.join("\n"), "utf8");
  writeFileSync(join(SORTIE, "problemes.json"), JSON.stringify(problemes, null, 2), "utf8");
  log(`Terminé : ${problemes.length} problème(s). Rapport : outils/tests/resultats/rapport.md`);
  /* on demande d'abord poliment au navigateur de se fermer */
  try { await Promise.race([cmd("Browser.close"), sleep(2000)]); } catch {}
  try { ws.close(); } catch {}
  /* Windows : on ferme le navigateur ET tous ses sous-processus (rien ne doit rester ouvert) */
  for (const pid of [edge.pid, serveur.pid]) { try { spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" }); } catch {} }
  /* Edge se « détache » parfois de son premier processus : on ferme tout ce qui utilise notre profil de test */
  try {
    spawnSync("powershell", ["-NoProfile", "-Command",
      `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*bh-tests-${port}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { stdio: "ignore" });
  } catch {}
  await sleep(500);
  try { rmSync(profil, { recursive: true, force: true }); } catch {}
  process.exit(0);
}
