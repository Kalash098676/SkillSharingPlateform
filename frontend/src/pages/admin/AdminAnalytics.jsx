import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Table2, BarChart3 } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import PageHeader from '../../components/common/PageHeader';
import ErrorState from '../../components/common/ErrorState';
import Skeleton from '../../components/common/Skeleton';
import EmptyState from '../../components/common/EmptyState';
import { useChartTheme, shortMonth } from '../../utils/chart';
import { capitalize } from '../../utils/format';

function ChartCard({ title, subtitle, children, className = '' }) {
  return (
    <section className={`card p-5 ${className}`}>
      <h2 className="section-title">{title}</h2>
      {subtitle && <p className="text-xs text-navy-400">{subtitle}</p>}
      <div className="mt-4 h-64">{children}</div>
    </section>
  );
}


export default function AdminAnalytics() {
  const { AXIS, GRID, TOOLTIP, SERIES, CURSOR_FILL, RING, LEGEND, legendText } = useChartTheme();
  const [months, setMonths] = useState(6);
  const [tableView, setTableView] = useState(false);
  const { data, loading, error, refetch } = useFetch(`/admin/analytics?months=${months}`, [months]);

  if (error) return <ErrorState message={error} onRetry={refetch} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        subtitle="Registrations, exchange activity and skill demand over time."
        actions={
          <>
            <div className="inline-flex rounded-xl bg-lavender-100/70 p-1">
              {[3, 6, 12].map((m) => (
                <button key={m} onClick={() => setMonths(m)} className={`tab ${months === m ? 'tab-active' : ''}`}>{m} months</button>
              ))}
            </div>
            <button className="btn-secondary" onClick={() => setTableView((v) => !v)}>
              {tableView ? <><BarChart3 size={16} /> Charts</> : <><Table2 size={16} /> Table view</>}
            </button>
          </>
        }
      />

      {loading ? (
        <div className="grid gap-6 lg:grid-cols-2">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-80 rounded-2xl" />)}</div>
      ) : tableView ? (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead className="bg-lavender-50/60">
              <tr>{['Month', 'New users', 'Total users', 'Growth %', 'Exchanges created', 'Exchanges completed', 'Sessions completed'].map((h) => <th key={h} className="table-th">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-navy-50">
              {data.series.map((r) => (
                <tr key={r.month}>
                  <td className="table-td font-medium">{shortMonth(r.month)}</td>
                  <td className="table-td">{r.registrations}</td>
                  <td className="table-td">{r.totalUsers}</td>
                  <td className="table-td">{r.growthRate}%</td>
                  <td className="table-td">{r.exchangesCreated}</td>
                  <td className="table-td">{r.exchangesCompleted}</td>
                  <td className="table-td">{r.sessionsCompleted}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard title="New registrations per month" subtitle="Users who signed up in each month">
              <ResponsiveContainer>
                <BarChart data={data.series} margin={{ left: -20, right: 8 }}>
                  <CartesianGrid {...GRID} />
                  <XAxis dataKey="month" tickFormatter={shortMonth} {...AXIS} />
                  <YAxis allowDecimals={false} {...AXIS} />
                  <Tooltip {...TOOLTIP} cursor={CURSOR_FILL} labelFormatter={shortMonth} formatter={(v) => [v, 'New users']} />
                  <Bar dataKey="registrations" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Total users at month end" subtitle="Cumulative registered members (monthly growth rate in tooltip)">
              <ResponsiveContainer>
                <LineChart data={data.series} margin={{ left: -20, right: 8 }}>
                  <CartesianGrid {...GRID} />
                  <XAxis dataKey="month" tickFormatter={shortMonth} {...AXIS} />
                  <YAxis allowDecimals={false} {...AXIS} />
                  <Tooltip {...TOOLTIP} labelFormatter={shortMonth} formatter={(v, _n, item) => [`${v} (${item.payload.growthRate}% growth)`, 'Total users']} />
                  <Line type="linear" dataKey="totalUsers" stroke={SERIES[0]} strokeWidth={2} dot={{ r: 4, fill: SERIES[0], strokeWidth: 2, stroke: RING }} activeDot={{ r: 5 }} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Exchange activity per month" subtitle="Requests created vs. exchanges completed">
              <ResponsiveContainer>
                <LineChart data={data.series} margin={{ left: -20, right: 8 }}>
                  <CartesianGrid {...GRID} />
                  <XAxis dataKey="month" tickFormatter={shortMonth} {...AXIS} />
                  <YAxis allowDecimals={false} {...AXIS} />
                  <Tooltip {...TOOLTIP} labelFormatter={shortMonth} />
                  <Legend wrapperStyle={LEGEND} formatter={legendText} iconType="circle" iconSize={8} />
                  <Line name="Created" type="linear" dataKey="exchangesCreated" stroke={SERIES[0]} strokeWidth={2} dot={{ r: 4, fill: SERIES[0], strokeWidth: 2, stroke: RING }} />
                  <Line name="Completed" type="linear" dataKey="exchangesCompleted" stroke={SERIES[1]} strokeWidth={2} dot={{ r: 4, fill: SERIES[1], strokeWidth: 2, stroke: RING }} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Sessions completed per month">
              <ResponsiveContainer>
                <BarChart data={data.series} margin={{ left: -20, right: 8 }}>
                  <CartesianGrid {...GRID} />
                  <XAxis dataKey="month" tickFormatter={shortMonth} {...AXIS} />
                  <YAxis allowDecimals={false} {...AXIS} />
                  <Tooltip {...TOOLTIP} cursor={CURSOR_FILL} labelFormatter={shortMonth} formatter={(v) => [v, 'Sessions']} />
                  <Bar dataKey="sessionsCompleted" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <ChartCard title="Most popular skills" subtitle="Profiles listing each skill to teach vs. to learn" className="lg:col-span-2">
              {data.popularSkills.length === 0 ? <EmptyState title="No skill data yet" compact /> : (
                <ResponsiveContainer>
                  <BarChart data={data.popularSkills} layout="vertical" margin={{ left: 10, right: 16 }} barGap={2}>
                    <CartesianGrid {...GRID} horizontal={false} vertical />
                    <XAxis type="number" allowDecimals={false} {...AXIS} />
                    <YAxis type="category" dataKey="name" width={120} {...AXIS} />
                    <Tooltip {...TOOLTIP} cursor={CURSOR_FILL} />
                    <Legend wrapperStyle={LEGEND} formatter={legendText} iconType="circle" iconSize={8} />
                    <Bar name="Teach" dataKey="teach" fill={SERIES[0]} radius={[0, 4, 4, 0]} barSize={10} />
                    <Bar name="Learn" dataKey="learn" fill={SERIES[1]} radius={[0, 4, 4, 0]} barSize={10} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </ChartCard>

            <ChartCard title="Skill listings by category">
              {data.categoryShare.length === 0 ? <EmptyState title="No data yet" compact /> : (
                <ResponsiveContainer>
                  <BarChart data={data.categoryShare} layout="vertical" margin={{ left: 10, right: 16 }}>
                    <CartesianGrid {...GRID} horizontal={false} vertical />
                    <XAxis type="number" allowDecimals={false} {...AXIS} />
                    <YAxis type="category" dataKey="name" width={110} {...AXIS} />
                    <Tooltip {...TOOLTIP} cursor={CURSOR_FILL} formatter={(v) => [v, 'Listings']} />
                    <Bar dataKey="value" fill={SERIES[0]} radius={[0, 4, 4, 0]} barSize={14} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </ChartCard>
          </div>

          <section className="card p-5">
            <h2 className="section-title">Exchange requests by status (all time)</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {['pending', 'accepted', 'completed', 'rejected', 'cancelled'].map((s) => (
                <div key={s} className="rounded-xl bg-lavender-50 p-4">
                  <p className="font-display text-2xl font-bold">{data.exchangeStatus.find((x) => x.name === s)?.value || 0}</p>
                  <p className="text-xs text-navy-500">{capitalize(s === 'accepted' ? 'active' : s)}</p>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
