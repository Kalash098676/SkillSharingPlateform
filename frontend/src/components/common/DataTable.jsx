import EmptyState from './EmptyState';
import { SkeletonRows } from './Skeleton';
import { cn } from '../../utils/format';

/**
 * columns: [{ key, header, render?(row), className?, hideOnMobile? }]
 */
export default function DataTable({ columns, rows, loading, emptyTitle = 'No records', emptyDescription, emptyIcon, rowKey = '_id' }) {
  if (loading) return <SkeletonRows rows={6} />;
  if (!rows?.length) return <EmptyState icon={emptyIcon} title={emptyTitle} description={emptyDescription} compact />;
  return (
    <div className="overflow-x-auto scrollbar-thin">
      <table className="w-full min-w-[640px]">
        <thead className="bg-lavender-50/60">
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={cn('table-th', c.className, c.hideOnMobile && 'hidden md:table-cell')}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-navy-50">
          {rows.map((row) => (
            <tr key={row[rowKey]} className="transition hover:bg-lavender-50/40">
              {columns.map((c) => (
                <td key={c.key} className={cn('table-td', c.className, c.hideOnMobile && 'hidden md:table-cell')}>
                  {c.render ? c.render(row) : row[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
