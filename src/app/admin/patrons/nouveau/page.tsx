"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import FormulairePatron from "@/components/admin/FormulairePatron";
import { appelAdmin } from "@/lib/adminApi";
import type { Patron, PatronSaisie } from "@/lib/patronsCalculs";

export default function NouveauPatronPage() {
  const router = useRouter();

  useEffect(() => {
    if (!sessionStorage.getItem("adminAuth")) router.push("/admin");
  }, [router]);

  const enregistrer = async (saisie: PatronSaisie): Promise<string | null> => {
    const r = await appelAdmin<Patron>("/api/admin/patrons", { method: "POST", body: JSON.stringify(saisie) });
    if (r.ok) {
      router.push(`/admin/patrons/${r.data.id}`);
      return null;
    }
    if (r.nonAutorise) {
      router.push("/admin");
      return null;
    }
    return r.erreur;
  };

  return (
    <div className="flex-1 bg-fond">
      <header className="sticky top-0 z-40 border-b border-encre/10 bg-surface">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-4">
          <Link href="/admin/patrons" aria-label="Retour aux patrons" className="-ml-2 p-2 text-encre/70">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-titre text-xl text-encre">Nouveau patron</h1>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6">
        <FormulairePatron libelleBouton="Enregistrer le patron" onEnregistrer={enregistrer} />
      </main>
    </div>
  );
}
