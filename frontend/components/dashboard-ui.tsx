import { ArrowRight, ArrowUp, ChevronDown, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const banners = {
  admin: {
    box: 'bg-[#0a2355] lg:min-h-[13.05rem] lg:pl-[5.6rem]',
    art: 'md:w-[57%] md:[mask-image:linear-gradient(to_right,transparent,black_12%)]',
    name: 'lg:text-[3.1rem]',
    motto: 'max-w-[24rem] lg:text-[1.15rem]',
  },
  student: {
    box: 'bg-[#0a2761] lg:min-h-[12.1rem] lg:pl-[4.9rem]',
    art: 'md:w-[66%] md:[mask-image:linear-gradient(to_right,transparent,black_14%)]',
    name: 'italic lg:text-[2.9rem]',
    motto: 'max-w-[23rem] italic lg:text-[1.1rem]',
  },
  teacher: {
    box: 'bg-gradient-to-r from-[#08296b] to-[#1b57ad] lg:min-h-[11.5rem] lg:pl-[4.6rem]',
    art: 'md:w-[61%] md:[mask-image:linear-gradient(to_right,transparent,black_30%)]',
    name: 'lg:text-[2.75rem]',
    motto: 'max-w-[32rem] font-semibold italic lg:text-[1.1rem]',
  },
  plain: { box: 'bg-navy', art: '', name: '', motto: 'max-w-md italic' },
} as const;

export function Banner({
  variant = 'plain',
  greeting,
  name,
  motto,
  image,
}: {
  variant?: keyof typeof banners;
  greeting: string;
  name: string;
  motto?: string | null;
  image?: string;
}) {
  const look = banners[variant];
  return (
    <section className={cn('relative isolate flex flex-col justify-center overflow-hidden rounded-2xl px-6 py-6 text-white shadow-sm lg:py-4', look.box)}>
      {variant === 'plain' ? null : image ? (
        // eslint-disable-next-line @next/next/no-img-element -- local artwork used as decoration
        <img src={image} alt="" className={cn('absolute inset-y-0 right-0 -z-10 h-full w-full object-cover object-right opacity-25 md:opacity-100', look.art)} />
      ) : (
        <BuildingArt />
      )}
      <Stripes variant={variant} />
      <p className="font-script text-2xl leading-tight text-gold lg:text-[2.35rem]">{greeting}</p>
      <h1 className={cn('max-w-[36rem] text-3xl leading-[1.15] font-extrabold', look.name)}>{name}</h1>
      {motto && <p className={cn('mt-1.5 text-sm leading-snug', look.motto)}>“{motto}”</p>}
    </section>
  );
}

/** Diagonal ribbons in the lower left corner of the banner. */
function Stripes({ variant }: { variant: keyof typeof banners }) {
  if (variant === 'plain') return null;
  const base = 'pointer-events-none absolute bottom-0 left-0 hidden lg:block';
  if (variant === 'admin') {
    return (
      <svg aria-hidden viewBox="0 0 84 164" className={cn(base, 'h-[10.25rem] w-[5.25rem]')}>
        <path d="M0 0 L84 164 L64 164 L0 38 Z" fill="#f7c531" />
      </svg>
    );
  }
  if (variant === 'student') {
    return (
      <svg aria-hidden viewBox="0 0 52 110" className={cn(base, 'h-[6.9rem] w-[3.25rem]')}>
        <path d="M0 0 L52 110 L36 110 L0 34 Z" fill="#f7c531" />
      </svg>
    );
  }
  return (
    <svg aria-hidden viewBox="0 0 64 70" className={cn(base, 'h-[4.4rem] w-16')}>
      <path d="M0 0 L64 70 L46 70 L0 20 Z" fill="#1668e0" />
      <path d="M0 20 L46 70 L26 70 L0 42 Z" fill="#f7c531" />
    </svg>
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
  blue: { solid: '#0f6df2', soft: '#e4eefe', square: '#1668e8', ink: '#1150c0' },
  green: { solid: '#0e9a5c', soft: '#ddf4e8', square: '#4cb88a', ink: '#0a7344' },
  orange: { solid: '#f7a30c', soft: '#fdefdc', square: '#f79a4e', ink: '#a85f00' },
  purple: { solid: '#6d28d9', soft: '#ebe3fc', square: '#8468dc', ink: '#5b21b6' },
} as const;
export type Tone = keyof typeof tones;

export interface Trend {
  value?: ReactNode;
  trend?: string;
  /** `up` is green, `warn` an orange arrow up, `flat` an arrow to the right. */
  direction?: string;
}

/** A card without `value` belongs to a feature that does not exist yet; it never shows a made-up number. */
export function StatCard({
  label,
  value,
  trend,
  direction,
  note,
  icon: Icon,
  filled,
  tone,
  href,
  square,
}: Trend & {
  label: string;
  note?: string;
  icon: LucideIcon;
  /** Solid glyph, for icons made of closed shapes. */
  filled?: boolean;
  tone: Tone;
  href?: string;
  /** Teacher dashboard: tinted card with a rounded square icon. */
  square?: boolean;
}) {
  const color = tones[tone];
  const Arrow = direction === 'up' || direction === 'warn' ? ArrowUp : ArrowRight;
  const body = (
    <div
      className={cn('relative isolate flex h-full min-h-[6.15rem] items-center gap-5 overflow-hidden rounded-xl border border-white px-6 py-2.5 shadow-sm', square && 'min-h-[6.45rem]', href && 'transition-shadow hover:shadow-md')}
      style={{ background: square ? color.soft : `linear-gradient(105deg, #fff 45%, ${color.soft})` }}
    >
      {!square && (
        <>
          <Icon aria-hidden className="absolute top-1/2 right-4 -z-10 size-20 -translate-y-1/2 opacity-[0.07]" style={{ color: color.solid }} />
          <svg aria-hidden viewBox="0 0 300 20" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 -z-10 h-4 w-full">
            <path d="M0 14 C 60 0, 120 22, 190 10 S 270 6, 300 12 V20 H0 Z" fill={color.solid} fillOpacity="0.1" />
          </svg>
        </>
      )}
      <span
        className={cn('grid shrink-0 place-items-center text-white', square ? 'size-[4.35rem] rounded-2xl' : 'size-[4.55rem] rounded-full')}
        style={{ background: square ? color.square : color.solid }}
      >
        <Icon aria-hidden className="size-9" strokeWidth={2.2} fill={filled ? 'currentColor' : 'none'} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[0.95rem] font-semibold">{label}</p>
        {value === undefined ? (
          <p className="text-sm text-muted-foreground">Segera hadir</p>
        ) : (
          <div className="flex items-end justify-between gap-2">
            <p className="truncate text-[1.85rem] leading-tight font-extrabold">{value}</p>
            {trend && (
              <p
                className={cn(
                  'flex items-center gap-1 pb-1 text-sm font-semibold whitespace-nowrap',
                  direction === 'up' ? 'text-[#15803d]' : square && direction !== 'warn' ? 'text-[#55678a]' : 'text-[#c26a00]',
                )}
              >
                <Arrow aria-hidden className="size-4" strokeWidth={3} /> {trend}
              </p>
            )}
          </div>
        )}
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function StatRow({ children }: { children: ReactNode }) {
  return <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;
}

export function MoreLink({ href, label = 'Lihat Semua', className }: { href: string; label?: string; className?: string }) {
  return (
    <Link href={href} className={cn('flex items-center gap-1.5 text-[0.82rem] font-semibold whitespace-nowrap text-[#1257d6] hover:underline', className)}>
      {label} <ArrowRight aria-hidden className="size-4" strokeWidth={2.5} />
    </Link>
  );
}

/** Looks like the period selector in the design; there is only one period to show. */
export function Period({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('flex items-center gap-3 rounded-full border bg-card px-4 py-1 text-[0.82rem] font-semibold whitespace-nowrap shadow-xs', className)}>
      {children} <ChevronDown aria-hidden className="size-4" strokeWidth={3} />
    </span>
  );
}

export function Widget({
  title,
  icon: Icon,
  iconClass = 'text-[#1550b0]',
  more,
  action,
  navy,
  className,
  children,
}: {
  title: string;
  icon: LucideIcon;
  iconClass?: string;
  more?: ReactNode;
  action?: ReactNode;
  /** Teacher dashboard: dark header bar. */
  navy?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn('flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-sm', !navy && 'gap-2 px-4 pt-3 pb-2.5', className)}>
      <header className={cn('flex items-center gap-3', navy && 'min-h-[2.85rem] bg-[#0e2d68] px-4 text-white')}>
        <Icon aria-hidden className={cn('size-6 shrink-0', navy ? 'text-white' : iconClass)} strokeWidth={2.4} />
        <h2 className="mr-auto min-w-0 text-[1.08rem] leading-tight font-bold sm:truncate">{title}</h2>
        {action}
        {more}
      </header>
      <div className={cn('flex min-h-0 flex-1 flex-col', navy && 'px-4 py-1.5')}>{children}</div>
    </section>
  );
}

export function ComingSoon({ children = 'Fitur ini belum tersedia.' }: { children?: ReactNode }) {
  return (
    <div className="grid min-h-28 flex-1 place-items-center rounded-xl border border-dashed bg-muted/50 px-3 py-4 text-center">
      <div>
        <p className="text-sm font-semibold">Segera hadir</p>
        <p className="text-xs text-muted-foreground">{children}</p>
      </div>
    </div>
  );
}

export function QuickAccess({ items, columns }: { items: { label: string; icon: LucideIcon; href: string; tone?: Tone }[]; columns: 4 | 5 }) {
  return (
    <ul className={cn('grid flex-1 grid-cols-3 gap-2', columns === 5 ? 'sm:grid-cols-5' : 'sm:grid-cols-4')}>
      {items.map(({ label, icon: Icon, href, tone }) => {
        const color = tone ? tones[tone] : tones.blue;
        return (
          <li key={label}>
            <Link
              href={href}
              className="flex h-full min-h-[4.5rem] flex-col items-center justify-center gap-1 rounded-xl border border-white p-1.5 text-center text-[0.76rem] leading-tight font-semibold shadow-sm hover:ring-2 hover:ring-ring"
              style={{ background: color.soft }}
            >
              <Icon aria-hidden className="size-7" strokeWidth={2.2} style={{ color: color.ink }} />
              <span className="max-w-[5.5rem]">{label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function Timeline({ items }: { items: { id: string; text: string; time: string; tag?: string; tone: Tone }[] }) {
  return (
    <ul>
      {items.map((item, index) => (
        <li key={item.id} className="relative flex items-start gap-5 pb-4 pl-1 last:pb-0">
          {index < items.length - 1 && <span aria-hidden className="absolute top-4 -bottom-1 left-[0.69rem] w-0.5 bg-[#c9d6ee]" />}
          <span aria-hidden className="relative mt-1 size-4 shrink-0 rounded-full" style={{ background: tones[item.tone].solid }} />
          <div className="mr-auto min-w-0 leading-snug">
            <p className="text-[0.9rem] font-semibold">{item.text}</p>
            <p className="text-[0.78rem] text-muted-foreground">{item.time}</p>
          </div>
          {item.tag && (
            <span className="rounded-full px-4 py-1 text-[0.78rem] font-semibold" style={{ background: tones[item.tone].soft, color: tones[item.tone].ink }}>
              {item.tag}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function AgendaList({ items }: { items: { id: string; day: string; month: string; title: string; detail: string }[] }) {
  return (
    <ul className={cn('grid flex-1 gap-1.5', items.length > 2 ? 'content-between' : 'content-start')}>
      {items.map((item) => (
        <li key={item.id} className="flex items-center gap-4">
          <p className="grid w-14 shrink-0 justify-items-center rounded-lg bg-[#e6eefd] py-1 leading-[1.1] text-[#1257d6]">
            <span className="text-[1.15rem] font-extrabold">{item.day}</span>
            <span className="text-xs font-bold">{item.month}</span>
          </p>
          <div className="min-w-0 leading-snug">
            <p className="truncate text-[0.88rem] font-bold">{item.title}</p>
            <p className="truncate text-[0.76rem]">{item.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
