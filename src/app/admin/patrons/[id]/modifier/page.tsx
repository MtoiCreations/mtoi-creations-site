"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import FormulairePatron from "@/components/admin/FormulairePatron";
import { appelAdmin } from "@/lib/adminApi";
import type { Patron, PatronSaisie } from "@/lib/patronsCalculs";

export default function ModifierPatronPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [patron, setPatron] = useState<Patron | null>(null);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    (async () => {
      const r = await appelAdmin<Patron>(`/api/admin/patrons/${params.id}`);
      if (r.ok) setPatron(r.data);
      else if (r.nonAutorise) router.push("/admin");
      else setErreur(r.erreur);
    })();
  }, [params.id, router]);

  const enregistrer = async (saisie: PatronSaisie): Promise<string | null> => {
    const r = await appelAdmin<Patron>(`/api/admin/patrons/${params.id}`, {
      method: "PATCH",
      body: JSON.stringify(saisie),
    });
    if (r.ok) {
      router.push(`/admin/patrons/${params.id}`);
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
          <Link href={`/admin/patrons/${params.id}`} aria-label="Retour au patron" className="-ml-2 p-2 text-encre/70">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="truncate font-titre text-xl text-encre">Modifier {patron?.nom ?? "le patron"}</h1>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6">
        {erreur && (
          <p role="alert" className="mb-6 border border-erreur bg-erreur/10 px-4 py-2 text-sm text-erreur">
            {erreur}
          </p>
        )}
        {patron ? (
          <FormulairePatron initial={patron} libelleBouton="Enregistrer" onEnregistrer={enregistrer} />
        ) : (
          !erreur && (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-framboise" />
            </div>
          )
        )}
      </main>
    </div>
  );
}
