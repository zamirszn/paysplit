import { cn } from "@/lib/utils";

const TONES = {
  brand: {
    circle: "fill-[#33A7F5]",
    slash: "stroke-white",
    wordmark: "text-foreground",
  },
  dark: {
    circle: "fill-[#171918]",
    slash: "stroke-white",
    wordmark: "text-[#171918]",
  },
  light: {
    circle: "fill-white",
    slash: "stroke-[#33A7F5]",
    wordmark: "text-white",
  },
} as const;

export type LogoMarkProps = {
  className?: string;
  circleClassName?: string;
  slashClassName?: string;
  /** When provided, the mark is exposed as an image with this accessible name. */
  title?: string;
};

/** The circular PaySplit mark: a filled disc with a diagonal slash. */
export function LogoMark({
  className,
  circleClassName = "fill-[#33A7F5]",
  slashClassName = "stroke-white",
  title,
}: LogoMarkProps) {
  return (
    <svg
      viewBox="0 0 28 28"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={cn("size-7 shrink-0", className)}
    >
      <circle cx="14" cy="14" r="13" className={circleClassName} />
      <path
        d="M7.5 20.5 20.5 7.5"
        fill="none"
        strokeLinecap="round"
        className={cn("stroke-[2.4]", slashClassName)}
      />
    </svg>
  );
}

export function Logo({
  className,
  tone = "brand",
  showWordmark = true,
  iconClassName,
  wordmarkClassName,
}: {
  className?: string;
  tone?: keyof typeof TONES;
  showWordmark?: boolean;
  iconClassName?: string;
  wordmarkClassName?: string;
}) {
  const palette = TONES[tone];

  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark
        className={cn("size-[30px]", iconClassName)}
        circleClassName={palette.circle}
        slashClassName={palette.slash}
        title={showWordmark ? undefined : "PaySplit"}
      />
      {showWordmark ? (
        <span
          className={cn(
            "text-[20px] font-semibold leading-none tracking-[-0.02em]",
            palette.wordmark,
            wordmarkClassName,
          )}
        >
          PaySplit
        </span>
      ) : null}
    </span>
  );
}
