import { useCallback, useEffect, useRef, useState } from 'react';
import { Eraser, Pen, Trash2, Download } from 'lucide-react';
import { cn } from '../../utils/format';

const COLORS = ['#1e1b4b', '#4f46e5', '#0ea5e9', '#16a34a', '#f59e0b', '#e11d48'];
const SIZES = [2, 4, 8];
const SEGMENT = 24; // points per live segment sent while drawing
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));

function drawStroke(ctx, stroke, w, h) {
  const p = stroke.points;
  if (!p || p.length < 2) return;
  ctx.save();
  ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = (stroke.tool === 'eraser' ? stroke.size * 4 : stroke.size) * (w / 1000) * (window.devicePixelRatio || 1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(p[0] * w, p[1] * h);
  if (p.length === 2) ctx.lineTo(p[0] * w + 0.1, p[1] * h + 0.1);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i] * w, p[i + 1] * h);
  ctx.stroke();
  ctx.restore();
}

/**
 * Collaborative whiteboard. Coordinates are normalised (0..1) so both participants see the same
 * drawing at any screen size. Strokes are relayed live in short segments and kept in server memory
 * only for the duration of the meeting. The stroke list (strokesRef) is owned by the room, which keeps
 * collecting remote strokes while the board is hidden.
 */
export default function SharedWhiteboard({ roomId, socket, strokesRef, onClearRequest }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const drawingRef = useRef(null);
  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState(COLORS[1]);
  const [size, setSize] = useState(SIZES[1]);

  const redraw = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    for (const s of strokesRef.current) drawStroke(ctx, s, c.width, c.height);
  }, [strokesRef]);

  // Fit the canvas to its container (crisp on high-DPI screens).
  useEffect(() => {
    const wrap = wrapRef.current;
    const c = canvasRef.current;
    if (!wrap || !c) return undefined;
    const fit = () => {
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.max(1, Math.round(wrap.clientWidth * dpr));
      c.height = Math.max(1, Math.round(wrap.clientHeight * dpr));
      redraw();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [redraw]);

  // Remote strokes.
  useEffect(() => {
    if (!socket) return undefined;
    const onWb = ({ op, stroke }) => {
      if (op === 'stroke' && stroke) {
        const c = canvasRef.current;
        if (c) drawStroke(c.getContext('2d'), stroke, c.width, c.height);
      } else if (op === 'clear') {
        strokesRef.current.length = 0; // idempotent with the room's own handler, whichever runs first
        redraw();
      }
    };
    socket.on('meeting:wb', onWb);
    return () => socket.off('meeting:wb', onWb);
  }, [socket, redraw, strokesRef]);

  const point = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };

  const emitSegment = (stroke) => {
    if (stroke.points.length < 2) return;
    const clean = { ...stroke, points: stroke.points.map((n) => Math.round(n * 10000) / 10000) };
    strokesRef.current.push(clean);
    socket?.emit('meeting:wb', { roomId, op: 'stroke', stroke: clean });
  };

  const onDown = (e) => {
    e.preventDefault();
    canvasRef.current.setPointerCapture(e.pointerId);
    const [x, y] = point(e);
    drawingRef.current = { id: uid(), tool, color, size, points: [x, y] };
  };

  const onMove = (e) => {
    const d = drawingRef.current;
    if (!d) return;
    const [x, y] = point(e);
    const c = canvasRef.current;
    const n = d.points.length;
    drawStroke(c.getContext('2d'), { ...d, points: [d.points[n - 2], d.points[n - 1], x, y] }, c.width, c.height);
    d.points.push(x, y);
    if (d.points.length >= SEGMENT * 2) {
      emitSegment(d);
      drawingRef.current = { ...d, id: uid(), points: [x, y] }; // continue from the last point
    }
  };

  const onUp = () => {
    const d = drawingRef.current;
    drawingRef.current = null;
    if (d) {
      if (d.points.length === 2) {
        const c = canvasRef.current;
        drawStroke(c.getContext('2d'), d, c.width, c.height); // a dot
      }
      emitSegment(d.points.length === 2 ? { ...d, points: [...d.points, d.points[0] + 0.0005, d.points[1] + 0.0005] } : d);
    }
  };

  const clear = () => {
    if (onClearRequest && !onClearRequest()) return;
    strokesRef.current.length = 0;
    redraw();
    socket?.emit('meeting:wb', { roomId, op: 'clear' });
  };

  const download = () => {
    const c = canvasRef.current;
    const out = document.createElement('canvas');
    out.width = c.width;
    out.height = c.height;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(c, 0, 0);
    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = 'whiteboard.png';
    a.click();
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-white/10">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-slate-700">
        <div className="flex items-center gap-1 rounded-xl bg-white p-1 ring-1 ring-slate-200">
          <button type="button" aria-label="Pen" onClick={() => setTool('pen')} className={cn('grid h-8 w-8 place-items-center rounded-lg transition', tool === 'pen' ? 'bg-indigo-600 text-white' : 'hover:bg-slate-100')}><Pen size={15} /></button>
          <button type="button" aria-label="Eraser" onClick={() => setTool('eraser')} className={cn('grid h-8 w-8 place-items-center rounded-lg transition', tool === 'eraser' ? 'bg-indigo-600 text-white' : 'hover:bg-slate-100')}><Eraser size={15} /></button>
        </div>
        <div className="flex items-center gap-1.5">
          {COLORS.map((c) => (
            <button key={c} type="button" aria-label={`Colour ${c}`} onClick={() => { setColor(c); setTool('pen'); }}
              className={cn('h-6 w-6 rounded-full ring-2 ring-offset-2 transition', color === c && tool === 'pen' ? 'ring-slate-400 scale-110' : 'ring-transparent hover:scale-110')} style={{ background: c }} />
          ))}
        </div>
        <div className="flex items-center gap-1 rounded-xl bg-white p-1 ring-1 ring-slate-200">
          {SIZES.map((s) => (
            <button key={s} type="button" aria-label={`Brush size ${s}`} onClick={() => setSize(s)} className={cn('grid h-8 w-8 place-items-center rounded-lg transition', size === s ? 'bg-slate-200' : 'hover:bg-slate-100')}>
              <span className="rounded-full bg-slate-700" style={{ width: s + 3, height: s + 3 }} />
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1">
          <button type="button" onClick={download} className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium hover:bg-slate-200"><Download size={14} /> Save</button>
          <button type="button" onClick={clear} className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"><Trash2 size={14} /> Clear</button>
        </div>
      </div>
      <div ref={wrapRef} className="relative min-h-0 flex-1 bg-[radial-gradient(circle,#e2e8f0_1px,transparent_1px)] [background-size:22px_22px]">
        <canvas
          ref={canvasRef}
          className={cn('absolute inset-0 h-full w-full touch-none', tool === 'eraser' ? 'cursor-cell' : 'cursor-crosshair')}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onPointerLeave={(e) => { if (!e.buttons) onUp(); }}
        />
      </div>
    </div>
  );
}
