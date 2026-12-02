// The two chart forms of the statistics pages (spec 12.3 ChartCard), drawn with Recharts.
// One series per chart, so no legend: the title names it. Two measures of different scale
// (rupees and orders) are never put on one chart. Colours come from the design tokens through
// "currentColor" and classes. Every chart has its numbers in a table next to it.
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card } from '../ui/Card.jsx';

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const tick = { fontSize: 12, className: 'fill-muted' };
const frame = 'text-brand [&_.recharts-cartesian-grid_line]:stroke-line';

export function ChartCard({ title, children }) {
  return (
    <Card className="min-w-0 space-y-3 p-4">
      <h2 className="font-heading text-lg font-bold text-ink">{title}</h2>
      {children}
    </Card>
  );
}

function Tip({ active, payload, label, format }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-input border border-line bg-surface px-3 py-2 text-sm shadow-modal">
      <p className="text-muted">{label}</p>
      <p className="font-semibold text-ink">{format(payload[0].value)}</p>
    </div>
  );
}

// data: [{ label, value }]
export function LineFigure({ data, format, whole = false }) {
  return (
    <div className={`h-64 ${frame}`}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tick={tick} tickLine={false} minTickGap={24} />
          <YAxis
            tick={tick}
            tickLine={false}
            axisLine={false}
            width={48}
            allowDecimals={!whole}
            tickFormatter={(v) => compact.format(v)}
          />
          <Tooltip isAnimationActive={false} content={<Tip format={format} />} />
          <Line
            type="linear"
            dataKey="value"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            // Few points: show them. Many: the line alone, the point appears on hover.
            dot={data.length <= 12 ? { r: 4, fill: 'currentColor', strokeWidth: 0 } : false}
            activeDot={{ r: 5, fill: 'currentColor' }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BarFigure({ data, format }) {
  return (
    <div className={frame} style={{ height: data.length * 40 + 16 }}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 72, bottom: 4, left: 0 }}>
          <XAxis type="number" hide domain={[0, 'dataMax']} />
          <YAxis
            type="category"
            dataKey="label"
            tick={tick}
            tickLine={false}
            axisLine={false}
            width={120}
            interval={0}
          />
          <Tooltip
            isAnimationActive={false}
            content={<Tip format={format} />}
            cursor={{ className: 'fill-canvas' }}
          />
          <Bar
            dataKey="value"
            fill="currentColor"
            barSize={18}
            radius={[0, 4, 4, 0]}
            isAnimationActive={false}
          >
            <LabelList
              dataKey="value"
              position="right"
              formatter={format}
              className="fill-ink"
              fontSize={12}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
