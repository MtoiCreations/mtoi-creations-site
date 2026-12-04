"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import FormulaireMateriau from "@/components/admin/FormulaireMateriau";
import type { MateriauSaisie } from "@/lib/materiauxCalculs";

export default function NouveauMateriauPage() {
  const router = useRouter();

  useEffect(() => {
    if (!sessionStorage.getItem("adminAuth")) router.push("/admin");
  }, [router]);

  const enregistrer = async (saisie: MateriauSaisie): Promise<string | null> => {
    const token = sessionStorage.getItem("adminAuth");
    try {
      const res = await fetch("/api/admin/materiaux", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(saisie),
      });
      if (res.status === 401) {
        router.push("/admin");
        return null;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return data.error || "L'enregistrement a échoué.";
      router.push("/admin/materiel");
      return null;
    } catch {
      return "L'enregistrement a échoué. Vérifiez votre connexion.";
    }
  };

  return (
    <div className="flex-1 bg-fond">
      <header className="sticky top-0 z-40 border-b border-encre/10 bg-surface">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-4">
          <Link href="/admin/materiel" aria-label="Retour au matériel" className="-ml-2 p-2 text-encre/70">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-titre text-xl text-encre">Nouveau matériel</h1>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6">
        <FormulaireMateriau libelleBouton="Ajouter à l'inventaire" onEnregistrer={enregistrer} />
      </main>
    </div>
  );
}
