import { ArrowRight, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { branding } from '@/lib/branding';
import { cn } from '@/lib/utils';

export function Banner({
  greeting,
  name,
  motto,
  code,
  art = true,
}: {
  greeting: string;
  name: string;
  motto?: string | null;
  code?: string;
  /** Narrow banners leave the picture out so the text stays readable. */
  art?: boolean;
}) {
  const image = code ? branding[code]?.banner : undefined;
  return (
    <section className="relative isolate overflow-hidden rounded-2xl bg-navy px-6 py-8 text-white shadow-sm sm:px-10 sm:py-10">
      {!art ? null : image ? (
        // eslint-disable-next-line @next/next/no-img-element -- local artwork used as decoration
        <img src={image} alt="" className="absolute inset-y-0 right-0 -z-10 h-full w-3/5 object-cover [mask-image:linear-gradient(to_right,transparent,black_40%)]" />
      ) : (
        <BuildingArt />
      )}
      <span aria-hidden className="absolute inset-y-0 -right-6 -z-10 hidden w-12 skew-x-[-30deg] bg-gold md:block" />
      <p className="font-script text-2xl text-gold sm:text-3xl">{greeting}</p>
      <h1 className="max-w-xl text-3xl leading-tight font-extrabold sm:text-4xl">{name}</h1>
      {motto && <p className="mt-2 max-w-md text-sm italic">“{motto}”</p>}
    </section>
  );
}

/** Placeholder shown until the school supplies a photo of its building. */
function BuildingArt() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 400 180"
      preserveAspectRatio="xMaxYMax slice"
      className="absolute inset-y-0 right-0 -z-10 hidden h-full w-2/5 [mask-image:linear-gradient(to_right,transparent,black_45%)] md:block"
    >
      <rect width="400" height="180" fill="#3f7fd0" />
      <rect x="60" y="60" width="300" height="120" fill="#e8eef8" />
      <rect x="170" y="35" width="80" height="145" fill="#f5f8fd" />
      <path d="M165 35 L210 10 L255 35 Z" fill="#c9d6ec" />
      {[75, 110, 145, 265, 300, 335].map((x) =>
        [75, 110, 145].map((y) => <rect key={`${x}-${y}`} x={x} y={y} width="20" height="22" fill="#2a5ea8" />),
      )}
      <rect x="195" y="135" width="30" height="45" fill="#0a2a5e" />
      <circle cx="35" cy="140" r="32" fill="#2f8f57" />
      <rect x="31" y="150" width="8" height="30" fill="#5b4326" />
    </svg>
  );
}

const tones = {
  blue: { card: 'from-white to-blue-50', icon: 'bg-blue-600' },
  green: { card: 'from-white to-emerald-50', icon: 'bg-emerald-600' },
  orange: { card: 'from-white to-amber-50', icon: 'bg-amber-500' },
  purple: { card: 'from-white to-violet-50', icon: 'bg-violet-600' },
} as const;
export type Tone = keyof typeof tones;

/** A card without `value` belongs to a feature that does not exist yet; it never shows a made-up number. */
export function StatCard({
  label,
  value,
  note,
  icon: Icon,
  tone,
  href,
}: {
  label: string;
  value?: ReactNode;
  note?: string;
  icon: LucideIcon;
  tone: Tone;
  href?: string;
}) {
  const body = (
    <div className={cn('flex h-full items-center gap-4 rounded-2xl border bg-gradient-to-br p-4 shadow-sm', tones[tone].card, href && 'hover:border-ring')}>
      <span className={cn('grid size-12 shrink-0 place-items-center rounded-full text-white', tones[tone].icon)}>
        <Icon aria-hidden className="size-6" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold">{label}</p>
        {value === undefined ? <p className="text-sm text-muted-foreground">Segera hadir</p> : <p className="text-2xl font-extrabold">{value}</p>}
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function StatRow({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;
}

export function Widget({
  title,
  icon: Icon,
  more,
  className,
  children,
}: {
  title: string;
  icon: LucideIcon;
  more?: { href: string; label: string };
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn('flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm', className)}>
      <header className="flex items-center gap-2">
        <Icon aria-hidden className="size-5 text-primary" />
        <h2 className="mr-auto font-bold">{title}</h2>
        {more && (
          <Link href={more.href} className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
            {more.label} <ArrowRight aria-hidden className="size-3" />
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}

export function ComingSoon({ children = 'Fitur ini belum tersedia.' }: { children?: ReactNode }) {
  return (
    <div className="grid flex-1 place-items-center rounded-xl border border-dashed bg-muted/50 px-3 py-6 text-center">
      <div>
        <p className="text-sm font-semibold">Segera hadir</p>
        <p className="text-xs text-muted-foreground">{children}</p>
      </div>
    </div>
  );
}

export function QuickAccess({ items }: { items: { label: string; icon: LucideIcon; href?: string }[] }) {
  const tile = 'flex h-full min-h-20 flex-col items-center justify-center gap-1 rounded-xl p-2 text-center text-xs font-semibold';
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {items.map(({ label, icon: Icon, href }) => (
        <li key={label}>
          {href ? (
            <Link href={href} className={cn(tile, 'bg-secondary text-secondary-foreground hover:bg-accent hover:ring-2 hover:ring-ring')}>
              <Icon aria-hidden className="size-6 text-primary" />
              {label}
            </Link>
          ) : (
            <span aria-disabled="true" className={cn(tile, 'bg-muted text-muted-foreground')}>
              <Icon aria-hidden className="size-6 opacity-50" />
              {label}
              <span className="text-[10px] font-normal">Segera</span>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

const barColors = ['bg-blue-600', 'bg-emerald-500', 'bg-amber-500', 'bg-violet-500'];

export function BarChart({ items }: { items: { id: string; label: string; value: number }[] }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <ul className="flex h-44 items-stretch justify-around gap-3 overflow-x-auto">
      {items.map((item, index) => (
        <li key={item.id} className="flex min-w-12 flex-1 flex-col items-center gap-1">
          <div className="flex w-full flex-1 flex-col items-center justify-end gap-1">
            <span className="text-xs font-bold">{item.value}</span>
            {/* Scaled to 85% so the number above the tallest bar stays inside the chart. */}
            <span aria-hidden className={cn('w-full max-w-12 rounded-t-md', barColors[index % barColors.length])} style={{ height: `${(item.value / max) * 85}%` }} />
          </div>
          <span className="text-xs font-medium whitespace-nowrap">{item.label}</span>
        </li>
      ))}
    </ul>
  );
}
