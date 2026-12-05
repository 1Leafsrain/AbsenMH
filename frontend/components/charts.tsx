/** Small dependency-free charts. Every mark has a hover title and the numbers are also available as text. */

export interface Series {
  name: string;
  color: string;
  values: number[];
}

export function LineChart({ labels, series, max = 1250, step = 250 }: { labels: string[]; series: Series[]; max?: number; step?: number }) {
  const x = (index: number) => 92 + (index * 610) / Math.max(1, labels.length - 1);
  const y = (value: number) => 176 - (value / max) * 158;
  const ticks = Array.from({ length: max / step + 1 }, (_, index) => index * step);
  return (
    <figure className="min-w-0">
      <figcaption className="flex justify-center gap-5 text-xs font-medium">
        {series.map((item) => (
          <span key={item.name} className="flex items-center gap-2">
            <span aria-hidden className="size-3.5 rounded-full" style={{ background: item.color }} />
            {item.name}
          </span>
        ))}
      </figcaption>
      <svg viewBox="0 0 720 205" className="w-full" role="img" aria-label={`Grafik ${series.map((item) => item.name).join(' dan ')}`}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1="72" x2="710" y1={y(tick)} y2={y(tick)} stroke="#dde6f5" strokeDasharray={tick ? '3 4' : undefined} />
            <text x="52" y={y(tick) + 4} textAnchor="end" fontSize="13" fill="#2b3b5c">
              {tick.toLocaleString('id-ID')}
            </text>
          </g>
        ))}
        <line x1="72" x2="72" y1="12" y2="176" stroke="#b9c6de" />
        {labels.map((label, index) => (
          <g key={label}>
            <line x1={x(index)} x2={x(index)} y1="176" y2="182" stroke="#b9c6de" />
            <text x={x(index)} y="200" textAnchor="middle" fontSize="13" fontWeight="600" fill="#1b2b4d">
              {label}
            </text>
          </g>
        ))}
        {series.map((item) => {
          const points = item.values.map((value, index) => `${x(index)},${y(value)}`).join(' ');
          return (
            <g key={item.name}>
              <polygon points={`${x(0)},176 ${points} ${x(item.values.length - 1)},176`} fill={item.color} fillOpacity="0.07" />
              <polyline points={points} fill="none" stroke={item.color} strokeWidth="2.5" />
              {item.values.map((value, index) => (
                <circle key={labels[index]} cx={x(index)} cy={y(value)} r="6" fill={item.color} stroke="#fff" strokeWidth="1.5">
                  <title>{`${item.name}, ${labels[index]}: ${value.toLocaleString('id-ID')}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>
      <table className="sr-only">
        <thead>
          <tr>
            <th>Bulan</th>
            {series.map((item) => <th key={item.name}>{item.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {labels.map((label, index) => (
            <tr key={label}>
              <th>{label}</th>
              {series.map((item) => <td key={item.name}>{item.values[index]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** The middle shows the first part's share unless `headline` says otherwise. */
export function Donut({ parts, caption, headline }: { parts: { label: string; value: number; color: string }[]; caption: string; headline?: string }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0) || 1;
  const shares = parts.map((part) => (part.value / total) * 100);
  const middle = headline ?? `${Math.round(shares[0])}%`;
  return (
    <div className="flex items-center justify-around gap-4">
      <svg viewBox="0 0 140 140" className="size-32 shrink-0" role="img" aria-label={`${middle} ${caption}`}>
        <g transform="rotate(-90 70 70)">
          {parts.map((part, index) =>
            part.value ? (
              <circle
                key={part.label}
                cx="70"
                cy="70"
                r="58"
                fill="none"
                stroke={part.color}
                strokeWidth="14"
                pathLength="100"
                strokeDasharray={`${Math.max(shares[index] - 0.7, 0.5)} 100`}
                strokeDashoffset={-shares.slice(0, index).reduce((sum, share) => sum + share, 0)}
              >
                <title>{`${part.label}: ${part.value}`}</title>
              </circle>
            ) : null,
          )}
        </g>
        <text x="70" y="70" textAnchor="middle" fontSize="28" fontWeight="800" fill="#0f2447">{middle}</text>
        <text x="70" y="90" textAnchor="middle" fontSize="14" fill="#0f2447">{caption}</text>
      </svg>
      <ul className="grid min-w-28 gap-2.5 text-[0.8rem]">
        {parts.map((part) => (
          <li key={part.label} className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
            <span aria-hidden className="size-3 rounded-full" style={{ background: part.color }} />
            {part.label}
            <b className="pl-4">{part.value}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

const barColors = ['#0f6df2', '#4fbd8b', '#f89a38', '#7e5be0'];

/** Bars from zero. Without `max` the scale ends at the next multiple of 4, so every tick is a whole number. */
export function Bars({ items, max: fixed, suffix = '' }: { items: { label: string; value: number }[]; max?: number; suffix?: string }) {
  const max = fixed ?? Math.max(4, Math.ceil(Math.max(0, ...items.map((item) => item.value)) / 4) * 4);
  // More bars than colors: stay with one color instead of repeating them.
  const colorOf = (index: number) => barColors[items.length > barColors.length ? 0 : index];
  return (
    <div className="flex gap-2 overflow-x-auto pt-4">
      <ul aria-hidden className="flex h-28 flex-col justify-between text-[0.72rem] font-medium">
        {[1, 0.75, 0.5, 0.25, 0].map((share) => (
          <li key={share} className="leading-none">{`${Math.round(max * share)}${suffix}`}</li>
        ))}
      </ul>
      <div className="relative min-w-0 flex-1">
        <div aria-hidden className="absolute inset-x-0 top-1 flex h-[6.5rem] flex-col justify-between">
          {[0, 1, 2, 3, 4].map((line) => <span key={line} className="border-t border-[#e3eaf7]" />)}
        </div>
        <ul className="relative flex justify-around gap-3">
          {items.map((item, index) => (
            <li key={item.label} className="flex min-w-12 flex-1 flex-col items-center gap-1.5">
              <div className="relative h-28 w-full max-w-14">
                <span
                  title={`${item.label}: ${item.value}${suffix}`}
                  className="absolute inset-x-0 bottom-1 rounded-t"
                  style={{ height: `${(item.value / max) * 6.5}rem`, background: colorOf(index) }}
                />
                <b className="absolute inset-x-0 text-center text-xs" style={{ bottom: `calc(${(item.value / max) * 6.5}rem + 0.35rem)` }}>
                  {item.value}{suffix}
                </b>
              </div>
              <span className="text-[0.72rem] font-semibold whitespace-nowrap">{item.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
