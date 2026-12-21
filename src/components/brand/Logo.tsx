import { cn } from '@/lib/utils';

// The TogetherPlan mark: a heart with a tick in it, for a couple and their checklist.
// The same drawing is in src/app/icon.svg (browser tab), the app icons in public/icons and docs/logo.
const HEART = 'M32 54C12 40 6 28 10 20C14 11 26 10 32 19C38 10 50 11 54 20C58 28 52 40 32 54Z';
const CHECK = 'M21.5 32.5L29 40L43 25.5';

interface LogoMarkProps {
  className?: string;
  /** Read out by screen readers. Leave empty when the name is written next to the mark. */
  title?: string;
}

export function LogoMark({ className, title }: LogoMarkProps) {
  return (
    <svg
      viewBox="8 12 48 43"
      className={cn('h-8 w-auto shrink-0', className)}
      role={title ? 'img' : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <path d={HEART} fill="#E4677C" />
      <path
        d={CHECK}
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={5.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface LogoProps {
  className?: string;
  markClassName?: string;
  textClassName?: string;
}

/** The mark with the name beside it: "Together" in the text colour, "Plan" in rose italics. */
export function Logo({ className, markClassName, textClassName }: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark className={markClassName} />
      <span className={cn('font-headline text-2xl font-bold leading-none tracking-tight text-foreground', textClassName)}>
        Together<span className="italic text-primary">Plan</span>
      </span>
    </span>
  );
}
