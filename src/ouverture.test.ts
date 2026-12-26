import { describe, expect, it } from "vitest";
import { sauvegardeVide } from "./moteur/actions";
import type { Sauvegarde } from "./moteur/types";
import { nomMisDeCote, ouvrirSauvegarde, remplacerIllisible, type Depot } from "./ouverture";
import { lireTexteSauvegarde } from "./sauvegardes";

const etable: Sauvegarde = { ...sauvegardeVide(), obtenues: { dragodinde: ["amande_rousse"], muldo: [], volkorne: [] } };
const TEXTE = JSON.stringify(etable);

/** Dépôt en mémoire ; `copies` va de la plus récente à la plus ancienne. */
function depot(texte: string | null | Error, copies: Record<string, string> = {}) {
  const misDeCote: string[] = [];
  const d: Depot = {
    lire: async () => {
      if (texte instanceof Error) throw texte;
      return texte;
    },
    mettreDeCote: async (nom) => void misDeCote.push(nom),
    listerCopies: async () => Object.keys(copies).map((date) => ({ nom: date, date })),
    lireCopie: async (c) => lireTexteSauvegarde(copies[c.nom]),
  };
  return { d, misDeCote };
}

describe("ouverture de la sauvegarde", () => {
  it("première utilisation : étable vide, sans avertissement", async () => {
    expect(await ouvrirSauvegarde(depot(null).d)).toEqual({ etat: "prete", sauvegarde: sauvegardeVide() });
  });
  it("sauvegarde lisible : rendue telle quelle", async () => {
    expect(await ouvrirSauvegarde(depot(TEXTE).d)).toEqual({ etat: "prete", sauvegarde: etable });
  });
  it.each([
    ["coupé", TEXTE.slice(0, 60)],
    ["vide", ""],
    ["rempli de zéros", "\0\0\0\0"],
    ["d'un autre programme", '{"a":1}'],
    ["contenant null", "null"],
    ["verrouillé", new Error("accès refusé")],
  ])("fichier %s : signalé, jamais pris pour une première utilisation", async (_nom, contenu) => {
    const { d, misDeCote } = depot(contenu);
    const o = await ouvrirSauvegarde(d);
    expect(o.etat).toBe("illisible");
    expect(misDeCote).toEqual([]);
  });
  it("propose la copie la plus récente qui se lit", async () => {
    const o = await ouvrirSauvegarde(depot("", { "2026-12-25": "{abîmée", "2026-12-24": TEXTE, "2026-12-23": JSON.stringify(sauvegardeVide()) }).d);
    expect(o).toMatchObject({ etat: "illisible", copie: { date: "2026-12-24", sauvegarde: etable } });
  });
});

describe("remplacement d'une sauvegarde illisible", () => {
  const date = new Date("2026-12-26T18:30:05Z");
  it("met le fichier de côté puis rend la copie, ou une étable vide", async () => {
    const { d, misDeCote } = depot("");
    expect(await remplacerIllisible(d, { date: "2026-12-24", sauvegarde: etable }, date)).toEqual(etable);
    expect(await remplacerIllisible(d, null, date)).toEqual(sauvegardeVide());
    expect(misDeCote).toEqual([nomMisDeCote(date), nomMisDeCote(date)]);
    expect(nomMisDeCote(date)).toBe("lignee-sauvegarde-illisible-2026-12-26T18-30-05.json");
  });
  it("ne rend rien si la mise de côté échoue : le fichier d'origine reste en place", async () => {
    const { d } = depot("");
    d.mettreDeCote = async () => {
      throw new Error("disque plein");
    };
    await expect(remplacerIllisible(d, null, date)).rejects.toThrow("disque plein");
  });
});
