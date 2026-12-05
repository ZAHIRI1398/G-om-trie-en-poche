/* Test de fumée : charge l'app dans un faux DOM et simule des interactions. */
const fs = require("fs"), vm = require("vm"), path = require("path");

const listeners = {};
function el(id) {
  return {
    id, value: "", textContent: "", innerHTML: "", disabled: false,
    max: 0, checked: false, style: {}, dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    onclick: null, onchange: null, oninput: null,
    appendChild() {}, click() {}, focus() {},
    querySelector: () => el("q"),
    addEventListener(t, f) { listeners[id + ":" + t] = f; },
    getBoundingClientRect: () => ({ width: 1000, height: 640, left: 0, top: 0 }),
    getContext: () => ctxStub,
    setPointerCapture() {},
    clientWidth: 1000, clientHeight: 640, width: 0, height: 0,
  };
}
const ctxStub = new Proxy({}, {
  get: (t, k) => (k in t ? t[k] : () => ctxStub),
  set: (t, k, v) => (t[k] = v, true),
});
const elements = {};
const sandbox = {
  document: {
    getElementById: id => (elements[id] ||= el(id)),
    querySelectorAll: () => [],
    createElement: () => el("anon"),
    addEventListener() {},
  },
  window: { devicePixelRatio: 1, addEventListener() {} },
  performance: { now: () => 0 },
  requestAnimationFrame() {}, setTimeout() {},
  prompt: () => "test", confirm: () => true, alert() {},
  URL: { createObjectURL: () => "blob:", revokeObjectURL() {} },
  Blob: function () {}, FileReader: function () {},
  Image: function () {
    const im = { onload: null, _src: "", width: 100, height: 100 };
    Object.defineProperty(im, "src", {
      set(v) { this._src = v; if (this.onload) this.onload(); },
      get() { return this._src; },
    });
    return im;
  },
  localStorage: { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = v; }, removeItem(k) { delete this._d[k]; } },
  console,
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

