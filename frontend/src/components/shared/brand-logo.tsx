
import Link from "next/link";

interface BrandLogoProps {
  href?: string;
  compact?: boolean;
}

export function BrandLogo({
  href = "/",
  compact = false,
}: BrandLogoProps) {
  return (
    <Link
      href={href}
      aria-label="Enterprise Autonomous AI Analyst"
      className="inline-flex items-center gap-3"
    >
      <svg
        viewBox="0 0 44 44"
        fill="none"
        aria-hidden="true"
        className="size-10 shrink-0"
      >
        <rect
          width="44"
          height="44"
          rx="12"
          fill="var(--analyst-indigo)"
        />

        <path
          d="M10 32V23L16 19V32H10Z"
          fill="#C7D2FE"
        />

        <path
          d="M19 32V15L25 11V32H19Z"
          fill="#FFFFFF"
        />

        <path
          d="M28 32V19L34 15V32H28Z"
          fill="#C7D2FE"
        />
      </svg>

      {!compact && (
        <span className="flex flex-col leading-tight">
          <span className="text-sm font-bold tracking-tight">
            Enterprise AI
          </span>

          <span className="text-xs text-muted-foreground">
            Analyst Platform
          </span>
        </span>
      )}
    </Link>
  );
}
