"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Trash2 } from "lucide-react";
import FormulaireMateriau from "@/components/admin/FormulaireMateriau";
import type { Materiau, MateriauSaisie } from "@/lib/materiauxCalculs";

export default function FicheMateriauPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [materiau, setMateriau] = useState<Materiau | null>(null);
  const [erreur, setErreur] = useState("");
  const [suppression, setSuppression] = useState(false);

  useEffect(() => {
    const token = sessionStorage.getItem("adminAuth");
    if (!token) {
      router.push("/admin");
      return;
    }
    (async () => {
      try {
        const res = await fetch(`/api/admin/materiaux/${params.id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) return router.push("/admin");
        const data = await res.json();
        if (res.ok) setMateriau(data);
        else setErreur(data.error || "Impossible de charger ce matériau.");
      } catch {
        setErreur("Impossible de charger ce matériau. Vérifiez votre connexion.");
      }
    })();
  }, [params.id, router]);

  const enregistrer = async (saisie: MateriauSaisie): Promise<string | null> => {
    const token = sessionStorage.getItem("adminAuth");
    try {
      const res = await fetch(`/api/admin/materiaux/${params.id}`, {
        method: "PATCH",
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

  const supprimer = async () => {
    if (!materiau) return;
    if (!window.confirm(`Supprimer « ${materiau.nom} » de l'inventaire? Cette action est définitive.`)) return;
    setSuppression(true);
    const token = sessionStorage.getItem("adminAuth");
    try {
      const res = await fetch(`/api/admin/materiaux/${params.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) return router.push("/admin/materiel");
      const data = await res.json().catch(() => ({}));
      setErreur(data.error || "La suppression a échoué.");
    } catch {
      setErreur("La suppression a échoué. Vérifiez votre connexion.");
    }
    setSuppression(false);
  };

  return (
    <div className="flex-1 bg-fond">
      <header className="sticky top-0 z-40 border-b border-encre/10 bg-surface">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-4">
          <Link href="/admin/materiel" aria-label="Retour au matériel" className="-ml-2 p-2 text-encre/70">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="flex-1 truncate font-titre text-xl text-encre">{materiau?.nom ?? "Matériel"}</h1>
          {materiau && (
            <button
              type="button"
              onClick={supprimer}
              disabled={suppression}
              aria-label="Supprimer ce matériau"
              className="p-2 text-encre/70 disabled:opacity-50"
            >
              {suppression ? <Loader2 className="h-5 w-5 animate-spin" /> : <Trash2 className="h-5 w-5" />}
            </button>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6">
        {erreur && (
          <p role="alert" className="mb-6 border border-erreur bg-erreur/10 px-4 py-2 text-sm text-erreur">
            {erreur}
          </p>
        )}
        {materiau ? (
          <FormulaireMateriau initial={materiau} libelleBouton="Enregistrer" onEnregistrer={enregistrer} />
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
