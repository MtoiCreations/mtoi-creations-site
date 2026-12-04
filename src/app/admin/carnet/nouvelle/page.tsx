"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import FormulaireCommandeAtelier from "@/components/admin/FormulaireCommandeAtelier";
import { useDonneesAtelier } from "@/components/admin/useDonneesAtelier";
import { appelAdmin } from "@/lib/adminApi";
import type { CommandeAtelier, CommandeAtelierSaisie } from "@/lib/carnetCalculs";

export default function NouvelleCommandeAtelierPage() {
  const router = useRouter();
  const donnees = useDonneesAtelier();

  const enregistrer = async (saisie: CommandeAtelierSaisie): Promise<string | null> => {
    const r = await appelAdmin<CommandeAtelier>("/api/admin/carnet", { method: "POST", body: JSON.stringify(saisie) });
    if (r.ok) {
      router.push(`/admin/carnet/${r.data.id}`);
      return null;
    }
    if (r.nonAutorise) {
      router.push("/admin");
      return null;
    }
    return r.code === "TABLE_ABSENTE" ? "La table du carnet n'existe pas encore dans Supabase." : r.erreur;
  };

  return (
    <div className="flex-1 bg-fond">
      <header className="sticky top-0 z-40 border-b border-encre/10 bg-surface">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-4">
          <Link href="/admin/carnet" aria-label="Retour au carnet" className="-ml-2 p-2 text-encre/70">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-titre text-xl text-encre">Nouvelle commande</h1>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6">
        {donnees.pret ? (
          <FormulaireCommandeAtelier
            patrons={donnees.patrons}
            materiaux={donnees.materiaux}
            tauxHoraireCents={donnees.tauxHoraireCents}
            libelleBouton="Enregistrer la commande"
            onEnregistrer={enregistrer}
          />
        ) : (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-framboise" />
          </div>
        )}
      </main>
    </div>
  );
}
