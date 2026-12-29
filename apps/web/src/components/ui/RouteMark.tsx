export function RouteMark({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3.5 10h4.6c2.4 0 2.6-5 5-5h3.6M8.1 10c2.4 0 2.6 5 5 5h3.6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="3.5" cy="10" r="1.5" fill="currentColor" />
      <circle cx="16.7" cy="5" r="1.7" fill="currentColor" />
      <circle cx="16.7" cy="15" r="1.7" fill="currentColor" />
    </svg>
  );
}
