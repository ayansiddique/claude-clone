export function ClaudeLogo({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Claude Logo"
    >
      <g stroke="#D97757" strokeWidth="6.2" strokeLinecap="round">
        <line x1="50" y1="8" x2="50" y2="35" />
        <line x1="50" y1="65" x2="50" y2="92" />
        <line x1="8" y1="50" x2="35" y2="50" />
        <line x1="65" y1="50" x2="92" y2="50" />
        <line x1="20.3" y1="20.3" x2="39.4" y2="39.4" />
        <line x1="60.6" y1="60.6" x2="79.7" y2="79.7" />
        <line x1="79.7" y1="20.3" x2="60.6" y2="39.4" />
        <line x1="39.4" y1="60.6" x2="20.3" y2="79.7" />
        <line x1="33.9" y1="11.2" x2="43.8" y2="35.1" />
        <line x1="56.2" y1="64.9" x2="66.1" y2="88.8" />
        <line x1="11.2" y1="66.1" x2="35.1" y2="56.2" />
        <line x1="64.9" y1="43.8" x2="88.8" y2="33.9" />
      </g>
    </svg>
  );
}
