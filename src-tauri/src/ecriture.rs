// Écriture sûre de l'étable : le nouveau contenu va d'abord dans un fichier temporaire, vidé sur le disque,
// qui remplace ensuite l'ancien d'un seul coup. Une coupure de courant ou un arrêt brutal laisse donc
// l'ancienne sauvegarde ou la nouvelle, jamais un fichier à moitié écrit.
use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::thread::sleep;
use std::time::Duration;
use tauri::Manager;

/** Une écriture à la fois : deux écritures simultanées partageraient le même fichier temporaire. */
static VERROU: Mutex<()> = Mutex::new(());
const ESSAIS: u32 = 6;

/** Fichiers que l'interface peut écrire ici : la sauvegarde et les copies automatiques. */
fn chemin_relatif(nom: &str) -> Option<PathBuf> {
    if nom == "lignee-sauvegarde.json" {
        return Some(PathBuf::from(nom));
    }
    let copie = nom.strip_prefix("sauvegardes/")?;
    crate::cloud::nom_valide(copie).then(|| Path::new("sauvegardes").join(copie))
}

/** Remplace `cible` d'un seul coup. En cas d'échec, l'ancien fichier est intact. */
fn remplacer(cible: &Path, contenu: &[u8]) -> io::Result<()> {
    let _verrou = VERROU.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(parent) = cible.parent() {
        fs::create_dir_all(parent)?;
    }
    let mut temporaire = cible.as_os_str().to_owned();
    temporaire.push(".tmp");
    let temporaire = PathBuf::from(temporaire);
    let resultat = ecrire_et_vider(&temporaire, contenu).and_then(|()| renommer(&temporaire, cible));
    if resultat.is_err() {
        let _ = fs::remove_file(&temporaire);
    }
    resultat
}

fn ecrire_et_vider(chemin: &Path, contenu: &[u8]) -> io::Result<()> {
    let mut f = File::create(chemin)?;
    f.write_all(contenu)?;
    f.sync_all()
}

/** Un antivirus ou l'indexation peut tenir le fichier un court instant : on réessaie avant d'abandonner. */
fn renommer(de: &Path, vers: &Path) -> io::Result<()> {
    let mut essai = 1;
    loop {
        match fs::rename(de, vers) {
            Err(_) if essai < ESSAIS => sleep(Duration::from_millis(40 * u64::from(essai))),
            r => return r,
        }
        essai += 1;
    }
}

/** Écrit la sauvegarde ou une copie automatique dans AppData (hors du fil de l'interface). */
#[tauri::command(async)]
pub fn ecrire_sauvegarde(app: tauri::AppHandle, nom: String, contenu: String) -> Result<(), String> {
    let relatif = chemin_relatif(&nom).ok_or("nom de sauvegarde invalide")?;
    let dossier = app.path().app_data_dir().map_err(|e| format!("Dossier de l'application introuvable : {e}"))?;
    remplacer(&dossier.join(relatif), contenu.as_bytes()).map_err(|e| format!("Écriture impossible : {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dossier(nom: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("lignee-test-{nom}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        d
    }

    fn fichiers(d: &Path) -> Vec<String> {
        fs::read_dir(d).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().to_string()).collect()
    }

    #[test]
    fn noms_acceptes() {
        assert!(chemin_relatif("lignee-sauvegarde.json").is_some());
        assert!(chemin_relatif("sauvegardes/lignee-2026-12-26.json").is_some());
        for n in ["autre.json", "../lignee-sauvegarde.json", "sauvegardes/../lignee-2026-12-26.json", "sauvegardes/x.json", "C:\\x.json", ""] {
            assert!(chemin_relatif(n).is_none(), "{n}");
        }
    }

    #[test]
    fn cree_puis_remplace_sans_reste() {
        let d = dossier("remplace");
        let cible = d.join("s.json");
        remplacer(&cible, "une étable assez longue".as_bytes()).unwrap();
        // Reste d'un arrêt brutal pendant l'écriture précédente.
        fs::write(d.join("s.json.tmp"), "reste beaucoup plus long que le nouveau contenu").unwrap();
        remplacer(&cible, b"courte").unwrap();
        assert_eq!(fs::read(&cible).unwrap(), b"courte");
        assert_eq!(fichiers(&d), ["s.json"]);
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn echec_ancien_contenu_intact() {
        let d = dossier("echec");
        let cible = d.join("s.json");
        remplacer(&cible, b"ancienne").unwrap();
        // Un dossier à la place du fichier temporaire rend l'écriture impossible.
        fs::create_dir(d.join("s.json.tmp")).unwrap();
        assert!(remplacer(&cible, b"nouvelle").is_err());
        assert_eq!(fs::read(&cible).unwrap(), b"ancienne");
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn ecritures_simultanees_jamais_melangees() {
        let d = dossier("simultanees");
        let cible = d.join("s.json");
        std::thread::scope(|s| {
            for c in b'a'..=b'h' {
                let cible = &cible;
                s.spawn(move || (0..10).for_each(|_| remplacer(cible, &vec![c; 50_000]).unwrap()));
            }
        });
        let lu = fs::read(&cible).unwrap();
        assert_eq!(lu.len(), 50_000);
        assert!(lu.iter().all(|c| *c == lu[0]));
        fs::remove_dir_all(&d).unwrap();
    }
}
