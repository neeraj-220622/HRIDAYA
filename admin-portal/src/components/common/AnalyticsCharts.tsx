import { useState } from 'react';

export interface TrendPoint {
  label: string;
  count: number;
}

export function TrendAreaChart({
  data,
  height = 170,
}: {
  data: TrendPoint[];
  height?: number;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return null;
  }

  const width = 460;
  const padX = 28;
  const padTop = 18;
  const padBottom = 26;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBottom;
  const maxVal = Math.max(...data.map((d) => d.count), 1);

  const coords = data.map((d, idx) => {
    const x =
      data.length === 1
        ? padX + chartW / 2
        : padX + (idx / (data.length - 1)) * chartW;
    const y = padTop + chartH - (d.count / maxVal) * chartH;
    return { x, y, ...d };
  });

  const linePath = coords
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
    padTop + chartH
  ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`;

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="Donation activity trend chart"
      >
        <defs>
          <linearGradient id="hridayaTrendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#B85F38" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#B85F38" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((ratio) => {
          const y = padTop + chartH * (1 - ratio);
          return (
            <line
              key={ratio}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="#EBD4C6"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
          );
        })}

        <path d={areaPath} fill="url(#hridayaTrendFill)" />
        <path
          d={linePath}
          fill="none"
          stroke="#B85F38"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {coords.map((p, idx) => {
          const active = hoveredIdx === idx;
          return (
            <g
              key={p.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <circle
                cx={p.x}
                cy={p.y}
                r={active ? 6 : 4}
                fill={active ? '#3A2016' : '#FCF4EE'}
                stroke="#B85F38"
                strokeWidth="2.5"
              />
              {active && (
                <g>
                  <rect
                    x={p.x - 24}
                    y={Math.max(2, p.y - 28)}
                    width="48"
                    height="20"
                    rx="10"
                    fill="#3A2016"
                  />
                  <text
                    x={p.x}
                    y={Math.max(15, p.y - 14)}
                    textAnchor="middle"
                    fill="#FCF4EE"
                    fontSize="10"
                    fontWeight="700"
                  >
                    {p.count}
                  </text>
                </g>
              )}
              <text
                x={p.x}
                y={height - 6}
                textAnchor="middle"
                fill="#8A6A5C"
                fontSize="10"
                fontWeight="600"
              >
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export interface DonutSlice {
  label: string;
  count: number;
  color: string;
}

export function DonutBreakdownChart({
  slices,
  centerLabel = 'Total',
}: {
  slices: DonutSlice[];
  centerLabel?: string;
}) {
  const total = slices.reduce((sum, s) => sum + s.count, 0);
  const size = 136;
  const stroke = 18;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative flex h-[136px] w-[136px] shrink-0 items-center justify-center">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          role="img"
          aria-label="Verification status breakdown donut chart"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#F2D9C9"
            strokeWidth={stroke}
          />
          {total > 0 &&
            slices.map((slice) => {
              const fraction = slice.count / total;
              const dash = fraction * circumference;
              const offset = -cumulative * circumference;
              cumulative += fraction;
              return (
                <circle
                  key={slice.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth={stroke}
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={offset}
                  strokeLinecap="butt"
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-display text-2xl text-[#2B1A12]">{total}</span>
          <span className="text-[10px] font-semibold text-[#8A6A5C] uppercase">
            {centerLabel}
          </span>
        </div>
      </div>

      <ul className="w-full space-y-2 text-xs">
        {slices.map((s) => {
          const pct = total > 0 ? Math.round((s.count / total) * 100) : 0;
          return (
            <li key={s.label} className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-[#3A2016]">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: s.color }}
                />
                {s.label}
              </span>
              <span className="font-semibold text-[#2B1A12]">
                {s.count}{' '}
                <span className="font-normal text-[#8A6A5C]">({pct}%)</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