const dir = path.join(__dirname, "..", "js");
let bundle = ["render.js", "examples.js", "iep.js", "app.js"]
  .map(f => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");

/* ---- scénario de test exécuté dans le même contexte ---- */
bundle += `
;(function test() {
  const ev = (x, y) => ({ clientX: x, clientY: y, pointerId: 1 });
  const pd = __listeners["paper:pointerdown"], pm = __listeners["paper:pointermove"], pu = __listeners["paper:pointerup"];

  // 1. Exemple triangle
  S.script = EXAMPLES.triangle();
  rebuild();
  const nObj = S.objects.length;
  console.log("[1] triangle ->", nObj, "objets,", S.script.length, "étapes");
  if (nObj !== 10) throw new Error("attendu 10 objets, obtenu " + nObj);
  const c = S.objects.find(o => o.type === "point" && o.label === "C");
  if (!c || Math.abs(c.x - 420) > 1) throw new Error("point C mal placé");

  // 2. Tracé le long du bord de la règle
  S.script = [{ t: "paper", grid: "carreaux" }];
  rebuild();
  S.inst.regle.visible = true;
  S.inst.regle.x = 470; S.inst.regle.y = 540; S.inst.regle.angle = 0;
  const edgeY = S.inst.regle.y + S.inst.regle.W / 2;   // bord inférieur
  pd(ev(400, edgeY));
  if (!drag || drag.kind !== "edge") throw new Error("drag edge attendu, obtenu " + JSON.stringify(drag && drag.kind));
  pm(ev(560, edgeY));
  pu(ev(560, edgeY));
  const seg = S.objects.find(o => o.type === "segment");
  if (!seg) throw new Error("segment non créé");
  if (Math.abs(seg.y1 - edgeY) > 0.5 || Math.abs(seg.y2 - edgeY) > 0.5) throw new Error("segment pas sur le bord : " + JSON.stringify(seg));
  console.log("[2] segment au bord de la règle OK :", JSON.stringify(seg));

  // 2b. Outil segment libre + droite
  S.tool = "segment";
  pd(ev(100, 100)); pm(ev(300, 200)); pu(ev(300, 200));
  const seg2 = S.objects.filter(o => o.type === "segment").pop();
  if (!seg2 || seg2.x1 !== 100 || seg2.x2 !== 300) throw new Error("outil segment KO : " + JSON.stringify(seg2));
  S.tool = "droite";
  pd(ev(100, 300)); pm(ev(400, 300)); pu(ev(400, 300));
  if (!S.objects.some(o => o.type === "line")) throw new Error("outil droite KO");
  S.tool = "move";
  console.log("[2b] outils segment/droite OK");

  // 2c. Milieu d'un segment
  S.tool = "milieu";
  pd(ev(200, 150));            // milieu du segment (100,100)-(300,200)
  const mid = S.objects.find(o => o.type === "point");
  if (!mid || Math.abs(mid.x - 200) > 0.5 || Math.abs(mid.y - 150) > 0.5)
    throw new Error("milieu KO : " + JSON.stringify(mid));
  if (mid.label !== "A") throw new Error("label milieu = " + mid.label);
  S.tool = "move";
  console.log("[2c] milieu de segment OK :", JSON.stringify(mid));

  // 2d. Polygone (triangle) : 3 clics + clic sur le 1er sommet pour fermer
  S.tool = "polygone";
  pd(ev(400, 100));
  if (!drag || drag.kind !== "poly") throw new Error("drag poly attendu");
  pd(ev(500, 120)); pd(ev(450, 200));
  if (S.objects.some(o => o.type === "polygone")) throw new Error("polygone fermé trop tôt");
  pd(ev(405, 103));            // < 12 px du 1er sommet -> fermeture
  const pg = S.objects.find(o => o.type === "polygone");
  if (!pg || pg.pts.length !== 3) throw new Error("polygone KO : " + JSON.stringify(pg));
  if (drag) throw new Error("drag poly non terminé");
  S.tool = "move";
  console.log("[2d] polygone OK :", JSON.stringify(pg.pts));

  // 2f. Flèche : glisser quasi-horizontal -> alignée ; export/import
  S.tool = "fleche";
  pd(ev(600, 400)); pm(ev(700, 402)); pu(ev(700, 402));
  const fl = S.objects.find(o => o.type === "fleche");
  if (!fl) throw new Error("flèche non créée");
  if (fl.y2 !== fl.y1) throw new Error("alignement horizontal KO : " + JSON.stringify(fl));
  pd(ev(600, 500)); pm(ev(603, 590)); pu(ev(603, 590));
  const fl2 = S.objects.filter(o => o.type === "fleche").pop();
  if (fl2.x2 !== fl2.x1) throw new Error("alignement vertical KO : " + JSON.stringify(fl2));
  pd(ev(600, 600)); pm(ev(700, 560)); pu(ev(700, 560));
  const fl3 = S.objects.filter(o => o.type === "fleche").pop();
  if (fl3.y2 === fl3.y1 || fl3.x2 === fl3.x1) throw new Error("flèche oblique alignée par erreur : " + JSON.stringify(fl3));
  S.tool = "move";
  console.log("[2f] flèches H/V/oblique OK");

  // 2h. Cadre rempli (encadré de titre)
  S.tool = "cadre";
  pd(ev(80, 300)); pm(ev(220, 360)); pu(ev(220, 360));
  const cd = S.objects.find(o => o.type === "cadre");
  if (!cd || cd.x !== 80 || cd.y !== 300 || cd.w !== 140 || cd.h !== 60)
    throw new Error("cadre KO : " + JSON.stringify(cd));
  S.tool = "move";
  console.log("[2h] cadre OK :", JSON.stringify(cd));

  // 2g. Modifier un texte existant par double-clic
  const dbc = __listeners["paper:dblclick"];
  S.script.push({ t: "text", x: 100, y: 100, str: "avant" });
  rebuild();
  dbc(ev(100, 100));
  const tiEl = document.getElementById("textInput");
  tiEl.value = "après";
  commitTextInput();
  const tObj = S.objects.find(o => o.type === "text");
  if (!tObj || tObj.str !== "après") throw new Error("édition texte KO : " + JSON.stringify(tObj));
  if (!S.script.some(s => s.t === "editText")) throw new Error("étape editText non enregistrée");
  rebuild();
  const tObj2 = S.objects.find(o => o.type === "text");
  if (!tObj2 || tObj2.str !== "après") throw new Error("editText non rejoué : " + JSON.stringify(tObj2));
  // rebuild() a réinitialisé les instruments : on restaure la règle pour la suite
  S.inst.regle.visible = true; S.inst.regle.x = 470; S.inst.regle.y = 540; S.inst.regle.angle = 0;
  console.log("[2g] édition de texte OK");

  // 2e. Déplacer un objet tracé (le polygone) avec l'outil Manipuler
  pd(ev(450, 110));            // sur un côté du triangle
  if (!drag || drag.kind !== "objMove") throw new Error("drag objMove attendu, obtenu " + JSON.stringify(drag && drag.kind));
  pm(ev(500, 140)); pu(ev(500, 140));
  if (Math.abs(pg.pts[0][0] - 450) > 0.5 || Math.abs(pg.pts[0][1] - 130) > 0.5)
    throw new Error("polygone non déplacé : " + JSON.stringify(pg.pts));
  const mv = S.script.filter(s => s.t === "moveObj");
  if (mv.length !== 1 || mv[0].dx !== 50 || mv[0].dy !== 30)
    throw new Error("moveObj mal enregistré : " + JSON.stringify(mv));
  console.log("[2e] déplacement d'objet OK :", JSON.stringify(mv[0]));

  // 3. Arc au compas
  const cp = S.inst.compas;
  cp.visible = true; cp.x = 500; cp.y = 300; cp.r = 100; cp.tip = 0;
  S.compasMode = "draw";
  pd(ev(600, 300));            // sur le cercle
  if (!drag || drag.kind !== "arc") throw new Error("drag arc attendu");
  pm(ev(500, 200));            // quart de tour vers le haut
  pu(ev(500, 200));
  const arc = S.objects.find(o => o.type === "arc");
  if (!arc) throw new Error("arc non créé");
  if (Math.abs(arc.a1 - 0) > 0.01 || Math.abs(arc.a2 - (-Math.PI / 2)) > 0.01)
    throw new Error("angles d'arc incorrects : " + JSON.stringify(arc));
  console.log("[3] arc au compas OK :", JSON.stringify(arc));

  // 3b. Réglage de l'ouverture par la pointe (mode open)
  S.compasMode = "open";
  cp.x = 500; cp.y = 300; cp.r = 100; cp.tip = 0;
  pd(ev(600, 300));            // pointe (tip) du compas
  if (!drag || drag.kind !== "tip") throw new Error("drag tip attendu, obtenu " + JSON.stringify(drag && drag.kind));
  pm(ev(650, 300));            // ouverture -> 150 px
  pu(ev(650, 300));
  if (Math.abs(cp.r - 150) > 0.5) throw new Error("ouverture = " + cp.r);
  console.log("[3b] réglage ouverture compas OK : r =", cp.r);

  // 3c. Idem avec l'outil point actif (les poignées restent prioritaires)
  S.tool = "point";
  const nbSteps = S.script.length;
  pd(ev(650, 300));
  if (!drag || drag.kind !== "tip") throw new Error("tip attendu même en mode point");
  pm(ev(560, 300)); pu(ev(560, 300));
  if (Math.abs(cp.r - 60) > 0.5) throw new Error("ouverture = " + cp.r);
  S.tool = "move";
  console.log("[3b-2] ouverture réglable en mode point OK");

  // 4. Déplacement de la règle (drag du corps, au centre)
  pd(ev(470, 540));            // centre de la règle -> corps
  if (!drag || drag.kind !== "move") throw new Error("drag move attendu, obtenu " + JSON.stringify(drag && drag.kind));
  pm(ev(500, 560)); pu(ev(500, 560));
  if (Math.abs(S.inst.regle.x - 500) > 0.1 || Math.abs(S.inst.regle.y - 560) > 0.1)
    throw new Error("règle non déplacée");
  console.log("[4] déplacement règle OK");

  // 4b. Attraper le crayon démarre un tracé libre
  const cr = S.inst.crayon;
  cr.visible = true; cr.x = 700; cr.y = 500; cr.angle = -1;
  pd(ev(700, 470));            // corps du crayon (au-dessus de la mine)
  if (!drag || drag.kind !== "stroke") throw new Error("drag stroke attendu, obtenu " + JSON.stringify(drag && drag.kind));
  pm(ev(730, 460)); pm(ev(760, 450)); pu(ev(760, 450));
  if (!S.objects.some(o => o.type === "stroke")) throw new Error("trait de crayon non créé");
  cr.visible = false;
  console.log("[4b] tracé au crayon OK");

  // 5. Rotation via poignée
  const hx = S.inst.regle.x + S.inst.regle.L / 2 + 24;
  pd(ev(hx, S.inst.regle.y));  // poignée rotate de la règle
  if (!drag || drag.kind !== "rotate") throw new Error("drag rotate attendu, obtenu " + JSON.stringify(drag && drag.kind));
  pm(ev(S.inst.regle.x, S.inst.regle.y + hx - S.inst.regle.x));  // 90° vers le bas
  pu(ev(S.inst.regle.x, S.inst.regle.y + hx - S.inst.regle.x));
  if (Math.abs(S.inst.regle.angle - Math.PI / 2) > 0.05)
    throw new Error("angle règle = " + S.inst.regle.angle);
  console.log("[5] rotation règle OK");

  // 6. Annuler / reconstruire
  const before = S.script.length;
  S.script.pop(); rebuild();
  if (S.script.length !== before - 1) throw new Error("pop");
  console.log("[6] rebuild OK,", S.objects.length, "objets conservés");

  // 7. Animation d'étape (pas d'exception)
  enterPlay(0); play.playing = false;
  animateStep({ t: "segment", x1: 0, y1: 0, x2: 10, y2: 0 }, 0.5);
  animateStep({ t: "pose", i: "regle", props: { x: 100, y: 100, angle: 1 } }, 0.5);
  render();
  exitPlay();
  console.log("[7] lecture/partial OK");

  // 8. Export JSON valide
  const json = scriptArea.value;
  const parsed = JSON.parse(json);
  if (!Array.isArray(parsed)) throw new Error("export non-tableau");
  console.log("[8] export OK :", parsed.length, "étapes");

  // 9. Tous les exemples de la bibliothèque se reconstruisent
  for (const [nom, k] of BIBLIO_EXEMPLES) {
    const steps = EXAMPLES[k]();
    if (!Array.isArray(steps) || !steps.length) throw new Error("exemple vide : " + k);
    S.script = steps; rebuild();
    if (!S.objects.length) throw new Error("exemple sans objet : " + k);
    console.log("[9] exemple « " + nom + " » OK : " + steps.length + " étapes, " + S.objects.length + " objets");
  }

  // 10. Bibliothèque : enregistrer / recharger / supprimer
  S.script = [{ t: "paper", grid: "blanc" }, { t: "point", x: 1, y: 2, label: "Z" }];
  addToBiblio("Test", S.script.slice());
  let b = getBiblio();
  if (b.length !== 1 || b[0].name !== "Test") throw new Error("biblio save KO");
  addToBiblio("Test", [{ t: "paper", grid: "carreaux" }]);      // dédoublonnage
  b = getBiblio();
  if (b.length !== 1 || b[0].steps.length !== 1) throw new Error("biblio dédoublonnage KO");
  addToBiblio("Exo 1", [{ t: "point", x: 0, y: 0, label: "P" }], "Triangles");
  addToBiblio("Exo 2", [{ t: "point", x: 1, y: 1, label: "Q" }], "Triangles");
  addToBiblio("Exo 3", [{ t: "point", x: 2, y: 2, label: "R" }], "Cercles");
  b = getBiblio();
  const cats = new Set(b.map(e => e.cat || ""));
  if (b.length !== 4 || !cats.has("Triangles") || !cats.has("Cercles"))
    throw new Error("biblio regroupement KO : " + JSON.stringify(cats));
  if (b.filter(e => e.cat === "Triangles").length !== 2) throw new Error("chapitre Triangles incomplet");
  S.script = b[0].steps; rebuild();
  if (S.grid !== "carreaux") throw new Error("biblio reload KO");
  console.log("[10] bibliothèque OK");

  // 11. Visionneuse : ouverture, reconstruction complète, fermeture
  const sibs = [
    { name: "Exo 1", getSteps: () => EXAMPLES.triangle() },
    { name: "Exo 2", getSteps: () => EXAMPLES.angle60() },
  ];
  openViewer("Exo 1", EXAMPLES.triangle(), sibs);
  vReset(V.steps.length);
  if (V.objects.length !== 10) throw new Error("visionneuse rebuild KO : " + V.objects.length);
  vReset(0);
  vAnimate(V.steps[1] || V.steps[0], 0.5);          // pas d'exception
  vRender();
  if (V.sibIdx !== 0 || document.getElementById("vNextExo").disabled)
    throw new Error("navigation exercice suivant KO");
  document.getElementById("vNextExo").onclick();    // exercice suivant
  if (V.sibIdx !== 1 || V.steps.length !== EXAMPLES.angle60().length)
    throw new Error("passage à l'exercice suivant KO");
  closeViewer();
  if (V.open) throw new Error("visionneuse non fermée");
  console.log("[11] visionneuse + navigation exercices OK");

  // 12. Page de chapitre (étiquettes)
  openChapter("Triangles", [{ name: "A", open: () => {} }, { name: "B", open: () => {} }]);
  closeNav();
  console.log("[12] page de chapitre OK");

  // 13. Image de fond : déplacement par glisser (outil Manipuler)
  S.tool = "move";
  bgImg = { width: 800, height: 600 };
  bgX = 0; bgY = 0; bgS = 1;
  pd(ev(850, 500));            // dans l'image, hors de tout objet
  if (!drag || drag.kind !== "imgMove") throw new Error("drag imgMove attendu : " + JSON.stringify(drag && drag.kind));
  pm(ev(900, 530)); pu(ev(900, 530));
  if (bgX !== 50 || bgY !== 30) throw new Error("image non déplacée : bgX=" + bgX + " bgY=" + bgY);
  bgImg = null;
  console.log("[13] déplacement de l'image de fond OK");

  // 14. Image dans le script : bgimg + bgpose rejoués au rebuild
  S.script = [{ t: "paper", grid: "blanc" },
              { t: "bgimg", src: "data:image/png;base64,x", a: 0.5, _img: {} },  // "_img":{} = relique JSON
              { t: "bgpose", x: 40, y: 20, s: 2, a: 0.4 }];
  rebuild();
  if (!bgImg) throw new Error("bgimg non chargée au rebuild");
  if (bgX !== 40 || bgY !== 20 || bgS !== 2 || bgAlpha !== 0.4)
    throw new Error("bgpose KO : " + JSON.stringify({ bgX, bgY, bgS, bgAlpha }));
  animateStep({ t: "bgimg", src: "data:image/png;base64,x", a: 0.5 }, 0.5);   // pas d'exception
  S.script = []; rebuild();
  console.log("[14] image dans le script OK");

  // 15. Vitesse de la visionneuse : ×4 doit accélérer, ×1 non ; les deux selects synchronisés
  openViewer("test vitesse", [{ t: "paper" }, { t: "segment", x1: 0, y1: 0, x2: 100, y2: 0 }]);
  const vSel = document.getElementById("vSpeed");
  vSel.value = "4"; vSel.onchange({ target: vSel });
  if (V.speed !== 4) throw new Error("V.speed KO : " + V.speed);
  if (document.getElementById("speedSel").value !== "4") throw new Error("selects non synchronisés");
  V.t0 = 0;
  vTick(50);                                   // paper (1 ms) -> étape segment
  if (V.idx !== 1) throw new Error("paper pas passé : idx=" + V.idx);
  vTick(200);                                  // segment 750/4 = 187 ms -> fini
  if (V.idx !== 2) throw new Error("lecture ×4 KO : idx=" + V.idx);
  // à ×1, le segment (750 ms) ne doit PAS être fini après 200 ms
  openViewer("test vitesse 1", [{ t: "paper" }, { t: "segment", x1: 0, y1: 0, x2: 100, y2: 0 }]);
  V.speed = 1; V.t0 = 0;
  vTick(50); vTick(200);
  if (V.idx !== 1) throw new Error("lecture ×1 trop rapide : idx=" + V.idx);
  closeViewer();
  console.log("[15] vitesse visionneuse OK");

  // 16. Visionneuse : une étape bgimg (avec relique "_img" du JSON) ne doit pas figer la lecture
  openViewer("test img", [{ t: "paper" },
                        { t: "bgimg", src: "data:image/png;base64,x", a: 0.5, _img: {} },
                        { t: "text", x: 50, y: 50, str: "après" }]);
  V.t0 = 0; vTick(50);                        // paper (1 ms) -> bgimg
  V.t0 = 0; vTick(600);                       // bgimg 550 ms -> texte
  if (V.idx !== 2) throw new Error("lecture figée sur bgimg : idx=" + V.idx);
  V.t0 = 0; vTick(600);                       // texte 450 ms -> fin
  if (!V.objects.some(o => o.type === "text" && o.str === "après"))
    throw new Error("texte après image absent dans la visionneuse");
  closeViewer();
  console.log("[16] visionneuse + image OK");

  // 17. Export/import de la bibliothèque : JSON {items} -> merge dédoublonné
  localStorage._d = {};
  addToBiblio("Exo A", [{ t: "paper" }], "Chap X");
  addToBiblio("Exo B", [{ t: "paper" }], "Chap X");
  const dump = JSON.stringify({ version: 1, items: getBiblio() });
  localStorage._d = {};                                  // simule un autre navigateur
  const nImp = mergeBiblio(JSON.parse(dump).items);
  if (nImp !== 2 || getBiblio().length !== 2) throw new Error("import biblio KO : " + nImp);
  if (getBiblio().some(e => e.cat !== "Chap X")) throw new Error("chapitres perdus à l'import");
  if (mergeBiblio(JSON.parse(dump).items) !== 0) throw new Error("dédoublonnage KO");
  if (mergeBiblio("pas un tableau") !== -1) throw new Error("fichier invalide accepté");
  console.log("[17] export/import bibliothèque OK");

  // 18. Code de classe normalisé (espaces, accents, majuscules)
  document.getElementById("cloudCode").value = "Ots B Éléà!";
  if (cloudCode() !== "ots-b-elea") throw new Error("cloudCode KO : " + cloudCode());
  console.log("[18] normalisation du code de classe OK");

  // 19. Import InstrumenPoche (.xml) : conversion, masquage d'objet, couleur de texte
  const xml = '<INSTRUMENPOCHE version="2">' +
    '<action abscisse="100" ordonnee="100" id="t1" mouvement="creer" objet="texte" />' +
    '<action couleur="rouge" taille="20" texte="£lt£b£gt£Angle £a(ABC)£lt£/b£gt£" id="t1" mouvement="ecrire" objet="texte" />' +
    '<action abscisse="100" ordonnee="300" id="A" mouvement="creer" objet="point" />' +
    '<action couleur="0" nom="A" id="A" mouvement="nommer" objet="point" />' +
    '<action mouvement="montrer" objet="regle" abscisse="100" ordonnee="300" />' +
    '<action angle="-30" mouvement="rotation" objet="regle" />' +
    '<action abscisse="100" ordonnee="300" mouvement="translation" objet="crayon" />' +
    '<action abscisse="200" ordonnee="300" couleur="bleu" id="s1" mouvement="tracer" objet="crayon" />' +
    '<action mouvement="masquer" objet="trait" id="s1" />' +
    '<action couleur="0x88cccc" texte="fini" id="t1" mouvement="ecrire" objet="texte" />' +
    '<action mouvement="pause" /></INSTRUMENPOCHE>';
  const conv = parseScriptText(xml);
  loadSteps(conv.steps);
  const txt = S.objects.find(o => o.type === "text"), iseg = S.objects.find(o => o.type === "segment");
  if (!txt || txt.str !== "fini" || txt.c !== "#88cccc") throw new Error("texte IEP KO : " + JSON.stringify(txt));
  if (!iseg || !iseg.hidden) throw new Error("masquage IEP KO : " + JSON.stringify(iseg));
  if (Math.abs(iseg.x2 - iseg.x1 - 100 * 38 / 30) > 0.1) throw new Error("échelle IEP KO");
  if (!S.objects.some(o => o.type === "point" && o.label === "A")) throw new Error("point IEP KO");
  if (Math.abs(S.inst.regle.angle + 30 * Math.PI / 180) > 0.01) throw new Error("rotation règle IEP KO");
  if (!/1 action/.test(conv.note)) throw new Error("résumé IEP KO : " + conv.note);
  const t0 = iepToSteps(xml).steps.find(s => s.t === "text");
  if (t0.str !== "Angle \\\\widehat{ABC}") throw new Error("notation d'angle KO : " + t0.str);
  console.log("[19] import InstrumenPoche OK :", conv.steps.length, "étapes");

  // 20. Figure plus grande que la feuille : zoom réduit automatiquement, clics convertis
  loadSteps([{ t: "segment", x1: 10, y1: 10, x2: 2000, y2: 500 }]);
  if (!(viewZoom < 0.55 && viewZoom > 0.45)) throw new Error("zoom auto KO : " + viewZoom);
  const zp = canvasPos({ clientX: 100, clientY: 50 });
  if (Math.abs(zp.x - 100 / viewZoom) > 0.01) throw new Error("conversion clic/zoom KO");
  setZoom(1);
  loadSteps([{ t: "segment", x1: 10, y1: 10, x2: 200, y2: 50 }]);
  if (viewZoom !== 1) throw new Error("petite figure : zoom modifié " + viewZoom);
  console.log("[20] zoom de la feuille OK");

  // 21. Textes InstrumenPoche : £divise£ et <font color> -> ÷ et couleur
  const tf = iepToSteps('<INSTRUMENPOCHE><action id="1" abscisse="0" ordonnee="0" mouvement="creer" objet="texte" />' +
    '<action id="1" mouvement="ecrire" objet="texte" texte="£lt£font color=£guillemet£#0000FF£guillemet££gt£37£lt£/font£gt£ * 10 £divise£ 2" /></INSTRUMENPOCHE>').steps.find(s => s.t === "text");
  if (tf.str !== "\\\\color{#0000ff}{37} × 10 ÷ 2") throw new Error("texte coloré KO : " + tf.str);
  console.log("[21] couleurs et symboles InstrumenPoche OK");

  // 22. Compas écarté jusqu'à un point (cible) : rayon = distance pointe – point
  const ac = iepToSteps('<INSTRUMENPOCHE><action mouvement="creer" id="10" abscisse="505" ordonnee="88" objet="point" />' +
    '<action mouvement="ecarter" ecart="40" objet="compas" />' +
    '<action mouvement="translation" abscisse="610" ordonnee="270" objet="compas" />' +
    '<action mouvement="ecarter" cible="10" objet="compas" />' +
    '<action mouvement="tracer" id="11" debut="-175" fin="-187" objet="compas" /></INSTRUMENPOCHE>').steps.find(s => s.t === "arc");
  const rWant = Math.hypot(105, 182) * 38 / 30;
  if (!ac || Math.abs(ac.r - rWant) > 0.1) throw new Error("écarter jusqu'à un point KO : " + JSON.stringify(ac));
  console.log("[22] compas écarté jusqu'à un point OK");

  // 23. Rapporteur InstrumenPoche : rayon 153 px IEP, zoom echelle="150"
  const rz = iepToSteps('<INSTRUMENPOCHE><action echelle="150" mouvement="zoom" objet="rapporteur" />' +
    '<action mouvement="montrer" objet="rapporteur" /><action abscisse="200" ordonnee="200" mouvement="translation" objet="rapporteur" />' +
    '</INSTRUMENPOCHE>').steps.filter(s => s.t === "pose" && s.i === "rapporteur");
  if (!rz.length || Math.abs(rz[rz.length - 1].props.R - 153 * 1.5 * 38 / 30) > 0.1) throw new Error("zoom rapporteur IEP KO : " + JSON.stringify(rz));
  console.log("[23] zoom du rapporteur InstrumenPoche OK");

  // 24. Compas retourné : la mine passe de l'autre côté (arc debut="180" fin="200" -> 0° à 20°)
  const rv = iepToSteps('<INSTRUMENPOCHE><action mouvement="retourner" objet="compas" />' +
    '<action abscisse="100" ordonnee="100" mouvement="montrer" objet="compas" /><action ecart="50" mouvement="ecarter" objet="compas" />' +
    '<action sens="1" debut="+180" fin="+200" id="1" mouvement="tracer" objet="compas" /></INSTRUMENPOCHE>').steps.find(s => s.t === "arc");
  const deg = v => ((v * 180 / Math.PI) % 360 + 360) % 360;
  if (!rv || deg(rv.a1) > 0.5 && deg(rv.a1) < 359.5 || Math.abs(deg(rv.a2) - 20) > 0.5) throw new Error("compas retourné KO : " + JSON.stringify(rv));
  console.log("[24] compas retourné InstrumenPoche OK");

  // 25. Crayon forme="droite" : droite passant par le crayon et le point visé
  const dr = iepToSteps('<INSTRUMENPOCHE><action abscisse="50" ordonnee="470" mouvement="translation" objet="crayon" />' +
    '<action abscisse="350" ordonnee="440" couleur="0" forme="droite" id="5" mouvement="tracer" objet="crayon" /></INSTRUMENPOCHE>').steps.find(s => s.t === "line");
  if (!dr || Math.abs(dr.x1 - 50 * 38 / 30) > 0.1 || Math.abs(dr.y2 - 440 * 38 / 30) > 0.1) throw new Error("droite IEP KO : " + JSON.stringify(dr));
  console.log("[25] droite InstrumenPoche OK");

  // 26. Points blancs invisibles + polygone défini par ses sommets (cibles), rempli (couleur_fond, opacite)
  const pgc = iepToSteps('<INSTRUMENPOCHE><action ordonnee="100" abscisse="100" couleur="blanc" id="2" mouvement="creer" objet="point" />' +
    '<action ordonnee="100" abscisse="200" couleur="blanc" id="3" mouvement="creer" objet="point" />' +
    '<action ordonnee="200" abscisse="200" couleur="blanc" id="4" mouvement="creer" objet="point" />' +
    '<action cibles="2,3,4,2" couleur="0" forme="polygone" couleur_fond="indigo" opacite="35" id="9" mouvement="tracer" objet="crayon" /></INSTRUMENPOCHE>').steps;
  if (pgc.some(s => s.t === "point")) throw new Error("point blanc visible : " + JSON.stringify(pgc));
  const poly = pgc.find(s => s.t === "polygone");
  if (!poly || poly.pts.length !== 3 || poly.fill !== "#4b0082" || Math.abs(poly.fo - 0.35) > 1e-9) throw new Error("polygone cibles KO : " + JSON.stringify(poly));
  console.log("[26] polygone par sommets InstrumenPoche OK");

  // 27. Repère gradué (creer repere) + trait du crayon en pointillés
  const rp = iepToSteps('<INSTRUMENPOCHE><action hauteur="10" largeur="10" haut="4" gauche="2" Ygrad="1" Xgrad="1" Ymax="10" Ymin="-1" Xmax="11" Xmin="0" couleur="noir" mouvement="creer" objet="repere" />' +
    '<action abscisse="61" ordonnee="393" mouvement="translation" objet="crayon" />' +
    '<action abscisse="251" ordonnee="393" pointille="tiret" couleur="bleu" id="5" mouvement="tracer" objet="crayon" /></INSTRUMENPOCHE>').steps;
  const grid = rp.find(s => s.t === "stroke"), labs = rp.filter(s => s.t === "text").map(s => s.str);
  if (!grid || grid.pts.length !== 2 * (12 + 12)) throw new Error("repère : quadrillage KO " + (grid && grid.pts.length));
  if (labs.length !== 21 || labs[0] !== "0" || labs[10] !== "10" || labs[20] !== "10") throw new Error("repère : graduations KO " + labs);
  const g0 = grid.pts[0];
  if (Math.abs(g0[0] - 60 * 38 / 30) > 0.1 || Math.abs(g0[1] - 420 * 38 / 30) > 0.1) throw new Error("repère : position KO " + g0);
  if (!rp.some(s => s.t === "segment" && s.dash)) throw new Error("pointillés KO");
  console.log("[27] repère gradué et pointillés InstrumenPoche OK");

  console.log("TOUS LES TESTS PASSENT");
})();
`;
// rendre les listeners accessibles au bundle
bundle = "const __listeners = globalThis.__listeners;\n" + bundle;
sandbox.__listeners = listeners;

try {
  vm.runInContext(bundle, sandbox, { filename: "bundle.js" });
} catch (e) {
  console.error("ÉCHEC:", e);
  process.exit(1);
}
