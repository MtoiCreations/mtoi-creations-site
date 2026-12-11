"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { appelAdmin } from "@/lib/adminApi";
import type { Materiau } from "@/lib/materiauxCalculs";
import type { Patron } from "@/lib/patronsCalculs";

// Données de référence de l'atelier (patrons, matériel, taux horaire), chargées
// par les pages du carnet de commandes. Une table absente n'empêche pas la page
// de fonctionner : la liste correspondante est simplement vide.

export interface DonneesAtelier {
  patrons: Patron[];
  materiaux: Materiau[];
  tauxHoraireCents: number;
  pret: boolean;
}

export function useDonneesAtelier(): DonneesAtelier {
  const router = useRouter();
  const [donnees, setDonnees] = useState<DonneesAtelier>({
    patrons: [],
    materiaux: [],
    tauxHoraireCents: 1500,
    pret: false,
  });

  useEffect(() => {
    (async () => {
      const [p, m, r] = await Promise.all([
        appelAdmin<Patron[]>("/api/admin/patrons"),
        appelAdmin<Materiau[]>("/api/admin/materiaux"),
        appelAdmin<{ tauxHoraireCents: number }>("/api/admin/atelier/reglages"),
      ]);
      if ([p, m, r].some((x) => !x.ok && x.nonAutorise)) return router.push("/admin");
      setDonnees({
        patrons: p.ok ? p.data : [],
        materiaux: m.ok ? m.data : [],
        tauxHoraireCents: r.ok ? r.data.tauxHoraireCents : 1500,
        pret: true,
      });
    })();
  }, [router]);

  return donnees;
}
