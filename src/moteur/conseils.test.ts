import { describe, expect, it } from "vitest";
import { clonerPlusieurs, enregistrerNaissances, sauvegardeVide } from "./actions";
import { actionsMaintenant, cleAction, conseiller, conseillerMakina, prochainObjectif, seancesDesEtapes, seancesSuivantes } from "./conseils";
import { couleurs } from "./donnees";
import { planifier, regrouperClonages, remplissagesPlan, suggererClonages } from "./planificateur";
import type { Monture, Sexe } from "./types";

let n = 0;
const m = (c: string, sexe: Sexe, extra: Partial<Monture> = {}): Monture => ({
  id: `c${++n}`, famille: "dragodinde", couleur: c, sexe, niveau: 200, etat: "feconde", origine: "saisie", creeLe: "", ...extra,
});
const jusquA = (g: number) => couleurs("dragodinde").filter((c) => c.generation <= g).map((c) => c.id);

describe("conseil de makina", () => {
  it("Optimakina quand aucun sexe n'est requis", () => {
    expect(conseillerMakina(200, 200, undefined, false)).toMatchObject({ makina: "optimakina", chance: 1 });
  });
  it("Animakina quand un sexe est requis et que les niveaux sont hauts", () => {
    // Animakina : 90 % garanti du bon sexe ; Optimakina : 100 % × 50 % = 50 %
    expect(conseillerMakina(200, 200, "F", false)).toMatchObject({ makina: "animakina", chance: 0.9 });
  });
  it("makina choisie dans les paramètres : toujours celle-là", () => {
    expect(conseillerMakina(100, 100, "F", false, "optimakina")).toMatchObject({ makina: "optimakina", chance: 0.8 });
    expect(conseillerMakina(100, 100, undefined, false, "animakina")).toMatchObject({ makina: "animakina", chance: 0.6 });
    // Auto : l'Animakina (60 % au niveau 100) est sous le seuil par défaut (80 %) : Optimakina, sexe au hasard.
    expect(conseillerMakina(100, 100, "F", false, "auto")).toMatchObject({ makina: "optimakina", chance: 0.8, autre: { makina: "animakina", chance: 0.6 } });
    expect(conseillerMakina(100, 100, "F", false, "auto", 0.6).makina).toBe("animakina");
    expect(conseillerMakina(100, 100, undefined, false, "auto").autre).toBeUndefined();
  });
});

