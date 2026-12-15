"use client";

import { useEffect } from "react";
import Link from "next/link";
import Button from "@/components/Button";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="min-h-[60vh] bg-fond py-16 font-corps md:py-24">
      <div className="mx-auto max-w-7xl px-6 lg:px-16">
        <div className="max-w-[65ch]">
          <h1 className="mb-4 font-titre text-[36px] font-semibold leading-[1.05] text-encre md:text-[56px]">
            Une erreur est survenue
          </h1>
          <p className="mb-10 text-[17px] leading-[1.65] text-encre/80">
            Désolée, quelque chose s&apos;est mal passé. Tu peux réessayer ou revenir à l&apos;accueil.
          </p>
          <div className="flex flex-wrap gap-4">
            <Button size="lg" onClick={() => reset()}>
              Réessayer
            </Button>
            <Link href="/">
              <Button variant="outline" size="lg">
                Retour à l&apos;accueil
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
