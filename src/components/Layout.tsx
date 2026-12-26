import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { ModeBadge } from './ModeBadge';
import { DemoTourBar } from './DemoTourBar';
import { simulations } from '../simulations/registry';
import { cn } from '../lib/format';

const NAV_ITEMS = [
  { to: '/studio', label: 'AI Studio' },
  { to: '/library', label: 'Simulations' },
  { to: '/experiments', label: 'My Experiments' },
  { to: '/demo', label: 'Competition Demo' },
  { to: '/about', label: 'About' },
];

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <span className="relative flex h-9 w-9 items-center justify-center">
        <svg viewBox="0 0 40 40" className="h-9 w-9" role="img" aria-label="SimuVerse AI logo">
          <defs>
            <linearGradient id="sv-logo-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#22D3EE" />
              <stop offset="100%" stopColor="#8B5CF6" />
            </linearGradient>
          </defs>
          <circle cx="20" cy="20" r="18" fill="rgba(21,30,46,0.9)" stroke="rgba(148,163,184,0.2)" />
          <ellipse cx="20" cy="20" rx="13" ry="5.2" fill="none" stroke="url(#sv-logo-grad)" strokeWidth="1.8" transform="rotate(-32 20 20)" />
          <ellipse cx="20" cy="20" rx="13" ry="5.2" fill="none" stroke="rgba(148,163,184,0.38)" strokeWidth="1.2" transform="rotate(40 20 20)" />
          <circle cx="20" cy="20" r="3.4" fill="#F8FAFC" />
          <circle cx="20" cy="20" r="1.6" fill="#22D3EE" />
          <circle cx="31.2" cy="12.2" r="1.8" fill="#22D3EE" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-display text-[17px] font-bold tracking-tight text-ink">
          SimuVerse <span className="text-accent">AI</span>
        </span>
        <span className="mt-1 hidden font-mono text-[8.5px] uppercase tracking-[0.2em] text-muted/80 sm:block">Virtual STEM laboratory</span>
      </span>
    </span>
  );
}

export function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only z-[100] rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-night focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to main content
      </a>
      <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-[#080d18]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1480px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link to="/" className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70" aria-label="SimuVerse AI home">
            <Logo />
          </Link>

          <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Primary">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'relative rounded-lg px-3 py-2 text-[13px] font-medium transition-colors',
                    isActive ? 'bg-white/[0.05] text-ink' : 'text-muted hover:bg-white/[0.035] hover:text-ink',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {item.label}
                    {isActive ? <span className="absolute inset-x-3 -bottom-[13px] h-px bg-accent" aria-hidden="true" /> : null}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link to="/about#ai" className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70" aria-label="About AI modes">
              <ModeBadge />
            </Link>
            <button
              type="button"
              className="btn-icon lg:hidden"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {menuOpen ? (
          <nav id="mobile-nav" className="border-t border-white/[0.06] bg-[#080d18]/97 px-4 py-3 lg:hidden" aria-label="Mobile">
            <ul className="space-y-1">
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      cn(
                        'block rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                        isActive ? 'bg-accent/10 text-accent' : 'text-slate-300 hover:bg-white/[0.04] hover:text-ink',
                      )
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </header>

      <DemoTourBar />

      <main id="main-content" className="flex-1">
        <Outlet />
      </main>

      <footer className="mt-16 border-t border-white/[0.06] bg-[#060a12]/70">
        <div className="mx-auto grid max-w-[1480px] gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr_1.1fr] lg:px-8">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-[12.5px] leading-relaxed text-muted">
              Don’t just learn concepts. Experience them. A virtual STEM laboratory where the mathematics is real, the visuals are live, and every explanation is grounded in computed measurements.
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted/60">Explore</p>
            <ul className="mt-3 space-y-2 text-[12.5px] text-muted">
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <Link to={item.to} className="transition-colors hover:text-ink">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted/60">Learn</p>
            <ul className="mt-3 space-y-2 text-[12.5px] text-muted">
              <li>
                <Link to="/about#architecture" className="transition-colors hover:text-ink">
                  How it works
                </Link>
              </li>
              <li>
                <Link to="/about#accuracy" className="transition-colors hover:text-ink">
                  Accuracy &amp; assumptions
                </Link>
              </li>
              <li>
                <Link to="/about#ai" className="transition-colors hover:text-ink">
                  Live AI vs Demo Mode
                </Link>
              </li>
              <li>
                <Link to="/about#limitations" className="transition-colors hover:text-ink">
                  Known limitations
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted/60">Inside the lab</p>
            <ul className="mt-3 space-y-2 text-[12.5px] text-muted">
              <li>{simulations.length} implemented simulations</li>
              <li>Unit-tested mathematical engines</li>
              <li>No account required</li>
              <li>Saved experiments stay in this browser</li>
            </ul>
            <p className="mt-4 text-[11px] leading-relaxed text-muted/60">No fabricated testimonials, user counts or performance statistics anywhere in this product.</p>
          </div>
        </div>
        <div className="border-t border-white/[0.05] px-4 py-4 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-[1480px] flex-col justify-between gap-2 text-[11px] text-muted/60 sm:flex-row">
            <span>© {new Date().getFullYear()} SimuVerse AI · Built for scientific inquiry.</span>
            <span className="font-mono">Physics · Mathematics · Artificial Intelligence</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