describe("conseils d'actions", () => {
  it("classe en prêt / à préparer et propose un niveau", () => {
    const pere = m("amande_rousse", "M", { niveau: 100 });
    const mere = m("ebene_indigo", "F", { niveau: 100, etat: "fertile" });
    const c = conseiller(planifier("dragodinde", [pere, mere], jusquA(4)), {});
    expect(c.prets).toHaveLength(0);
    const a = c.aPreparer.find((x) => x.e.couleur === "pourpre")!;
    expect(a.aPreparer.map((x) => x.id)).toEqual([mere.id]);
    expect(a.niveauConseille).toBe(334);
  });
  it("prêt quand les deux parents sont féconds, trié par ce qu'il débloque", () => {
    const c = conseiller(planifier("dragodinde", [m("amande_rousse", "M"), m("ebene_indigo", "F")], jusquA(4)), {});
    expect(c.prets[0].e.couleur).toBe("pourpre");
    expect(c.prets[0].debloque).toBeGreaterThan(0);
    expect(c.prets[0].niveauConseille).toBeNull();
  });
  it("captures avec le sexe nécessaire", () => {
    const c = conseiller(planifier("dragodinde", [m("amande", "F")], []), {});
    expect(c.captures.some((x) => x.couleur === "doree" && x.M > 0)).toBe(true);
  });
  it("priorité : terminer un succès de génération d'abord", () => {
    // Toutes les G2-G4 obtenues sauf Amande et Indigo ; Pourpre (G5) débloque bien plus d'étapes.
    const obtenues = jusquA(4).filter((c) => c !== "amande_indigo");
    const etable = [m("amande", "M"), m("indigo", "F"), m("amande_rousse", "M"), m("ebene_indigo", "F")];
    const c = conseiller(planifier("dragodinde", etable, obtenues), {});
    expect(c.ordre[0].e.couleur).toBe("amande_indigo");
    expect(c.ordre[0].termineSucces).toBe(true);
    expect(c.ordre[0].rang).toBe(1);
    expect(c.ordre.find((a) => a.e.couleur === "pourpre")!.rang).toBeGreaterThan(1);
    expect(new Set(c.ordre.map((a) => a.e.couleur)).size).toBe(c.ordre.length);
  });
  it("priorité : à égalité de succès, ce qui est prêt passe avant ce qui est à préparer", () => {
    const obtenues = [...jusquA(4).filter((c) => c !== "amande_indigo"), "pourpre"];
    const etable = [m("amande", "M"), m("indigo", "F"), m("doree_rousse", "M", { etat: "fertile" }), m("ebene_indigo", "F")];
    const c = conseiller(planifier("dragodinde", etable, obtenues), {});
    expect(c.ordre.map((a) => a.e.couleur).slice(0, 2)).toEqual(["amande_indigo", "orchidee"]);
  });
  it("prochain objectif : succès de plus basse génération et chemin pour y arriver", () => {
    // G2 à G5 obtenues mais plus de Pourpre en stock : la G6 exige de refaire Ébène-Indigo puis Pourpre.
    const obtenues = jusquA(5);
    const etable = [m("indigo", "M"), m("ebene", "F"), m("amande_rousse", "M"), m("doree", "F")];
    const plan = planifier("dragodinde", etable, obtenues);
    const o = prochainObjectif(plan)!;
    expect(o.generation).toBe(6);
    expect(o.manquantes).toHaveLength(11);
    const couleursChemin = o.chemin.map((i) => plan.etapes[i].couleur);
    expect(couleursChemin[couleursChemin.length - 1]).toBe(o.cible);
    expect(new Set(couleursChemin).has("ebene_indigo") || new Set(couleursChemin).has("orchidee")).toBe(true);
    expect(prochainObjectif(planifier("dragodinde", [], couleurs("dragodinde").map((c) => c.id)))).toBeNull();
  });
  it("blocages : un seul par couleur et par cause, avec le nombre d'étapes touchées", () => {
    const etable = [m("amande_rousse", "F"), m("ebene_indigo", "F")];
    const c = conseiller(planifier("dragodinde", etable, jusquA(4)), {});
    const cles = c.blocages.map((b) => b.e.couleur + b.message);
    expect(new Set(cles).size).toBe(cles.length);
  });
  it("deux femelles disponibles : pas de blocage, le mâle manquant est planifié", () => {
    const c = conseiller(planifier("dragodinde", [m("amande_rousse", "F"), m("ebene_indigo", "F")], jusquA(4)), {});
    expect(c.blocages).toHaveLength(0);
    expect(c.prets.some((a) => a.e.couleur === "pourpre")).toBe(false);
  });
  it("captures : chaque capture d'un couple a un sexe, opposé à celui de l'autre parent", () => {
    const c = conseiller(planifier("muldo", [], []), {});
    expect(c.captures.every((x) => x.libres === 0 && x.M + x.F === x.nombre)).toBe(true);
    expect(new Set(c.captures.map((x) => x.couleur)).size).toBe(c.captures.length);
  });
});

