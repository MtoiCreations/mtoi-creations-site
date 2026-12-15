"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useCartStore } from "@/lib/store";
import { ShoppingBag, Menu, X, Search } from "lucide-react";
import AnimatedLogo from "@/components/AnimatedLogo";

export default function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const itemCount = useCartStore((state) => state.getItemCount());
  // Le panier vient du localStorage, inconnu du serveur : la pastille n'apparaît
  // qu'après le montage, sinon le HTML du serveur (panier vide) ne correspond pas
  // au premier rendu du navigateur (erreur d'hydratation).
  const [monte, setMonte] = useState(false);
  useEffect(() => setMonte(true), []);

  return (
    <header className="sticky top-0 z-50 bg-fond border-b border-dashed border-encre/25">
      <div className="max-w-7xl mx-auto px-6 lg:px-16">
        <div className="flex items-center justify-between py-6">
          {/* Logo */}
          <AnimatedLogo />

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center space-x-10">
            <Link
              href="/boutique"
              className="font-titre text-[17px] font-medium text-encre hover:text-framboise transition-colors"
            >
              Boutique
            </Link>

            <Link
              href="/contact"
              className="font-titre text-[17px] font-medium text-encre hover:text-framboise transition-colors"
            >
              Contact
            </Link>
          </nav>

          {/* Right side icons */}
          <div className="flex items-center space-x-4">
            {/* Search */}
            <button
              onClick={() => setIsSearchOpen(!isSearchOpen)}
              className="p-2 text-encre hover:text-framboise transition-colors"
              aria-label="Rechercher"
            >
              <Search className="h-5 w-5" />
            </button>

            {/* Cart */}
            <Link
              href="/panier"
              className="relative p-2 text-encre hover:text-framboise transition-colors"
              aria-label="Panier"
            >
              <ShoppingBag className="h-5 w-5" />
              {monte && itemCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-safran text-encre text-xs font-bold rounded-full h-5 w-5 flex items-center justify-center">
                  {itemCount}
                </span>
              )}
            </Link>

            {/* Mobile menu button */}
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="md:hidden p-2 text-encre"
              aria-label="Menu"
            >
              {isMenuOpen ? (
                <X className="h-6 w-6" />
              ) : (
                <Menu className="h-6 w-6" />
              )}
            </button>
          </div>
        </div>

        {/* Search bar */}
        {isSearchOpen && (
          <div className="pb-4 animate-fade-in">
            <form action="/boutique" method="GET" className="relative">
              <input
                type="text"
                name="recherche"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un produit..."
                className="w-full px-4 py-4 pr-12 border border-encre/25 rounded-[4px] bg-surface text-encre placeholder:text-encre/50 focus:outline-none focus:border-framboise focus:ring-1 focus:ring-framboise"
              />
              <button
                type="submit"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-encre/70 hover:text-framboise"
                aria-label="Lancer la recherche"
              >
                <Search className="h-5 w-5" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Mobile menu */}
      {isMenuOpen && (
        <div className="md:hidden bg-fond border-t border-dashed border-encre/25 animate-fade-in">
          <div className="px-6 py-4 space-y-2">
            <Link
              href="/boutique"
              className="block py-2 font-titre text-2xl text-encre hover:text-framboise"
              onClick={() => setIsMenuOpen(false)}
            >
              Boutique
            </Link>

            <Link
              href="/contact"
              className="block py-2 font-titre text-2xl text-encre hover:text-framboise"
              onClick={() => setIsMenuOpen(false)}
            >
              Contact
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
