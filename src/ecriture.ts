// Écriture de la sauvegarde et des copies automatiques par l'application Windows (src-tauri/src/ecriture.rs) :
// fichier temporaire puis remplacement d'un seul coup, pour ne jamais laisser un fichier à moitié écrit.

type Ecrire = (nom: string, contenu: string) => Promise<void>;

/** Fait passer les écritures une par une, dans l'ordre demandé. Un échec ne bloque pas les suivantes. */
export function enFile(ecrire: Ecrire): Ecrire {
  let precedente: Promise<unknown> = Promise.resolve();
  return (nom, contenu) => {
    const celleCi = precedente.then(() => ecrire(nom, contenu));
    precedente = celleCi.catch(() => {});
    return celleCi;
  };
}

/** Chemins acceptés, dans AppData : `lignee-sauvegarde.json` et `sauvegardes/lignee-AAAA-MM-JJ.json`. */
export const ecrireSurDisque = enFile(async (nom, contenu) => {
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("ecrire_sauvegarde", { nom, contenu });
});
