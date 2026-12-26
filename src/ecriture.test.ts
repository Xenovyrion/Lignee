import { describe, expect, it } from "vitest";
import { enFile } from "./ecriture";

describe("file d'écriture", () => {
  it("garde l'ordre même si la première écriture est la plus lente", async () => {
    const finies: string[] = [];
    const ecrire = enFile(async (_nom, contenu) => {
      await new Promise((ok) => setTimeout(ok, contenu === "ancien" ? 30 : 0));
      finies.push(contenu);
    });
    await Promise.all([ecrire("s", "ancien"), ecrire("s", "nouveau")]);
    expect(finies).toEqual(["ancien", "nouveau"]);
  });
  it("signale un échec sans bloquer l'écriture suivante", async () => {
    const ecrire = enFile(async (_nom, contenu) => {
      if (contenu === "a") throw new Error("disque plein");
    });
    const premiere = ecrire("s", "a");
    const seconde = ecrire("s", "b");
    await expect(premiere).rejects.toThrow("disque plein");
    await expect(seconde).resolves.toBeUndefined();
  });
});
