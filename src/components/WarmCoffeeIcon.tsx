import React, { useId } from 'react';

interface WarmCoffeeIconProps {
  className?: string;
}

export const WarmCoffeeIcon: React.FC<WarmCoffeeIconProps> = ({ className = 'w-5 h-5' }) => {
  const uid = useId().replace(/:/g, '');
  const cupGradId = `pv-cup-${uid}`;
  const steamGradId = `pv-steam-${uid}`;
  const glowGradId = `pv-glow-${uid}`;

  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={cupGradId} x1="5" y1="10" x2="21" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="55%" stopColor="#FB7185" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id={steamGradId} x1="12" y1="2" x2="12" y2="9" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDA4AF" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
        <radialGradient id={glowGradId} cx="50%" cy="55%" r="50%">
          <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.36" />
          <stop offset="100%" stopColor="#F43F5E" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft ambient warmth halo */}
      <circle cx="13" cy="15.5" r="9.5" fill={`url(#${glowGradId})`} className="pv-coffee-glow" />

      {/* Three graceful rising steam ribbons */}
      <path
        d="M8.8 8.2C8.8 6.8 10 6.3 9.7 4.9C9.5 4.1 8.9 3.6 9.1 2.9"
        stroke={`url(#${steamGradId})`}
        strokeWidth="1.5"
        strokeLinecap="round"
        className="pv-steam-1"
      />
      <path
        d="M12.6 7.8C12.6 6.2 13.9 5.6 13.5 4C13.3 3.1 12.7 2.6 12.9 1.9"
        stroke={`url(#${steamGradId})`}
        strokeWidth="1.6"
        strokeLinecap="round"
        className="pv-steam-2"
      />
      <path
        d="M16.3 8.3C16.3 7 17.4 6.5 17.1 5.2C16.9 4.5 16.4 4.1 16.6 3.4"
        stroke={`url(#${steamGradId})`}
        strokeWidth="1.45"
        strokeLinecap="round"
        className="pv-steam-3"
      />

      {/* Sculpted cup body with warm gradient fill */}
      <path
        d="M5.5 11.2C5.5 10.54 6.04 10 6.7 10H18.3C18.96 10 19.5 10.54 19.5 11.2V15.4C19.5 19.04 16.54 22 12.9 22H12.1C8.46 22 5.5 19.04 5.5 15.4V11.2Z"
        fill={`url(#${cupGradId})`}
        fillOpacity="0.16"
        stroke={`url(#${cupGradId})`}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />

      {/* Rich crema rim highlight */}
      <path
        d="M7.6 12.1H17.4"
        stroke={`url(#${cupGradId})`}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />

      {/* Delicate rounded handle */}
      <path
        d="M19.5 12H21.1C22.48 12 23.6 13.12 23.6 14.5C23.6 15.88 22.48 17 21.1 17H19.4"
        stroke={`url(#${cupGradId})`}
        strokeWidth="1.75"
        strokeLinecap="round"
      />

      {/* Porcelain saucer arc */}
      <path
        d="M4.2 24.4C7.2 25.15 17.8 25.15 20.8 24.4"
        stroke={`url(#${cupGradId})`}
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
};