describe("séances", () => {
  it("regroupe les accouplements identiques et numérote les séances", () => {
    // 2 couples Ebène × Indigo faisables tout de suite ; leurs bébés servent à la séance suivante.
    const etable = [m("ebene", "M"), m("ebene", "M"), m("indigo", "F"), m("indigo", "F"), m("doree_rousse", "F"), m("amande_rousse", "F")];
    const plan = planifier("dragodinde", etable, jusquA(5).filter((x) => !["ebene_indigo", "orchidee", "pourpre"].includes(x)));
    const c = conseiller(plan, {});
    const ei = c.ordre.filter((a) => a.e.couleur === "ebene_indigo");
    expect(ei).toHaveLength(1);
    expect(ei[0].nombre).toBe(2);
    const num = seancesDesEtapes(plan);
    for (const a of c.ordre) expect(num[a.etape]).toBe(1);
    const suivantes = seancesSuivantes(plan);
    expect(suivantes[0].numero).toBe(2);
    expect(suivantes.every((s, i) => i === 0 || s.numero > suivantes[i - 1].numero)).toBe(true);
  });
});

describe("actions groupées", () => {
  it("enregistre plusieurs naissances et clonages d'un coup", () => {
    let s = sauvegardeVide();
    s = { ...s, montures: [m("ebene", "M"), m("ebene", "M"), m("indigo", "F"), m("indigo", "F")] };
    const [p1, p2, f1, f2] = s.montures.map((x) => x.id);
    const bebes = [
      { couleur: "ebene_indigo", sexe: "M" as Sexe },
      { couleur: "ebene_indigo", sexe: "F" as Sexe },
      { couleur: "ebene", sexe: "F" as Sexe },
    ];
    s = enregistrerNaissances(s, [{ pereId: p1, mereId: f1 }, { pereId: p2, mereId: f2 }], bebes);
    expect(s.montures.filter((x) => x.etat === "sterile")).toHaveLength(4);
    expect(s.montures.filter((x) => x.origine === "naissance")).toHaveLength(3);
    expect(() => enregistrerNaissances(s, [{ pereId: p1, mereId: f1 }], bebes)).toThrow();
    const groupes = regrouperClonages(suggererClonages(s.montures));
    const ebene = groupes.find((g) => g.memeCouleur && g.couleurs[0] === "ebene")!;
    expect(ebene.paires).toHaveLength(1);
    s = clonerPlusieurs(s, ebene.paires.map((p) => ({ idA: p.a.id, idB: p.b.id })), [{ couleur: "ebene", sexe: "M" }]);
    expect(s.montures.filter((x) => x.couleur === "ebene" && x.etat === "fertile")).toHaveLength(2);
  });
  it("numérote naissances prêtes, puis préparation, puis naissances en attente", () => {
    const tout = jusquA(10).filter((x) => x !== "ebene_indigo");
    // Féconde prête utilisée en priorité, même à niveau égal.
    const pret = conseiller(planifier("dragodinde", [m("ebene", "M", { etat: "fertile" }), m("ebene", "M"), m("indigo", "F")], tout), {});
    expect(actionsMaintenant(pret, []).map((x) => x.type)).toEqual(["naissance"]);
    // Parent à préparer : la préparation passe avant la naissance qui l'attend.
    const attente = conseiller(planifier("dragodinde", [m("ebene", "M", { etat: "fertile" }), m("indigo", "F")], tout), {});
    const liste = actionsMaintenant(attente, []);
    expect(liste.map((x) => x.type)).toEqual(["preparer", "naissance"]);
    expect(liste.map((x) => x.numero)).toEqual([1, 2]);
    expect((liste[1] as { a: { rang: number } }).a.rang).toBe(2);
  });
});

describe("croisement raté", () => {
  it("un bébé d'une autre couleur remplace le bébé visé, sans bébé fantôme", () => {
    let s = sauvegardeVide();
    s = { ...s, montures: [m("ebene_indigo", "M"), m("amande_rousse", "F")] };
    const [pere, mere] = s.montures.map((x) => x.id);
    s = enregistrerNaissances(s, [{ pereId: pere, mereId: mere }], [{ couleur: "amande", sexe: "M" }]);
    expect(s.montures.filter((x) => x.origine === "naissance").map((x) => x.couleur)).toEqual(["amande"]);
    expect(s.montures.filter((x) => x.etat === "sterile")).toHaveLength(2);
    expect(s.obtenues.dragodinde).not.toContain("pourpre");
  });
});

