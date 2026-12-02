import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, MapPin, Menu, X } from 'lucide-react';
import { unitService } from '../services/unitService';
import { getImageUrl } from '../services/propertyService';
import type { AvailableUnitResponse } from '../types/api';
import { SwitchMode } from '../components/ui/SwitchMode';
import { NivaraLogo } from '../components/ui/NivaraLogo';
import { ScrollReveal } from '../components/ui/ScrollReveal';
import { LandingIntro } from '../components/ui/LandingIntro';
import { useLenis } from '../context/LenisContext';

const heroPhoto = 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1800&q=90';

function AvailableList({ units }: { units: AvailableUnitResponse[] }) {
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {units.map((unit, idx) => {
        const coverUrl = unit.propertyCoverImageUrl ? getImageUrl(unit.propertyCoverImageUrl) : null;
        return (
          <ScrollReveal key={unit.unitId} delayMs={idx * 90}>
            <Link
              to={`/browse-units?propertyId=${unit.propertyId}&propertyName=${encodeURIComponent(unit.propertyName)}`}
              className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#e5e3dc] bg-white shadow-sm transition-all duration-300 hover:-translate-y-1.5 hover:border-[#b9c4b3] hover:shadow-xl dark:border-[#2c313d] dark:bg-[#181b22]"
            >
              <div className="relative h-52 w-full overflow-hidden bg-[#edf0e9] dark:bg-[#20242d]">
                {coverUrl ? (
                  <img
                    src={coverUrl}
                    alt={`${unit.propertyName} — Unit ${unit.unitNumber}`}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center text-[#708268]">
                    <Building2 size={32} strokeWidth={1.5} />
                    <span className="mt-2 text-xs font-medium text-[#677579] dark:text-[#b4bac5]">
                      {unit.propertyType ?? 'Property'}
                    </span>
                  </div>
                )}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/15" />
                <span className="absolute top-3 left-3 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur-sm">
                  {unit.propertyType ? `${unit.propertyType} · ` : ''}{unit.unitType}
                </span>
                <span className="absolute bottom-3 right-3 rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-[#172F3B] shadow-sm dark:bg-[#181b22]/95 dark:text-[#f4f4f6]">
                  ₹{Number(unit.monthlyRent).toLocaleString()}/mo
                </span>
              </div>

              <div className="flex flex-1 flex-col p-5">
                <h3 className="font-display text-xl font-semibold text-[#172F3B] transition-colors group-hover:text-[#708268] dark:text-[#f4f4f6]">
                  {unit.propertyName}
                </h3>
                <p className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-[#708268] dark:text-[#9bb592]">
                  Unit {unit.unitNumber}
                </p>
                <p className="mt-2.5 flex items-start gap-2 text-xs leading-5 text-[#677579] dark:text-[#b4bac5]">
                  <MapPin size={14} className="mt-0.5 shrink-0 text-[#708268]" />
                  <span className="line-clamp-2">{unit.propertyAddress}</span>
                </p>
                <div className="mt-auto flex items-center justify-end pt-4 text-xs font-semibold text-[#172F3B] group-hover:text-[#708268] dark:text-[#f4f4f6]">
                  <span>View home</span>
                  <ArrowRight size={14} className="ml-1 transition-transform group-hover:translate-x-1" />
                </div>
              </div>
            </Link>
          </ScrollReveal>
        );
      })}
    </div>
  );
}

export default function LandingPage() {
  const [units, setUnits] = useState<AvailableUnitResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const heroImgRef = useRef<HTMLImageElement>(null);
  const { lenis } = useLenis();

  useEffect(() => {
    unitService.availableUnits()
      .then(setUnits)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  // Very restrained parallax on hero image driven by Lenis scroll (disabled on reduced motion)
  useEffect(() => {
    if (!lenis || typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const handleScroll = ({ scroll }: { scroll: number }) => {
      if (!heroImgRef.current) return;
      const offset = Math.min(44, Math.max(0, scroll * 0.14));
      heroImgRef.current.style.transform = `translate3d(0, ${offset}px, 0) scale(1.06)`;
    };

    const unsub = lenis.on('scroll', handleScroll);
    return () => {
      unsub();
      if (heroImgRef.current) {
        heroImgRef.current.style.transform = '';
      }
    };
  }, [lenis]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <main className="min-h-screen bg-[#F6F4EE] text-[#172F3B]">
      <LandingIntro />
      <header className="relative z-10 border-b border-[#e5e2d9] bg-[#F6F4EE]">
        <nav aria-label="Main navigation" className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-12">
          <Link to="/" onClick={closeMenu} aria-label="Nivara home">
            <NivaraLogo size="lg" />
          </Link>
          <div className="hidden items-center gap-9 text-[13px] font-medium md:flex">
            <Link to="/browse-units" className="transition-colors hover:text-[#708268]">Find a home</Link>
            <a href="#approach" className="transition-colors hover:text-[#708268]">Our approach</a>
          </div>
          <div className="hidden items-center gap-5 text-[13px] font-semibold md:flex">
            <SwitchMode width={64} height={32} />
            <Link to="/login" className="transition-colors hover:text-[#708268]">Log in</Link>
            <Link to="/register" className="inline-flex h-10 items-center bg-[#172F3B] px-5 text-white transition-colors hover:bg-[#284653] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#708268]">Get started</Link>
          </div>
          <div className="flex items-center gap-2.5 md:hidden">
            <SwitchMode width={58} height={30} />
            <button type="button" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} className="p-2">{menuOpen ? <X size={21} /> : <Menu size={21} />}</button>
          </div>
        </nav>
        {menuOpen && <div className="absolute left-0 right-0 top-full z-30 border-b border-[#e5e2d9] bg-[#F6F4EE] px-5 py-5 shadow-md md:hidden"><div className="mx-auto flex max-w-7xl flex-col gap-4 text-sm font-medium"><Link to="/browse-units" onClick={closeMenu}>Find a home</Link><a href="#approach" onClick={closeMenu}>Our approach</a><Link to="/login" onClick={closeMenu}>Log in</Link><Link to="/register" onClick={closeMenu} className="font-semibold">Get started <ArrowRight size={15} className="ml-1 inline" /></Link></div></div>}
      </header>

      <section className="mx-auto grid min-h-[calc(100svh-68px)] max-w-7xl items-center gap-8 px-5 py-8 sm:px-8 sm:py-10 lg:grid-cols-[.98fr_1.02fr] lg:gap-10 lg:px-12 lg:py-12">
        <div className="order-2 max-w-[560px] pb-3 lg:order-1 lg:pb-0">
          <p className="mb-4 text-[11px] font-semibold uppercase tracking-[.2em] text-[#708268] sm:mb-5">The Art of Finding Your Place.</p>
          <h1 className="font-display text-[2.25rem] font-medium leading-[1.08] tracking-[-.035em] text-[#172F3B] sm:text-5xl lg:text-[3.65rem]">A better way to manage the places we call <em className="font-normal text-[#708268]">home.</em></h1>
          <p className="mt-5 max-w-[450px] text-[15px] leading-7 text-[#677579] sm:text-base">Discover considered homes and a simpler renting experience, with the details and support you need to settle in.</p>
          <Link to="/browse-units" className="mt-7 inline-flex h-12 items-center gap-3 bg-[#172F3B] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#284653] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#708268]">Explore homes <ArrowRight size={17} /></Link>
          <div className="mt-8 flex items-center gap-3 border-t border-[#deded6] pt-5 text-xs tracking-wide text-[#677579]"><span className="h-px w-8 bg-[#9ba891]" />Spaces for the life you’re building</div>
        </div>
        <div className="order-1 relative h-[36svh] min-h-[240px] max-h-[460px] overflow-hidden sm:h-[46svh] lg:order-2 lg:h-[min(67svh,610px)] lg:max-h-[610px]">
          <img ref={heroImgRef} src={heroPhoto} alt="Sunlit modern apartment living room with natural materials" className="absolute inset-0 h-full w-full object-cover will-change-transform" fetchPriority="high" />
          <div className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-[#172F3B]/25 to-transparent" aria-hidden="true" />
          <span className="absolute bottom-5 left-5 text-[10px] font-medium uppercase tracking-[.17em] text-white drop-shadow">A softer place to land</span>
        </div>
      </section>

      <section id="homes" className="scroll-mt-5 bg-white py-12 sm:py-14">
        <ScrollReveal className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[#708268]">Find your next address</p><h2 className="mt-2 font-display text-3xl font-medium tracking-tight sm:text-4xl">Featured properties</h2></div>
            <Link to="/browse-units" className="shrink-0 pb-1 text-xs font-semibold underline decoration-[#aab3a3] underline-offset-4">Browse homes</Link>
          </div>
          {loading ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading properties"><div className="h-24 animate-pulse bg-[#f4f3ee]"/><div className="hidden h-24 animate-pulse bg-[#f4f3ee] sm:block"/><div className="hidden h-24 animate-pulse bg-[#f4f3ee] lg:block"/></div> : error ? <p role="status" className="border-t border-[#deded6] py-5 text-sm text-[#677579]">Property listings are temporarily unavailable. Please check back shortly.</p> : units.length === 0 ? <p className="border-t border-[#deded6] py-5 text-sm text-[#677579]">No properties are listed yet. Please check back soon.</p> : <AvailableList units={units.slice(0, 3)} />}
        </ScrollReveal>
      </section>

      <section id="approach" className="scroll-mt-5 bg-[#F6F4EE] py-12 sm:py-14">
        <ScrollReveal delayMs={80} className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
          <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[#708268]">How Nivara works</p>
          <h2 className="mt-2 font-display text-3xl font-medium tracking-tight sm:text-4xl">A clearer way to find home.</h2>
          <div className="mt-7 grid gap-6 sm:grid-cols-3 sm:gap-8">
            {[['01', 'Explore', 'Browse listed homes and find a place that feels right.'], ['02', 'Apply', 'Send an application for an available home that suits you.'], ['03', 'Settle in', 'Keep your rental details together as you make it yours.']].map(([number, title, description]) => <article key={number} className="grid grid-cols-[35px_1fr] gap-3 border-t border-[#dcded4] pt-4"><span className="font-display text-lg text-[#82917a]">{number}</span><div><h3 className="font-display text-xl">{title}</h3><p className="mt-1.5 max-w-xs text-sm leading-6 text-[#677579]">{description}</p></div></article>)}
          </div>
        </ScrollReveal>
      </section>

      <footer className="border-t border-[#e5e2d9] bg-[#F6F4EE]">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12">
          <Link to="/" aria-label="Nivara home"><NivaraLogo size="md" /></Link>
          <p className="text-xs text-[#677579]">Thoughtful homes. The Art of Finding Your Place.</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium"><Link to="/terms" className="hover:text-[#708268]">Terms</Link><Link to="/privacy" className="hover:text-[#708268]">Privacy</Link><Link to="/login" className="hover:text-[#708268]">Log in</Link><Link to="/register" className="hover:text-[#708268]">Get started</Link></div>
        </div>
      </footer>
    </main>
  );
}
