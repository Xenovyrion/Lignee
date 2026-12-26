// Ouverture de la sauvegarde au démarrage. Un fichier présent mais illisible (vide, coupé, abîmé, verrouillé)
// n'est jamais confondu avec une première utilisation : rien n'est écrit tant que l'utilisateur n'a pas
// choisi, et le fichier d'origine est mis de côté avant d'être remplacé.
import { sauvegardeVide } from "./moteur/actions";
import type { Sauvegarde } from "./moteur/types";
import { lireTexteSauvegarde, type CopieAuto } from "./sauvegardes";

/** Accès aux fichiers, remplaçable dans les tests. */
export interface Depot {
  /** Contenu de la sauvegarde, ou null si elle n'existe pas encore. */
  lire: () => Promise<string | null>;
  /** Copie la sauvegarde telle quelle sous un autre nom. */
  mettreDeCote: (nom: string) => Promise<void>;
  /** Copies automatiques, de la plus récente à la plus ancienne. */
  listerCopies: () => Promise<CopieAuto[]>;
  lireCopie: (c: CopieAuto) => Promise<Sauvegarde>;
}

export interface CopieLisible {
  date: string;
  sauvegarde: Sauvegarde;
}

export type Ouverture = { etat: "prete"; sauvegarde: Sauvegarde } | { etat: "illisible"; raison: string; copie: CopieLisible | null };

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Copie automatique la plus récente qui se lit vraiment. */
async function derniereCopieLisible(d: Depot): Promise<CopieLisible | null> {
  for (const c of await d.listerCopies().catch(() => []))
    try {
      return { date: c.date, sauvegarde: await d.lireCopie(c) };
    } catch {
      // copie abîmée elle aussi : on essaie la précédente
    }
  return null;
}

/** Lit la sauvegarde, sans jamais rien écrire. */
export async function ouvrirSauvegarde(d: Depot): Promise<Ouverture> {
  try {
    const texte = await d.lire();
    if (texte === null) return { etat: "prete", sauvegarde: sauvegardeVide() };
    if (!texte.trim()) throw new Error("Le fichier est vide.");
    return { etat: "prete", sauvegarde: lireTexteSauvegarde(texte) };
  } catch (e) {
    return { etat: "illisible", raison: message(e), copie: await derniereCopieLisible(d) };
  }
}

/** Nom du fichier mis de côté : date et heure, pour ne jamais en remplacer un autre. */
export const nomMisDeCote = (date = new Date()) => `lignee-sauvegarde-illisible-${date.toISOString().slice(0, 19).replace(/:/g, "-")}.json`;

/** Met le fichier illisible de côté, puis renvoie la sauvegarde à utiliser. Échoue si la mise de côté échoue. */
export async function remplacerIllisible(d: Depot, copie: CopieLisible | null, date = new Date()): Promise<Sauvegarde> {
  await d.mettreDeCote(nomMisDeCote(date));
  return copie?.sauvegarde ?? sauvegardeVide();
}
