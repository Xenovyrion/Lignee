// Simulation réaliste d'élevages complets : naissances ratées (couleur d'un ancêtre), jumeaux (Reproducteur),
// sexes toujours au hasard, captures parfois du mauvais sexe, actions faites en partie seulement, objectif
// prioritaire, peu d'enclos, les trois priorités. À chaque tour, le plan et les conseils sont vérifiés :
// parents de sexes opposés, monture ou bébé jamais utilisé deux fois, clones valides, captures bien comptées.
import { describe, expect, it } from "vitest";
import { cloner, enregistrerNaissance, nouvelId, sauvegardeVide } from "./actions";
import { conseiller } from "./conseils";
import { couleur, objectifs } from "./donnees";
import { planifier, suggererClonages, type Plan, type PrioritePlan } from "./planificateur";
import type { Famille, Monture, Sauvegarde, Sexe } from "./types";

function rng(graine: number) { let x = graine; return () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648; }

function verifier(plan: Plan, s: Sauvegarde, f: Famille, c: ReturnType<typeof conseiller>): string[] {
  const err: string[] = [];
  const vus = new Map<string, number>();
  const stVus = new Map<string, number>();
  const ids = new Map(s.montures.map((m) => [m.id, m]));
  let nbCaptures: Record<string, number> = {};
  plan.etapes.forEach((e, i) => {
    const [a, b] = e.parents;
    for (const p of e.parents) {
      if (p.type === "monture") {
        const m = ids.get(p.monture.id);
        if (!m) err.push(`E${i} monture inconnue`);
        else if (m.etat === "sterile") err.push(`E${i} monture stérile ${m.couleur}`);
        if (vus.has(p.monture.id)) err.push(`E${i} monture ${p.monture.couleur}${p.monture.sexe} déjà utilisée en E${vus.get(p.monture.id)}`);
        vus.set(p.monture.id, i);
      }
      if (p.type === "capture") nbCaptures[p.couleur] = (nbCaptures[p.couleur] ?? 0) + 1;
      if (p.type === "clone") for (const st of p.steriles) if ("monture" in st) {
        const m = ids.get(st.monture.id);
        if (!m || m.etat !== "sterile") err.push(`E${i} clone d'une non-stérile`);
        if (stVus.has(st.monture.id)) err.push(`E${i} stérile clonée deux fois`);
        stVus.set(st.monture.id, i);
      }
      if (p.type === "naissance" && p.etape >= i) err.push(`E${i} dépend d'une étape future`);
      if (p.type === "naissance") { const k = "n" + p.etape; if (vus.has(k)) err.push(`E${i} bébé de E${p.etape} déjà utilisé en E${vus.get(k)}`); else vus.set(k, i); }
      if (p.type === "clone") for (const st of p.steriles) if ("apresEtape" in st) { const k = `a${st.apresEtape}/${p.couleur}`; stVus.set(k, (stVus.get(k) ?? 0) + 1); const e2 = plan.etapes[st.apresEtape]; const n = e2.recette.filter((x) => x === p.couleur).length; if (!n) err.push(`E${i} clone ${p.couleur} d'un parent de E${st.apresEtape} qui n'a pas cette couleur`); if (stVus.get(k)! > n) err.push(`E${i} stérile futur de E${st.apresEtape} cloné deux fois`); }
    }
    if (a.type === "monture" && b.type === "monture" && a.monture.sexe === b.monture.sexe && !e.alerteSexe) err.push(`E${i} ${e.couleur} : deux ${a.monture.sexe} sans alerte`);
    // couleurs des parents = recette
    const col = (p: typeof a): string | null => p.type === "monture" ? p.monture.couleur : p.type === "capture" || p.type === "clone" ? p.couleur : plan.etapes[p.etape].couleur;
    const r = [col(a), col(b)].sort().join("+"), rr = [...e.recette].sort().join("+");
    if (r !== rr) err.push(`E${i} parents ${r} ≠ recette ${rr}`);
    if (!couleur(f, e.couleur).recettes.some((x) => [...x].sort().join("+") === rr)) err.push(`E${i} recette inconnue`);
    // sexe : naissance voulue vs autre parent
    const sx = (p: typeof a): Sexe | undefined => p.type === "monture" ? p.monture.sexe : p.type === "capture" ? p.sexe : p.type === "naissance" ? plan.etapes[p.etape].sexeVoulu : undefined;
    const [sa, sb] = [sx(a), sx(b)];
    if (sa && sb && sa === sb && !e.alerteSexe) err.push(`E${i} ${e.couleur} : sexes prévus ${sa}+${sb} (${a.type}/${b.type})`);
  });
  for (const k of new Set([...Object.keys(nbCaptures), ...Object.keys(plan.captures)])) if ((nbCaptures[k] ?? 0) !== (plan.captures[k] ?? 0)) err.push(`captures ${k} : ${nbCaptures[k] ?? 0} sources vs ${plan.captures[k]}`);
  for (const a of [...c.prets, ...c.aPreparer]) {
    if (a.pere.sexe !== "M" || a.mere.sexe !== "F") err.push(`action ${a.e.couleur} : père ${a.pere.sexe} mère ${a.mere.sexe}`);
    for (const p of a.paires) if (p.pere.sexe !== "M" || p.mere.sexe !== "F" || p.pere.etat === "sterile" || p.mere.etat === "sterile") err.push(`paire invalide ${a.e.couleur}`);
  }
  // reservees doit contenir les montures utilisées
  for (const id of vus.keys()) if (!id.startsWith("n") || id.length > 6) if (s.montures.some((m) => m.id === id) && !plan.reservees.has(id)) err.push(`monture utilisée non réservée`);
  return err;
}

