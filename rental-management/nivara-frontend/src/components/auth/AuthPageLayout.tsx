import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SwitchMode } from '../ui/SwitchMode';
import { NivaraLogo } from '../ui/NivaraLogo';

const interiorPhoto = 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=85';

interface Props {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  footer: ReactNode;
}

export default function AuthPageLayout({ eyebrow, title, description, children, footer }: Props) {
  return (
    <main className="min-h-screen bg-[#F6F4EE] px-4 py-5 text-[#172F3B] sm:px-6 sm:py-8">
      <div className="mx-auto grid min-h-[min(860px,calc(100vh-2.5rem))] max-w-6xl overflow-hidden border border-[#e7e3d9] bg-white shadow-[0_20px_70px_rgba(23,47,59,0.08)] md:grid-cols-[1fr_.88fr]">
        <section className="flex flex-col px-6 py-7 sm:px-10 sm:py-9 lg:px-14 lg:py-11">
          <div className="flex items-center justify-between gap-3">
            <Link to="/" className="inline-flex w-fit items-center" aria-label="Nivara home">
              <NivaraLogo size="lg" />
            </Link>
            <SwitchMode width={64} height={32} />
          </div>
          <div className="mx-auto my-auto w-full max-w-md py-8">
            <p className="mb-3 text-[10px] font-semibold uppercase tracking-[.2em] text-[#708268]">{eyebrow}</p>
            <h1 className="font-display text-4xl font-medium tracking-tight text-[#172F3B] sm:text-[2.75rem]">{title}</h1>
            <p className="mt-2 text-sm leading-6 text-[#68777a]">{description}</p>
            <div className="mt-7">{children}</div>
            <div className="mt-6 border-t border-[#ece9e1] pt-5 text-sm text-[#68777a]">{footer}</div>
          </div>
          <p className="text-[11px] text-[#87918e]">© {new Date().getFullYear()} Nivara</p>
        </section>
        <aside className="relative hidden min-h-full overflow-hidden bg-[#d9ddd3] md:block">
          <img src={interiorPhoto} alt="Quiet, sunlit residential interior" className="absolute inset-0 h-full w-full object-cover" />
        </aside>
      </div>
    </main>
  );
}
