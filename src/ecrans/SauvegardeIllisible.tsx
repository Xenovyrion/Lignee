import { useState } from "react";
import { Logo } from "../Logo";
import type { Illisible } from "../stockage";
import { Bouton } from "../ui";

const dateFr = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/** Écran de démarrage quand la sauvegarde existe mais ne se lit pas : rien n'est écrit avant un choix. */
export function SauvegardeIllisible({ raison, copie, remplacer, reessayer }: Illisible) {
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const agir = async (f: () => Promise<void>) => {
    setOccupe(true);
    setErreur(null);
    try {
      await f();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : String(e));
    }
    setOccupe(false);
  };
  const repartirDeZero = () => {
    if (window.confirm("Repartir d'une étable vide ?\n\nTon fichier actuel sera gardé de côté, mais Lignée démarrera sans aucune monture.")) void agir(() => remplacer(null));
  };
  const total = copie ? Object.values(copie.sauvegarde.obtenues).reduce((n, l) => n + l.length, 0) : 0;
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 p-6">
      <Logo taille={72} />
      <section role="alert" className="w-full max-w-xl rounded-xl border border-border bg-bg-card p-6">
        <h1 className="text-lg font-semibold">Ta sauvegarde n'a pas pu être lue</h1>
        <p className="mt-2 text-sm text-text-secondary">
          Rien n'a été modifié. Si le fichier est utilisé par un autre programme, réessaie dans un instant. Sinon, choisis comment repartir : le fichier
          actuel sera d'abord mis de côté, dans le même dossier.
        </p>
        <p className="mt-2 text-xs text-text-muted">Détail : {raison}</p>
        {copie ? (
          <p className="mt-4 text-sm">
            Dernière copie automatique : <b>{dateFr(copie.date)}</b> ({pluriel(copie.sauvegarde.montures.length, "monture")}, {pluriel(total, "couleur")}).
            Ce que tu as fait après cette copie n'y est pas.
          </p>
        ) : (
          <p className="mt-4 text-sm">Aucune copie automatique lisible n'a été trouvée.</p>
        )}
        {erreur && <p className="mt-3 rounded-md bg-status-err/15 p-2 text-sm text-status-err">Impossible de continuer, rien n'a été remplacé : {erreur}</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          {copie && (
            <Bouton disabled={occupe} onClick={() => agir(() => remplacer(copie))}>
              Restaurer cette copie
            </Bouton>
          )}
          <Bouton discret={!!copie} disabled={occupe} onClick={() => agir(reessayer)}>
            Réessayer
          </Bouton>
          <Bouton discret disabled={occupe} onClick={repartirDeZero}>
            Repartir d'une étable vide
          </Bouton>
        </div>
      </section>
    </main>
  );
}
