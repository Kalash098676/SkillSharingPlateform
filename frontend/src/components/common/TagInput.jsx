import { useState } from 'react';
import { X } from 'lucide-react';

/** Free-text tags (interests, languages). Enter or comma adds a tag. */
export default function TagInput({ value = [], onChange, placeholder = 'Type and press Enter', max = 15 }) {
  const [text, setText] = useState('');
  const add = () => {
    const t = text.trim().replace(/,$/, '');
    if (t && !value.some((v) => v.toLowerCase() === t.toLowerCase()) && value.length < max) onChange([...value, t.slice(0, 40)]);
    setText('');
  };
  return (
    <div className="input flex min-h-[44px] flex-wrap items-center gap-1.5 py-1.5">
      {value.map((v) => (
        <span key={v} className="chip-muted">
          {v}
          <button type="button" onClick={() => onChange(value.filter((x) => x !== v))} className="text-navy-400 hover:text-rose-600" aria-label={`Remove ${v}`}>
            <X size={12} />
          </button>
        </span>
      ))}
      <input
        className="min-w-[120px] flex-1 border-0 bg-transparent p-1 text-sm outline-none placeholder:text-navy-300"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); }
          if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={add}
        placeholder={value.length >= max ? `Max ${max}` : placeholder}
        disabled={value.length >= max}
      />
    </div>
  );
}
