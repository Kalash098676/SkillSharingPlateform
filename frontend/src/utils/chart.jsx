import { useMemo } from 'react';
import { useTheme } from '../context/ThemeContext';

// Categorical palettes validated with the dataviz validator: fixed order, never cycled.
// Light: on white cards. Dark: same hues stepped for the dark card surface (#1F2937) — all checks pass.
export const SERIES_LIGHT = ['#7c3aed', '#0d9488', '#d97706', '#0284c7', '#db2777', '#4152a1'];
export const SERIES_DARK = ['#8b5cf6', '#0d9488', '#d97706', '#0ea5e9', '#ec4899', '#818cf8'];

/** Chart styling for the current light/dark theme (Recharts needs real colours, not CSS vars). */
export function useChartTheme() {
  const { chart, isDark } = useTheme();
  return useMemo(() => ({
    SERIES: isDark ? SERIES_DARK : SERIES_LIGHT,
    AXIS: { stroke: chart.axis, fontSize: 11, tickLine: false, axisLine: false },
    GRID: { stroke: chart.grid, strokeDasharray: '3 3', vertical: false },
    TOOLTIP: {
      contentStyle: { borderRadius: 12, border: `1px solid ${chart.tooltipBorder}`, background: chart.tooltipBg, boxShadow: '0 8px 24px rgba(15,23,42,.14)', fontSize: 12, color: chart.tooltipText },
      labelStyle: { fontWeight: 600, color: chart.tooltipText, marginBottom: 4 },
      itemStyle: { color: chart.tooltipText },
      cursor: { stroke: chart.cursor, strokeWidth: 1 },
    },
    CURSOR_FILL: { fill: chart.track },
    RING: chart.tooltipBg, // 2px surface ring on markers
    LEGEND: { fontSize: 12, color: chart.axis },
    // Legend labels in the text ink (the coloured dot carries the series identity).
    legendText: (value) => <span style={{ color: chart.tooltipText }}>{value}</span>,
  }), [chart, isDark]);
}

export const shortDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const shortMonth = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', year: '2-digit', timeZone: 'UTC' });
