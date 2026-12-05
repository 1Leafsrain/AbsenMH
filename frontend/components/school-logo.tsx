import { GraduationCap } from 'lucide-react';
import { branding } from '@/lib/branding';
import { cn } from '@/lib/utils';

export function SchoolLogo({ code, className }: { code?: string; className?: string }) {
  const logo = code ? branding[code]?.logo : undefined;
  if (logo) {
    // eslint-disable-next-line @next/next/no-img-element -- small local artwork, no optimisation needed
    return <img src={logo} alt="" className={cn('size-16 shrink-0 object-contain', className)} />;
  }
  return (
    <span aria-hidden className={cn('grid size-14 shrink-0 place-items-center rounded-full border-2 border-gold bg-white/10 text-gold', className)}>
      <GraduationCap className="size-7" />
    </span>
  );
}
