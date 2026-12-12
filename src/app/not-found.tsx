import Link from "next/link";
import Button from "@/components/Button";

export default function NotFound() {
  return (
    <div className="min-h-[60vh] bg-fond py-14 font-corps md:py-24">
      <div className="mx-auto max-w-7xl px-6 lg:px-16">
        <div className="max-w-[65ch]">
          {/* Annotation de marge, comme sur un patron. */}
          <p className="mb-4 font-titre text-sm text-encre/70">Erreur 404</p>
          <h1 className="mb-4 font-titre text-[36px] font-semibold leading-[1.05] text-encre md:text-[56px]">
            Page introuvable
          </h1>
          <p className="mb-10 text-[17px] leading-[1.65] text-encre/80">
            Cette page n&apos;existe pas ou a été déplacée. Tu peux revenir à l&apos;accueil ou faire un tour à la boutique.
          </p>
          <div className="flex flex-wrap gap-4">
            <Link href="/">
              <Button size="lg">Retour à l&apos;accueil</Button>
            </Link>
            <Link href="/boutique">
              <Button variant="outline" size="lg">
                Voir la boutique
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
