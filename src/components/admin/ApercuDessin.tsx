"use client";

import { useMemo } from "react";
import { DessinPiece, geometrie, marquagesSvg } from "@/lib/dessinPatron";

// Vignette d'une pièce dessinée (fiche, formulaire). Le tracé vient de
// marquagesSvg, le même que l'impression à taille réelle, mais montre toujours
// la pièce entière (plus reconnaissable que la moitié au pli).
export default function ApercuDessin({
  dessin,
  nom,
  className = "h-24 w-24",
}: {
  dessin: DessinPiece;
  nom: string;
  className?: string;
}) {
  const { corps, viewBox } = useMemo(() => {
    const b = geometrie(dessin).boite;
    const cote = Math.max(b.maxX - b.minX, b.maxY - b.minY, 1);
    const pad = cote * 0.06;
    // Trait d'environ 1,5 px pour une vignette de 96 px.
    const epaisseur = (cote + 2 * pad) / 96;
    return {
      corps: marquagesSvg(dessin, {
        nom,
        quantite: 1,
        tissu: "",
        etiquettes: false,
        auPli: false,
        epaisseur,
        fond: "#FBF9FA",
      }),
      viewBox: `${b.minX - pad} ${b.minY - pad} ${b.maxX - b.minX + 2 * pad} ${b.maxY - b.minY + 2 * pad}`,
    };
  }, [dessin, nom]);

  return (
    <svg viewBox={viewBox} className={className} role="img" aria-label={`Dessin de ${nom}`}>
      <g dangerouslySetInnerHTML={{ __html: corps }} />
    </svg>
  );
}
