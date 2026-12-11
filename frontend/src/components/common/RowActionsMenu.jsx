import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical } from 'lucide-react';
import { cn } from '../../utils/format';

/**
 * Three-dot menu for table rows. Rendered in a portal with fixed positioning so it is never
 * clipped by the table's horizontal scroll container.
 * items: [{ label, icon?, onClick, danger?, hidden? }]
 */
export default function RowActionsMenu({ items, label = 'Actions' }) {
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const visible = items.filter((i) => !i.hidden);

  const close = () => setPos(null);
  const toggle = () => {
    if (pos) return close();
    const r = btnRef.current.getBoundingClientRect();
    const menuH = visible.length * 40 + 12;
    const openUp = r.bottom + menuH > window.innerHeight - 8;
    setPos({ top: openUp ? r.top - menuH - 4 : r.bottom + 4, right: Math.max(8, window.innerWidth - r.right) });
  };

  useEffect(() => {
    if (!pos) return undefined;
    const onDown = (e) => {
      if (!menuRef.current?.contains(e.target) && !btnRef.current?.contains(e.target)) close();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        close();
        btnRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    menuRef.current?.querySelector('button')?.focus();
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [pos]);

  return (
    <>
      <button
        ref={btnRef}
        onClick={toggle}
        className={cn('rounded-lg p-1.5 text-navy-400 transition hover:bg-lavender-100 hover:text-brand-700', pos && 'bg-lavender-100 text-brand-700')}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={Boolean(pos)}
      >
        <MoreVertical size={18} />
      </button>
      {pos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ top: pos.top, right: pos.right }}
            className="fixed z-40 w-56 animate-scale-in rounded-2xl border border-navy-50 bg-surface p-1.5 shadow-xl"
          >
            {visible.map(({ label: l, icon: Icon, onClick, danger }) => (
              <button
                key={l}
                role="menuitem"
                onClick={() => {
                  close();
                  onClick();
                }}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium outline-none transition focus-visible:bg-lavender-50',
                  danger ? 'text-rose-600 hover:bg-rose-50' : 'text-navy-700 hover:bg-lavender-50 hover:text-brand-700'
                )}
              >
                {Icon && <Icon size={16} className="shrink-0" />}
                {l}
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  );
}
