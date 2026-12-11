interface StagePassLogoProps {
  className?: string;
}

/** Reusable StagePass brand lockup with ticket-SP monogram and wordmark. */
export function StagePassLogo({ className = "" }: StagePassLogoProps) {
  return (
    <span className={`group inline-flex items-center gap-2.5 ${className}`.trim()}>
      <svg
        viewBox="8 14 48 36"
        fill="none"
        aria-hidden="true"
        className="h-7 w-auto shrink-0 transition-all duration-200 group-hover:scale-105 group-hover:drop-shadow-[0_0_8px_rgba(229,83,94,0.45)]"
      >
        <path
          d="M14 17H50A4 4 0 0 1 54 21V27.5A4.5 4.5 0 0 0 54 36.5V43A4 4 0 0 1 50 47H14A4 4 0 0 1 10 43V36.5A4.5 4.5 0 0 0 10 27.5V21A4 4 0 0 1 14 17Z"
          stroke="#E5535E"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M30.5 25.5C29 23.5 22 23.5 21.5 27.5C21 31.5 31 32 30.5 36.5C30 40.5 22.5 40.5 20.5 38"
          stroke="#E5535E"
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M33.5 40V24H39C42.5 24 43.5 26 43.5 28.25C43.5 30.5 42.5 32.5 39 32.5H33.5"
          stroke="#E5535E"
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="text-white font-semibold tracking-[0.18em] uppercase text-[15px] sm:text-base">
        STAGEPASS
      </span>
    </span>
  );
}
