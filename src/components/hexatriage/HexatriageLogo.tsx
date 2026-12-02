import { useId } from 'react';

interface HexatriageLogoProps {
  size?: number;
  className?: string;
}

export function HexatriageLogo({ size = 28, className = '' }: HexatriageLogoProps) {
  const gradId = useId();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="3" x2="32" y2="33" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7C3AED" />
          <stop offset="55%" stopColor="#06B6D4" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>
      </defs>

      {/* Outer interlocking hexagonal segments */}
      <path
        d="M18 2.5L29.8 9.3V15.4L26.2 13.3V11.3L18 6.6L9.8 11.3V15.4L6.2 17.5V9.3L18 2.5Z"
        fill={`url(#${gradId})`}
      />
      <path
        d="M6.2 20.6L9.8 18.5V24.7L18 29.4L26.2 24.7V20.6L29.8 18.5V26.7L18 33.5L6.2 26.7V20.6Z"
        fill={`url(#${gradId})`}
        fillOpacity="0.88"
      />

      {/* Inner "H" core node */}
      <path
        d="M13 12.2H15.8V16.6H20.2V12.2H23V23.8H20.2V19.3H15.8V23.8H13V12.2Z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
}
