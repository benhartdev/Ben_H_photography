/* =========================================================
   BENJAMIN HOFFELÉ — l'expérience 3D, en plusieurs univers
   - « couloir » : on avance dans une galerie de photographies
   - « ecrin »   : des objets d'art en lévitation, sous projecteur
   Les photos et les univers se règlent dans js/photos.js
   ========================================================= */
(() => {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const pad = (n, l = 2) => String(n).padStart(l, "0");
  const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
  const hasMouse = matchMedia("(pointer: fine)").matches;
  const isTouch = matchMedia("(pointer: coarse)").matches;
  const motion = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0.3 : 1;

  const CONTACT_MAIL = ["ben", "hoffele", "photographe"].join(".") + String.fromCharCode(64) + ["outlook", "fr"].join(".");
  /* ---------- Coordonnées : reconstituées ici pour ne pas apparaître en clair dans la page ---------- */
  {
    const m = CONTACT_MAIL;
    const t = ["06", "68", "10", "52", "51"];
    document.querySelectorAll('[data-contact="mail"]').forEach((a) => { a.href = "mailto:" + m; a.textContent = m; });
    document.querySelectorAll('[data-contact="tel"]').forEach((a) => { a.href = "tel:+33" + t.join("").slice(1); a.textContent = t.join(" "); });
  }

  /* année du copyright, toujours à jour */
  if ($("#copyYear")) $("#copyYear").textContent = new Date().getFullYear();

  function notice(title, html) {
    $("#noticeTitle").textContent = title;
    $("#noticeText").innerHTML = html;
    $("#notice").hidden = false;
    $("#loader").style.display = "none";
  }

  /* ---------- 0. Vérifications ---------- */
  if (location.protocol === "file:") {
    notice("Ce site s'ouvre avec un petit serveur",
      `Les effets 3D ne fonctionnent pas en ouvrant le fichier directement.<br>
       Dans Git Bash, à la racine du projet, lance :
       <code>python -m http.server 8000</code>
       puis ouvre dans ton navigateur :
       <code>http://localhost:8000</code>`);
    return;
  }
  if (typeof THREE === "undefined") {
    notice("La bibliothèque 3D n'a pas pu se charger", "Vérifie ta connexion internet, puis recharge la page.");
    return;
  }
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $("#gl"), antialias: false, powerPreference: "high-performance" });
  } catch (e) {
    notice("Ton navigateur ne peut pas afficher la 3D", "Essaie avec une version récente de Chrome, Edge ou Firefox.");
    return;
  }

  /* ---------- 1. Réglages ---------- */
  const CAM_START = 6;       // position de départ de la caméra dans un univers
  const FLY_IN = 16;         // recul de la caméra à l'arrivée dans un univers
  const FLOOR_Y = -1.75;     // sol (pour les reflets)
  const LOW_TEX = isTouch ? 900 : 1280;
  const HI_TEX = 4096;       // photo ouverte : pleine définition des copies (2000 px), utile pour le zoom
  const MAX_ZOOM = 3;
  const PR = Math.min(devicePixelRatio, 1.75);

  const STYLES = {
    couloir: {
      bg: 0x0a0a0b, step: 4.4, chGap: 10, view: 6.2, fog: [9, 34],
      ink: "rgba(235,231,224,", accent: "rgba(235,231,224,", dust: [0.93, 0.91, 0.87], dustCount: 2400
    },
    /* comme le couloir, mais aux tons chauds : poussière dorée, accents ambrés */
    voyage: {
      bg: 0x0a0a0b, step: 4.4, chGap: 10, view: 6.2, fog: [9, 34],
      ink: "rgba(238,231,220,", accent: "rgba(222,190,140,", dust: [1.0, 0.86, 0.66], dustCount: 2400
    },
    ecrin: {
      bg: 0x0a0a0b, step: 6.4, chGap: 11, view: 5.2, fog: [8, 31],
      ink: "rgba(238,233,224,", accent: "rgba(214,188,136,", dust: [0.72, 0.78, 1.0], dustCount: 1600
    }
  };

  /* ---------- 2. Scène, caméra, rendu ---------- */
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(STYLES.couloir.bg);
  scene.fog = new THREE.Fog(STYLES.couloir.bg, 9, 34);
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 90);
  renderer.setPixelRatio(PR);
  renderer.setSize(innerWidth, innerHeight, false);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const RT = renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget
    ? THREE.WebGLMultisampleRenderTarget : THREE.WebGLRenderTarget;
  const rt = new RT(innerWidth * PR, innerHeight * PR, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  if (rt.samples !== undefined) rt.samples = 4;

  const uTime = { value: 0 };

  /* Passe finale : vitesse, téléportation, aberration, vignette, grain */
  const postMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: rt.texture }, uVel: { value: 0 }, uWarp: { value: 0 }, uTime,
      uRes: { value: new THREE.Vector2(innerWidth * PR, innerHeight * PR) }
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float uVel; uniform float uWarp; uniform float uTime; uniform vec2 uRes;
      varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 c = vUv - 0.5;
        float r2 = dot(c, c);
        float sp = uVel + uWarp * 1.6;
        vec2 uv = 0.5 + c * (1.0 - r2 * sp * 0.45);
        vec2 off = c * (0.0035 + sp * 0.035);
        vec3 col = vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
        vec3 acc = col;
        for (int i = 1; i < 10; i++) {
          float t = float(i) / 10.0 * (uVel * 0.07 + uWarp * 0.42);
          acc += texture2D(tDiffuse, uv - c * t).rgb;
        }
        col = acc / 10.0;
        col += uWarp * uWarp * 0.35 * vec3(0.85, 0.9, 1.0) * (1.0 - smoothstep(0.0, 0.5, length(c)));
        col *= 1.0 - smoothstep(0.7, 1.0, uWarp) * 0.92;
        float vig = smoothstep(1.0, 0.3, length(c * vec2(1.0, 0.92)));
        col *= mix(0.5, 1.0, vig);
        /* tramage invisible (1/255) : évite les « marches » dans les dégradés sombres, sans grain visible */
        col += (hash(vUv * uRes) - 0.5) / 255.0;
        gl_FragColor = vec4(col, 1.0);
      }`,
    depthTest: false, depthWrite: false
  });
  const postScene = new THREE.Scene();
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));

  /* ---------- 3. Shaders des photos ---------- */
  const PHOTO_VERT = `
    uniform float uVel; uniform float uHover; uniform vec2 uMouse;
    varying vec2 vUv; varying float vDepth;
    void main(){
      vUv = uv;
      vec3 p = position;
      p.z += sin(uv.x * 3.14159265) * uVel * 0.55;
      p.z += (1.0 - smoothstep(0.0, 0.6, distance(uv, uMouse))) * uHover * 0.08;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vDepth = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`;
  const PHOTO_FRAG = `
    uniform sampler2D uTex; uniform float uLoaded; uniform float uReveal; uniform float uVel;
    uniform float uHover; uniform vec2 uMouse; uniform float uTime; uniform vec3 uBg; uniform float uZoom;
    uniform float uReflect; uniform float uDim; uniform float uMask; uniform vec2 uFog;
    varying vec2 vUv; varying float vDepth;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){
      vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main(){
      vec2 uv = vUv;
      vec2 toM = uv - uMouse; float d = length(toM);
      float ripple = sin(d * 42.0 - uTime * 4.0) * 0.0045 * uHover * (1.0 - smoothstep(0.0, 0.5, d));
      uv += (d > 0.0001 ? toM / d : vec2(0.0)) * ripple;
      uv = (uv - 0.5) * (1.0 - 0.035 * uHover * uZoom) + 0.5;   /* léger zoom au survol (pas pour les toiles détourées) */
      float s = uVel * 0.025;
      vec4 t0 = texture2D(uTex, uv);
      vec3 tex = vec3(texture2D(uTex, uv + vec2(s, 0.0)).r, t0.g, texture2D(uTex, uv - vec2(s, 0.0)).b);
      vec3 ph = vec3(0.05) + 0.03 * noise(vUv * 5.0 + uTime * 0.3);
      vec3 col = mix(ph, tex, uLoaded);

      /* apparition : dissolution lumineuse */
      float n = noise(vUv * 7.0 + 3.0) * 0.65 + noise(vUv * 31.0) * 0.35;
      float r = uReveal * 1.25 - 0.12;
      float vis = smoothstep(n - 0.015, n + 0.015, r);
      float e = r - n;
      float edge = smoothstep(0.0, 0.03, e) * (1.0 - smoothstep(0.03, 0.11, e));
      col += vec3(0.95, 0.93, 0.88) * edge * (1.0 - uReveal) * 1.6;

      /* cadre fin et coins de visée (couloir), bords fondus dans le noir (écrin) */
      vec2 bd = min(vUv, 1.0 - vUv);
      float m = min(bd.x, bd.y);
      float border = 1.0 - smoothstep(0.0, fwidth(m) * 1.5, m);
      float corner = step(bd.x, 0.06) * step(bd.y, 0.06);
      float line = border * (0.35 + corner * 0.65) * (1.0 - uMask);
      col = mix(vec3(0.85, 0.83, 0.79), col, vis);

      col *= uDim;
      col = mix(col, uBg, smoothstep(uFog.x - 1.0, uFog.y - 2.0, vDepth));
      float alpha = max(vis * mix(1.0, t0.a, uLoaded), line * (1.0 - uReveal * 0.85));   /* PNG détouré : transparent hors de l'œuvre */
      float soft = smoothstep(0.0, 0.22, bd.x) * smoothstep(0.0, 0.22, bd.y);
      alpha *= mix(1.0, soft, uMask);
      if (uReflect > 0.5) alpha *= (1.0 - smoothstep(0.0, 0.5, vUv.y)) * mix(0.13, 0.2, uMask);
      if (alpha < 0.004) discard;
      gl_FragColor = vec4(col, alpha);
    }`;

  /* Faisceau de projecteur, flaque de lumière, halo (univers écrin) */
  const BEAM_VERT = `
    varying vec3 vN; varying vec3 vView; varying float vH; varying float vDepth;
    void main(){
      vH = uv.y;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vView = normalize(-mv.xyz);
      vN = normalize(normalMatrix * normal);
      vDepth = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`;
  const BEAM_FRAG = `
    uniform vec3 uColor; uniform float uInt; uniform float uTime;
    varying vec3 vN; varying vec3 vView; varying float vH; varying float vDepth;
    void main(){
      float facing = abs(dot(vN, vView));
      float a = pow(facing, 3.0) * (0.35 + 0.65 * vH) * uInt;
      a *= smoothstep(0.0, 0.35, vH) * (1.0 - smoothstep(0.62, 0.95, vH));
      a *= (1.0 - smoothstep(12.0, 30.0, vDepth)) * smoothstep(0.4, 2.5, vDepth);
      a *= 0.9 + 0.1 * sin(uTime * 1.6 + vH * 11.0);
      gl_FragColor = vec4(uColor, a * 0.03);
    }`;
  const GLOW_VERT = `
    varying vec2 vUv; varying float vDepth;
    void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const GLOW_FRAG = `
    uniform vec3 uColor; uniform float uInt; uniform float uPow;
    varying vec2 vUv; varying float vDepth;
    void main(){
      float r = length(vUv - 0.5) * 2.0;
      float a = pow(1.0 - smoothstep(0.0, 1.0, r), uPow) * uInt;
      a *= 1.0 - smoothstep(12.0, 30.0, vDepth);
      gl_FragColor = vec4(uColor, a);
    }`;

  const geo = new THREE.PlaneGeometry(1, 1, 40, 40);
  const quad = new THREE.PlaneGeometry(1, 1);
  const beamGeo = new THREE.CylinderGeometry(0.06, 1, 1, 48, 1, true);
  beamGeo.translate(0, 0.5, 0);
  const poolGeo = new THREE.CircleGeometry(0.5, 48);
  const blank = new THREE.DataTexture(new Uint8Array([14, 14, 15, 255]), 1, 1, THREE.RGBAFormat);
  blank.needsUpdate = true;

  /* ---------- 4. Construction des univers ---------- */
  const CFG = typeof UNIVERS !== "undefined" && UNIVERS.length ? UNIVERS : [{
    nom: "Paysages urbains", accroche: "Photographies", sousTitre: "Une traversée en noir et blanc", style: "couloir",
    dossier: typeof DOSSIER_PHOTOS !== "undefined" ? DOSSIER_PHOTOS : "photos/",
    chapitres: typeof CHAPITRES !== "undefined" ? CHAPITRES : []
  }];

  function buildWorld(cfg, wi) {
    const st = STYLES[cfg.style] || STYLES.couloir;
    const ecrin = cfg.style === "ecrin";
    const w = {
      cfg, st, ecrin, index: wi, nom: cfg.nom || `Univers ${wi + 1}`, sousTitre: cfg.sousTitre || "",
      accroche: cfg.accroche || "", items: [], chapters: [], titleMeshes: [], photoMeshes: [],
      group: new THREE.Group(), bg: new THREE.Color(st.bg)
    };
    let z = -14;
    (cfg.chapitres || []).forEach((ch, ci) => {
      const c = { titre: ch.titre, sousTitre: ch.sousTitre || "", index: ci, z, items: [], world: w };
      w.chapters.push(c);
      z -= st.chGap;
      (ch.photos || []).forEach((p) => {
        const it = {
          ...p, chapter: c, world: w, index: w.items.length, z,
          son: p.son !== undefined ? p.son : ch.son !== undefined ? ch.son : cfg.son || null,
          /* cadre noir présent dans le fichier (js/photos.js) : retiré du tirage dans l'Atelier */
          cadre: p.cadre ? { l: p.cadre[0], t: p.cadre[1], r: p.cadre[2], b: p.cadre[3] } : null,
          side: w.items.length % 2 ? 1 : -1,
          ratio: p.w && p.h ? p.w / p.h : 1.5,
          url: (cfg.dossier || "photos/") + encodeURIComponent(p.f),
          state: null, revealT: 0, phase: Math.random() * 6.28
        };
        w.items.push(it);
        c.items.push(it);
        z -= st.step;
      });
      z -= st.chGap - st.step;
    });
    w.END_Z = z - 4;
    w.EPI_Z = w.END_Z - 5.6;
    w.MAX_S = CAM_START - w.END_Z;
    const sFor = (zz, back) => clamp(CAM_START - zz - back, 0, w.MAX_S);
    w.items.forEach((it) => (it.s = sFor(it.z, st.view)));
    w.chapters.forEach((c) => (c.s = sFor(c.z, 7.5)));

    /* photos + reflets */
    w.items.forEach((it) => {
      const u = {
        uTex: { value: blank }, uLoaded: { value: 0 }, uReveal: { value: 0 }, uVel: { value: 0 },
        uHover: { value: 0 }, uMouse: { value: new THREE.Vector2(0.5, 0.5) }, uTime, uZoom: { value: 1 },
        uBg: { value: new THREE.Vector3(w.bg.r, w.bg.g, w.bg.b) }, uReflect: { value: 0 }, uDim: { value: 1 },
        uMask: { value: 0 }, uFog:   /* photos affichées en entier (plus de bords fondus) */ { value: new THREE.Vector2(st.fog[0], st.fog[1]) }
      };
      const common = { vertexShader: PHOTO_VERT, fragmentShader: PHOTO_FRAG, transparent: true, extensions: { derivatives: true } };
      it.u = u;
      if (it.rond) u.uZoom.value = 0;   /* toile détourée : la goutte d'eau oui, le zoom non (elle sortirait de son emplacement) */
      it.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...common, uniforms: u }));
      it.refl = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...common, uniforms: { ...u, uReflect: { value: 1 } }, depthWrite: false, side: THREE.DoubleSide }));
      it.mesh.userData.item = it;
      w.photoMeshes.push(it.mesh);
      w.group.add(it.mesh, it.refl);

      if (ecrin) {
        it.light = { value: 0 };
        const beamMat = new THREE.ShaderMaterial({
          uniforms: { uColor: { value: new THREE.Color(0.9, 0.9, 0.9) }, uInt: it.light, uTime },
          vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG,
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
        });
        it.beam = new THREE.Mesh(beamGeo, beamMat);
        const glowMat = (color, power, k) => new THREE.ShaderMaterial({
          uniforms: { uColor: { value: color }, uInt: { value: 0 }, uPow: { value: power } },
          vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG,
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, userData: { k }
        });
        it.pool = new THREE.Mesh(poolGeo, glowMat(new THREE.Color(0.86, 0.86, 0.86), 2.0, 0.28));   /* lumière neutre : pas de teinte bleue */
        it.pool.rotation.x = -Math.PI / 2;
        it.halo = new THREE.Mesh(quad, glowMat(new THREE.Color(0.5, 0.5, 0.5), 2.6, 0.11));
        it.halo.renderOrder = -1;
        w.group.add(it.beam, it.pool, it.halo);
      }
    });

    /* poussière lumineuse */
    {
      const N = Math.round((isTouch ? 0.4 : 1) * st.dustCount);
      const pos = new Float32Array(N * 3), seed = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 16;
        pos[i * 3 + 1] = FLOOR_Y + Math.random() * 6.5;
        pos[i * 3 + 2] = lerp(CAM_START + FLY_IN + 8, w.END_Z - 12, Math.random());
        seed[i] = Math.random();
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
      const m = new THREE.ShaderMaterial({
        uniforms: { uTime, uPR: { value: PR }, uColor: { value: new THREE.Vector3(...st.dust) } },
        vertexShader: `
          uniform float uTime; uniform float uPR; attribute float aSeed; varying float vA;
          void main(){
            vec3 p = position;
            p.y += sin(uTime * 0.2 + aSeed * 6.283) * 0.18;
            p.x += cos(uTime * 0.13 + aSeed * 12.0) * 0.14;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            float d = -mv.z;
            gl_PointSize = (1.0 + aSeed * 2.4) * uPR * (12.0 / max(d, 0.5));
            vA = (0.3 + 0.7 * fract(aSeed * 7.31)) * (1.0 - smoothstep(10.0, 30.0, d)) * smoothstep(0.3, 2.0, d)
               * (0.55 + 0.45 * sin(uTime * 1.3 + aSeed * 40.0));
          }`,
        fragmentShader: `
          uniform vec3 uColor; varying float vA;
          void main(){
            float r = length(gl_PointCoord - 0.5);
            gl_FragColor = vec4(uColor, smoothstep(0.5, 0.0, r) * vA * 0.6);
          }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      });
      w.group.add(new THREE.Points(g, m));
    }

    /* lignes de fuite au sol (couloir) */
    if (!ecrin) {
      const v = [];
      const z0 = CAM_START + FLY_IN + 14, z1 = w.END_Z - 30;
      [-4.2, -1.15, 1.15, 4.2].forEach((x) => v.push(x, FLOOR_Y, z0, x, FLOOR_Y, z1));
      for (let zz = z0; zz > z1; zz -= 2.2) v.push(-1.15, FLOOR_Y, zz, -0.95, FLOOR_Y, zz, 0.95, FLOOR_Y, zz, 1.15, FLOOR_Y, zz);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
      w.group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x55534f, transparent: true, opacity: 0.55 })));
    }

    w.group.visible = false;
    scene.add(w.group);
    return w;
  }

  const worlds = CFG.map(buildWorld);
  let W = worlds[0];
  W.group.visible = true;

  function layoutWorld(w) {
    const narrow = innerWidth / innerHeight < 1;
    w.items.forEach((it) => {
      let h, wd, x, rot, y;
      if (w.ecrin) {
        h = narrow ? 1.5 : 2.4;
        wd = h * it.ratio;
        const maxW = narrow ? 1.9 : 3.4, maxH = narrow ? 2.0 : 2.8;
        if (wd > maxW) { wd = maxW; h = wd / it.ratio; }
        if (h > maxH) { h = maxH; wd = h * it.ratio; }
        x = narrow ? it.side * 0.5 : it.side * (0.6 + wd / 2);
        rot = narrow ? -it.side * 0.08 : -it.side * 0.18;
        y = 0.3;
      } else {
        h = narrow ? 1.45 : 2.3;
        wd = h * it.ratio;
        const maxW = narrow ? 1.9 : 4.6, maxH = narrow ? 2.1 : 2.9;
        if (wd > maxW) { wd = maxW; h = wd / it.ratio; }
        if (h > maxH) { h = maxH; wd = h * it.ratio; }
        rot = narrow ? -it.side * 0.14 : -it.side * 0.3;
        x = narrow ? it.side * 0.62 : it.side * (1.15 + (wd / 2) * Math.cos(0.3));
        y = 0.12 + Math.max(0, h - 2.3) * 0.25;
      }
      it.w3 = wd; it.h3 = h; it.baseY = y; it.baseRot = rot;
      it.mesh.position.set(x, y, it.z);
      it.mesh.rotation.set(0, rot, 0);
      it.mesh.scale.set(wd, h, 1);
      it.refl.position.set(x, 2 * FLOOR_Y - y, it.z);
      it.refl.rotation.set(0, rot, 0);
      it.refl.scale.set(wd, -h, 1);
      if (w.ecrin) {
        /* faisceau qui tombe d'en haut : à hauteur du haut de la photo, il a la largeur de la photo */
        const top = 4.6, H = top - FLOOR_Y, yt = y + h / 2;
        const rad = (wd / 2) * 1.08 * H / Math.max(0.5, top - yt);
        it.beam.position.set(x, FLOOR_Y, it.z);
        it.beam.rotation.set(0, rot, 0);
        it.beam.scale.set(rad, H, rad * 0.45);
        it.pool.position.set(x, FLOOR_Y + 0.01, it.z);
        it.pool.scale.set(rad * 2.1, rad * 0.95, 1);
        it.halo.position.set(x, y, it.z - 0.08);
        it.halo.rotation.set(0, rot, 0);
        it.halo.scale.set(wd * 1.7, h * 1.7, 1);
      }
    });
    const titleScale = narrow ? clamp((innerWidth / innerHeight) * 1.25, 0.45, 1) : 1;
    w.titleMeshes.forEach((m) => m.scale.setScalar(m.userData.noScale ? 1 : titleScale));
  }

  /* ---------- 5. Titres flottants (dessinés en texte) ---------- */
  function wrapLines(ctx, text, maxW) {
    const out = []; let line = "";
    text.split(/\s+/).forEach((wd) => {
      const test = line ? line + " " + wd : wd;
      if (ctx.measureText(test).width > maxW && line) { out.push(line); line = wd; } else line = test;
    });
    if (line) out.push(line);
    return out;
  }
  function textPlane(w, lines, wd, h, zz, opts = {}) {
    /* toile 2048 x 1024 (paysage) par défaut, ou au format demandé (ex. 1024 x 2048 pour un téléphone) */
    const cv = document.createElement("canvas");
    cv.width = opts.cw || 2048; cv.height = opts.ch || 1024;
    const cx = cv.width / 2;
    const ctx = cv.getContext("2d");
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    lines.forEach((l) => {
      if (l.rule) { ctx.fillStyle = l.color; ctx.fillRect(cx - l.rule / 2, l.y, l.rule, 2); return; }
      if (l.img) {
        if (l.img.naturalWidth) {
          const ih = (l.w * l.img.naturalHeight) / l.img.naturalWidth;
          ctx.globalAlpha = l.alpha || 1;
          ctx.drawImage(l.img, cx - l.w / 2, l.y - ih / 2, l.w, ih);
          ctx.globalAlpha = 1;
        }
        return;
      }
      let font = l.font;
      ctx.font = font; ctx.fillStyle = l.color;
      if ("letterSpacing" in ctx) ctx.letterSpacing = l.spacing || "0px";
      /* texte trop long pour une ligne : on réduit la taille jusqu'à ce qu'il tienne */
      if (l.maxW) {
        let size = parseInt((font.match(/(\d+)px/) || [0, 0])[1], 10);
        while (size > 20 && ctx.measureText(l.text).width > l.maxW) {
          size -= 6;
          font = font.replace(/\d+px/, size + "px");
          ctx.font = font;
        }
      }
      if (l.wrap) wrapLines(ctx, l.text, l.wrap).forEach((t, i) => ctx.fillText(t, cx, l.y + i * l.lh));
      else ctx.fillText(l.text, cx, l.y);
    });
    const tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = maxAniso;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wd, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
    mesh.position.set(0, opts.y !== undefined ? opts.y : 0.3, zz);
    mesh.userData.z = zz;
    mesh.userData.epi = !!opts.epi;
    w.group.add(mesh);
    w.titleMeshes.push(mesh);
    /* titre déjà dessiné en image (ex. avec une police qu'on ne peut pas publier) :
       on remplace le texte par l'image ; si elle manque, le texte dessiné reste */
    if (opts.image) {
      new THREE.TextureLoader().load(opts.image, (img) => {
        img.anisotropy = maxAniso;
        mesh.material.map.dispose();
        mesh.material.map = img;
        mesh.material.needsUpdate = true;
      }, undefined, () => {});
    }
    return mesh;
  }
  const MONO = '"IBM Plex Mono", monospace', SERIF = '"Cormorant Garamond", serif';
  function buildTitles(w) {
    const I = w.st.ink, A = w.st.accent;
    const img = (name) => (w.cfg.titresImages ? { image: w.cfg.titresImages + name } : {});
    textPlane(w, [
      { text: `BENJAMIN HOFFELÉ  —  ${(w.accroche || "").toUpperCase()}`, font: `300 34px ${MONO}`, color: A + ".7)", spacing: "14px", y: 300 },
      { text: w.nom, font: `italic 300 300px ${SERIF}`, color: I + "1)", y: 540, maxW: 1880 },
      { rule: 120, color: A + ".45)", y: 720 },
      { text: w.sousTitre, font: `300 60px ${SERIF}`, color: I + ".7)", y: 800 }
    ], 8.6, 4.3, -3, img("intro.png"));
    w.chapters.forEach((c) => textPlane(w, [
      { text: w.cfg.shop ? "EN SITUATION" : `CHAPITRE ${ROMAN[c.index] || c.index + 1}`, font: `300 34px ${MONO}`, color: A + ".7)", spacing: "14px", y: 300 },
      { rule: 90, color: A + ".45)", y: 350 },
      { text: c.titre, font: `italic 300 240px ${SERIF}`, color: I + "1)", y: 530, maxW: 1880 },
      { text: c.sousTitre, font: `300 64px ${SERIF}`, color: I + ".72)", y: 720 },
      { text: `${pad(c.items.length)} ${w.cfg.shop ? "AMBIANCES" : w.ecrin ? "ŒUVRES" : "PHOTOGRAPHIES"}`, font: `300 26px ${MONO}`, color: A + ".55)", spacing: "10px", y: 830 }
    ], 7.4, 3.7, c.z, img(`chapitre-${c.index + 1}.png`)));
    if (!w.cfg.shop) buildEpilogue(w);
    layoutWorld(w);
  }

  /* Épilogue 3D : copie exacte de la mise en page du texte « À propos » sur l'écran du visiteur.
     Au bout du couloir, le panneau couvre tout l'écran et chaque élément est à la même place
     que le vrai texte : le passage de l'un à l'autre est invisible (téléphone comme PC). */
  const EPI_DIST = 5.6;
  function buildEpilogue(w) {
    if (w.epiMesh) {
      w.group.remove(w.epiMesh);
      w.epiMesh.material.map.dispose();
      w.epiMesh.geometry.dispose();
      w.titleMeshes = w.titleMeshes.filter((m) => m !== w.epiMesh);
    }
    const btn = $("#aboutNext");
    const saved = btn.textContent;
    const next = worlds.length > 1 ? worlds[(w.index + 1) % worlds.length] : null;
    btn.textContent = next ? `Voyager vers ${next.nom} →` : "";
    const VW = innerWidth, VH = innerHeight, k = 2048 / Math.max(VW, VH);
    const cv = document.createElement("canvas");
    cv.width = Math.round(VW * k); cv.height = Math.round(VH * k);
    const ctx = cv.getContext("2d");
    ctx.scale(k, k);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const drawText = (el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !el.textContent.trim()) return;
      const cs = getComputedStyle(el);
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      if ("letterSpacing" in ctx) ctx.letterSpacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing;
      ctx.fillStyle = cs.color;
      ctx.globalAlpha = parseFloat(cs.opacity) || 1;
      let text = el.textContent.replace(/\s+/g, " ").trim();
      if (cs.textTransform === "uppercase") text = text.toUpperCase();
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2;
      const lines = wrapLines(ctx, text, r.width + 2);
      const y0 = r.top + (r.height - lines.length * lh) / 2 + lh / 2;
      lines.forEach((t, i) => ctx.fillText(t, r.left + r.width / 2, y0 + i * lh));
      ctx.globalAlpha = 1;
    };
    const drawPill = (el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !el.textContent.trim()) return;
      const cs = getComputedStyle(el);
      ctx.strokeStyle = cs.borderTopColor; ctx.lineWidth = parseFloat(cs.borderTopWidth) || 1;
      const rad = Math.min(r.height / 2, parseFloat(cs.borderTopLeftRadius) || 0);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(r.left + 0.5, r.top + 0.5, r.width - 1, r.height - 1, rad); else ctx.rect(r.left, r.top, r.width, r.height);
      ctx.stroke();
      drawText(el);
    };
    const logo = $(".about__logo");
    if (logo && logoImg.naturalWidth) {
      const r = logo.getBoundingClientRect();
      ctx.globalAlpha = parseFloat(getComputedStyle(logo).opacity) || 1;
      ctx.drawImage(logoImg, r.left, r.top, r.width, r.height);
      ctx.globalAlpha = 1;
    }
    [".about__kicker", ".about__quote", ".about__text", ".about__mail", ".about__tel", "#restart"].forEach((sel) => { const el = $(sel); if (el) drawText(el); });
    document.querySelectorAll(".about__links a").forEach(drawText);
    drawPill(btn);
    btn.textContent = saved;

    const tf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const ph = 2 * EPI_DIST * tf, pw = ph * camera.aspect;
    const tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = maxAniso;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
    mesh.position.set(0, 0, w.END_Z - EPI_DIST);
    mesh.userData = { z: w.END_Z - EPI_DIST, epi: true, noScale: true };
    w.group.add(mesh);
    w.titleMeshes.push(mesh);
    w.epiMesh = mesh;
  }

  /* ---------- 6. Chargement des images ---------- */
  async function decodeScaled(url, maxSide) {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    const nw = img.naturalWidth, nh = img.naturalHeight;
    const k = Math.min(1, maxSide / Math.max(nw, nh));
    const wd = Math.max(1, Math.round(nw * k)), h = Math.max(1, Math.round(nh * k));
    let src = img;
    if (window.createImageBitmap) {
      try { src = await createImageBitmap(img, { resizeWidth: wd, resizeHeight: h, resizeQuality: "high" }); } catch (e) { src = img; }
    }
    const cv = document.createElement("canvas");
    cv.width = wd; cv.height = h;
    const ctx = cv.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, 0, 0, wd, h);
    if (src.close) src.close();
    img.src = "";
    return { canvas: cv, ratio: nw / nh };
  }
  function makeTex(cv) {
    const t = new THREE.CanvasTexture(cv);
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = maxAniso;
    /* envoi immédiat à la carte graphique : évite les à-coups quand l'image entre dans le champ */
    if (renderer.initTexture) renderer.initTexture(t);
    return t;
  }

  let active = 0, doneCount = 0;
  const totalCount = worlds.reduce((n, w) => n + w.items.length, 0);
  /* avant d'entrer : les 4 premières photos du premier univers + la première de chaque autre univers
     (pour l'aperçu sur l'écran de choix) */
  const firstSet = new Set([...worlds[0].items.slice(0, 4), ...worlds.slice(1).map((w) => w.items[0]).filter(Boolean)]);
  const FIRST = firstSet.size;
  let firstDone = 0;
  function pump() {
    while (active < 2) {
      const camZ = CAM_START - current;
      let best = null, bd = Infinity;
      if (!entered) best = [...firstSet].find((it) => !it.state) || null;
      if (best) { loadItem(best); continue; }
      for (const it of W.items) {
        if (it.state) continue;
        const d = camZ - it.z;
        const score = d >= -6 ? d : 60 - d;
        if (score < bd) { bd = score; best = it; }
      }
      if (!best) for (const w of worlds) { if (w === W) continue; best = w.items.find((it) => !it.state); if (best) break; }
      if (!best) return;
      loadItem(best);
    }
  }
  async function loadItem(it) {
    it.state = "loading";
    active++;
    try {
      const r = it.shop ? await composeShop(it) : await decodeScaled(it.url, LOW_TEX);
      it.lowTex = makeTex(r.canvas);
      if (!it.hiTex) it.u.uTex.value = it.lowTex;
      const th = document.createElement("canvas");
      const k = 520 / Math.max(r.canvas.width, r.canvas.height);
      th.width = Math.round(r.canvas.width * k); th.height = Math.round(r.canvas.height * k);
      th.getContext("2d").drawImage(r.canvas, 0, 0, th.width, th.height);
      it.thumb = th;
      if (Math.abs(r.ratio - it.ratio) > 0.01) { it.ratio = r.ratio; layoutWorld(it.world); }
      it.state = "done";
    } catch (e) {
      console.warn("Photo illisible :", it.url, e);
      it.state = "error";
    }
    active--;
    doneCount++;
    if (firstSet.has(it)) firstDone++;
    pump();
  }

  /* ---------- 7. Écran d'entrée ---------- */
  const loaderEl = $("#loader");
  const subEl = $("#loaderSub");
  let fontsReady = false, ready = false, entered = false, shownPct = 0;
  const t0 = performance.now();
  /* la signature (logo), aussi dessinée sur le panneau 3D de l'épilogue */
  const logoImg = new Image();
  if ($(".about__logo")) logoImg.src = $(".about__logo").src;
  logoImg.addEventListener("load", () => { if (ready) { LOGO.lastP = -1; drawLoaderLogo(1); } });   /* image lente : affichée dès qu'elle arrive */
  Promise.race([
    Promise.all([
      document.fonts.load(`italic 300 100px "Cormorant Garamond"`),
      document.fonts.load(`300 100px "Cormorant Garamond"`),
      document.fonts.load(`300 20px "IBM Plex Mono"`),
      logoImg.decode().catch(() => {})
    ]),
    new Promise((r) => setTimeout(r, 4000))
  ]).then(() => { fontsReady = true; worlds.forEach(buildTitles); });

  /* ----- Logo de chargement : il se matérialise comme les photos des univers
     (coins de visée, puis dissolution lumineuse), au rythme du chargement ----- */
  const logoCv = $("#loaderLogo"), logoCtx = logoCv.getContext("2d");
  const LOGO = { ready: false, W: 0, H: 0, PAD: 50, noise: null, lastP: -1 };
  const lhash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
  const lnoise = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = lhash(ix, iy), b = lhash(ix + 1, iy), c = lhash(ix, iy + 1), d = lhash(ix + 1, iy + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  /* Le logo apparaît à travers un masque de « dissolution » fabriqué ici (bruit), sans jamais relire
     les pixels de l'image : certains navigateurs (Firefox protégé) bloquent cette lecture et le logo restait invisible. */
  const MASK_CELL = 4;   /* taille d'une case du masque, en pixels du logo (adoucie à l'affichage) */
  function prepLogo() {
    if (!logoImg.naturalWidth) return false;
    const LW = 1600, LH = Math.round((LW * logoImg.naturalHeight) / logoImg.naturalWidth), P = LOGO.PAD;
    LOGO.W = LW + P * 2; LOGO.H = LH + P * 2; LOGO.LW = LW; LOGO.LH = LH;
    logoCv.width = LOGO.W; logoCv.height = LOGO.H;
    const MW = Math.ceil(LOGO.W / MASK_CELL), MH = Math.ceil(LOGO.H / MASK_CELL);
    const noise = new Float32Array(MW * MH);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const u = (x * MASK_CELL + MASK_CELL / 2 - P) / LH, v = (y * MASK_CELL + MASK_CELL / 2 - P) / LH;
      noise[y * MW + x] = lnoise(u * 2.2 + 3, v * 2.2 + 3) * 0.65 + lnoise(u * 9.5, v * 9.5) * 0.35;
    }
    const mk = () => { const c = document.createElement("canvas"); c.width = MW; c.height = MH; return c; };
    LOGO.mask = mk(); LOGO.edge = mk();
    LOGO.maskData = LOGO.mask.getContext("2d").createImageData(MW, MH);
    LOGO.edgeData = LOGO.edge.getContext("2d").createImageData(MW, MH);
    LOGO.noise = noise; LOGO.MW = MW; LOGO.MH = MH;
    /* le logo en couleur chaude, pour la lueur au bord de la dissolution */
    const glow = document.createElement("canvas"); glow.width = LOGO.W; glow.height = LOGO.H;
    const g = glow.getContext("2d");
    g.drawImage(logoImg, P, P, LW, LH);
    g.globalCompositeOperation = "source-in"; g.fillStyle = "rgb(255, 228, 190)"; g.fillRect(0, 0, LOGO.W, LOGO.H);
    LOGO.glow = glow;
    LOGO.tmp = document.createElement("canvas"); LOGO.tmp.width = LOGO.W; LOGO.tmp.height = LOGO.H;
    LOGO.ready = true;
    return true;
  }
  function drawLoaderLogo(p) {
    if (!LOGO.ready && !prepLogo()) return;
    if (Math.abs(p - LOGO.lastP) < 0.002) return;
    LOGO.lastP = p;
    const r = p * 1.25 - 0.12, m = LOGO.maskData.data, ed = LOGO.edgeData.data, n0 = LOGO.noise;
    for (let k = 0; k < n0.length; k++) {
      const n = n0[k], e = r - n;
      const vis = smooth(n - 0.015, n + 0.015, r);
      const edge = smooth(0, 0.03, e) * (1 - smooth(0.03, 0.11, e)) * (1 - p);
      m[k * 4 + 3] = Math.round(Math.max(vis, 0.05) * 255);   /* partie pas encore apparue : un très léger fantôme */
      ed[k * 4 + 3] = Math.round(Math.min(1, edge) * 255);
    }
    LOGO.mask.getContext("2d").putImageData(LOGO.maskData, 0, 0);
    LOGO.edge.getContext("2d").putImageData(LOGO.edgeData, 0, 0);
    const P = LOGO.PAD, c = logoCtx;
    c.clearRect(0, 0, LOGO.W, LOGO.H);
    c.globalCompositeOperation = "source-over"; c.globalAlpha = 0.9;
    c.drawImage(logoImg, P, P, LOGO.LW, LOGO.LH);
    c.globalAlpha = 1; c.imageSmoothingEnabled = true;
    c.globalCompositeOperation = "destination-in";
    c.drawImage(LOGO.mask, 0, 0, LOGO.W, LOGO.H);
    /* bord de dissolution : lueur chaude */
    if (p < 1) {
      const t = LOGO.tmp.getContext("2d");
      t.globalCompositeOperation = "source-over"; t.clearRect(0, 0, LOGO.W, LOGO.H);
      t.drawImage(LOGO.glow, 0, 0);
      t.globalCompositeOperation = "destination-in"; t.imageSmoothingEnabled = true;
      t.drawImage(LOGO.edge, 0, 0, LOGO.W, LOGO.H);
      c.globalCompositeOperation = "lighter"; c.globalAlpha = 0.75;
      c.drawImage(LOGO.tmp, 0, 0);
      c.globalAlpha = 1;
    }
    c.globalCompositeOperation = "source-over";
    /* coins de visée, comme autour des photos avant leur apparition */
    const L = 40, x0 = P * 0.35, y0 = P * 0.35, x1 = LOGO.W - P * 0.35, y1 = LOGO.H - P * 0.35;
    logoCtx.strokeStyle = `rgba(235,231,224,${(0.75 * (1 - smooth(0.7, 1, p))).toFixed(3)})`;
    logoCtx.lineWidth = 3;
    logoCtx.beginPath();
    logoCtx.moveTo(x0, y0 + L); logoCtx.lineTo(x0, y0); logoCtx.lineTo(x0 + L, y0);
    logoCtx.moveTo(x1 - L, y0); logoCtx.lineTo(x1, y0); logoCtx.lineTo(x1, y0 + L);
    logoCtx.moveTo(x0, y1 - L); logoCtx.lineTo(x0, y1); logoCtx.lineTo(x0 + L, y1);
    logoCtx.moveTo(x1 - L, y1); logoCtx.lineTo(x1, y1); logoCtx.lineTo(x1, y1 - L);
    logoCtx.stroke();
  }

  function tickLoader() {
    const real = ((fontsReady ? 1 : 0) + firstDone) / (FIRST + 1);
    const timeCap = Math.min(1, (performance.now() - t0) / 2600);   /* au moins 2,6 s : le temps de voir le logo apparaître */
    shownPct = lerp(shownPct, Math.min(real, timeCap), 0.06);
    if (real >= 1 && timeCap >= 1 && shownPct > 0.995) shownPct = 1;
    drawLoaderLogo(shownPct);
    if (!ready && (shownPct >= 1 || performance.now() - t0 > 30000)) {
      ready = true;
      /* 100 % : le logo complet, seul à l'écran un instant… */
      drawLoaderLogo(1);
      subEl.style.opacity = "0";
      setTimeout(() => {
        /* …puis il remonte et les univers arrivent */
        loaderEl.classList.add("is-ready");
        hub.showing = true;
        /* le titre remonte (1,4 s) : on recale les images des univers juste en dessous une fois arrivé */
        $(".loader__center").addEventListener("transitionend", layoutHub);
        setTimeout(layoutHub, 1500);
      }, 1100);
    }
  }
  let enteredAt = 0;
  function enter(withSound) {
    if (entered || !ready) return;
    entered = true;
    enteredAt = performance.now();
    hub.group.visible = false;
    hubLabels.style.display = "none";
    W.group.visible = true;
    document.body.classList.add("is-entered");
    document.body.classList.remove("is-loading");
    if (withSound) setSound(true);
    target = 0;
  }
  /* ----- Écran de choix des univers, en 3D -----
     Les univers sont de vraies photos 3D au bout d'un couloir : la caméra arrive de très loin,
     avec les mêmes effets que dans les univers (vitesse, dissolution lumineuse, coins de visée,
     reflets, poussière). Au clic, la caméra plonge dans l'image et on arrive dans l'univers. */
  let wantSound = false;
  $("#loaderSound").addEventListener("click", () => {
    wantSound = !wantSound;
    $("#loaderSound").setAttribute("aria-pressed", String(wantSound));
    $("#loaderSoundLabel").textContent = wantSound ? "Son activé" : "Son désactivé";
  });
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const HUB_FAR = 46;
  const hub = { group: new THREE.Group(), cards: [], fly: HUB_FAR, flyTarget: HUB_FAR, prevFly: HUB_FAR, vel: 0, camY: 0, dist: 8, started: false, dive: null, hover: -1, labelHover: -1, floorY: -2 };
  const hubLabels = $("#hubLabels");
  {
    const st = STYLES.couloir, bg = new THREE.Color(st.bg);
    worlds.forEach((w, i) => {
      const u = {
        uTex: { value: blank }, uLoaded: { value: 0 }, uReveal: { value: 0 }, uVel: { value: 0 },
        uHover: { value: 0 }, uMouse: { value: new THREE.Vector2(0.5, 0.5) }, uTime, uZoom: { value: 1 },
        uBg: { value: new THREE.Vector3(bg.r, bg.g, bg.b) }, uReflect: { value: 0 }, uDim: { value: 1 },
        uMask: { value: 0 }, uFog: { value: new THREE.Vector2(st.fog[0], st.fog[1]) }
      };
      const common = { vertexShader: PHOTO_VERT, fragmentShader: PHOTO_FRAG, transparent: true, extensions: { derivatives: true } };
      if (w.items[0] && w.items[0].rond) u.uZoom.value = 0;   /* image de l'univers = toile détourée : goutte d'eau oui, zoom non */
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...common, uniforms: u }));
      const refl = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...common, uniforms: { ...u, uReflect: { value: 1 } }, depthWrite: false, side: THREE.DoubleSide }));
      mesh.userData.hubIndex = i;
      hub.group.add(mesh, refl);
      const label = document.createElement("button");
      label.className = "hub__label";
      label.dataset.cursor = "Entrer";
      label.innerHTML = `<span class="hub__num">${ROMAN[i]} — ${w.accroche}</span><span class="hub__name">${w.nom}</span><span class="hub__sub">${pad(w.items.length)} ${w.ecrin ? "œuvres" : "photographies"}</span>`;
      label.addEventListener("click", () => chooseWorld(w));
      label.addEventListener("mouseenter", () => { hub.labelHover = i; });
      label.addEventListener("mouseleave", () => { hub.labelHover = -1; });
      hubLabels.appendChild(label);
      hub.cards.push({ w, i, mesh, refl, u, label, ratio: 1.5, has: false, revealT: 0, x: 0, y: 0, z: 0, h: 2, wd: 3, rot: 0, off: i * 8 });
    });
    /* poussière lumineuse, comme dans les univers */
    const N = isTouch ? 900 : 2000;
    const pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 18;
      pos[i * 3 + 1] = -3 + Math.random() * 8;
      pos[i * 3 + 2] = lerp(70, -30, Math.random());
      seed[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    hub.group.add(new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uTime, uPR: { value: PR }, uColor: { value: new THREE.Vector3(...st.dust) } },
      vertexShader: `
        uniform float uTime; uniform float uPR; attribute float aSeed; varying float vA;
        void main(){
          vec3 p = position;
          p.y += sin(uTime * 0.2 + aSeed * 6.283) * 0.18;
          p.x += cos(uTime * 0.13 + aSeed * 12.0) * 0.14;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = -mv.z;
          gl_PointSize = (1.0 + aSeed * 2.4) * uPR * (12.0 / max(d, 0.5));
          vA = (0.3 + 0.7 * fract(aSeed * 7.31)) * (1.0 - smoothstep(10.0, 30.0, d)) * smoothstep(0.3, 2.0, d)
             * (0.55 + 0.45 * sin(uTime * 1.3 + aSeed * 40.0));
        }`,
      fragmentShader: `
        uniform vec3 uColor; varying float vA;
        void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uColor, smoothstep(0.5, 0.0, r) * vA * 0.6); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    })));
    /* lignes de fuite au sol */
    const v = [];
    [-4.2, -1.15, 1.15, 4.2].forEach((x) => v.push(x, 0, 70, x, 0, -40));
    for (let zz = 70; zz > -40; zz -= 2.2) v.push(-1.15, 0, zz, -0.95, 0, zz, 0.95, 0, zz, 1.15, 0, zz);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    hub.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x55534f, transparent: true, opacity: 0.55 }));
    hub.group.add(hub.lines);
    scene.add(hub.group);
    W.group.visible = false;
  }
  /* place les images des univers (une ligne sur écran large, en colonne sur téléphone)
     et règle la caméra pour qu'elles tiennent sous le titre */
  function layoutHub() {
    const narrow = innerWidth / innerHeight < 1;
    const n = hub.cards.length, perRow = narrow ? 1 : Math.min(n, 3), rows = Math.ceil(n / perRow);
    const H = narrow ? 1.5 : 2.1, GAPX = 0.9, LBL = H * (narrow ? 1.05 : 0.6), GAPY = narrow ? 0.45 : 0.3;
    hub.cards.forEach((c) => {
      let h = H, wd = h * c.ratio;
      const maxW = narrow ? 2.6 : 3.3;
      if (wd > maxW) { wd = maxW; h = wd / c.ratio; }
      c.h = h; c.wd = wd;
    });
    const rowH = H + LBL + GAPY, boxH = rows * rowH - GAPY;
    let boxW = 0;
    for (let r = 0; r < rows; r++) {
      const row = hub.cards.slice(r * perRow, r * perRow + perRow);
      const rw = row.reduce((sum, c) => sum + c.wd, 0) + GAPX * (row.length - 1);
      boxW = Math.max(boxW, rw);
      let x = -rw / 2;
      row.forEach((c) => {
        c.x = x + c.wd / 2; x += c.wd + GAPX;
        c.y = boxH / 2 - r * rowH - H / 2;
        c.rot = narrow || Math.abs(c.x) < 0.1 ? 0 : -Math.sign(c.x) * 0.12;
      });
    }
    hub.floorY = -boxH / 2 - 0.15;
    hub.lines.position.y = hub.floorY;
    hub.cards.forEach((c) => {
      c.mesh.position.set(c.x, c.y, c.z); c.mesh.rotation.set(0, c.rot, 0); c.mesh.scale.set(c.wd, c.h, 1);
      c.refl.visible = rows === 1;
      c.refl.position.set(c.x, 2 * hub.floorY - c.y, c.z); c.refl.rotation.set(0, c.rot, 0); c.refl.scale.set(c.wd, -c.h, 1);
    });
    /* zone libre sous le titre (mesurée) jusqu'à 95 % de la hauteur de l'écran */
    const ui = $(".loader__enter"), uiBottom = ui ? ui.getBoundingClientRect().bottom : innerHeight * 0.36;
    const tf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), TOP = clamp(uiBottom / innerHeight + 0.04, 0.3, 0.6), BOT = 0.93;   /* 0.93 : laisse la place au copyright */
    hub.dist = Math.max(boxH / ((BOT - TOP) * 2 * tf), boxW / (0.86 * 2 * tf * camera.aspect));
    hub.camY = ((TOP + BOT) / 2 - 0.5) * 2 * hub.dist * tf;
  }
  function pickHub(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(hub.cards.map((c) => c.mesh), false);
    for (const h of hits) { const c = hub.cards[h.object.userData.hubIndex]; if (c.u.uReveal.value > 0.3) return { c, uv: h.uv }; }
    return null;
  }
  /* clic sur un univers : la caméra plonge dans l'image, puis téléportation dans l'univers */
  /* ---------- Plein écran ----------
     Sur téléphone, on passe en plein écran en entrant dans un univers (barres du navigateur masquées,
     en portrait comme en paysage). Le bouton ⛶ du menu permet d'y revenir. L'iPhone ne le permet pas :
     là, il faut « Ajouter à l'écran d'accueil » (le site s'ouvre alors comme une appli, voir manifest.webmanifest). */
  const fsEl = document.documentElement;
  const canFull = !!(fsEl.requestFullscreen || fsEl.webkitRequestFullscreen);
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const standalone = () => matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches || navigator.standalone === true;
  function goFull() {
    if (!canFull || isFull() || standalone()) return;
    try {
      const p = fsEl.requestFullscreen ? fsEl.requestFullscreen({ navigationUI: "hide" }) : fsEl.webkitRequestFullscreen();
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  }
  function leaveFull() { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {} }
  const btnFull = $("#btnFull");
  const syncFull = () => { btnFull.hidden = !canFull || standalone(); btnFull.classList.toggle("is-on", isFull()); };
  btnFull.addEventListener("click", () => (isFull() ? leaveFull() : goFull()));
  document.addEventListener("fullscreenchange", syncFull);
  document.addEventListener("webkitfullscreenchange", syncFull);
  syncFull();

  function chooseWorld(w) {
    if (entered || !hub.showing || hub.dive) return;
    if (isTouch) goFull();   /* téléphone / tablette : plein écran en entrant (le toucher autorise la demande) */
    /* le son démarre à l'arrivée dans l'univers choisi (pas avant, sinon on entendrait l'ancien univers) ;
       on prépare juste l'audio maintenant, pendant le clic, comme l'exigent les navigateurs */
    if (wantSound && !soundOn) { if (!audio) audio = buildAudio(); if (audio) audio.ctx.resume(); hub.soundOnArrival = true; }
    if (!wantSound && soundOn) setSound(false);
    hub.dive = { c: hub.cards.find((c) => c.w === w), t: 0 };
    hubLabels.classList.add("is-leaving");
    loaderEl.classList.add("is-diving");
    chime();
  }
  function finishChoose() {
    const w = hub.dive.c.w;
    hub.dive = null;   /* la plongée est finie : l'écran de choix s'arrête (sinon il relancerait l'arrivée sans fin) */
    switchWorld(w);
    enter(false);
    if (hub.soundOnArrival) { hub.soundOnArrival = false; setSound(true); }
    mode = "warp";
    document.body.classList.add("is-warp");
    Object.assign(warp, { active: true, t: 0.95, to: w, switched: true, fx: 1 });
  }
  const hubProj = new THREE.Vector3();
  function updateHub(dt, f) {
    if (hub.showing && !hub.started) { hub.started = true; hub.flyTarget = 0; }
    hub.fly = lerp(hub.fly, hub.flyTarget, f(reduceMotion ? 0.2 : 0.03));
    const v = (hub.prevFly - hub.fly) / Math.max(dt * 60, 0.001);
    hub.prevFly = hub.fly;
    hub.vel = lerp(hub.vel, clamp(v / 0.5, -1, 1), f(0.15));
    const progress = 1 - hub.fly / HUB_FAR;
    const hoverI = hub.dive ? -1 : hub.labelHover >= 0 ? hub.labelHover : hub.hover;
    hub.cards.forEach((c) => {
      /* les univers arrivent l'un après l'autre : chacun part plus loin, puis se met en ligne */
      c.z = -c.off * (1 - smooth(0.35, 1, progress));
      c.mesh.position.z = c.refl.position.z = c.z;
      if (!c.has) {
        const it = c.w.items[0];
        if (it && it.lowTex) {
          c.u.uTex.value = it.lowTex; c.has = true;
          if (Math.abs(it.ratio - c.ratio) > 0.01) { c.ratio = it.ratio; layoutHub(); }
        }
      }
      const u = c.u;
      u.uLoaded.value = lerp(u.uLoaded.value, c.has ? 1 : 0, f(0.08));
      if (c.has && camera.position.z - c.z < 24) c.revealT = 1;
      if (c.revealT) u.uReveal.value = Math.min(1, u.uReveal.value + dt * 0.55);
      u.uVel.value = hub.vel * 0.6 * motion;
      u.uHover.value = lerp(u.uHover.value, c.i === hoverI ? 1 : 0, f(0.08));
      u.uDim.value = lerp(u.uDim.value, hub.dive && hub.dive.c !== c ? 0.15 : 1, f(0.08));
      /* nom de l'univers sous l'image */
      hubProj.set(c.x, c.y - c.h / 2 - 0.12, c.z).project(camera);
      const sx = ((hubProj.x + 1) / 2) * innerWidth, sy = ((1 - hubProj.y) / 2) * innerHeight;
      const op = smooth(0.6, 1, u.uReveal.value) * smooth(0.85, 1, progress);
      c.label.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, 0)`;
      c.label.style.opacity = op.toFixed(3);
      c.label.style.pointerEvents = op > 0.5 ? "auto" : "none";
      c.label.classList.toggle("is-hover", c.i === hoverI);
    });
    if (hub.dive) {
      hub.dive.t += dt;
      if (hub.dive.t > 1.05) finishChoose();
    }
  }

  /* ---------- 8. Son : une musique par univers (fondu enchaîné), sinon ambiance générée ---------- */
  let audio = null, soundOn = false;
  const DEFAULT_MUSIC = typeof MUSIQUE !== "undefined" && MUSIQUE ? MUSIQUE : "";
  const musicOf = (w) => (w.cfg && w.cfg.musique) || DEFAULT_MUSIC;
  function startSynth(a) {
    if (a.synthStarted) return;
    a.synthStarted = true;
    const { ctx, synthGain } = a;
    [55, 82.41, 110, 164.81, 220.5, 329.6].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = i % 2 ? "sine" : "triangle"; o.frequency.value = f; o.detune.value = (Math.random() - 0.5) * 10;
      const g = ctx.createGain(); g.gain.value = 0.16 / (i + 1);
      const l = ctx.createOscillator(); l.frequency.value = 0.04 + i * 0.027;
      const lg = ctx.createGain(); lg.gain.value = 0.07 / (i + 1);
      l.connect(lg); lg.connect(g.gain); o.connect(g); g.connect(synthGain); o.start(); l.start();
    });
  }
  function buildAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    const filter = ctx.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = 18000; filter.Q.value = 0.6;
    const duck = ctx.createGain(); duck.gain.value = 1;   /* la musique baisse un peu quand on passe près d'une photo qui « sonne » */
    filter.connect(duck); duck.connect(master);
    const ambBus = ctx.createGain(); ambBus.gain.value = 0; ambBus.connect(master);
    const synthGain = ctx.createGain(); synthGain.gain.value = 0; synthGain.connect(filter);
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = "bandpass"; nf.frequency.value = 500; nf.Q.value = 0.7;
    const ng = ctx.createGain(); ng.gain.value = 0;
    noise.connect(nf); nf.connect(ng); ng.connect(master); noise.start();
    return { ctx, master, filter, duck, ambBus, nf, ng, synthGain, tracks: new Map(), usingSynth: false, synthStarted: false };
  }
  /* la piste musicale d'un univers (créée une seule fois, partagée si deux univers ont la même) */
  /* « musique » peut être un seul fichier ou une liste : les morceaux s'enchaînent, puis la liste recommence */
  function trackFor(w) {
    const list = [].concat(musicOf(w) || []).filter(Boolean);
    if (!list.length || !audio) return null;
    const key = list.join("|");
    if (audio.tracks.has(key)) return audio.tracks.get(key);
    const el = new Audio();
    el.loop = false;   /* la boucle est gérée ici, pour pouvoir faire des fondus */
    el.preload = "auto";
    el.src = encodeURI(list[0]);
    const g = audio.ctx.createGain(); g.gain.value = 0;
    /* « fin » : fondu de sortie sur les dernières secondes de chaque morceau, puis fondu d'entrée */
    const fin = audio.ctx.createGain(); fin.gain.value = 1;
    audio.ctx.createMediaElementSource(el).connect(fin);
    fin.connect(g);
    g.connect(audio.filter);
    const t = { el, g, fin, ok: true, stop: null, list, i: 0, fails: 0, fadingOut: false };
    const playing = () => soundOn && t === trackFor(W) && t.ok;
    const FADE = 3;
    el.addEventListener("timeupdate", () => {
      if (t.fadingOut || !el.duration || !isFinite(el.duration)) return;
      const left = el.duration - el.currentTime;
      if (left < FADE) {
        t.fadingOut = true;
        const now = audio.ctx.currentTime;
        fin.gain.cancelScheduledValues(now);
        fin.gain.setValueAtTime(fin.gain.value, now);
        fin.gain.linearRampToValueAtTime(0, now + Math.max(0.2, left));
      }
    });
    const next = () => {
      if (list.length === 1) el.currentTime = 0;
      else { t.i = (t.i + 1) % list.length; el.src = encodeURI(list[t.i]); }
      /* reprise en fondu */
      const now = audio.ctx.currentTime;
      fin.gain.cancelScheduledValues(now);
      fin.gain.setValueAtTime(0, now);
      fin.gain.linearRampToValueAtTime(1, now + 2.5);
      t.fadingOut = false;
      if (playing()) el.play().catch(() => {});
    };
    /* morceau fini : on passe au suivant (ou on reprend le même) */
    el.addEventListener("ended", next);
    /* fichier introuvable : on le saute ; si aucun ne fonctionne, ambiance générée */
    el.addEventListener("error", () => {
      t.fails++;
      if (t.fails >= list.length) { t.ok = false; applyWorldAudio(); } else next();
    });
    el.addEventListener("playing", () => { t.fails = 0; });
    audio.tracks.set(key, t);
    return t;
  }
  /* fait entendre la musique de l'univers en cours, en fondu ; les autres s'éteignent */
  function applyWorldAudio() {
    if (!audio) return;
    const now = audio.ctx.currentTime;
    const cur = trackFor(W);
    const useTrack = !!(cur && cur.ok);
    audio.usingSynth = !useTrack;
    if (!useTrack) startSynth(audio);
    audio.synthGain.gain.cancelScheduledValues(now);
    audio.synthGain.gain.setTargetAtTime(soundOn && !useTrack ? 0.32 : 0, now, 1.0);
    for (const t of audio.tracks.values()) {
      const on = soundOn && t === cur && t.ok;
      t.g.gain.cancelScheduledValues(now);
      t.g.gain.setTargetAtTime(on ? 0.85 : 0, now, on ? 1.2 : 0.5);
      clearTimeout(t.stop);
      if (on) {
        if (t.el.paused) t.el.play().catch(() => { t.ok = false; applyWorldAudio(); });
      } else if (!t.el.paused) {
        t.stop = setTimeout(() => { if (!(soundOn && t === trackFor(W) && t.ok)) t.el.pause(); }, 2500);
      }
    }
  }
  function setSound(on) {
    soundOn = on;
    $("#btnSound").setAttribute("aria-pressed", String(on));
    $("#soundLabel").textContent = on ? "Son" : "Muet";
    if (on && !audio) audio = buildAudio();
    if (!audio) return;
    const now = audio.ctx.currentTime;
    audio.master.gain.cancelScheduledValues(now);
    if (on) audio.ctx.resume();
    audio.master.gain.setTargetAtTime(on ? 1 : 0, now, on ? 0.6 : 0.3);
    applyWorldAudio();
  }
  /* ---------- 8 bis. Son 3D : chaque photo a son ambiance (métro, pluie, ville…) ----------
     Le son est placé sur la photo : il vient de gauche ou de droite, monte quand on s'approche,
     passe derrière soi quand on la dépasse (au casque, c'est saisissant).
     Les ambiances sont fabriquées ici même (aucun fichier à charger) ; on peut aussi donner un vrai
     enregistrement : son: "son/ambiances/mon-son.mp3" (voir js/photos.js). */
  const AMB_CFG = Object.assign({ volume: 1, baisseMusique: 0.35, portee: 15 }, typeof SONS_3D !== "undefined" ? SONS_3D : {});
  const ambBufs = new Map(), ambLive = new Map();
  let ambDuck = 0;
  /* fabrique une boucle de 8 à 9 s ; la fin se fond dans le début (aucune coupure audible) */
  function synthAmbiance(type, sr) {
    const L = type === "metro" ? 8.8 : 8, X = 1;
    const N = Math.round((L + X) * sr), d = new Float32Array(N);
    const R = Math.random, tau = Math.PI * 2;
    let b = 0;   /* bruit « brun » (grave, doux) */
    const brown = () => (b = (b + 0.02 * (R() * 2 - 1)) / 1.02) * 3.5;
    const lp = (f) => { const a = Math.exp(-tau * f / sr); let y = 0; return (x) => (y = (1 - a) * x + a * y); };
    const bp = (f, q) => {   /* filtre « résonant » simple (pour les voix, les sifflements) */
      const w0 = tau * f / sr, al = Math.sin(w0) / (2 * q), c = Math.cos(w0), a0 = 1 + al;
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      return (x) => { const y = (al * x - al * x2 + 2 * c * y1 - (1 - al) * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
    };
    /* ondes lentes qui bouclent parfaitement sur L secondes */
    const slow = (t, k, ph) => 0.5 + 0.5 * Math.sin(tau * (k * t / L) + ph);
    const add = (t0, len, fn) => { const i0 = Math.max(0, Math.round(t0 * sr)), n = Math.round(len * sr); for (let i = 0; i < n && i0 + i < N; i++) d[i0 + i] += fn(i / sr); };
    const ping = (t0, f, dec, amp) => add(t0, Math.min(3, 6 / dec), (t) => Math.sin(tau * f * t) * Math.exp(-t * dec) * amp);
    const burst = (t0, dec, amp, cut) => { const g = lp(cut); add(t0, Math.min(1, 7 / dec), (t) => g(R() * 2 - 1) * Math.exp(-t * dec) * amp); };

    if (type === "metro") {
      const g = lp(180);
      for (let i = 0; i < N; i++) { const t = i / sr; d[i] = g(brown()) * 1.4 * (0.75 + 0.25 * slow(t, 1, 0)); }
      for (let t = 0.3; t < L + X; t += 1.1) { [0, 0.13].forEach((o) => { burst(t + o, 45, 0.9, 1400); ping(t + o, 62, 18, 0.5); }); }
      add(3.2, 2.6, (t) => Math.sin(tau * (2650 + 40 * Math.sin(tau * 5 * t)) * t) * Math.sin(Math.PI * t / 2.6) * 0.045);   /* crissement */
    } else if (type === "pluie") {
      const g1 = lp(6500), g2 = lp(900);
      for (let i = 0; i < N; i++) { const t = i / sr, w = R() * 2 - 1; d[i] = (g1(w) - g2(w)) * 0.55 * (0.85 + 0.15 * slow(t, 2, 1)) + g2(brown()) * 0.12; }
      for (let k = 0; k < (L + X) * 55; k++) burst(R() * (L + X), 260 + R() * 300, 0.25 + R() * 0.5, 3500 + R() * 4000);
      for (let k = 0; k < (L + X) * 3; k++) ping(R() * (L + X), 900 + R() * 1400, 90, 0.08);   /* gouttes dans une flaque */
    } else if (type === "vent") {
      let y = 0;
      const whistle = bp(720, 9);
      for (let i = 0; i < N; i++) {
        const t = i / sr, m = slow(t, 1, 0) * 0.6 + slow(t, 3, 2) * 0.4, f = 160 + 700 * m, a = Math.exp(-tau * f / sr);
        y = (1 - a) * (R() * 2 - 1) + a * y;
        d[i] = y * (0.35 + 1.1 * m) * 2.2 + whistle(y) * 0.6 * slow(t, 2, 4) ** 3;
      }
    } else if (type === "eau") {
      const g = lp(650), h = lp(2600);
      for (let i = 0; i < N; i++) {
        const t = i / sr, wave = Math.max(0, Math.sin(tau * t * 0.55 + 1.2 * Math.sin(tau * t / L * 2))) ** 2;
        d[i] = g(brown()) * 1.2 * (0.4 + 0.6 * wave) + h(R() * 2 - 1) * 0.12 * wave;
      }
      for (let k = 0; k < (L + X) * 6; k++) { const t0 = R() * (L + X), f0 = 280 + R() * 500; add(t0, 0.05, (t) => Math.sin(tau * (f0 + 9000 * t) * t) * Math.exp(-t * 70) * 0.18); }   /* clapotis */
    } else if (type === "usine") {
      const g = lp(120);
      for (let i = 0; i < N; i++) { const t = i / sr; d[i] = g(brown()) * 1.1 + (Math.sin(tau * 50 * t) * 0.09 + Math.sin(tau * 100 * t) * 0.05 + Math.sin(tau * 150 * t) * 0.025) * (0.8 + 0.2 * slow(t, 1, 0)); }
      for (let t = 0.6; t < L + X; t += 2 + R() * 1.4) {   /* coups métalliques au loin */
        const k = 0.5 + R() * 0.5;
        [523, 1187, 2034, 3401, 4720].forEach((f, j) => ping(t, f * (0.9 + R() * 0.2), 4 + j * 2.5, 0.12 * k / (j + 1)));
        burst(t, 30, 0.6 * k, 300);
      }
    } else if (type === "oiseaux") {
      const g = lp(500);
      for (let i = 0; i < N; i++) { const t = i / sr; d[i] = g(R() * 2 - 1) * 0.35 * (0.6 + 0.4 * slow(t, 1, 0)); }
      for (let k = 0; k < 9; k++) {   /* petites phrases de 3 à 7 notes */
        let t0 = R() * (L + X - 1.5); const base = 2600 + R() * 2600, notes = 3 + Math.floor(R() * 5), up = R() < 0.5;
        for (let n = 0; n < notes; n++) {
          const f0 = base * (1 + (R() - 0.5) * 0.3), len = 0.05 + R() * 0.08, sw = (up ? 1 : -1) * (800 + R() * 1600);
          add(t0, len, (t) => Math.sin(tau * (f0 + sw * t / len * 0.5) * t) * Math.sin(Math.PI * t / len) * 0.22);
          t0 += len + 0.03 + R() * 0.07;
        }
      }
    } else if (type === "foule") {
      /* brouhaha : des « voix » de bruit filtré, au rythme des syllabes */
      const voices = Array.from({ length: 6 }, () => ({ f1: bp(350 + R() * 400, 3), f2: bp(1100 + R() * 900, 4), ph: R() * tau, sp: 3 + R() * 3, lvl: 0.5 + R() * 0.5, on: R() * tau }));
      const g = lp(400);
      for (let i = 0; i < N; i++) {
        const t = i / sr; let v = 0;
        for (const o of voices) {
          const n = R() * 2 - 1, syl = Math.max(0, Math.sin(tau * o.sp * t + o.ph + Math.sin(tau * t * 0.7 + o.on) * 2)) ** 1.5;
          const talk = 0.3 + 0.7 * slow(t, 1 + (o.on > 3 ? 1 : 0), o.on);
          v += (o.f1(n) + o.f2(n) * 0.6) * syl * talk * o.lvl;
        }
        d[i] = v * 0.9 + g(brown()) * 0.5;
      }
    } else {   /* ville (par défaut) : rumeur, voitures qui passent au loin */
      const g = lp(160), h = lp(3000);
      for (let i = 0; i < N; i++) { const t = i / sr; d[i] = g(brown()) * 1.2 + h(R() * 2 - 1) * 0.04; }
      for (let k = 0; k < 4; k++) {
        const t0 = (k / 4) * L + R() * 1.2, len = 2.4 + R() * 1.6, f = lp(600 + R() * 900);
        add(t0, len, (t) => f(R() * 2 - 1) * Math.exp(-(((t - len / 2) / (len / 5)) ** 2)) * 0.9);
      }
      if (R() < 0.8) { const t0 = 1 + R() * 5; [440, 554].forEach((fq) => add(t0, 0.45, (t) => Math.sign(Math.sin(tau * fq * t)) * 0.03 * Math.min(1, t * 30, (0.45 - t) * 30))); }   /* klaxon lointain */
    }
    /* fondu de la fin dans le début, puis volume homogène d'une ambiance à l'autre */
    const n = Math.round(L * sr), x = N - n;
    for (let i = 0; i < x; i++) { const k = i / x; d[i] = d[i] * k + d[n + i] * (1 - k); }
    let rms = 0; for (let i = 0; i < n; i += 4) rms += d[i] * d[i];
    rms = Math.sqrt(rms / (n / 4)) || 1;
    const gain = (type === "oiseaux" ? 0.12 : 0.16) / rms;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = Math.tanh(d[i] * gain);   /* les pics sont arrondis, jamais écrêtés */
    return out;
  }
  function ambBuffer(type) {
    if (ambBufs.has(type)) return ambBufs.get(type);
    const { ctx } = audio;
    let p;
    if (/[./]/.test(type)) {   /* un vrai enregistrement */
      p = fetch(encodeURI(type)).then((r) => r.arrayBuffer()).then((ab) => new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej))).catch(() => null);
    } else {
      p = new Promise((res) => setTimeout(() => {
        const data = synthAmbiance(type, 32000);
        const buf = ctx.createBuffer(1, data.length, 32000);
        buf.getChannelData(0).set(data);
        res(buf);
      }, 0));
    }
    ambBufs.set(type, p);
    return p;
  }
  function ambStart(it) {
    const { ctx, ambBus } = audio;
    const v = { g: ctx.createGain(), p: ctx.createPanner(), src: null, lvl: 0, dead: false };
    v.g.gain.value = 0;
    v.p.panningModel = "HRTF"; v.p.distanceModel = "inverse"; v.p.refDistance = 2.2; v.p.rolloffFactor = 1.1;
    v.g.connect(v.p); v.p.connect(ambBus);
    ambLive.set(it, v);
    ambBuffer(it.son).then((buf) => {
      if (!buf || v.dead) return;
      v.src = ctx.createBufferSource(); v.src.buffer = buf; v.src.loop = true;
      v.src.connect(v.g); v.src.start(0, Math.random() * buf.duration);
    });
  }
  function ambStop(it, v) {
    v.dead = true; ambLive.delete(it);
    try { if (v.src) v.src.stop(); } catch (e) {}
    v.g.disconnect(); v.p.disconnect();
  }
  const setP = (prm, x, ta) => prm.setTargetAtTime(x, ta, 0.05);
  const ambFwd = new THREE.Vector3(), ambUp = new THREE.Vector3();
  function updateAmbiances(dt) {
    if (AMB_CFG.actif === false && !ambLive.size) return;   /* ambiances coupées : rien à faire (la musique reste seule) */
    const { ctx, ambBus, duck } = audio, ta = ctx.currentTime, Lr = ctx.listener;
    /* l'auditeur, c'est la caméra */
    const cp = camera.position;
    ambFwd.set(0, 0, -1).applyQuaternion(camera.quaternion); ambUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    if (Lr.positionX) {
      setP(Lr.positionX, cp.x, ta); setP(Lr.positionY, cp.y, ta); setP(Lr.positionZ, cp.z, ta);
      setP(Lr.forwardX, ambFwd.x, ta); setP(Lr.forwardY, ambFwd.y, ta); setP(Lr.forwardZ, ambFwd.z, ta);
      setP(Lr.upX, ambUp.x, ta); setP(Lr.upY, ambUp.y, ta); setP(Lr.upZ, ambUp.z, ta);
    } else { Lr.setPosition(cp.x, cp.y, cp.z); Lr.setOrientation(ambFwd.x, ambFwd.y, ambFwd.z, ambUp.x, ambUp.y, ambUp.z); }
    /* ambiances audibles : dans l'univers en cours, en avançant (pas à l'accueil, ni dans l'Atelier) */
    const active = AMB_CFG.actif !== false && soundOn && entered && !hubReturn && (mode === "travel" || mode === "focus" || mode === "index");
    /* on prépare d'avance les ambiances de l'univers, une à une (évite un à-coup en avançant) */
    if (active && W.ambWarm !== true) {
      W.ambWarm = true;
      const types = [...new Set(W.items.map((it) => it.son).filter(Boolean))];
      types.forEach((t, i) => setTimeout(() => ambBuffer(t), 200 + i * 350));
    }
    const R = AMB_CFG.portee;
    const near = active ? W.items.filter((it) => it.son && Math.abs(cp.z - it.z) < R).sort((a, b) => Math.abs(cp.z - a.z) - Math.abs(cp.z - b.z)).slice(0, 4) : [];
    for (const it of near) if (!ambLive.has(it)) ambStart(it);
    let sum = 0;
    for (const [it, v] of ambLive) {
      const dz = Math.abs(cp.z - it.z);
      /* fondu aux bords de la zone d'écoute ; photo ouverte : son ambiance passe devant, les autres s'effacent */
      let want = near.includes(it) ? 1 - smooth(R * 0.6, R, dz) : 0;
      if (mode === "focus") want = it === focusItem ? 1.6 : want * 0.15;
      v.lvl = lerp(v.lvl, want, 1 - Math.pow(0.02, dt));
      v.g.gain.setTargetAtTime(v.lvl, ta, 0.08);
      const m = it.mesh.position;
      if (v.p.positionX) { setP(v.p.positionX, m.x, ta); setP(v.p.positionY, m.y, ta); setP(v.p.positionZ, m.z, ta); }
      else v.p.setPosition(m.x, m.y, m.z);
      sum += v.lvl * Math.max(0, 1 - dz / R);
      if (!near.includes(it) && v.lvl < 0.01 && !(mode === "focus" && it === focusItem)) ambStop(it, v);
    }
    ambBus.gain.setTargetAtTime(active ? AMB_CFG.volume : 0, ta, active ? 0.4 : 0.15);
    ambDuck = lerp(ambDuck, active ? Math.min(1, sum) : 0, 1 - Math.pow(0.1, dt));
    duck.gain.setTargetAtTime(1 - AMB_CFG.baisseMusique * ambDuck, ta, 0.3);
  }
  function chime() {
    if (!audio || !soundOn) return;
    const { ctx, master } = audio, t = ctx.currentTime;
    [880, 1318.5].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 / (i + 1), t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 2.3);
    });
  }
  $("#btnSound").addEventListener("click", () => setSound(!soundOn));
  $("#soundLabel").textContent = "Muet";

  /* ---------- 9. Navigation ---------- */
  let target = -FLY_IN, current = -FLY_IN, prevCurrent = -FLY_IN, velN = 0, speedFx = 0;
  let mode = "travel"; // travel | focus | index | worlds | warp
  let focusItem = null, hovered = null, pendingFocus = null, firstInput = false;
  const warp = { active: false, t: 0, to: null, switched: false, fx: 0 };
  const mouse = { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0 };

  function addScroll(d) {
    if (!entered || mode === "index" || mode === "worlds" || mode === "warp" || mode === "atelier") return;
    if (mode === "focus") closeFocus();
    pendingFocus = null;
    target = clamp(target + d, 0, W.MAX_S);
    if (!firstInput) { firstInput = true; $("#hint").classList.add("is-gone"); }
  }
  /* zones qui défilent normalement (la molette n'y fait pas avancer le couloir) */
  const inOverlay = (el) => el && el.closest && el.closest("#index, #worlds, .atelier__panel");
  addEventListener("wheel", (e) => {
    if (inOverlay(e.target)) return;
    e.preventDefault();
    let d = e.deltaY || e.deltaX;
    if (e.deltaMode === 1) d *= 33;
    if (e.deltaMode === 2) d *= innerHeight;
    if (mode === "focus") { wheelZoom(d, e.clientX, e.clientY); return; }
    addScroll(d * 0.0085);
  }, { passive: false });

  /* ----- Zoom dans une photo ouverte ----- */
  const zoom = { k: 1, tk: 1, x: 0, y: 0, tx: 0, ty: 0 };
  let exitAcc = 0;
  function resetZoom() {
    Object.assign(zoom, { tk: 1, tx: 0, ty: 0 });
    exitAcc = 0;
    document.body.classList.remove("is-zoom");
  }
  function focusFrame(it) {
    const tf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    /* marge plus large en hauteur : la photo ne touche pas le titre en bas */
    const dist = Math.max(((it.h3 / 2) / tf) * 1.38, ((it.w3 / 2) / (tf * camera.aspect)) * 1.18);
    const viewH = 2 * dist * tf;
    return { dist, viewH, viewW: viewH * camera.aspect };
  }
  function clampPan() {
    if (!focusItem) return;
    const fr = focusFrame(focusItem);
    const mx = Math.max(0, (focusItem.w3 - fr.viewW / zoom.tk) / 2);
    const my = Math.max(0, (focusItem.h3 - fr.viewH / zoom.tk) / 2);
    zoom.tx = clamp(zoom.tx, -mx, mx);
    zoom.ty = clamp(zoom.ty, -my, my);
  }
  /* zoome en gardant fixe le point de la photo situé sous le curseur (ou entre les doigts) */
  function zoomAt(k, clientX, clientY) {
    if (!focusItem) return;
    const fr = focusFrame(focusItem);
    k = clamp(k, 1, MAX_ZOOM);
    const nx = (clientX / innerWidth) * 2 - 1, ny = -((clientY / innerHeight) * 2 - 1);
    const px = zoom.tx + (nx * fr.viewW) / zoom.tk / 2, py = zoom.ty + (ny * fr.viewH) / zoom.tk / 2;
    zoom.tk = k;
    zoom.tx = px - (nx * fr.viewW) / k / 2;
    zoom.ty = py - (ny * fr.viewH) / k / 2;
    if (k <= 1.001) zoom.tx = zoom.ty = 0;
    clampPan();
    document.body.classList.toggle("is-zoom", k > 1.02);
  }
  function panBy(dxPx, dyPx) {
    if (!focusItem) return;
    const s = focusFrame(focusItem).viewH / zoom.tk / innerHeight;
    zoom.tx -= dxPx * s;
    zoom.ty += dyPx * s;
    clampPan();
  }
  function wheelZoom(d, x, y) {
    /* molette vers le bas alors qu'on n'est pas zoomé : on referme la photo */
    if (zoom.tk <= 1.001 && d > 0) {
      exitAcc += d;
      if (exitAcc > 160) closeFocus();
      return;
    }
    exitAcc = 0;
    zoomAt(zoom.tk * Math.exp(-d * 0.0018), x, y);
  }
  const toggleZoom = (x, y) => zoomAt(zoom.tk > 1.02 ? 1 : 2.5, x, y);

  /* souris : glisser pour se déplacer dans la photo zoomée */
  let drag = null, dragMoved = false, clickTimer = null, lastTouch = 0;
  $("#gl").addEventListener("mousedown", (e) => {
    if (mode !== "focus" || zoom.tk <= 1.01) return;
    drag = { x: e.clientX, y: e.clientY };
    dragMoved = false;
  });
  addEventListener("mousemove", (e) => {
    if (!drag) return;
    panBy(e.clientX - drag.x, e.clientY - drag.y);
    if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 2) dragMoved = true;
    drag.x = e.clientX; drag.y = e.clientY;
  });
  addEventListener("mouseup", () => { drag = null; });
  $("#gl").addEventListener("dblclick", (e) => {
    if (mode !== "focus") return;
    clearTimeout(clickTimer);
    toggleZoom(e.clientX, e.clientY);
  });

  /* doigts : défiler, pincer pour zoomer, glisser, double-tap */
  let touchY = null, pinch = null, tStart = null, tLast = null, lastTap = 0, tapTimer = null;
  const tDist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const tMid = (t) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
  addEventListener("touchstart", (e) => {
    lastTouch = performance.now();
    if (inOverlay(e.target)) return;
    if (mode === "focus") {
      if (e.target.closest && e.target.closest("button, a")) return;
      if (e.touches.length === 2) { pinch = { d0: tDist(e.touches), k0: zoom.tk }; tStart = null; }
      else if (e.touches.length === 1 && !pinch) {
        tStart = tLast = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now() };
      }
      return;
    }
    touchY = e.touches[0].clientY;
  }, { passive: true });
  addEventListener("touchmove", (e) => {
    if (mode === "focus") {
      if (pinch && e.touches.length === 2) {
        const m = tMid(e.touches);
        zoomAt((pinch.k0 * tDist(e.touches)) / pinch.d0, m.x, m.y);
      } else if (tStart && e.touches.length === 1) {
        const p = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        if (zoom.tk > 1.01) panBy(p.x - tLast.x, p.y - tLast.y);
        tLast = p;
      }
      return;
    }
    if (touchY === null) return;
    const y = e.touches[0].clientY;
    addScroll((y - touchY) * 0.03);   /* glisser le doigt vers le bas = avancer */
    touchY = y;
  }, { passive: true });
  addEventListener("touchend", (e) => {
    lastTouch = performance.now();
    touchY = null;
    if (mode !== "focus") return;
    if (pinch) { if (e.touches.length === 0) pinch = null; return; }
    if (!tStart || e.touches.length > 0) return;
    const dx = tLast.x - tStart.x, dy = tLast.y - tStart.y, quick = performance.now() - tStart.t < 400;
    const x = tStart.x, y = tStart.y;
    tStart = null;
    if (zoom.tk > 1.01) {
      /* zoomé : un double-tap revient à la vue entière */
      if (Math.hypot(dx, dy) < 10) {
        if (performance.now() - lastTap < 320) { toggleZoom(x, y); lastTap = 0; } else lastTap = performance.now();
      }
      return;
    }
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) { stepFocus(dx < 0 ? 1 : -1); return; }
    if (Math.abs(dy) > 70 && quick) { closeFocus(); return; }
    if (Math.hypot(dx, dy) < 10) {
      /* tap simple : revenir ; double-tap : zoomer */
      if (performance.now() - lastTap < 320) { clearTimeout(tapTimer); lastTap = 0; toggleZoom(x, y); }
      else { lastTap = performance.now(); tapTimer = setTimeout(() => { if (mode === "focus" && zoom.tk <= 1.01) closeFocus(); }, 330); }
    }
  });

  /* Protection des photos : pas de menu « Enregistrer l'image » (clic droit, appui long) ni de glisser-déposer.
     Ce n'est qu'un frein : une capture d'écran reste toujours possible. */
  const PROTEGE = "img, canvas, .atelier__room";
  document.addEventListener("contextmenu", (e) => { if (e.target.closest && e.target.closest(PROTEGE)) e.preventDefault(); });
  document.addEventListener("dragstart", (e) => { if (e.target.closest && e.target.closest(PROTEGE)) e.preventDefault(); });

  addEventListener("keydown", (e) => {
    if (!entered || mode === "warp") return;
    if (e.key === "Escape") {
      if (mode === "atelier") {
        if ($("#atConfirm").classList.contains("is-on")) $("#atConfirm").classList.remove("is-on");
        else closeAtelier();
        return;
      }
      if (mode === "focus") closeFocus(); else if (mode === "index") closeIndex(); else if (mode === "worlds") closeWorlds();
      else if (mode === "travel" && W.cfg.shop) leaveShop();
      return;
    }
    /* Atelier : flèches gauche / droite = œuvre précédente / suivante, au même format */
    if (mode === "atelier") {
      if (e.key === "ArrowRight") atelierStep(1);
      if (e.key === "ArrowLeft") atelierStep(-1);
      return;
    }
    if (mode === "focus") {
      if (e.key === "ArrowRight") stepFocus(1);
      if (e.key === "ArrowLeft") stepFocus(-1);
      if (["ArrowDown", "ArrowUp", " ", "PageDown", "PageUp"].includes(e.key)) { e.preventDefault(); closeFocus(); }
      return;
    }
    if (mode !== "travel") return;
    if (["ArrowDown", "PageDown", " "].includes(e.key)) { e.preventDefault(); addScroll(W.st.step); }
    if (["ArrowUp", "PageUp"].includes(e.key)) { e.preventDefault(); addScroll(-W.st.step); }
    if (e.key === "Home") target = 0;
    if (e.key === "End") target = W.MAX_S;
  });

  addEventListener("mousemove", (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY;
    /* le léger relief qui suit la souris : seulement avec une vraie souris
       (sur téléphone, un toucher ne doit pas faire pencher la scène) */
    if (!hasMouse) return;
    mouse.nx = (e.clientX / innerWidth) * 2 - 1;
    mouse.ny = -((e.clientY / innerHeight) * 2 - 1);
  });

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(clientX, clientY) {
    ndc.set((clientX / innerWidth) * 2 - 1, -(clientY / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(W.photoMeshes, false);
    for (const h of hits) {
      const it = h.object.userData.item;
      if (it.u.uReveal.value > 0.4 && camera.position.z - it.z < 26) return { it, uv: h.uv };
    }
    return null;
  }
  $("#gl").addEventListener("click", (e) => {
    if (!entered) {
      /* écran de choix : un clic (ou un toucher) sur une image fait entrer dans son univers */
      const hh = ready ? pickHub(e.clientX, e.clientY) : null;
      if (hh) chooseWorld(hh.c.w);
      return;
    }
    if (mode === "focus") {
      /* sur téléphone, les gestes sont gérés plus haut */
      if (performance.now() - lastTouch < 800) return;
      if (dragMoved) { dragMoved = false; return; }
      if (zoom.tk > 1.01) return;
      /* petit délai : laisse la place au double-clic (zoom) */
      clearTimeout(clickTimer);
      clickTimer = setTimeout(() => { if (mode === "focus" && zoom.tk <= 1.01) closeFocus(); }, 260);
      return;
    }
    if (mode !== "travel") return;
    const p = pick(e.clientX, e.clientY);
    if (p) openFocus(p.it);
  });

  /* Photo ouverte */
  const focusNum = $("#focusNum"), focusTitle = $("#focusTitle"), focusMeta = $("#focusMeta");
  let dropTimer = null;
  async function loadHi(it) {
    if (it.hiTex || it.hiLoading || it.shop) return;
    it.hiLoading = true;
    try {
      const r = await decodeScaled(it.url, HI_TEX);
      if (focusItem === it || AT.it === it) { it.hiTex = makeTex(r.canvas); it.u.uTex.value = it.hiTex; }
    } catch (e) { /* on garde la version légère */ }
    it.hiLoading = false;
  }
  function dropHi(it) {
    if (!it || !it.hiTex) return;
    const t = it.hiTex; it.hiTex = null;
    it.u.uTex.value = it.lowTex || blank;
    t.dispose();
  }
  function openFocus(it) {
    if (focusItem && focusItem !== it) dropHi(focusItem);
    clearTimeout(dropTimer);
    mode = "focus";
    focusItem = it;
    hovered = null;
    target = it.s;
    resetZoom();
    document.body.classList.add("is-focus");
    focusNum.textContent = `${W.nom} · ${ROMAN[it.chapter.index] || ""} · ${pad(it.index + 1)} / ${pad(W.items.length)}`;
    focusTitle.textContent = it.titre || "";
    focusMeta.textContent = [it.lieu, it.annee, it.chapter.titre].filter(Boolean).join("  ·  ");
    $("#focusBuy").hidden = !(it.shop || offerFor(it));   /* « Acquérir un tirage » si l'œuvre est en vente */
    $("#focusBuy").textContent = it.shop ? (it.shop.src.unique ? "Choisir cette œuvre" : "Choisir ce tirage") : it.unique ? "Acquérir l'œuvre originale" : "Acquérir un tirage";
    loadHi(it);
    chime();
  }
  function closeFocus() {
    if (mode !== "focus") return;
    const it = focusItem;
    mode = "travel";
    focusItem = null;
    resetZoom();
    clearTimeout(clickTimer);
    document.body.classList.remove("is-focus");
    dropTimer = setTimeout(() => dropHi(it), 1500);
  }
  function stepFocus(d) {
    if (!focusItem) return;
    openFocus(W.items[(focusItem.index + d + W.items.length) % W.items.length]);
  }
  $("#focusHint").textContent = hasMouse
    ? "Molette ou double-clic pour zoomer · glisser pour se déplacer"
    : "Pincer pour zoomer · glisser pour changer de photo";
  $("#focusPrev").addEventListener("click", () => stepFocus(-1));
  $("#focusNext").addEventListener("click", () => stepFocus(1));
  $("#focusClose").addEventListener("click", closeFocus);

  /* Index (de l'univers en cours) */
  const indexList = $("#indexList");
  const preview = $("#indexPreview");
  const pctx = preview.getContext("2d");
  const prev = { x: 0, y: 0, on: false };
  function buildIndex() {
    indexList.innerHTML = "";
    $(".index__kicker").textContent = `Index — ${W.nom}`;
    let delay = 0;
    W.chapters.forEach((c) => {
      const box = document.createElement("div");
      box.className = "index__chapter";
      box.innerHTML = `<h3><em>${ROMAN[c.index] || c.index + 1}</em>${c.titre}<span style="margin-left:auto">${pad(c.items.length)}</span></h3>`;
      c.items.forEach((it) => {
        const b = document.createElement("button");
        b.className = "index__item";
        b.style.setProperty("--d", (0.15 + (delay++) * 0.018).toFixed(3) + "s");
        b.innerHTML = `<span>${it.titre || ""}</span><small>${pad(it.index + 1)}</small>`;
        b.dataset.cursor = "Y aller";
        b.addEventListener("mouseenter", () => {
          if (!it.thumb) { prev.on = false; preview.classList.remove("is-on"); return; }
          preview.width = it.thumb.width; preview.height = it.thumb.height;
          pctx.drawImage(it.thumb, 0, 0);
          prev.on = true; preview.classList.add("is-on");
        });
        b.addEventListener("mouseleave", () => { prev.on = false; preview.classList.remove("is-on"); });
        b.addEventListener("click", () => {
          /* ouvert depuis l'Atelier : l'œuvre choisie remplace celle accrochée au mur */
          if (AT.idx) { if (offerFor(it)) { closeIndex(); atelierShow(it, true); } return; }
          closeIndex(); target = it.s; pendingFocus = it;
        });
        b._it = it;
        box.appendChild(b);
      });
      indexList.appendChild(box);
    });
  }
  function openIndex() {
    if (!entered || mode === "warp") return;
    if (mode === "focus") closeFocus();
    if (mode === "worlds") closeWorlds();
    /* depuis l'Atelier : on reste dans l'Atelier, l'Index sert à choisir une autre œuvre à visualiser */
    AT.idx = mode === "atelier";
    $(".index__kicker").textContent = AT.idx ? `Index — ${W.nom} · choisir une œuvre à visualiser` : `Index — ${W.nom}`;
    indexList.querySelectorAll(".index__item").forEach((b) => {
      const off = AT.idx && !offerFor(b._it);
      b.classList.toggle("is-off", off);
      b.dataset.cursor = AT.idx ? (off ? "Non disponible" : "Visualiser") : "Y aller";
      b.classList.toggle("is-current", AT.idx && b._it === AT.it);
    });
    mode = "index";
    document.body.classList.add("is-index");
    $("#index").setAttribute("aria-hidden", "false");
  }
  function closeIndex() {
    if (mode !== "index") return;
    mode = AT.idx ? "atelier" : "travel";
    AT.idx = false;
    document.body.classList.remove("is-index");
    $("#index").setAttribute("aria-hidden", "true");
    preview.classList.remove("is-on");
  }

  /* Choix de l'univers */
  const worldsList = $("#worldsList"), worldsBg = $("#worldsBg");
  function buildWorldsMenu() {
    worldsList.innerHTML = "";
    worlds.forEach((w, i) => {
      const b = document.createElement("button");
      b.className = "world";
      b.style.setProperty("--d", (0.25 + i * 0.12) + "s");
      b.dataset.cursor = w === W ? "Vous êtes ici" : "Voyager";
      b.innerHTML = `
        <span class="world__num">${ROMAN[i]} — ${w.accroche}</span>
        <span class="world__name">${w.nom}</span>
        <span class="world__sub">${w.sousTitre}</span>
        <span class="world__meta ${w === W ? "world__here" : ""}">${w === W ? "● Vous êtes ici" : `${pad(w.items.length)} ${w.ecrin ? "œuvres" : "photographies"}`}</span>`;
      b.addEventListener("mouseenter", () => {
        const it = w.items.find((x) => x.thumb);
        if (!it) return;
        if (!it.thumbUrl) it.thumbUrl = it.thumb.toDataURL("image/jpeg", 0.8);
        worldsBg.style.backgroundImage = `url("${it.thumbUrl}")`;
        worldsBg.classList.add("is-on");
      });
      b.addEventListener("mouseleave", () => worldsBg.classList.remove("is-on"));
      b.addEventListener("click", () => { if (w === W) closeWorlds(); else teleport(w); });
      worldsList.appendChild(b);
    });
  }
  function openWorlds() {
    if (!entered || mode === "warp") return;
    if (mode === "focus") closeFocus();
    if (mode === "index") closeIndex();
    buildWorldsMenu();
    mode = "worlds";
    document.body.classList.add("is-worlds");
    $("#worlds").setAttribute("aria-hidden", "false");
  }
  function closeWorlds() {
    if (mode !== "worlds") return;
    mode = "travel";
    document.body.classList.remove("is-worlds");
    $("#worlds").setAttribute("aria-hidden", "true");
    worldsBg.classList.remove("is-on");
  }

  /* Téléportation d'un univers à l'autre */
  function whoosh() {
    if (!audio || !soundOn) return;
    const { ctx, ng, nf } = audio, t = ctx.currentTime;
    ng.gain.cancelScheduledValues(t);
    ng.gain.setValueAtTime(ng.gain.value, t);
    ng.gain.linearRampToValueAtTime(0.5, t + 0.8);
    ng.gain.linearRampToValueAtTime(0.0, t + 2.6);
    nf.frequency.cancelScheduledValues(t);
    nf.frequency.setValueAtTime(300, t);
    nf.frequency.exponentialRampToValueAtTime(3800, t + 0.85);
    nf.frequency.exponentialRampToValueAtTime(250, t + 2.6);
  }
  function teleport(w, land) {
    if (warp.active || w === W) return;
    closeWorlds();
    if (mode === "focus") closeFocus();
    if (mode === "index") closeIndex();
    mode = "warp";
    document.body.classList.add("is-warp");
    Object.assign(warp, { active: true, t: 0, to: w, switched: false, land: land || null });
    pendingFocus = null;
    whoosh();
  }
  function switchWorld(w) {
    W.group.visible = false;
    W = w;
    W.group.visible = true;
    scene.background.copy(W.bg);
    scene.fog.color.copy(W.bg);
    scene.fog.near = W.st.fog[0];
    scene.fog.far = W.st.fog[1];
    target = 0;
    current = prevCurrent = -FLY_IN;
    camera.position.set(0, 0, CAM_START + FLY_IN);
    W.items.forEach((it) => { it.revealT = 0; it.u.uReveal.value = 0; });
    lastChapter = -2; lastTitle = "";
    buildRail();
    buildIndex();
    updateAboutNext();
    layoutWorld(W);
    applyWorldAudio();   /* la musique change avec l'univers (fondu) */
    document.body.classList.toggle("is-shop", !!W.cfg.shop);
  }

  /* Rail des chapitres */
  const rail = $("#rail"), railFill = $("#railFill");
  let ticks = [];
  function buildRail() {
    ticks.forEach((t) => t.remove());
    ticks = W.chapters.map((c) => {
      const t = document.createElement("i");
      t.className = "rail__tick";
      t.style.bottom = (c.s / W.MAX_S) * 100 + "%";  /* de bas en haut : on monte en avançant */
      t.innerHTML = `<span>${ROMAN[c.index] || ""} — ${c.titre}</span>`;
      rail.appendChild(t);
      return t;
    });
  }

  /* Fin de parcours : proposer l'univers suivant */
  const aboutNext = $("#aboutNext");
  function updateAboutNext() {
    if (W.cfg.shop) return;
    const next = worlds.length > 1 ? worlds[(W.index + 1) % worlds.length] : null;
    aboutNext.textContent = next ? `Voyager vers ${next.nom} →` : "";
    aboutNext.onclick = next ? () => teleport(next) : null;
  }

  $("#btnIndex").addEventListener("click", () => (mode === "index" ? closeIndex() : openIndex()));
  $("#indexClose").addEventListener("click", closeIndex);
  $("#worldsClose").addEventListener("click", closeWorlds);
  const leaveOverlays = () => { if (mode === "index") closeIndex(); if (mode === "atelier") closeAtelier(true); if (mode === "worlds") closeWorlds(); if (mode === "focus") closeFocus(); };

  /* Bouton « Univers » : retour à l'écran de choix du début (téléportation, puis nouvelle arrivée) */
  let hubReturn = null;
  function goToHub() {
    if (!entered || mode === "warp" || hubReturn) return;
    leaveOverlays();
    mode = "warp";
    document.body.classList.add("is-warp");
    hubReturn = { t: 0 };
    whoosh();
    hubSilence();
  }
  /* retour à l'accueil : la musique s'éteint en fondu sur 5 secondes */
  function hubSilence() {
    if (!audio) return;
    const now = audio.ctx.currentTime;
    const fade = (g) => { g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(0, now + 5); };
    fade(audio.synthGain);
    for (const t of audio.tracks.values()) {
      fade(t.g);
      clearTimeout(t.stop);
      t.stop = setTimeout(() => { if (!entered) t.el.pause(); }, 5300);
    }
  }
  function resetHub() {
    entered = false;
    document.body.classList.remove("is-entered", "is-focus", "is-index", "is-about", "is-zoom");
    loaderEl.classList.remove("is-diving");
    W.group.visible = false;
    hub.group.visible = true;
    hubLabels.style.display = "";
    hubLabels.classList.remove("is-leaving");
    Object.assign(hub, { fly: HUB_FAR, prevFly: HUB_FAR, flyTarget: 0, vel: 0, dive: null, hover: -1, labelHover: -1 });
    hub.cards.forEach((c) => { c.revealT = 0; c.u.uReveal.value = 0; c.label.style.opacity = "0"; });
    target = current = prevCurrent = -FLY_IN;
    layoutHub();
    camera.position.set(0, hub.camY, hub.dist + HUB_FAR);
    /* l'interrupteur de son de l'accueil reflète l'état actuel */
    wantSound = soundOn;
    $("#loaderSound").setAttribute("aria-pressed", String(wantSound));
    $("#loaderSoundLabel").textContent = wantSound ? "Son activé" : "Son désactivé";
  }
  $("#btnWorlds").addEventListener("click", goToHub);
  $("#btnAbout").addEventListener("click", () => { if (mode === "warp") return; leaveOverlays(); target = W.MAX_S; });
  /* le nom en haut à gauche ramène à l'accueil (écran de choix des univers), comme le bouton « Univers » */
  $("#brand").addEventListener("click", (e) => { e.preventDefault(); goToHub(); });
  $("#restart").addEventListener("click", () => { target = 0; });

  /* Curseur */
  const cursor = $("#cursor"), cursorLabel = $("#cursorLabel");
  const cur = { x: mouse.x, y: mouse.y };
  let domHover = null;
  if (hasMouse) {
    document.documentElement.classList.add("has-cursor");
    document.addEventListener("mouseover", (e) => {
      domHover = e.target.closest && e.target.closest("[data-cursor], button, a");
    });
  }

  /* ---------- L'ATELIER : choisir et commander un tirage ----------
     L'œuvre est accrochée à sa taille réelle sur un mur de galerie. On choisit le format et le support ; l'édition et le prix suivent. */
  /* mode caché : l'Atelier n'existe que pour qui ouvre le site avec ?atelier (retenu sur cet appareil) */
  const atelierOuvert = (() => {
    if (typeof TIRAGES === "undefined") return false;
    if (!TIRAGES.cache) return true;
    const q = new URLSearchParams(location.search);
    try {
      if (q.get("atelier") === "off") localStorage.removeItem("atelier");
      else if (q.has("atelier")) localStorage.setItem("atelier", "1");
      return localStorage.getItem("atelier") === "1";
    } catch (e) { return q.has("atelier") && q.get("atelier") !== "off"; }
  })();
  const TIR = atelierOuvert ? TIRAGES : null;
  const AY = 400;   /* l'atelier est construit à l'écart, au-dessus du couloir */
  const AT = {
    built: false, group: new THREE.Group(), it: null, offer: null, fi: 0, si: "",
    cur: { w: 0.9, h: 0.6 }, tgt: { w: 0.9, h: 0.6 }, thick: 0.02, tgtThick: 0.02, tgtPlexi: 1,
    marg: new THREE.Vector2(), tgtMarg: new THREE.Vector2(), price: 0, shown: 0, ax: 0.45, cy: 1.5,
    sc: 0, want: -1, ro: { x: 0, y: 0, ok: false }
  };
  /* ambiances : la galerie 3D, puis les photos d'intérieur (js/photos.js → INTERIEURS) */
  const SCENES = [{ nom: "Galerie" }].concat(typeof INTERIEURS !== "undefined" ? INTERIEURS : []);
  const atRoom = $("#atRoom"), atBg = $("#atBg"), atBlur = $("#atBlur"), atArt = $("#atArt"), atArtImg = $("#atArtImg");
  const tmpV = new THREE.Vector3();
  const fmtPrice = (n) => !n ? "Sur demande" : new Intl.NumberFormat("fr-FR").format(Math.round(n)) + " €";   /* espace insécable : « 790 € » ne se coupe jamais */
  /* les tirages proposés pour une photo (formats, supports, prix, exemplaires restants) */
  function offerFor(it) {
    if (!TIR || !it || it.tirage === false || it.world.cfg.tirages === false) return null;
    const c = it.cadre, r = c ? (it.ratio * (1 - c.l - c.r)) / (1 - c.t - c.b) : it.ratio;   /* sans le cadre noir */
    const dims = (L) => (it.rond ? [L, L] : r >= 1 ? [L, Math.round(L / r)] : [Math.round(L * r), L]);   /* rond : diamètre */
    if (it.unique) {
      const L = it.unique.grandCote || 150;
      return [{ id: "unique", nom: "Pièce unique", dims: dims(L), edition: 1, vendus: it.unique.vendu ? 1 : 0,
        supports: { [it.unique.support || "plexi"]: it.unique.prix || 0 }, unique: true }];
    }
    return TIR.formats.map((f) => ({
      id: f.id, nom: f.nom, dims: dims(f.grandCote), edition: f.edition,
      vendus: (it.vendus && it.vendus[f.id]) || 0,
      supports: { ...f.supports, ...((it.prix && it.prix[f.id]) || {}) }
    }));
  }

  function buildAtelier() {
    if (AT.built) return;
    AT.built = true;
    const g = AT.group;
    g.position.y = AY;
    g.visible = false;
    scene.add(g);
    /* mur de galerie : une lumière douce tombe sur l'œuvre et la suit quand elle change de taille */
    AT.wallU = { uC: { value: new THREE.Vector2(0.45, 1.5) }, uS: { value: new THREE.Vector2(0.9, 0.6) } };
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(120, 80), new THREE.ShaderMaterial({
      uniforms: AT.wallU,
      vertexShader: `varying vec2 vP; void main(){ vP = position.xy + vec2(0.0, 4.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec2 uC; uniform vec2 uS; varying vec2 vP;
        void main(){
          vec2 d = (vP - uC) / (uS * vec2(0.75, 0.8) + 0.7);
          float l = exp(-dot(d, d) * 1.5);
          float topLight = smoothstep(0.0, 6.0, vP.y);
          gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);   /* noir profond : plus de halo ni de lumière (demande de Benjamin) */
        }`
    }));
    wall.position.set(0, 4, 0);
    /* sol sombre, légèrement réfléchissant */
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), new THREE.ShaderMaterial({
      uniforms: AT.wallU,
      vertexShader: `varying vec2 vP; void main(){ vP = vec2(position.x, 6.0 - position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec2 uC; uniform vec2 uS; varying vec2 vP;
        void main(){
          float dx = (vP.x - uC.x) / (uS.x * 0.8 + 1.2);
          float l = exp(-dx * dx * 1.4 - vP.y * vP.y * 0.3);
          vec3 col = vec3(0.024) + vec3(0.075, 0.072, 0.068) * l;
          gl_FragColor = vec4(col, 0.86);
        }`,
      transparent: true, depthWrite: false
    }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 6);
    floor.renderOrder = 2;
    /* l'œuvre : plexiglas brillant (reflet qui glisse) ou papier d'art mat avec marge blanche */
    AT.artU = { uTex: { value: blank }, uPlexi: { value: 1 }, uMarg: { value: AT.marg }, uLight: { value: new THREE.Vector2() }, uRefl: { value: 0 }, uFade: { value: 0 }, uCrop: { value: new THREE.Vector4(0, 0, 0, 0) } };
    const ART_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
    const ART_FRAG = `
      uniform sampler2D uTex; uniform float uPlexi; uniform vec2 uMarg; uniform vec2 uLight; uniform float uRefl; uniform float uFade; uniform vec4 uCrop;
      varying vec2 vUv;
      void main(){
        vec2 uv = vUv;
        vec2 iuv = (uv - uMarg) / (1.0 - 2.0 * uMarg);
        /* uCrop = cadre noir à ignorer (gauche, haut, droite, bas) */
        vec2 cuv = vec2(uCrop.x + clamp(iuv.x, 0.0, 1.0) * (1.0 - uCrop.x - uCrop.z), uCrop.w + clamp(iuv.y, 0.0, 1.0) * (1.0 - uCrop.y - uCrop.w));
        vec3 col = texture2D(uTex, cuv).rgb;   /* plus de marge « papier » : pas de liseré clair au bord */
        /* galerie : seulement la photo, sur le noir, qui arrive en fondu */
        col *= smoothstep(0.0, 1.0, uFade);
        float a = 1.0;
        if (uRefl > 0.5) a = (1.0 - smoothstep(0.0, 0.45, uv.y)) * 0.16;
        gl_FragColor = vec4(col, a);
      }`;
    AT.art = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: AT.artU, vertexShader: ART_VERT, fragmentShader: ART_FRAG }));
    AT.refl = new THREE.Mesh(quad, new THREE.ShaderMaterial({
      uniforms: { ...AT.artU, uRefl: { value: 1 } }, vertexShader: ART_VERT, fragmentShader: ART_FRAG,
      transparent: true, depthWrite: false, side: THREE.DoubleSide
    }));
    AT.refl.renderOrder = 1;
    /* épaisseur (tranche du plexiglas ou du support) */
    AT.edge = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xc4cbcd, transparent: true, opacity: 0.6, fog: false }));
    /* ombre douce de l'œuvre sur le mur */
    const sc = document.createElement("canvas"); sc.width = sc.height = 256;
    const sx = sc.getContext("2d");
    const grd = sx.createRadialGradient(128, 128, 30, 128, 128, 128);
    grd.addColorStop(0, "rgba(0,0,0,0.75)"); grd.addColorStop(1, "rgba(0,0,0,0)");
    sx.fillStyle = grd; sx.fillRect(0, 0, 256, 256);
    AT.shadow = new THREE.Mesh(quad, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, fog: false }));
    g.add(wall, AT.art);   /* sol, reflet, ombre et tranche retirés : noir profond, la photo seule */
  }

  /* panneau en bas de l'écran (téléphone) ou à droite : on le lit sur la page elle-même,
     pour que le placement de l'œuvre suive toujours la mise en page réelle */
  const panelBelow = () => { const p = $(".atelier__panel"); return p.offsetWidth > innerWidth * 0.8; };
  function atelierLayout() {
    const w = AT.cur.w, h = AT.cur.h, t = AT.thick;
    const cy = Math.max(1.5, h / 2 + 0.42);
    AT.cy = cy;
    const ax = AT.ax;
    AT.art.position.set(ax, cy, t + 0.002); AT.art.scale.set(w, h, 1);
    /* la tranche s'arrête un peu avant la face avant : jamais par-dessus l'image */
    AT.edge.position.set(ax, cy, t * 0.4); AT.edge.scale.set(w * 0.999, h * 0.999, t * 0.8);
    AT.shadow.position.set(ax + 0.05, cy - 0.07, 0.003); AT.shadow.scale.set(w * 1.25 + 0.35, h * 1.3 + 0.35, 1);
    AT.refl.position.set(ax, -cy, t + 0.002); AT.refl.scale.set(w, -h, 1);
    AT.wallU.uC.value.set(ax, cy); AT.wallU.uS.value.set(w, h);
  }
  /* cadrage : l'œuvre et son mur tiennent à côté du panneau */
  function applyAtelierView() {
    const panel = $(".atelier__panel"), narrow = panelBelow();
    if (narrow) camera.setViewOffset(innerWidth, innerHeight, 0, panel.offsetHeight / 2, innerWidth, innerHeight);
    else camera.setViewOffset(innerWidth, innerHeight, (panel.offsetWidth / 2) * 0.9, 0, innerWidth, innerHeight);
  }
  function atelierCamera(pos, quat) {
    const narrow = panelBelow(), panel = $(".atelier__panel");
    const tf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const visW = narrow ? innerWidth : innerWidth - panel.offsetWidth * 0.9;
    const visH = narrow ? innerHeight - panel.offsetHeight : innerHeight;
    /* part de l'écran réellement visible (le champ vertical couvre toute la hauteur) */
    const fw = visW / innerHeight, fh = Math.max(visH, 1) / innerHeight;
    const tcy = Math.max(1.5, AT.tgt.h / 2 + 0.42), top = Math.max(tcy + AT.tgt.h / 2 + 0.35, 2.2);
    const sceneW = AT.tgt.w + 1.4;
    const dist = Math.max((top / (2 * tf * fh)) * 1.12, (sceneW / (2 * tf * fw)) * 1.08, 3);
    const cx = AT.ax;
    /* vue fixe : l'œuvre ne bouge pas avec la souris */
    pos.set(cx, AY + top / 2 + 0.1, dist);
    /* galerie (noir, sans repère) : la photo occupe l'essentiel de l'espace libre,
       en gardant juste la place des cotes (à droite et en dessous) */
    if (AT.gal) {
      /* place réservée (en pixels) : menu en haut, cote de largeur en bas, cote de hauteur à droite */
      const top0 = narrow ? 76 : 120, bot0 = narrow ? 64 : 90, side = narrow ? 16 : 70, dimR = narrow ? 84 : 120;
      const availH = Math.max(80, visH - top0 - bot0), availW = Math.max(80, visW - 2 * side - dimR);
      const hPx = Math.min(availH, (availW * AT.tgt.h) / AT.tgt.w);
      const d = (AT.tgt.h * innerHeight) / (2 * tf * hPx), ppu = hPx / AT.tgt.h;   /* pixels par mètre à cette distance */
      /* la photo est centrée dans la place libre (décalée vers le bas et vers la gauche) */
      pos.set(cx + dimR / 2 / ppu, AY + tcy + (top0 - bot0) / 2 / ppu, d);
    }
    euler.set(0, 0, 0);
    quat.setFromEuler(euler);
  }

  const atScenes = $("#atScenes");
  $("#atScenesGroup").hidden = SCENES.length < 2;
  /* une pièce peut être réservée à certaines œuvres (oeuvres), aux photos carrées (carre) */
  /* …et une pièce peut refuser certains formats (sansFormats) : par défaut, le format choisi en ce moment */
  function sceneOk(sc, it, fmt) {
    if (!sc || !sc.image || !it) return true;
    if (fmt === undefined) fmt = AT.offer && AT.it === it ? AT.offer[AT.fi] : null;
    if (fmt && sc.sansFormats && sc.sansFormats.includes(fmt.id)) return false;
    if (sc.oeuvres) return sc.oeuvres.includes(it.f);
    if (sc.sauf && sc.sauf.includes(it.f)) return false;
    if (sc.carre) {
      const c = it.cadre, r = c ? (it.ratio * (1 - c.l - c.r)) / (1 - c.t - c.b) : it.ratio;
      return !it.rond && Math.abs(r - 1) < 0.04;
    }
    return true;
  }
  /* pièce de départ pour une œuvre : la sienne si elle en a une (oeuvres), sinon la première permise */
  function sceneFor(it, cur) {
    const own = SCENES.findIndex((sc) => sc.oeuvres && it && sc.oeuvres.includes(it.f));
    if (own >= 0) return own;
    if (cur >= 0 && sceneOk(SCENES[cur], it)) return cur;
    const i = SCENES.findIndex((sc, j) => j > 0 && sceneOk(sc, it));
    return i > 0 ? i : 0;
  }
  function renderScenes() {
    atScenes.innerHTML = "";
    SCENES.forEach((sc, i) => {
      if (!sceneOk(sc, AT.it)) return;
      const b = document.createElement("button");
      b.className = i === (AT.want >= 0 ? AT.want : AT.sc) ? "is-active" : "";
      b.style.backgroundImage = sc.image ? `url("${encodeURI(sc.image)}")` : "linear-gradient(#000, #000)";
      b.innerHTML = `<span>${sc.nom}</span>`;
      b.dataset.cursor = sc.nom;
      b.setAttribute("aria-label", "Ambiance : " + sc.nom);
      b.addEventListener("click", () => setScene(i));
      atScenes.appendChild(b);
    });
  }
  /* changer de pièce : fondu, chargement de la photo, puis l'œuvre réapparaît au mur */
  let sceneTok = 0;
  function setScene(i, instant) {
    const sc = SCENES[i];
    if (!sc || (i === AT.sc && AT.want < 0 && !instant)) return;
    const tok = ++sceneTok;
    AT.want = i; renderScenes();
    const show = () => {
      if (tok !== sceneTok) return;
      AT.sc = i; AT.want = -1; AT.ro.ok = false;
      $("#atelier").classList.toggle("is-clair", !!sc.clair);
      /* pièce claire : le flou autour reste clair, comme si le mur continuait */
      atBlur.style.filter = sc.clair ? "blur(50px) brightness(.88) saturate(.9)" : "";
      atRoom.classList.toggle("is-on", !!sc.image);
      atRoom.classList.remove("is-swap");
      renderScenes();
    };
    if (!sc.image) { atRoom.classList.add("is-swap"); if (AT.artU) AT.artU.uFade.value = 0; setTimeout(show, instant ? 0 : 200); return; }
    const load = () => {
      if (tok !== sceneTok) return;
      const im = new Image();
      im.onload = im.onerror = () => {
        if (tok !== sceneTok) return;
        atBg.src = im.src; atBlur.src = im.src;
        (atBg.decode ? atBg.decode() : Promise.resolve()).catch(() => {}).then(show);
      };
      im.src = encodeURI(sc.image);
    };
    if (atRoom.classList.contains("is-on") && !instant) { atRoom.classList.add("is-swap"); setTimeout(load, 450); }
    else load();
  }
  const ART_CONTRASTE = 0.93;   /* contraste de l'œuvre accrochée (1 = tel quel) */
  /* retouche de l'œuvre accrochée : un poil moins de contraste et la lumière de la pièce ;
     un univers avec rendu: "pur" (Subrosa) garde son image intacte, tout son piqué et son impact */
  const artFilter = (sc, it) => (it && it.world.cfg.rendu === "pur" ? "none" : `brightness(${sc.lumiere || 1}) contrast(${ART_CONTRASTE})`);
  /* ombre portée de l'œuvre (en pixels) : direction opposée à la source de lumière de la pièce */
  function artShadow(sc, cx, cy, W2, H2, pxm, pl) {
    const s = sc.source || [0.5, -0.3];
    let dx = cx - s[0] * W2, dy = cy - s[1] * H2;
    const d = Math.hypot(dx, dy) || 1;
    dx /= d; dy /= d;
    const off = pxm * (0.022 + 0.018 * pl);   /* 2 à 4 cm selon l'épaisseur (papier / plexiglas) */
    return { x: dx * off, y: dy * off, blur: pxm * (0.045 + 0.02 * pl), a: 0.3 + 0.1 * pl };
  }
  /* l'œuvre dans la photo : même échelle que la pièce (largeur réelle connue) */
  function layoutRoom(f) {
    const sc = SCENES[AT.sc], iw = atBg.naturalWidth, ih = atBg.naturalHeight;
    if (!sc || !sc.image || !iw) return null;
    const panel = $(".atelier__panel"), narrow = panelBelow();
    const visW = narrow ? innerWidth : innerWidth - panel.offsetWidth;
    const visH = narrow ? innerHeight - panel.offsetHeight : innerHeight;
    /* la photo de la pièce est montrée en entier dans la partie libre de l'écran (à côté du panneau,
       ou au-dessus sur téléphone) : jamais recadrée ni trop agrandie, donc nette ;
       une copie floutée de la même photo habille le reste de l'écran */
    const low = innerHeight < 520;   /* téléphone à l'horizontale */
    /* en haut : sous le nom « Benjamin Hoffelé » + la place de la cote du haut (jamais cachée sous le menu) */
    const brandB = $(".brand") ? $(".brand").getBoundingClientRect().bottom : 0;
    const top0 = Math.max(narrow || low ? 64 : 120, Math.round(brandB + 36)), bot0 = narrow || low ? 40 : 56, side0 = narrow ? 16 : 60, dimR = narrow ? 70 : 110;   /* place pour le menu et les cotes */
    let k = Math.min(visW / iw, visH / ih) * 1.03;
    /* petit écran : on s'approche du mur (environ 4 m de large visibles) pour que l'œuvre soit bien lisible */
    if (narrow || low) k = Math.max(k, Math.max(visW / iw, visH / ih), (visW * sc.largeur) / (4 * iw));
    /* le cadrage de la pièce est calculé sur le PLUS GRAND format proposé : il ne change pas quand on
       choisit une autre taille (sinon la pièce se recadre pendant l'animation et « vibre ») ; seule l'œuvre change */
    const big = AT.offer ? bigFmt(AT.offer) : null;
    const FW = big ? big.dims[0] / 100 : AT.cur.w, FH = big ? big.dims[1] / 100 : AT.cur.h;
    /* une grande œuvre doit toujours tenir entière à l'écran : sinon on « recule » (la pièce rapetisse) */
    k = Math.min(k, ((visH - top0 - bot0) * sc.largeur) / (FH * iw), ((visW - 2 * side0 - dimR) * sc.largeur) / (FW * iw));
    /* …et le meuble sous l'œuvre (canapé, console) reste toujours visible en entier */
    k = Math.min(k, (visH - top0) / ((FH * iw) / sc.largeur + (1 - (sc.basMax || 1)) * ih));
    const W2 = iw * k, H2 = ih * k, pxm = W2 / sc.largeur;
    const maxB = (sc.basMax || 1) * H2;
    /* place d'une œuvre de wm × hm mètres sur le mur (en pixels de la pièce affichée) */
    const artAt = (wm, hm, lift) => {
      /* cadre déjà accroché : la photo remplit exactement son ouverture */
      if (sc.ouverture) { const o = sc.ouverture; return { aw: (o[2] - o[0]) * W2, ah: (o[3] - o[1]) * H2, cx: ((o[0] + o[2]) / 2) * W2, cy: ((o[1] + o[3]) / 2) * H2 }; }
      const aw = wm * pxm, ah = hm * pxm;
      let cx = sc.x * W2, cy = sc.y * H2 - lift * pxm;
      if (cy + ah / 2 > maxB) cy = maxB - ah / 2;
      /* objets à ne pas recouvrir (sculpture, lampe…) : l'œuvre glisse sur le côté, juste ce qu'il faut */
      if (sc.eviter) {
        const pad = 0.06 * pxm;   /* 6 cm d'air entre l'œuvre et l'objet */
        for (let n = 0; n < 2; n++) for (const z of sc.eviter) {
          const x0 = z[0] * W2 - pad, y0 = z[1] * H2 - pad, x1 = z[2] * W2 + pad, y1 = z[3] * H2 + pad;
          if (cx + aw / 2 <= x0 || cx - aw / 2 >= x1 || cy + ah / 2 <= y0 || cy - ah / 2 >= y1) continue;
          const toR = x1 + aw / 2, toL = x0 - aw / 2;   /* positions possibles à droite / à gauche de l'objet */
          const okR = toR + aw / 2 <= W2, okL = toL - aw / 2 >= 0;
          if (okR && (!okL || toR - cx <= cx - toL)) cx = toR; else if (okL) cx = toL;
        }
      }
      return { aw, ah, cx, cy };
    };
    /* réglage de hauteur propre à un format (en mètres réels, vers le haut), avec transition douce */
    const fid = AT.offer && AT.offer[AT.fi] ? AT.offer[AT.fi].id : "";
    AT.lift = lerp(AT.lift || 0, (sc.monter && sc.monter[fid]) || 0, f(0.1));
    const { aw, ah, cx, cy } = artAt(AT.cur.w, AT.cur.h, AT.lift);
    const F = artAt(FW, FH, (big && sc.monter && sc.monter[big.id]) || 0);   /* le plus grand format : sert au cadrage */
    /* centrée dans la zone libre ; si elle déborde un peu, on garde l'œuvre en vue */
    const place = (span, size, c) => (size <= span ? (span - size) / 2 : Math.min(0, Math.max(span - size, span / 2 - c)));
    let tx = place(visW, W2, F.cx), ty = place(visH, H2, sc.vue == null ? F.cy : sc.vue * H2);
    /* l'œuvre dépasse du haut de la photo : la pièce reste posée en bas de l'écran, le mur se prolonge au-dessus */
    if (F.cy - F.ah / 2 < 0 && H2 < visH) ty = visH - H2;
    /* l'œuvre (même au plus grand format) et ses cotes restent dans l'écran (sous le menu, à côté du panneau) */
    tx = clamp(tx, side0 - (F.cx - F.aw / 2), Math.max(side0 - (F.cx - F.aw / 2), visW - side0 - dimR - (F.cx + F.aw / 2)));
    ty = clamp(ty, top0 - (F.cy - F.ah / 2), Math.max(top0 - (F.cy - F.ah / 2), visH - bot0 - (F.cy + F.ah / 2)));
    if (!AT.ro.ok) { AT.ro.x = tx; AT.ro.y = ty; AT.ro.ok = true; }
    AT.ro.x = lerp(AT.ro.x, tx, f(0.08)); AT.ro.y = lerp(AT.ro.y, ty, f(0.08));
    /* positions arrondies au pixel : image nette et parfaitement immobile */
    const ox = Math.round(AT.ro.x), oy = Math.round(AT.ro.y);
    atBg.style.width = Math.round(W2) + "px";
    atBg.style.transform = `translate3d(${ox}px, ${oy}px, 0)`;
    const L = Math.round(ox + cx - aw / 2), T = Math.round(oy + cy - ah / 2);
    const pl = AT.artU.uPlexi.value;
    atArt.style.width = Math.round(aw) + "px"; atArt.style.height = Math.round(ah) + "px";
    atArt.style.transform = `translate3d(${L}px, ${T}px, 0)`;
    atArt.style.padding = `${(AT.marg.y * ah).toFixed(1)}px ${(AT.marg.x * aw).toFixed(1)}px`;
    /* ombre portée : elle part à l'opposé de la lumière de la pièce (sc.source), d'autant plus que l'œuvre est épaisse */
    const sh = artShadow(sc, cx, cy, W2, H2, pxm, AT.it && AT.it.rond ? 1 : pl);
    const shadowCss = `${sh.x.toFixed(1)}px ${sh.y.toFixed(1)}px ${sh.blur.toFixed(1)}px rgba(0,0,0,${sh.a.toFixed(2)})`;
    const rond = !!(AT.it && AT.it.rond);
    atArt.classList.toggle("is-rond", rond);
    /* la pièce est montrée telle quelle (l'œuvre y est déjà) : rien par-dessus */
    atArt.style.visibility = sc.telle ? "hidden" : "";
    if (sc.ouverture) { atArt.style.boxShadow = "none"; atArt.style.filter = artFilter(sc, AT.it); }
    else if (rond) {
      /* toile ronde : l'ombre suit son contour (PNG détouré) */
      atArt.style.boxShadow = "none";
      const base = artFilter(sc, AT.it);
      atArt.style.filter = `${base === "none" ? "" : base + " "}drop-shadow(${shadowCss}) drop-shadow(0 ${(pxm * 0.003).toFixed(1)}px ${(pxm * 0.005).toFixed(1)}px rgba(0,0,0,.35))`;
    } else {
      atArt.style.boxShadow = `${shadowCss}, 0 ${(pxm * 0.002).toFixed(1)}px ${(pxm * 0.004).toFixed(1)}px rgba(0,0,0,.3)`;
      /* un poil moins de contraste sur l'œuvre : elle se fond mieux dans la lumière de la pièce */
      atArt.style.filter = artFilter(sc, AT.it);
    }
    /* pas d'effet de reflet : l'œuvre est montrée telle quelle, brillant comme anti-reflet (choix de Benjamin) */
    const gap = Math.max(12, pxm * 0.06);
    /* pas la place sous l'œuvre (objets posés sur le meuble) : la cote de largeur passe au-dessus */
    const up = T + ah + gap + 34 > oy + maxB;
    return { L, T, aw, ah, gap, up, sansCotes: !!(sc.telle || sc.ouverture) };
  }

  const atFormats = $("#atFormats"), atSupports = $("#atSupports");
  function renderAtelier() {
    const o = AT.offer, fmt = o[AT.fi];
    atFormats.innerHTML = "";
    o.forEach((fo, i) => {
      const b = document.createElement("button");
      b.className = (i === AT.fi ? "is-active" : "") + (fo.vendus >= fo.edition ? " is-out" : "");
      b.innerHTML = `<b>${fo.nom}</b><small>${AT.it && AT.it.rond ? "Ø " + fo.dims[0] : fo.dims[0] + " × " + fo.dims[1]} cm</small>`;
      b.dataset.cursor = fo.nom;
      b.addEventListener("click", () => {
        AT.fi = i;
        if (!(AT.si in o[i].supports)) AT.si = Object.keys(o[i].supports)[0];
        /* la pièce affichée n'accepte pas ce format (ex. Buffet en Grand) : on passe à une autre */
        const cur = AT.want >= 0 ? AT.want : AT.sc;
        if (cur >= 0 && !sceneOk(SCENES[cur], AT.it)) setScene(sceneFor(AT.it, -1)); else renderScenes();
        renderAtelier();
      });
      atFormats.appendChild(b);
    });
    atSupports.innerHTML = "";
    Object.keys(fmt.supports).forEach((k) => {
      const b = document.createElement("button");
      b.className = k === AT.si ? "is-active" : "";
      const su = TIR.supports[k] || {};
      b.innerHTML = `<b>${su.nom || k}</b><small>${su.finition ? su.finition + " · " : ""}${fmtPrice(fmt.supports[k])}</small>`;
      b.dataset.cursor = "Choisir";
      b.addEventListener("click", () => { AT.si = k; renderAtelier(); });
      atSupports.appendChild(b);
    });
    $("#atSupportDetail").textContent = (TIR.supports[AT.si] && TIR.supports[AT.si].detail) || "";
    const left = fmt.edition - fmt.vendus, total = o.reduce((n, x) => n + x.edition, 0);
    $("#atEdition").innerHTML = fmt.unique
      ? (left > 0 ? (AT.si === "toile" ? "Œuvre originale<br><em>Un seul exemplaire au monde</em>" : "Pièce unique<br><em>Un seul tirage au monde</em>") : "Pièce unique — <em>déjà acquise</em>")
      : left > 0
        ? `N° ${pad(fmt.vendus + 1)} / ${pad(fmt.edition)}<br><em>${left} exemplaire${left > 1 ? "s" : ""} disponible${left > 1 ? "s" : ""} · ${total} au total, tous formats</em>`
        : "Édition épuisée dans ce format";
    AT.price = fmt.supports[AT.si] || 0;
    $("#atBuy").disabled = left <= 0;
    $("#atProvisoire").hidden = !TIR.provisoire;
    $("#atNote").textContent = TIR.mentions || "";
    AT.tgt.w = fmt.dims[0] / 100; AT.tgt.h = fmt.dims[1] / 100;
    /* plexiglas (brillant ou anti-reflet) : épaisseur et ombre ; la brillance dépend de la finition */
    const sup = TIR.supports[AT.si] || {};
    const plexi = AT.si.startsWith("plexi");
    AT.tgtPlexi = plexi ? 1 : 0;
    atArt.classList.toggle("is-mat", plexi && sup.reflet != null && sup.reflet < 1);   /* anti-reflet : voile mat très léger */
    AT.tgtThick = plexi ? 0.03 : 0.008;
    AT.tgtMarg.set(0, 0);   /* plexiglas comme tirage d'art : image à fond perdu, sans marge blanche */
    $("#dimW b").textContent = `${AT.it.rond ? "Ø " : ""}${fmt.dims[0]} cm`;
    $("#atelier").classList.toggle("is-rond", !!AT.it.rond);   /* toile ronde : une seule cote (le diamètre) */
    $("#dimH b").textContent = `${fmt.dims[1]} cm`;
  }
  /* le plus grand format proposé */
  const bigFmt = (o) => o.reduce((a, x) => (x.dims[0] * x.dims[1] > a.dims[0] * a.dims[1] ? x : a));
  function updateAtelier(dt, f) {
    if (AT.snapFrames > 0) { AT.snapFrames--; f = () => 1; }   /* tests automatiques : animations sautées */
    /* galerie (fond noir, sans repère) : la photo garde toujours la même taille ;
       seules les cotes changent, avec les mesures du format choisi */
    const gal = !(SCENES[AT.sc] && SCENES[AT.sc].image);
    if (gal !== AT.gal) { AT.gal = gal; $("#atelier").classList.toggle("is-gal", gal); }
    if (AT.offer) {
      const ref = gal ? bigFmt(AT.offer) : AT.offer[AT.fi];
      AT.tgt.w = ref.dims[0] / 100; AT.tgt.h = ref.dims[1] / 100;
    }
    AT.cur.w = lerp(AT.cur.w, AT.tgt.w, f(0.1));
    AT.cur.h = lerp(AT.cur.h, AT.tgt.h, f(0.1));
    AT.thick = lerp(AT.thick, AT.tgtThick, f(0.1));
    AT.marg.lerp(AT.tgtMarg, f(0.12));
    AT.artU.uPlexi.value = lerp(AT.artU.uPlexi.value, AT.tgtPlexi, f(0.1));
    AT.edge.material.opacity = 0.3 + 0.35 * AT.artU.uPlexi.value;
    AT.artU.uTex.value = (AT.it && (AT.it.hiTex || AT.it.lowTex)) || blank;
    if (AT.artU.uTex.value !== blank) AT.artU.uFade.value = Math.min(1, AT.artU.uFade.value + dt / 1.8);
    const lx = 0.15;   /* reflet du plexiglas fixe (il ne glisse plus avec la souris) */
    AT.artU.uLight.value.x = lerp(AT.artU.uLight.value.x, lx, f(0.06));
    atelierLayout();
    AT.shown = lerp(AT.shown, AT.price, f(0.12));
    if (Math.abs(AT.shown - AT.price) < 0.5) AT.shown = AT.price;
    $("#atPrice").textContent = fmtPrice(AT.shown);
    /* cotes de l'œuvre, placées sur l'écran comme sur un plan */
    const rm = layoutRoom(f);
    $(".atelier__dims").style.visibility = rm && rm.sansCotes ? "hidden" : "";   /* cadre déjà au mur, ou pièce telle quelle : pas de cotes */
    if (rm) {
      const dW = $("#dimW"), dH = $("#dimH");
      dW.classList.toggle("is-up", rm.up);
      dW.style.transform = `translate3d(${rm.L}px, ${rm.up ? rm.T - rm.gap : rm.T + rm.ah + rm.gap}px, 0)`; dW.style.width = `${rm.aw}px`;
      dH.style.transform = `translate3d(${(rm.L + rm.aw + rm.gap).toFixed(1)}px, ${rm.T.toFixed(1)}px, 0)`; dH.style.height = `${rm.ah.toFixed(1)}px`;
      return;
    }
    const P = (x, y, z) => { tmpV.set(x, AY + y, z).project(camera); return [((tmpV.x + 1) / 2) * innerWidth, ((1 - tmpV.y) / 2) * innerHeight]; };
    const w = AT.cur.w, h = AT.cur.h, ax = AT.ax, cy = AT.cy, z = AT.thick;
    /* écart entre l'œuvre et ses cotes : 12 cm réels, ou ~22 pixels en galerie (la photo y est agrandie) */
    const ppm = (P(ax + w / 2, cy, z)[0] - P(ax - w / 2, cy, z)[0]) / w;
    const g = AT.gal ? 22 / Math.max(ppm, 1) : 0.12;
    const l = P(ax - w / 2, cy - h / 2 - g, z), r = P(ax + w / 2, cy - h / 2 - g, z);
    const dW = $("#dimW"); dW.classList.remove("is-up"); dW.style.transform = `translate3d(${l[0].toFixed(1)}px, ${l[1].toFixed(1)}px, 0)`; dW.style.width = `${(r[0] - l[0]).toFixed(1)}px`;
    const t = P(ax + w / 2 + g, cy + h / 2, z), b = P(ax + w / 2 + g, cy - h / 2, z);
    const dH = $("#dimH"); dH.style.transform = `translate3d(${t[0].toFixed(1)}px, ${t[1].toFixed(1)}px, 0)`; dH.style.height = `${(b[1] - t[1]).toFixed(1)}px`;
  }

  /* fondu au noir pour entrer et sortir de l'Atelier */
  const fadeEl = $("#fade");
  function fadeThrough(cb) {
    fadeEl.classList.add("is-on");
    setTimeout(() => { cb(); setTimeout(() => fadeEl.classList.remove("is-on"), 60); }, 430);
  }
  /* accroche une œuvre (keep : garder le format et le support déjà choisis, si l'œuvre les propose) */
  function atelierShow(it, keep) {
    const offer = offerFor(it);
    if (!offer) return false;
    const prevFmt = keep && AT.offer ? AT.offer[AT.fi].id : "moyen", prevSup = keep ? AT.si : "";
    const prevIt = AT.it;
    AT.it = it; AT.offer = offer;
    AT.fi = offer.findIndex((o) => o.id === prevFmt);
    if (AT.fi < 0) AT.fi = Math.max(0, offer.findIndex((o) => o.id === "moyen"));
    AT.si = prevSup in offer[AT.fi].supports ? prevSup : Object.keys(offer[AT.fi].supports)[0];
    if (prevIt && prevIt !== it && prevIt !== focusItem) dropHi(prevIt);
    if (prevIt !== it && AT.artU) AT.artU.uFade.value = 0;
    loadHi(it);
    /* la nouvelle photo apparaît en fondu une fois chargée */
    if (atArtImg.getAttribute("src") !== it.url) {
      atArt.classList.add("is-loading");
      atArtImg.onload = atArtImg.onerror = () => atArt.classList.remove("is-loading");
      atArtImg.src = it.url;
    }
    {
      const c = it.cadre, cw = c ? 1 - c.l - c.r : 1, ch = c ? 1 - c.t - c.b : 1;
      if (AT.artU) AT.artU.uCrop.value.set(c ? c.l : 0, c ? c.t : 0, c ? c.r : 0, c ? c.b : 0);
      Object.assign(atArtImg.style, c
        ? { position: "absolute", width: `${(100 / cw).toFixed(3)}%`, height: `${(100 / ch).toFixed(3)}%`, left: `${(-100 * c.l / cw).toFixed(3)}%`, top: `${(-100 * c.t / ch).toFixed(3)}%` }
        : { position: "", width: "", height: "", left: "", top: "" });
    }
    if (keep && AT.sc >= 0 && !sceneOk(SCENES[AT.sc], it)) setScene(sceneFor(it, -1));
    else if (keep) renderScenes();
    $("#atTitle").textContent = it.titre || "";
    $("#atMeta").textContent = [W.nom, it.lieu, it.annee].filter(Boolean).join("  ·  ");
    $("#atConfirm").classList.remove("is-on");
    renderAtelier();
    return true;
  }
  /* œuvre précédente / suivante parmi celles qui sont en vente */
  function atelierStep(d) {
    if (!AT.it) return;
    const n = W.items.length;
    for (let k = 1; k < n; k++) {
      const it = W.items[(AT.it.index + d * k + n * k) % n];
      if (offerFor(it)) { atelierShow(it, true); return; }
    }
  }
  /* entrée dans l'Atelier : la caméra fonce vers l'œuvre (même effet de vitesse que les univers),
     puis la pièce arrive en décélérant */
  let atDive = null;
  function enterAtelier(it, pick) {
    if (AT.artU) AT.artU.uFade.value = 0;   /* l'œuvre arrive toujours en fondu sur le noir */
    atelierShow(it, false);
    if (!AT.opened) { AT.opened = true; if (SCENES.length > 1) AT.sc = -1; }
    /* venu d'une vue « en situation » : même pièce et même format */
    if (pick) {
      AT.fi = Math.max(0, AT.offer.findIndex((o) => o.id === pick.fmt.id));
      AT.si = Object.keys(AT.offer[AT.fi].supports)[0];
      AT.sc = -1; setScene(pick.scene, true);
    } else {
      const want = sceneFor(it, AT.sc);
      if (want !== AT.sc) { AT.sc = -1; setScene(want, true); } else { AT.ro.ok = false; renderScenes(); }
    }
    mode = "atelier";
    document.body.classList.add("is-atelier");
    $("#atelier").setAttribute("aria-hidden", "false");
    $("#atConfirm").classList.remove("is-on");
    W.group.visible = false;
    AT.group.visible = true;
    renderAtelier();
    AT.cur.w = AT.tgt.w; AT.cur.h = AT.tgt.h; AT.thick = AT.tgtThick; AT.marg.copy(AT.tgtMarg);
    AT.artU.uPlexi.value = AT.tgtPlexi; AT.shown = AT.price;
    atelierLayout();
    applyAtelierView();
    atelierCamera(camTargetPos, camTargetQuat);
    camera.position.copy(camTargetPos); camera.quaternion.copy(camTargetQuat);
  }
  function openAtelier(it) {
    if (mode !== "focus" || !it || atDive) return;
    /* depuis une photo : on part dans le couloir de l'Atelier (l'œuvre en situation, à toutes les tailles) */
    if (!it.shop) { if (offerFor(it)) openShop(it); return; }
    buildAtelier();
    const go = () => { const p = it.shop; landOn(p.src); enterAtelier(p.src, p); };
    if (motion < 1) { fadeThrough(() => { go(); chime(); }); return; }
    atDive = { t: 0, it, go };
    mode = "warp";
    document.body.classList.add("is-warp", "is-atdive");
    whoosh();
  }
  function arriveAtelier() {
    const go = atDive.go;
    atDive = null;
    mode = "focus";
    document.body.classList.remove("is-warp", "is-atdive");
    go();
    const el = $("#atelier");
    el.classList.remove("is-arrive"); void el.offsetWidth; el.classList.add("is-arrive");
    clearTimeout(arriveAtelier.tm);
    arriveAtelier.tm = setTimeout(() => el.classList.remove("is-arrive"), 2000);
  }
  function closeAtelier(instant) {
    if (mode !== "atelier") return;
    const done = () => {
      AT.group.visible = false;
      W.group.visible = true;
      camera.clearViewOffset();
      document.body.classList.remove("is-atelier");
      $("#atelier").setAttribute("aria-hidden", "true");
      $("#atConfirm").classList.remove("is-on");
      mode = "focus";
      /* une autre œuvre a été choisie dans l'Atelier : on revient devant celle-ci */
      if (AT.it && AT.it !== focusItem) {
        openFocus(AT.it);
        current = prevCurrent = target;
        camera.position.z = CAM_START - current;
        /* les photos autour sont déjà là (pas d'effet d'apparition) */
        for (const it of W.items) {
          const ahead = camera.position.z - it.z;
          if ((it.lowTex || it.hiTex) && ahead < 24 && ahead > -6) { it.revealT = 1; it.u.uReveal.value = 1; }
        }
        AT.it.revealT = 1; AT.it.u.uReveal.value = 1;
      }
      focusPose(camTargetPos, camTargetQuat);
      camera.position.copy(camTargetPos); camera.quaternion.copy(camTargetQuat);
    };
    if (instant) done(); else fadeThrough(done);
  }
  /* ---------- LE COULOIR DE L'ATELIER ----------
     « Acquérir un tirage » fait entrer dans un couloir, comme un univers : en avançant, on croise l'œuvre
     accrochée dans les vraies pièces (js/photos.js → INTERIEURS), format après format.
     Cliquer une vue puis « Choisir ce tirage » ouvre le configurateur, réglé sur cette pièce et ce format. */
  const SHOP = { w: null, src: null, from: null, srcImg: null };
  const roomImgs = new Map();
  function roomImage(sc) {
    if (!roomImgs.has(sc.image)) roomImgs.set(sc.image, new Promise((res, rej) => {
      const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = encodeURI(sc.image);
    }));
    return roomImgs.get(sc.image);
  }
  /* place de l'œuvre dans la photo de la pièce (en pixels de la photo), mêmes règles que le configurateur */
  function placeArt(sc, iw, ih, fmt) {
    const pxm = iw / sc.largeur;
    if (sc.ouverture) { const o = sc.ouverture; return { cx: ((o[0] + o[2]) / 2) * iw, cy: ((o[1] + o[3]) / 2) * ih, aw: (o[2] - o[0]) * iw, ah: (o[3] - o[1]) * ih, pxm }; }
    const aw = (fmt.dims[0] / 100) * pxm, ah = (fmt.dims[1] / 100) * pxm;
    let cx = sc.x * iw, cy = sc.y * ih - ((sc.monter && sc.monter[fmt.id]) || 0) * pxm;
    const maxB = (sc.basMax || 1) * ih;
    if (cy + ah / 2 > maxB) cy = maxB - ah / 2;
    if (sc.eviter) {
      const padE = 0.06 * pxm;
      for (let n = 0; n < 2; n++) for (const z of sc.eviter) {
        const x0 = z[0] * iw - padE, y0 = z[1] * ih - padE, x1 = z[2] * iw + padE, y1 = z[3] * ih + padE;
        if (cx + aw / 2 <= x0 || cx - aw / 2 >= x1 || cy + ah / 2 <= y0 || cy - ah / 2 >= y1) continue;
        const toR = x1 + aw / 2, toL = x0 - aw / 2;
        const okR = toR + aw / 2 <= iw, okL = toL - aw / 2 >= 0;
        if (okR && (!okL || toR - cx <= cx - toL)) cx = toR; else if (okL) cx = toL;
      }
    }
    return { cx, cy, aw, ah, pxm };
  }
  /* cadrage d'une pièce : le même pour tous les formats, pour bien comparer les tailles */
  function shopCrop(sc, iw, ih, offer) {
    const big = offer.reduce((a, o) => (o.dims[0] * o.dims[1] > a.dims[0] * a.dims[1] ? o : a));
    const A = placeArt(sc, iw, ih, big), R = 1.5;
    let cw = Math.min(iw, Math.max((sc.cadrage || 6) * A.pxm, A.aw * 1.8)), ch = cw / R;
    if (ch > ih) { ch = ih; cw = Math.min(iw, ch * R); }
    const x0 = clamp(A.cx - cw / 2, 0, iw - cw);
    let y0 = clamp((sc.vue != null ? sc.vue * ih : A.cy + ch * 0.12) - ch / 2, 0, ih - ch);
    const top = A.cy - A.ah / 2 - ch * 0.1;   /* de l'air au-dessus de la plus grande œuvre */
    if (top < y0) y0 = Math.max(0, top);
    return { x0, y0, cw, ch };
  }
  async function composeShop(it) {
    const { sc, fmt, offer } = it.shop;
    const [room, art] = await Promise.all([roomImage(sc), SHOP.srcImg]);
    const iw = room.naturalWidth, ih = room.naturalHeight;
    const c = shopCrop(sc, iw, ih, offer), A = placeArt(sc, iw, ih, fmt);
    const k = Math.min(1.4, 1600 / c.cw);
    const cv = document.createElement("canvas");
    cv.width = Math.round(c.cw * k); cv.height = Math.round(c.ch * k);
    const ctx = cv.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(room, c.x0, c.y0, c.cw, c.ch, 0, 0, cv.width, cv.height);
    const x = (A.cx - A.aw / 2 - c.x0) * k, y = (A.cy - A.ah / 2 - c.y0) * k, w = A.aw * k, h = A.ah * k, m = A.pxm * k;
    /* ombre douce sur le mur, puis l'œuvre (éclairée comme la pièce) */
    if (sc.telle) return { canvas: cv, ratio: cv.width / cv.height };   /* l'œuvre est déjà dans la photo */
    const sh = artShadow(sc, A.cx, A.cy, iw, ih, A.pxm, 1), src = it.shop.src;
    const setShadow = () => { ctx.shadowColor = `rgba(0,0,0,${sh.a.toFixed(2)})`; ctx.shadowBlur = sh.blur * k; ctx.shadowOffsetX = sh.x * k; ctx.shadowOffsetY = sh.y * k; };
    if (!src.rond && !sc.ouverture) {
      ctx.save(); setShadow();
      ctx.fillStyle = "#222"; ctx.fillRect(x, y, w, h);
      ctx.restore();
    }
    ctx.save();
    if (src.rond && !sc.ouverture) setShadow();   /* toile ronde : l'ombre suit son contour */
    ctx.filter = artFilter(sc, src);
    {
      const c = src.cadre, aw2 = art.canvas.width, ah2 = art.canvas.height;
      if (c) ctx.drawImage(art.canvas, c.l * aw2, c.t * ah2, (1 - c.l - c.r) * aw2, (1 - c.t - c.b) * ah2, x, y, w, h);
      else ctx.drawImage(art.canvas, x, y, w, h);
    }
    ctx.restore();
    return { canvas: cv, ratio: cv.width / cv.height };
  }
  function disposeShop() {
    const w = SHOP.w;
    if (!w) return;
    scene.remove(w.group);
    const shared = new Set([geo, quad, beamGeo, poolGeo]);
    w.group.traverse((o) => {
      if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
      if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose();
    });
    w.items.forEach((it) => { if (it.lowTex) it.lowTex.dispose(); });
    SHOP.w = null; SHOP.src = null;
  }
  function buildShop(src) {
    const offer = offerFor(src);
    const rooms = SCENES.map((sc, i) => ({ sc, i })).filter((r) => r.sc.image && sceneOk(r.sc, src, offer ? bigFmt(offer) : null));
    if (!offer || !rooms.length) return null;
    disposeShop();
    const from = src.world, big = bigFmt(offer);
    const cfg = {
      nom: "L'Atelier", accroche: "Tirages d'art", sousTitre: `${src.titre || ""} — chez vous`, shop: true,
      style: from.cfg.style, musique: from.cfg.musique, tirages: false,
      /* une seule vue par pièce, dans le plus grand format (les autres tailles se voient dans le configurateur) */
      chapitres: [{
        titre: "Chez vous",
        sousTitre: `${big.unique ? big.nom : big.nom + " format"} — ${src.rond ? "Ø " + big.dims[0] : big.dims[0] + " × " + big.dims[1]} cm`,
        photos: rooms.map((r) => ({ f: "", titre: r.sc.nom, lieu: src.titre || "", annee: src.rond ? `Ø ${big.dims[0]} cm` : `${big.dims[0]} × ${big.dims[1]} cm`, w: 3, h: 2 }))
      }]
    };
    const w = buildWorld(cfg, worlds.length);
    rooms.forEach((r, n) => { w.items[n].shop = { src, sc: r.sc, scene: r.i, fmt: big, offer }; });
    w.items.forEach((it) => (it.url = src.url));
    SHOP.w = w; SHOP.src = src;
    SHOP.srcImg = decodeScaled(src.url, 2048);
    SHOP.srcImg.catch(() => {});
    if (fontsReady) buildTitles(w); else layoutWorld(w);
    return w;
  }
  function openShop(it) {
    $("#shopEndTitle").textContent = it.titre || "";
    const w = SHOP.w && SHOP.src === it ? SHOP.w : buildShop(it);
    if (!w) return;
    SHOP.from = it.world;
    w.items.forEach((x) => { x.revealT = 0; x.u.uReveal.value = 0; });
    teleport(w);
  }
  /* retour à l'œuvre, dans son univers */
  function leaveShop() {
    if (!W.cfg.shop || !SHOP.src) return;
    teleport(SHOP.src.world, SHOP.src);
  }
  /* bascule immédiate dans l'univers de l'œuvre, la caméra posée devant elle (sous un fondu) */
  function landOn(it) {
    if (W !== it.world) switchWorld(it.world);
    target = current = prevCurrent = it.s;
    camera.position.set(0, 0, CAM_START - current);
    for (const x of W.items) {
      const ahead = camera.position.z - x.z;
      if ((x.lowTex || x.hiTex) && ahead < 24 && ahead > -6) { x.revealT = 1; x.u.uReveal.value = 1; }
    }
    openFocus(it);
    it.revealT = 1; it.u.uReveal.value = 1;
  }
  $("#shopBack").addEventListener("click", () => { if (mode === "focus") closeFocus(); leaveShop(); });
  $("#shopEndBack").addEventListener("click", leaveShop);
  /* fin du couloir : le configurateur s'ouvre directement (format moyen, première pièce) */
  $("#shopEndConfig").addEventListener("click", () => {
    if (!SHOP.src || mode !== "travel" || !W.cfg.shop) return;
    const o = offerFor(SHOP.src), fmt = o.find((x) => x.id === "moyen") || o[0];
    const pick = { ...SHOP.w.items[0].shop, fmt };
    buildAtelier();
    fadeThrough(() => { landOn(pick.src); enterAtelier(pick.src, pick); chime(); });
  });
  $("#focusBuy").addEventListener("click", () => openAtelier(focusItem));
  $("#atClose").addEventListener("click", () => closeAtelier());
  $("#atBack").addEventListener("click", () => $("#atConfirm").classList.remove("is-on"));
  /* « Acquérir » : récapitulatif + réservation par e-mail (en attendant le paiement en ligne) */
  /* nom complet du support, avec sa finition (récapitulatif, e-mail) */
  const supName = (k) => { const su = TIR.supports[k] || {}; return (su.nom || k) + (su.finition ? " " + su.finition.toLowerCase() : ""); };
  $("#atBuy").addEventListener("click", () => {
    const it = AT.it, fmt = AT.offer[AT.fi], sup = supName(AT.si);
    const ed = fmt.unique ? "Pièce unique" : `N° ${pad(fmt.vendus + 1)} / ${pad(fmt.edition)}`;
    $("#atRecap").innerHTML = `${it.titre || ""} — ${fmt.nom}, ${fmt.dims[0]} × ${fmt.dims[1]} cm<br>${sup} · ${fmtPrice(AT.price)}<small>${W.nom} · ${ed}</small>`;
    const body = [
      "Bonjour,", "", "Je souhaite acquérir le tirage suivant :",
      `- Œuvre : ${it.titre || ""} (${[W.nom, it.lieu].filter(Boolean).join(", ")})`,
      `- Format : ${fmt.nom} — ${fmt.dims[0]} × ${fmt.dims[1]} cm`,
      `- Support : ${sup}`,
      `- Édition : ${ed}`,
      `- Prix indiqué : ${fmtPrice(AT.price)}`,
      "", "Mes coordonnées :", "- Nom :", "- Adresse de livraison :", "- Téléphone :", "", "Merci !"
    ].join("\n");
    $("#atMail").href = `mailto:${CONTACT_MAIL}?subject=${encodeURIComponent(`Acquisition — ${it.titre || "tirage"}`)}&body=${encodeURIComponent(body)}`;
    $("#atConfirm").classList.add("is-on");
  });

  /* ---------- 10. Boucle d'animation ---------- */
  const nowChapter = $("#nowChapter"), nowTitle = $("#nowTitle"), coordZ = $("#coordZ"), coordPct = $("#coordPct");
  let lastTitle = "", lastChapter = -2;
  const camTargetPos = new THREE.Vector3(), camTargetQuat = new THREE.Quaternion();
  const euler = new THREE.Euler(), tmpN = new THREE.Vector3(), tmpR = new THREE.Vector3();
  camera.position.set(0, 0, CAM_START - current);
  let last = performance.now();

  /* cadrage de la caméra devant la photo ouverte (avec le zoom en cours) */
  function focusPose(pos, quat) {
    const m = focusItem.mesh;
    const fr = focusFrame(focusItem);
    tmpN.set(0, 0, 1).applyQuaternion(m.quaternion);
    tmpR.set(1, 0, 0).applyQuaternion(m.quaternion);
    pos.copy(m.position).addScaledVector(tmpN, fr.dist / zoom.k).addScaledVector(tmpR, zoom.x);
    pos.y += zoom.y - (focusItem.h3 * 0.08) / zoom.k;
    quat.copy(m.quaternion);
  }

  function setNowTitle(t) {
    if (t === lastTitle) return;
    lastTitle = t;
    nowTitle.classList.add("is-swap");
    setTimeout(() => { nowTitle.textContent = t; nowTitle.classList.remove("is-swap"); }, 250);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const f = (k) => 1 - Math.pow(1 - k, dt * 60);
    uTime.value += dt;

    if (!ready) tickLoader();
    /* écran de choix des univers (en 3D), jusqu'à l'entrée dans un univers */
    const inHub = !entered || !!hub.dive;
    if (inHub) updateHub(dt, f);
    pump();

    /* téléportation */
    if (warp.active) {
      warp.t += dt;
      const T1 = 0.95, T2 = 1.7;
      if (warp.t < T1) {
        const k = warp.t / T1;
        warp.fx = k * k;
        target = Math.min(W.MAX_S + 30, target + dt * 40 * k);
      } else {
        if (!warp.switched) {
          warp.switched = true; switchWorld(warp.to);
          /* retour devant une photo précise : on arrive en glissant jusqu'à elle, puis elle s'ouvre */
          if (warp.land) {
            const it = warp.land; warp.land = null;
            target = it.s; current = prevCurrent = Math.max(-FLY_IN, it.s - FLY_IN);
            camera.position.set(0, 0, CAM_START - current);
            pendingFocus = it;
          }
        }
        const k = clamp((warp.t - T1) / T2, 0, 1);
        warp.fx = 1 - k * k * (3 - 2 * k);
        if (warp.t > T1 + T2) {
          warp.active = false; warp.fx = 0; mode = "travel";
          document.body.classList.remove("is-warp");
        }
      }
    }
    const diveFx = hub.dive ? Math.pow(clamp(hub.dive.t / 1.05, 0, 1), 2) : 0;
    /* retour à l'écran de choix : on accélère, puis au plus fort de l'effet on y bascule */
    let backFx = 0;
    if (hubReturn) {
      hubReturn.t += dt;
      const k = clamp(hubReturn.t / 0.95, 0, 1);
      backFx = k * k;
      target = Math.min(W.MAX_S + 30, target + dt * 40 * k);
      if (hubReturn.t >= 0.95) {
        hubReturn = null;
        resetHub();
        Object.assign(warp, { active: true, t: 0.95, to: W, switched: true, fx: 1 });
      }
    }
    /* plongée vers l'Atelier : on accélère vers l'œuvre, au plus fort de l'effet on bascule */
    let atFx = 0;
    if (atDive) {
      atDive.t += dt;
      const k = clamp(atDive.t / 0.9, 0, 1);
      atFx = k * k;
      if (atDive.t >= 0.9) arriveAtelier();
    }
    postMat.uniforms.uWarp.value = Math.max(warp.fx, diveFx, backFx, atDive ? atFx : 0) * motion;

    /* déplacement */
    current = lerp(current, target, f(entered ? 0.065 : 0.02));
    const vel = (current - prevCurrent) / Math.max(dt * 60, 0.001);
    prevCurrent = current;
    velN = lerp(velN, clamp(vel / 0.5, -1, 1), f(0.15));
    speedFx = Math.abs(velN) * motion;
    if (!entered) speedFx = Math.abs(hub.vel) * motion;
    const camZ = CAM_START - current;

    if (pendingFocus && !warp.active && Math.abs(current - target) < 0.2) { openFocus(pendingFocus); pendingFocus = null; }

    /* caméra */
    if (mode === "atelier" || AT.idx) {
      atelierCamera(camTargetPos, camTargetQuat);
    } else if (inHub) {
      if (hub.dive) {
        /* plongée vers l'univers choisi */
        const c = hub.dive.c;
        camTargetPos.set(c.x, c.y, c.z + 0.4);
      } else {
        camTargetPos.set(mouse.nx * 0.3, hub.camY + mouse.ny * 0.12, hub.dist + hub.fly);
      }
      euler.set(mouse.ny * 0.03, -mouse.nx * 0.05, 0);
      camTargetQuat.setFromEuler(euler);
    } else if ((mode === "focus" || atDive) && focusItem) {
      zoom.k = lerp(zoom.k, zoom.tk, f(0.22));
      zoom.x = lerp(zoom.x, zoom.tx, f(0.3));
      zoom.y = lerp(zoom.y, zoom.ty, f(0.3));
      focusPose(camTargetPos, camTargetQuat);
      if (atDive) {
        /* la caméra fonce vers l'œuvre */
        tmpN.set(0, 0, 1).applyQuaternion(focusItem.mesh.quaternion);
        camTargetPos.addScaledVector(tmpN, -focusFrame(focusItem).dist * 0.9 * atFx);
      }
    } else {
      /* le relief suit la souris, sauf en arrivant au bout : l'épilogue doit être pile de face */
      const par = 1 - smooth(W.MAX_S - 4, W.MAX_S - 0.4, current);
      camTargetPos.set(mouse.nx * 0.35 * par, mouse.ny * 0.16 * par, camZ);
      euler.set(mouse.ny * 0.045 * par, -mouse.nx * 0.075 * par, -velN * 0.02 * motion);
      camTargetQuat.setFromEuler(euler);
    }
    const ck = (mode === "atelier" && AT.snapFrames > 0) ? 1 : atDive ? f(0.35) : mode === "focus" ? f(zoom.tk > 1.01 ? 0.25 : 0.08) : mode === "atelier" || AT.idx ? f(0.08) : f(0.14);
    camera.position.lerp(camTargetPos, ck);
    camera.quaternion.slerp(camTargetQuat, ck);
    if (mode === "atelier" || AT.idx) updateAtelier(dt, f);

    /* survol */
    let hit = null;
    if (hasMouse && entered && mode === "travel" && !domHover) hit = pick(mouse.x, mouse.y);
    hub.hover = -1;
    if (hasMouse && inHub && ready && !hub.dive && !domHover) {
      const hh = pickHub(mouse.x, mouse.y);
      if (hh) { hub.hover = hh.c.i; hh.c.u.uMouse.value.lerp(hh.uv, f(0.2)); }
    }
    hovered = hit ? hit.it : null;
    if (hit) hit.it.u.uMouse.value.lerp(hit.uv, f(0.2));

    /* objets de l'univers en cours */
    const t = uTime.value;
    for (const it of W.items) {
      const u = it.u;
      const ahead = camera.position.z - it.z;
      const has = it.lowTex || it.hiTex ? 1 : 0;
      u.uLoaded.value = lerp(u.uLoaded.value, has, f(0.08));
      if (has && ahead < 24 && ahead > -6) it.revealT = 1;
      if (it === focusItem) it.revealT = 1;
      if (it.revealT) u.uReveal.value = Math.min(1, u.uReveal.value + dt * 0.55);
      u.uVel.value = velN * 0.6 * motion;
      u.uHover.value = lerp(u.uHover.value, it === hovered ? 1 : 0, f(0.08));
      const dim = (mode === "focus" || atDive) && it !== focusItem ? 0.14 : 1;
      u.uDim.value = lerp(u.uDim.value, dim, f(0.06));
      if (W.ecrin) {
        /* lévitation douce */
        const y = it.baseY + Math.sin(t * 0.55 + it.phase) * 0.06;
        const ry = it.baseRot + Math.sin(t * 0.32 + it.phase) * 0.04;
        if (it !== focusItem) {
          it.mesh.position.y = y; it.mesh.rotation.y = ry;
          it.refl.position.y = 2 * FLOOR_Y - y; it.refl.rotation.y = ry;
          it.halo.position.y = y; it.halo.rotation.y = ry;
        }
        /* le projecteur s'allume quand l'œuvre apparaît */
        const on = smooth(0.1, 0.9, u.uReveal.value) * ((mode === "focus" || atDive) && it !== focusItem ? 0.15 : 1);
        it.light.value = lerp(it.light.value, on, f(0.05));
        it.pool.material.uniforms.uInt.value = it.light.value * it.pool.material.userData.k;
        it.halo.material.uniforms.uInt.value = it.light.value * it.halo.material.userData.k * (1 + u.uHover.value * 0.35);
        /* on ne dessine la lumière que pour les œuvres allumées et pas trop loin */
        const lit = it.light.value > 0.01 && ahead < 32 && ahead > -4;
        it.beam.visible = it.pool.visible = it.halo.visible = lit;
      }
    }

    /* titres flottants */
    /* le vrai texte prend le relais quand la caméra est presque arrivée (panneau 3D à la même taille) */
    const atEnd = entered && mode === "travel" && current > W.MAX_S - 0.2;
    for (const m of W.titleMeshes) {
      const d = camera.position.z - m.userData.z;
      let op = m.userData.epi
        ? (1 - smooth(22, 36, d)) * (atEnd ? 0 : 1)
        : smooth(0.6, 4, d) * (1 - smooth(16, 30, d));
      if (mode === "focus") op *= 0.1;
      m.material.opacity = lerp(m.material.opacity, op, f(m.userData.epi && atEnd ? 0.05 : 0.2));
      m.visible = m.material.opacity > 0.002;
    }

    /* interface */
    document.body.classList.toggle("is-about", atEnd && !W.cfg.shop);
    $("#about").setAttribute("aria-hidden", String(!(atEnd && !W.cfg.shop)));
    document.body.classList.toggle("is-shopend", atEnd && !!W.cfg.shop);
    let ci = -1;
    W.chapters.forEach((c, i) => { if (current >= c.s - 1) ci = i; });
    if (ci !== lastChapter) {
      lastChapter = ci;
      nowChapter.textContent = ci < 0 ? `${W.nom} — Prologue` : `${W.nom} · ${ROMAN[ci]} — ${W.chapters[ci].titre}`;
      ticks.forEach((tk, i) => tk.classList.toggle("is-active", i === ci));
    }
    let near = null, nd = Infinity;
    for (const it of W.items) { const d = Math.abs(it.s - current); if (d < nd) { nd = d; near = it; } }
    if (atEnd) setNowTitle("Épilogue");
    else if (near && nd < W.st.step * 0.8) setNowTitle(near.titre || "");
    else setNowTitle(ci < 0 ? W.nom : W.chapters[ci].sousTitre || W.chapters[ci].titre);
    railFill.style.transform = `scaleY(${clamp(current / W.MAX_S, 0, 1)})`;
    const zv = -camZ;
    coordZ.textContent = (zv < 0 ? "−" : "+") + Math.abs(zv).toFixed(1).padStart(6, "0");
    coordPct.textContent = pad(Math.round(clamp(current / W.MAX_S, 0, 1) * 100), 3);

    /* curseur */
    if (hasMouse) {
      cur.x = lerp(cur.x, mouse.x, f(0.25));
      cur.y = lerp(cur.y, mouse.y, f(0.25));
      cursor.style.transform = `translate3d(${cur.x}px, ${cur.y}px, 0)`;
      /* sur le menu du haut, le curseur reste discret : c'est l'élément lui-même qui grossit et s'illumine */
      const onMenu = !!(domHover && domHover.closest && domHover.closest(".menu"));
      const label = !entered && hub.hover >= 0 ? "Entrer" : hovered ? "Ouvrir"
        : onMenu ? ""
        : mode === "focus" && !domHover ? (zoom.tk > 1.01 ? (drag ? "" : "Glisser") : "Revenir")
        : domHover ? domHover.dataset.cursor || "" : "";
      cursor.classList.toggle("is-hover", !onMenu && !!(hovered || domHover || (!entered && hub.hover >= 0)));
      if (cursorLabel.textContent !== label) cursorLabel.textContent = label;
      if (prev.on) {
        prev.x = lerp(prev.x, mouse.x + 40, f(0.12));
        prev.y = lerp(prev.y, mouse.y - preview.offsetHeight / 2, f(0.12));
        preview.style.transform = `translate3d(${prev.x}px, ${prev.y}px, 0) rotate(${clamp((mouse.x + 40 - prev.x) * 0.02, -6, 6)}deg)`;
      }
    }

    /* son */
    if (audio) updateAmbiances(dt);
    if (audio && soundOn) {
      const ta = audio.ctx.currentTime;
      const fq = audio.usingSynth ? 480 + speedFx * 2600 : mode === "focus" || mode === "index" || mode === "worlds" ? 1800 : 18000;
      audio.filter.frequency.setTargetAtTime(fq, ta, audio.usingSynth ? 0.15 : 0.6);
      if (!warp.active) {
        audio.ng.gain.setTargetAtTime(speedFx * 0.15, ta, 0.12);   /* souffle de la vitesse (baissé d'un tiers, demande de Benjamin) */
        audio.nf.frequency.setTargetAtTime(400 + speedFx * 1800, ta, 0.15);
      }
    }

    /* rendu */
    postMat.uniforms.uVel.value = speedFx;
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(postScene, postCam);
    requestAnimationFrame(frame);
  }

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? 62 : 50;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
    rt.setSize(innerWidth * PR, innerHeight * PR);
    postMat.uniforms.uRes.value.set(innerWidth * PR, innerHeight * PR);
    worlds.forEach(layoutWorld);
    layoutHub();
    if (mode === "atelier" || AT.idx) applyAtelierView();
    /* l'épilogue 3D recopie la mise en page de l'écran : on le redessine quand la taille change */
    clearTimeout(epiTimer);
    epiTimer = setTimeout(() => { if (fontsReady) worlds.forEach(buildEpilogue); }, 300);
  }
  let epiTimer = null;
  addEventListener("resize", resize);
  buildRail();
  buildIndex();
  updateAboutNext();
  resize();
  requestAnimationFrame(frame);

  /* Petit accès pour les tests automatiques */
  window.__perspectives = {
    enter: () => { ready = true; hub.showing = true; enter(false); },
    go: (s) => { target = clamp(s, 0, W.MAX_S); },
    jump: (s) => { target = current = prevCurrent = clamp(s, 0, W.MAX_S); camera.position.set(0, 0, CAM_START - current); },
    focus: (i) => openFocus(W.items[i]),
    index: openIndex,
    worlds: openWorlds,
    teleport: (i) => teleport(worlds[i]),
    world: (i) => { switchWorld(worlds[i]); },
    audioTracks: () => (audio ? [...audio.tracks.values()] : []),
    audioInfo: () => (audio ? [...audio.tracks.entries()].map(([k, t]) => `${k.split('/').pop()} volume ${t.g.gain.value.toFixed(2)} ${t.el.paused ? 'en pause' : 'joue'}`).join(' | ') : 'pas de son'),
    atelier: () => openAtelier(focusItem),
    amb: () => [...ambLive.entries()].map(([i, v]) => `${i.titre}:${i.son}:${v.lvl.toFixed(2)}${v.src ? '' : '(prépa)'}`).join(' | ') + ` · musique×${audio ? audio.duck.gain.value.toFixed(2) : '-'}`,
    /* poignées pour la batterie de tests (outils/tests/) : lecture de l'état et raccourcis */
    test: {
      etat: () => ({
        mode, monde: W.nom, couloir: !!W.cfg.shop, focus: focusItem ? focusItem.titre : null, focusMonde: focusItem ? focusItem.world.nom : null,
        oeuvre: AT.it ? AT.it.titre : null, oeuvreMonde: AT.it ? AT.it.world.nom : null, fichier: AT.it ? AT.it.f : null,
        sc: AT.sc, want: AT.want, fi: AT.fi, si: AT.si, gal: !!AT.gal, rond: !!(AT.it && AT.it.rond), cadre: AT.it ? AT.it.cadre : null,
        pur: !!(AT.it && AT.it.world.cfg.rendu === "pur"), prix: AT.price, enMouvement: !!(warp.active || atDive || hubReturn),
        offre: AT.offer ? AT.offer.map((o) => ({ id: o.id, dims: o.dims, supports: Object.keys(o.supports) })) : null,
        pieces: SCENES.map((sc, i) => ({ i, nom: sc.nom, ok: sceneOk(sc, AT.it), image: sc.image || null, largeur: sc.largeur, ouverture: sc.ouverture || null,
          telle: !!sc.telle, eviter: sc.eviter || null, basMax: sc.basMax || null, sansFormats: sc.sansFormats || null,
          okOeuvre: sceneOk(sc, AT.it, null) })),
        imagePiece: atBg.naturalWidth ? { w: atBg.naturalWidth, h: atBg.naturalHeight, src: atBg.getAttribute("src") } : null
      }),
      mondes: () => worlds.map((w, i) => ({ i, nom: w.nom, n: w.items.length })),
      oeuvres: (wi) => worlds[wi].items.map((it, i) => ({ i, titre: it.titre, f: it.f, vente: !!offerFor(it), rond: !!it.rond, unique: !!it.unique, ratio: it.ratio, chargee: !!it.lowTex })),
      /* ouvre directement le configurateur sur une œuvre (sans passer par le couloir) */
      configurer: (wi, ii) => {
        const it = worlds[wi].items[ii];
        if (!it || !offerFor(it)) return false;
        if (mode === "atelier") closeAtelier(true);
        if (W !== it.world) switchWorld(it.world);
        buildAtelier(); landOn(it); enterAtelier(it);
        return true;
      },
      piece: (i) => { setScene(i, true); },
      format: (i) => { if (atFormats.children[i]) atFormats.children[i].click(); },
      support: (i) => { if (atSupports.children[i]) atSupports.children[i].click(); },
      sauter: (n) => { AT.snapFrames = n || 4; AT.ro.ok = false; },
      /* rectangle à l'écran de l'œuvre en 3D (mode Galerie) */
      rect3D: () => {
        if (!AT.art) return null;
        const w = AT.cur.w, h = AT.cur.h, pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { tmpV.set(AT.ax + a * w / 2, AY + AT.cy + b * h / 2, AT.thick).project(camera); return [((tmpV.x + 1) / 2) * innerWidth, ((1 - tmpV.y) / 2) * innerHeight]; });
        const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
        return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      }
    },
    zoomInfo: () => ({ k: +zoom.k.toFixed(2), tk: +zoom.tk.toFixed(2), x: +zoom.tx.toFixed(3), y: +zoom.ty.toFixed(3), mode }),
    info: () => ({ world: W.nom, MAX_S: W.MAX_S, current, target, mode, entered, loaded: doneCount, total: totalCount, errors: worlds.flatMap((w) => w.items.filter((i) => i.state === "error").map((i) => i.url)) }),
    cadres: () => worlds.flatMap((w) => w.items.filter((i) => i.cadre).map((i) => `${w.nom}/${i.titre}: l${(i.cadre.l*100).toFixed(1)} t${(i.cadre.t*100).toFixed(1)} r${(i.cadre.r*100).toFixed(1)} b${(i.cadre.b*100).toFixed(1)}`)).join(' | ') + ` · chargées ${doneCount}/${totalCount}`,
    get items() { return W.items; },
    get chapters() { return W.chapters; }
  };
})();