describe("clés des actions", () => {
  it("chaque action a une clé unique, indépendante de sa position", () => {
    for (const f of ["dragodinde", "muldo", "volkorne"] as const) {
      const c = conseiller(planifier(f, [], []), {});
      const cles = actionsMaintenant(c, []).map(cleAction);
      expect(new Set(cles).size).toBe(cles.length);
    }
  });
});

describe("objectif prioritaire", () => {
  // Étable G1 complète en mâles et femelles, rien d'obtenu.
  const etable = () => ["amande", "doree", "rousse"].flatMap((c) => [m(c, "M"), m(c, "F"), m(c, "M"), m(c, "F")]);
  it("son chemin passe en premier dans l'ordre conseillé", () => {
    const plan = planifier("dragodinde", etable(), [], "amande_doree");
    expect(plan.cible).toMatchObject({ couleur: "amande_doree" });
    expect(plan.prioritaires.size).toBe(1);
    const c = conseiller(plan, {});
    expect(c.ordre[0].e.couleur).toBe("amande_doree");
  });
  it("une monture de cette couleur en étable est gardée, pas utilisée comme parent", () => {
    const gardee = m("amande_doree", "M", { etat: "sterile" });
    const plan = planifier("dragodinde", [...etable(), gardee, m("amande_doree", "F")], ["amande_doree"], "amande_doree");
    expect(plan.cible).toMatchObject({ etape: null, gardee: { id: gardee.id } });
    expect(plan.prioritaires.size).toBe(0);
  });
  it("une couleur déjà obtenue mais absente de l'étable est refaite", () => {
    const plan = planifier("dragodinde", etable(), ["amande_doree"], "amande_doree");
    expect(plan.etapes[plan.cible!.etape!]).toMatchObject({ couleur: "amande_doree", pour: "intermediaire" });
  });
});

describe("en avance pour la séance suivante", () => {
  it("propose de monter dès maintenant un parent de l'étable qui attend un bébé d'aujourd'hui", () => {
    const tout = jusquA(10).filter((x) => x !== "ebene_indigo" && x !== "pourpre");
    const attend = m("amande_rousse", "F", { etat: "fertile" });
    const c = conseiller(planifier("dragodinde", [m("ebene", "M"), m("indigo", "F"), attend], tout), {});
    expect(c.aPreparerEnAvance.map((x) => x.id)).toEqual([attend.id]);
    const liste = actionsMaintenant(c, []);
    expect(liste.map((x) => `${x.type}${x.type === "preparer" && x.avance ? "+" : ""}`)).toEqual(["naissance", "preparer+"]);
    const cles = liste.map(cleAction);
    expect(new Set(cles).size).toBe(cles.length);
  });
  it("rien en avance quand le parent est déjà fécond", () => {
    const tout = jusquA(10).filter((x) => x !== "ebene_indigo" && x !== "pourpre");
    const c = conseiller(planifier("dragodinde", [m("ebene", "M"), m("indigo", "F"), m("amande_rousse", "F")], tout), {});
    expect(c.aPreparerEnAvance).toEqual([]);
  });
});

