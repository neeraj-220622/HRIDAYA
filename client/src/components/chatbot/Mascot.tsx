import { useEffect, useState } from 'react';
import type { MascotExpression } from './chatbot.types';

export interface MascotProps {
  expression: MascotExpression;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASS: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-9 w-9',
  md: 'h-14 w-14',
  lg: 'h-16 w-16',
};

export function Mascot({
  expression,
  size = 'md',
  className = '',
}: MascotProps) {
  const [isBlinking, setIsBlinking] = useState(false);

  // Occasional natural blinking in IDLE / HAPPY states
  useEffect(() => {
    if (expression !== 'IDLE' && expression !== 'HAPPY') {
      setIsBlinking(false);
      return;
    }

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const intervalId = setInterval(() => {
      setIsBlinking(true);
      timeoutId = setTimeout(() => {
        setIsBlinking(false);
      }, 160);
    }, 4200);

    return () => {
      clearInterval(intervalId);
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [expression]);

  const wrapperAnimClass =
    expression === 'IDLE' || expression === 'HAPPY'
      ? 'hridaya-mascot-float'
      : expression === 'LAUGHING'
        ? 'hridaya-mascot-laugh'
        : expression === 'LISTENING'
          ? 'hridaya-mascot-listen'
          : expression === 'THINKING'
            ? 'hridaya-mascot-think'
            : '';

  const glowColor =
    expression === 'ERROR'
      ? '#F4A28C'
      : expression === 'LISTENING'
        ? '#F6C49D'
        : '#E9B68F';

  const renderEyes = () => {
    if (expression === 'SLEEPING') {
      return (
        <g stroke={glowColor} strokeWidth="2.8" strokeLinecap="round" fill="none">
          <path d="M35 47 Q40 50 45 47" />
          <path d="M55 47 Q60 50 65 47" />
        </g>
      );
    }

    if (expression === 'WINK') {
      return (
        <g>
          <circle cx="40" cy="46" r="5.2" fill={glowColor} />
          <circle cx="41.5" cy="44.5" r="1.6" fill="#FCF4EE" opacity="0.7" />
          <path
            d="M55 46 Q60 41.5 65 46"
            stroke={glowColor}
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      );
    }

    if (expression === 'LAUGHING') {
      return (
        <g stroke={glowColor} strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M34.5 47 Q40 40.5 45.5 47" />
          <path d="M54.5 47 Q60 40.5 65.5 47" />
        </g>
      );
    }

    if (expression === 'ERROR') {
      return (
        <g>
          <circle cx="40" cy="46" r="4.5" fill={glowColor} />
          <circle cx="60" cy="46" r="4.5" fill={glowColor} />
          <path
            d="M34 39 L44 41"
            stroke={glowColor}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M66 39 L56 41"
            stroke={glowColor}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </g>
      );
    }

    if (isBlinking) {
      return (
        <g stroke={glowColor} strokeWidth="2.8" strokeLinecap="round">
          <line x1="35" y1="46" x2="45" y2="46" />
          <line x1="55" y1="46" x2="65" y2="46" />
        </g>
      );
    }

    const eyeRadius =
      expression === 'HAPPY'
        ? 5.4
        : expression === 'LISTENING'
          ? 5.6
          : 5.0;

    return (
      <g>
        <circle
          cx={expression === 'THINKING' ? 41.5 : 40}
          cy={expression === 'THINKING' ? 44.5 : 46}
          r={eyeRadius}
          fill={glowColor}
        />
        <circle
          cx={expression === 'THINKING' ? 61.5 : 60}
          cy={expression === 'THINKING' ? 44.5 : 46}
          r={eyeRadius}
          fill={glowColor}
        />
        <circle
          cx={expression === 'THINKING' ? 43 : 41.5}
          cy={expression === 'THINKING' ? 43 : 44.2}
          r="1.5"
          fill="#FCF4EE"
          opacity="0.75"
        />
        <circle
          cx={expression === 'THINKING' ? 63 : 61.5}
          cy={expression === 'THINKING' ? 43 : 44.2}
          r="1.5"
          fill="#FCF4EE"
          opacity="0.75"
        />
      </g>
    );
  };

  const renderMouth = () => {
    if (expression === 'SPEAKING') {
      return (
        <ellipse
          cx="50"
          cy="60"
          rx="5.5"
          ry="4.2"
          fill={glowColor}
          className="hridaya-mascot-speak-mouth"
        />
      );
    }

    if (expression === 'LAUGHING') {
      return (
        <path
          d="M41 57 Q50 67 59 57 Z"
          fill={glowColor}
          stroke={glowColor}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      );
    }

    if (expression === 'THINKING') {
      return (
        <path
          d="M45 60 Q50 58 55 60"
          stroke={glowColor}
          strokeWidth="2.8"
          strokeLinecap="round"
          fill="none"
        />
      );
    }

    if (expression === 'ERROR') {
      return (
        <path
          d="M43 62 Q50 57 57 62"
          stroke={glowColor}
          strokeWidth="2.8"
          strokeLinecap="round"
          fill="none"
        />
      );
    }

    if (expression === 'SLEEPING') {
      return (
        <circle cx="50" cy="60" r="2.2" fill={glowColor} opacity="0.85" />
      );
    }

    if (expression === 'HAPPY') {
      return (
        <path
          d="M41 57 Q50 65.5 59 57"
          stroke={glowColor}
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
        />
      );
    }

    return (
      <path
        d="M43 58 Q50 64 57 58"
        stroke={glowColor}
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
    );
  };

  return (
    <div
      className={`relative inline-flex select-none items-center justify-center ${SIZE_CLASS[size]} ${wrapperAnimClass} ${className}`}
      aria-hidden="true"
    >
      {/* Listening pulse ring */}
      {expression === 'LISTENING' && (
        <span className="hridaya-mascot-pulse pointer-events-none absolute inset-0 rounded-full border-2 border-[#B85F38]/60" />
      )}

      {/* Thinking dots badge */}
      {expression === 'THINKING' && (
        <span className="absolute -right-1 -top-1 flex items-center gap-0.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-1.5 py-0.5 shadow-xs">
          <span className="h-1 w-1 animate-bounce rounded-full bg-[#B85F38]" />
          <span className="h-1 w-1 animate-bounce rounded-full bg-[#B85F38] [animation-delay:120ms]" />
          <span className="h-1 w-1 animate-bounce rounded-full bg-[#B85F38] [animation-delay:240ms]" />
        </span>
      )}

      {/* Sleeping Zzz indicator */}
      {expression === 'SLEEPING' && (
        <span className="absolute -right-1 -top-1 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-1.5 py-0.5 text-[8px] font-bold leading-none text-[#8A6A5C] shadow-xs">
          zZ
        </span>
      )}

      <svg
        viewBox="0 0 100 100"
        className="h-full w-full drop-shadow-[0_6px_14px_rgba(43,26,18,0.22)]"
      >
        <defs>
          <linearGradient id="hridayaBotShell" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FCF4EE" />
            <stop offset="100%" stopColor="#F2DFD3" />
          </linearGradient>
          <linearGradient id="hridayaBotVisor" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#3A2016" />
            <stop offset="100%" stopColor="#23130D" />
          </linearGradient>
        </defs>

        {/* Headphone headband */}
        <path
          d="M19 49 C19 20, 81 20, 81 49"
          fill="none"
          stroke="#B85F38"
          strokeWidth="6.5"
          strokeLinecap="round"
        />

        {/* Left & right earcups */}
        <rect
          x="11"
          y="39"
          width="10"
          height="24"
          rx="5"
          fill="#3A2016"
          stroke="#E9B68F"
          strokeWidth="1.5"
        />
        <rect
          x="79"
          y="39"
          width="10"
          height="24"
          rx="5"
          fill="#3A2016"
          stroke="#E9B68F"
          strokeWidth="1.5"
        />

        {/* Rounded bot shell */}
        <rect
          x="20"
          y="23"
          width="60"
          height="58"
          rx="22"
          fill="url(#hridayaBotShell)"
          stroke="#D9B8A3"
          strokeWidth="2"
        />

        {/* Dark visor face */}
        <rect
          x="27"
          y="30"
          width="46"
          height="42"
          rx="15"
          fill="url(#hridayaBotVisor)"
        />

        {/* Subtle visor highlight */}
        <path
          d="M34 34 Q50 31.5 66 34"
          stroke="#FCF4EE"
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity="0.16"
          fill="none"
        />

        {/* Dynamic eyes & mouth */}
        {renderEyes()}
        {renderMouth()}

        {/* Headset boom microphone */}
        <path
          d="M84 56 Q83 70 67 70"
          fill="none"
          stroke="#B85F38"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <circle
          cx="65"
          cy="70"
          r="4.2"
          fill="#E9B68F"
          stroke="#3A2016"
          strokeWidth="1.2"
        />
      </svg>
    </div>
  );
}
