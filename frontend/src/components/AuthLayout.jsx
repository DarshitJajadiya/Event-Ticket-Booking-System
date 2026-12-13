import Logo from './Logo';

/**
 * Shell for the sign-in and sign-up pages: a single card on phones,
 * with a brand panel beside it from the lg breakpoint up.
 */
export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand-900 via-brand-700 to-brand-600 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Logo inverted />
        <div className="max-w-md">
          <p className="text-4xl font-bold leading-tight">Every event worth showing up for, booked in seconds.</p>
          <p className="mt-4 text-lg text-brand-100">
            Concerts, sports, conferences, workshops and more. Find what you love, pick your tickets, and cancel
            if plans change.
          </p>
        </div>
        <div className="pointer-events-none absolute -right-24 -bottom-24 size-96 rounded-full bg-accent-400/20 blur-3xl" aria-hidden="true" />
      </aside>

      <main className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-2 text-slate-600">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <p className="mt-6 text-center text-sm text-slate-600">{footer}</p>}
        </div>
      </main>
    </div>
  );
}
