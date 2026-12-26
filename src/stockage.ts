// Sauvegarde locale : fichier JSON dans le dossier AppData de l'application (Tauri),
// ou localStorage quand l'interface tourne dans un navigateur (développement, version web).
import { journaliser } from "./diagnostic";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Sauvegarde } from "./moteur/types";
import { ouvrirSauvegarde, remplacerIllisible, type CopieLisible, type Depot, type Ouverture } from "./ouverture";
import { copieAutomatique, lireCopie, listerCopies } from "./sauvegardes";
import { copieCloudPeriodique } from "./cloud";

const FICHIER = "lignee-sauvegarde.json";
const enTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const depot: Depot = {
  lire: async () => {
    if (!enTauri) return localStorage.getItem(FICHIER);
    const fs = await import("@tauri-apps/plugin-fs");
    const base = { baseDir: fs.BaseDirectory.AppData };
    return (await fs.exists(FICHIER, base)) ? fs.readTextFile(FICHIER, base) : null;
  },
  mettreDeCote: async (nom) => {
    if (!enTauri) return localStorage.setItem(nom, localStorage.getItem(FICHIER) ?? "");
    const fs = await import("@tauri-apps/plugin-fs");
    const base = { baseDir: fs.BaseDirectory.AppData };
    // Octets bruts : un fichier abîmé n'est pas forcément du texte valide.
    await fs.writeFile(nom, await fs.readFile(FICHIER, base), base);
  },
  listerCopies,
  lireCopie,
};

/** Sauvegarde présente mais illisible : ce que l'écran de démarrage affiche et propose. */
export interface Illisible {
  raison: string;
  copie: CopieLisible | null;
  /** Met le fichier de côté, puis repart de la copie (ou d'une étable vide si null). */
  remplacer: (copie: CopieLisible | null) => Promise<void>;
  reessayer: () => Promise<void>;
}

async function ecrire(s: Sauvegarde) {
  const texte = JSON.stringify(s, null, 1);
  if (enTauri) {
    const fs = await import("@tauri-apps/plugin-fs");
    await fs.mkdir("", { baseDir: fs.BaseDirectory.AppData, recursive: true }).catch(() => {});
    await fs.writeTextFile(FICHIER, texte, { baseDir: fs.BaseDirectory.AppData });
  } else localStorage.setItem(FICHIER, texte);
}

/** État de l'application, chargé au démarrage et enregistré automatiquement à chaque modification. */
export function useSauvegarde() {
  const [s, setS] = useState<Sauvegarde | null>(null);
  const [probleme, setProbleme] = useState<Pick<Illisible, "raison" | "copie"> | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const minuteur = useRef<number>();

  const appliquer = useCallback((o: Ouverture) => {
    if (o.etat === "illisible") {
      journaliser("erreur", `Sauvegarde illisible : ${o.raison} · copie proposée : ${o.copie?.date ?? "aucune"}`);
      return setProbleme(o);
    }
    setProbleme(null);
    setS(o.sauvegarde);
    copieAutomatique(o.sauvegarde).catch((e) => console.error("Copie automatique impossible", e));
    copieCloudPeriodique(o.sauvegarde, true);
  }, []);
  const reessayer = useCallback(() => ouvrirSauvegarde(depot).then(appliquer), [appliquer]);
  const remplacer = useCallback(async (copie: CopieLisible | null) => {
    const nouvelle = await remplacerIllisible(depot, copie);
    journaliser("action", copie ? `Sauvegarde illisible mise de côté, copie du ${copie.date} restaurée` : "Sauvegarde illisible mise de côté, étable vide");
    setProbleme(null);
    setS(nouvelle);
  }, []);

  useEffect(() => {
    ouvrirSauvegarde(depot).then(appliquer);
  }, [appliquer]);

  useEffect(() => {
    if (!s) return;
    window.clearTimeout(minuteur.current);
    minuteur.current = window.setTimeout(() => {
      ecrire(s).then(
        () => {
          setErreur(null);
          copieCloudPeriodique(s);
        },
        (e) => {
          setErreur(String(e));
          journaliser("erreur", `Écriture de la sauvegarde impossible : ${String(e)}`);
        },
      );
    }, 400);
  }, [s]);

  const illisible: Illisible | null = probleme && { ...probleme, remplacer, reessayer };
  return { s, setS, erreur, illisible };
}