function simuler(f: Famille, graine: number, priorite: PrioritePlan, places: number, journal: string[], partiel = 1, avecCible = false) {
  const r = rng(graine);
  const sexe = (): Sexe => (r() < 0.5 ? "M" : "F");
  let s = sauvegardeVide();
  let tours = 0, bloque = 0, erreurs = 0, naissances = 0, echecs = 0, blocages = 0;
  let manquantesAvant = Infinity, sansProgres = 0;
  for (; tours < 1500; tours++) {
    const manquantesIds = objectifs(f).filter((o) => !s.obtenues[f].includes(o.id) && o.generation >= 4);
    const cibleChoisie = avecCible && manquantesIds.length ? manquantesIds[Math.floor(manquantesIds.length / 2)].id : null;
    const plan = planifier(f, s.montures, s.obtenues[f], cibleChoisie, priorite, places);
    if (!plan.etapes.length) break;
    const c = conseiller(plan, {});
    blocages += c.blocages.length;
    for (const b of c.blocages) if (journal.length < 400) journal.push(`[${f} ${priorite} g${graine} t${tours}] BLOCAGE ${b.e.couleur}: ${b.message}`);
    const err = verifier(plan, s, f, c);
    erreurs += err.length;
    for (const e of err.slice(0, 5)) if (journal.length < 400) journal.push(`[${f} ${priorite} g${graine} t${tours}] ${e}`);
    const manq = objectifs(f).filter((o) => !s.obtenues[f].includes(o.id)).length;
    if (manq < manquantesAvant) { manquantesAvant = manq; sansProgres = 0; } else if (++sansProgres > 150) { bloque = 1; break; }
    let fait = false;
    for (const a of [...c.prets, ...c.aPreparer]) for (const p of a.paires) {
      const libre = (id: string) => s.montures.some((m) => m.id === id && m.etat !== "sterile");
      if (!libre(p.pere.id) || !libre(p.mere.id)) continue;
      if (r() > partiel) { fait = true; continue; }
      const ok = r() < 0.8;
      const arbre = [p.pere.couleur, p.mere.couleur, ...(p.pere.parents ?? []), ...(p.mere.parents ?? [])];
      const col = () => (ok ? a.e.couleur : arbre[Math.floor(r() * arbre.length)]);
      const bebes = [{ couleur: col(), sexe: sexe() }];
      if (r() < 0.15) bebes.push({ couleur: col(), sexe: sexe() });
      naissances++; if (!ok) echecs++;
      try { s = enregistrerNaissance(s, p.pere.id, p.mere.id, bebes); fait = true; } catch (e) { erreurs++; journal.push(`[${f} g${graine} t${tours}] naissance refusée: ${(e as Error).message}`); }
    }
    if (c.clonagesUtiles || !fait) {
      for (const p of suggererClonages(s.montures.filter((m) => m.famille === f)).filter((p) => p.memeCouleur)) { s = cloner(s, p.a.id, p.b.id, { couleur: p.a.couleur, sexe: sexe() }); fait = true; }
    }
    const caps = [...c.captures, ...c.capturesEnAvance];
    if (caps.length) {
      const prises: Monture[] = caps.flatMap((k) => [...Array(k.M).fill("M"), ...Array(k.F).fill("F"), ...Array.from({ length: k.libres }, sexe)].filter(() => r() < partiel + 0.2).map((sx: Sexe) => (r() < 0.05 ? (sx === "M" ? "F" : "M") : sx) as Sexe).map((sx: Sexe) => ({ id: nouvelId(), famille: f, couleur: k.couleur, sexe: sx, niveau: 100, etat: "fertile" as const, origine: "capture" as const, creeLe: "" })));
      s = { ...s, montures: [...s.montures, ...prises] }; fait = true;
    }
    if (!fait) { bloque = 2; if (journal.length < 400) journal.push(`[${f} ${priorite} g${graine} t${tours}] RIEN À FAIRE, ${plan.etapes.length} étapes restantes, immediats=${plan.immediates.length}`); break; }
    s = { ...s, montures: s.montures.map((m) => (m.etat === "fertile" ? { ...m, etat: "feconde" as const, niveau: 100 } : m)) };
  }
  const manquantes = objectifs(f).filter((o) => !s.obtenues[f].includes(o.id)).length;
  return `${f} ${priorite} places=${places} g${graine}: tours=${tours} naissances=${naissances} echecs=${echecs} manquantes=${manquantes} bloque=${bloque} erreurs=${erreurs} blocages=${blocages}`;
}

describe("simulation réaliste", () => {
  let graine = 100;
  for (const f of ["dragodinde", "muldo", "volkorne"] as Famille[])
    for (const [priorite, places, partiel, avecCible] of [
      ["rapide", 50, 0.8, false],
      ["equilibre", 10, 0.8, true],
      ["econome", Infinity, 1, false],
    ] as [PrioritePlan, number, number, boolean][]) {
      const g = graine++;
      it(`${f} ${priorite} : plan toujours valide jusqu'à 100 %`, () => {
        const journal: string[] = [];
        const bilan = simuler(f, g, priorite, places, journal, partiel, avecCible);
        expect(journal, bilan).toEqual([]);
        expect(bilan).toMatch(/manquantes=0 bloque=0 erreurs=0 blocages=0/);
      }, 60_000);
    }
});
