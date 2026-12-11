import type { Placement } from "@/lib/prixCalculs";

// Schéma de la coupe : le tissu vu de dessus, laize en largeur, longueur
// consommée en hauteur. Lignes pointillées, comme une feuille de patron.

const COULEURS = ["#A93F5B", "#6E7F58", "#E9A200", "#2E1A24"]; // framboise, lichen, safran, encre

export default function SchemaPlacement({ placement }: { placement: Placement }) {
  const { laizeCm, longueurCm, pieces } = placement;
  if (longueurCm <= 0) return null;

  const noms = Array.from(new Set(pieces.map((p) => p.nom)));
  const couleur = (nom: string) => COULEURS[noms.indexOf(nom) % COULEURS.length];
  const taillePolice = Math.max(2.5, Math.min(laizeCm, longueurCm) / 12);

  return (
    <figure>
      <svg
        viewBox={`-1 -1 ${laizeCm + 2} ${longueurCm + 2}`}
        className="h-auto max-h-96 w-full"
        role="img"
        aria-label={`Placement des pièces sur ${Math.round(laizeCm)} cm de laize et ${Math.round(longueurCm)} cm de long`}
      >
        <rect
          x={0}
          y={0}
          width={laizeCm}
          height={longueurCm}
          fill="#FBF9FA"
          stroke="#2E1A24"
          strokeOpacity={0.4}
          strokeDasharray="2 1.5"
          strokeWidth={0.4}
        />
        {pieces.map((p, i) => (
          <g key={i}>
            {p.contour ? (
              <path d={p.contour} fill={couleur(p.nom)} fillOpacity={0.18} stroke={couleur(p.nom)} strokeWidth={0.4} strokeLinejoin="round" />
            ) : (
              <rect
                x={p.x + 0.3}
                y={p.y + 0.3}
                width={Math.max(0, p.largeur - 0.6)}
                height={Math.max(0, p.hauteur - 0.6)}
                fill={couleur(p.nom)}
                fillOpacity={0.18}
                stroke={couleur(p.nom)}
                strokeWidth={0.4}
              />
            )}
            {p.largeur > taillePolice * 2 && p.hauteur > taillePolice * 1.5 && (
              <text
                x={p.x + p.largeur / 2}
                y={p.y + p.hauteur / 2}
                fontSize={taillePolice}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#2E1A24"
              >
                {p.nom}
              </text>
            )}
          </g>
        ))}
      </svg>
      <figcaption className="mt-2 text-sm text-encre/70">
        Laize de {Math.round(laizeCm)} cm, vue de dessus. Les zones vides sont les chutes.
      </figcaption>
    </figure>
  );
}