describe("priorité du plan", () => {
  it("Rapide finit en moins de séances, Économe fait moins d'actions", () => {
    const max = (p: ReturnType<typeof planifier>) => Math.max(...seancesDesEtapes(p));
    const [rapide, equilibre, econome] = (["rapide", "equilibre", "econome"] as const).map((pr) => planifier("muldo", [], [], null, pr));
    expect(max(rapide)).toBeLessThan(max(equilibre));
    expect(max(equilibre)).toBeLessThan(max(econome));
    expect(econome.etapes.length).toBeLessThan(equilibre.etapes.length);
    expect(equilibre.etapes.length).toBeLessThan(rapide.etapes.length);
  });
  it("tient compte des places d'enclos : peu de places, moins de montures à préparer en parallèle", () => {
    for (const f of ["muldo", "volkorne"] as const) {
      const sansLimite = planifier(f, [], [], null, "rapide");
      const limite = planifier(f, [], [], null, "rapide", 10);
      expect(remplissagesPlan(limite, 10).total, f).toBeLessThanOrEqual(remplissagesPlan(sansLimite, 10).total);
      expect(remplissagesPlan(sansLimite, Infinity).total, f).toBe(Math.max(...seancesDesEtapes(sansLimite)));
    }
  });
  it("Rapide ne fait jamais plus de séances qu'Équilibré, même avec une étable déjà avancée", () => {
    const max = (p: ReturnType<typeof planifier>) => Math.max(0, ...seancesDesEtapes(p));
    for (const f of ["dragodinde", "muldo", "volkorne"] as const) {
      const debut = planifier(f, [], []);
      const etable = debut.etapes.slice(0, 8).map((e, i) => m(e.couleur, i % 2 ? "M" : "F", { famille: f, etat: "fertile" }));
      for (const montures of [[], etable]) expect(max(planifier(f, montures, [], null, "rapide")), f).toBeLessThanOrEqual(max(planifier(f, montures, [], null, "equilibre")));
    }
  }, 30_000);
});

describe("montures capturées utilisées au plus tôt", () => {
  it("aucune capture n'est demandée pour une séance plus proche qu'une monture identique de l'étable", () => {
    for (const f of ["dragodinde", "muldo", "volkorne"] as const) {
      const avant = planifier(f, [], []);
      let k = 0;
      // La moitié des captures prévues est faite.
      const capturees = avant.etapes
        .flatMap((e) => e.parents)
        .filter((x) => x.type === "capture")
        .filter(() => k++ % 2 === 0)
        .map((x, i) => m((x as { couleur: string }).couleur, (x as { sexe?: Sexe }).sexe ?? (i % 2 ? "M" : "F"), { famille: f, etat: "fertile" }));
      const apres = planifier(f, capturees, []);
      const se = seancesDesEtapes(apres);
      const dernierEtable = new Map<string, number>();
      const premiereCapture = new Map<string, number>();
      apres.etapes.forEach((e, i) =>
        e.parents.forEach((s) => {
          if (s.type === "monture") dernierEtable.set(s.monture.couleur + s.monture.sexe, Math.max(dernierEtable.get(s.monture.couleur + s.monture.sexe) ?? 0, se[i]));
          if (s.type === "capture" && s.sexe) premiereCapture.set(s.couleur + s.sexe, Math.min(premiereCapture.get(s.couleur + s.sexe) ?? Infinity, se[i]));
        }),
      );
      for (const [cle, s] of premiereCapture) if (dernierEtable.has(cle)) expect(dernierEtable.get(cle)!, `${f} ${cle}`).toBeLessThanOrEqual(s);
    }
  });
});

describe("stabilité du plan", () => {
  it("faire les captures demandées ne bouleverse pas le plan", () => {
    for (const f of ["dragodinde", "muldo", "volkorne"] as const) {
      const avant = planifier(f, [], []);
      let k = 0;
      const capturees = avant.etapes
        .flatMap((e) => e.parents)
        .filter((x) => x.type === "capture")
        .map((x) => m((x as { couleur: string }).couleur, (x as { sexe?: Sexe }).sexe ?? (k++ % 2 ? "M" : "F"), { famille: f, etat: "fertile" }));
      const apres = planifier(f, capturees, []);
      // Les captures restantes (s'il y en a) ne sont qu'une petite partie de celles déjà faites.
      const n = (p: typeof avant) => Object.values(p.captures).reduce((a, b) => a + b, 0);
      expect(n(apres), f).toBeLessThanOrEqual(n(avant) / 3);
      expect(apres.etapes.length, f).toBeLessThanOrEqual(avant.etapes.length * 1.1);
      expect(Math.max(...seancesDesEtapes(apres)), f).toBeLessThanOrEqual(Math.max(...seancesDesEtapes(avant)));
    }
  });
});
