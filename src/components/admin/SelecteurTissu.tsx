import { Scissors } from "lucide-react";
import { Materiau, argent, coutsTissu } from "@/lib/materiauxCalculs";

// Rangée défilante de photos de tissus : on reconnaît un tissu à son motif.
// Partagée par le calculateur de prix et le carnet de commandes.

interface Props {
  tissus: Materiau[];
  valeur: string; // id du tissu choisi, ou ""
  onChange: (id: string) => void;
  libelle: string; // nom accessible du groupe
}

export default function SelecteurTissu({ tissus, valeur, onChange, libelle }: Props) {
  return (
    <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-2" role="radiogroup" aria-label={libelle}>
      {tissus.map((t) => {
        const actif = valeur === t.id;
        const c = coutsTissu(t);
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={actif}
            onClick={() => onChange(actif ? "" : t.id)}
            className={`w-28 flex-none snap-start border-2 bg-surface text-left ${actif ? "border-framboise" : "border-transparent"}`}
          >
            <div className="aspect-square bg-fond">
              {t.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={t.photo} alt="" className={`h-full w-full object-cover ${t.quantiteRestante <= 0 ? "opacity-40" : ""}`} />
              ) : (
                <div className="flex h-full items-center justify-center text-encre/40">
                  <Scissors className="h-6 w-6" />
                </div>
              )}
            </div>
            <span className="block px-2 pt-1 text-sm leading-tight">{t.nom}</span>
            <span className="block px-2 pb-2 text-xs text-encre/70">{c ? `${argent(c.parMetreLineaire)} / m` : ""}</span>
          </button>
        );
      })}
    </div>
  );
}
