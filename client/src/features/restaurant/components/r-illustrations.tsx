import type { FoodRequestItem, RestaurantInstitution } from '../types/r-types';

export function InstitutionCoverIllustration({
  variant,
  title,
}: {
  variant: RestaurantInstitution['coverVariant'];
  title: string;
}) {
  const accent = variant === 'old-age-home' ? '#B85F38' : '#3A2016';
  return (
    <div
      role="img"
      aria-label={`${title} illustration`}
      className="relative flex h-44 w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#F2D9C9] via-[#E9B68F]/55 to-[#F6E8DF] sm:h-52"
    >
      <svg
        viewBox="0 0 360 160"
        className="h-full w-full max-w-md"
        aria-hidden="true"
      >
        <circle cx="52" cy="36" r="22" fill="#FCF4EE" opacity="0.7" />
        <path d="M0 135 Q90 112 180 128 T360 124 L360 160 L0 160 Z" fill="#EBD4C6" />
        <rect x="85" y="54" width="190" height="82" rx="10" fill="#FCF4EE" stroke="#3A2016" strokeWidth="2.5" />
        <polygon points="75,56 180,22 285,56" fill={accent} />
        <rect x="164" y="92" width="32" height="44" rx="4" fill="#E9B68F" stroke="#3A2016" strokeWidth="2" />
        <rect x="106" y="72" width="28" height="24" rx="4" fill="#F6E8DF" stroke="#3A2016" strokeWidth="2" />
        <rect x="226" y="72" width="28" height="24" rx="4" fill="#F6E8DF" stroke="#3A2016" strokeWidth="2" />
        <circle cx="56" cy="116" r="18" fill="#B85F38" opacity="0.85" />
        <rect x="54" y="124" width="4" height="14" fill="#3A2016" />
        <circle cx="304" cy="116" r="18" fill="#B85F38" opacity="0.85" />
        <rect x="302" y="124" width="4" height="14" fill="#3A2016" />
      </svg>
    </div>
  );
}

export function FoodRequestIllustration({
  variant,
  title,
}: {
  variant: FoodRequestItem['imageVariant'];
  title: string;
}) {
  const garnishColor = variant === 'dry-rations' ? '#3A2016' : '#B85F38';
  return (
    <div
      role="img"
      aria-label={`${title} illustration`}
      className="relative flex h-44 w-full items-center justify-center overflow-hidden rounded-[18px] border border-[#EBD4C6] bg-gradient-to-br from-[#FCF4EE] via-[#F2D9C9]/70 to-[#E9B68F]/45 sm:h-52"
    >
      <svg viewBox="0 0 280 150" className="h-full w-full max-w-xs" aria-hidden="true">
        <ellipse cx="140" cy="126" rx="92" ry="12" fill="#EBD4C6" />
        <path
          d="M66 76 C66 114, 214 114, 214 76 Z"
          fill="#FCF4EE"
          stroke="#3A2016"
          strokeWidth="2.5"
        />
        <ellipse
          cx="140"
          cy="76"
          rx="74"
          ry="16"
          fill="#E9B68F"
          stroke="#3A2016"
          strokeWidth="2.5"
        />
        <circle cx="118" cy="74" r="11" fill="#FCF4EE" />
        <circle cx="144" cy="70" r="13" fill={garnishColor} opacity="0.85" />
        <circle cx="166" cy="76" r="10" fill="#FCF4EE" />
        <path d="M112 48 Q106 38 114 28" fill="none" stroke="#B85F38" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M140 44 Q134 34 142 24" fill="none" stroke="#B85F38" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M168 48 Q162 38 170 28" fill="none" stroke="#B85F38" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    </div>
  );
}
