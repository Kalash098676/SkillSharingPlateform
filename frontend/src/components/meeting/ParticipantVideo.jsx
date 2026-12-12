import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MicOff, Mic, VideoOff, MonitorUp, Loader2 } from 'lucide-react';
import Avatar from '../common/Avatar';
import { cn } from '../../utils/format';
import { useAudioLevel } from '../../hooks/useLocalMedia';

/** Animated mic badge: rings grow with the speaker's voice level. */
export function MicIndicator({ on, level = 0, className = '' }) {
  return (
    <span className={cn('relative grid h-7 w-7 place-items-center rounded-full backdrop-blur', on ? 'bg-black/40 text-white' : 'bg-rose-500/90 text-white', className)}>
      {on && level > 0.08 && (
        <motion.span
          className="absolute inset-0 rounded-full bg-emerald-400/50"
          animate={{ scale: 1 + Math.min(level, 1) * 0.7, opacity: 0.35 + level * 0.4 }}
          transition={{ duration: 0.12 }}
        />
      )}
      <motion.span key={String(on)} initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }} className="relative">
        {on ? <Mic size={14} /> : <MicOff size={14} />}
      </motion.span>
    </span>
  );
}

/**
 * One participant's video card. Shows the avatar when the camera is off, and a waiting/connecting
 * placeholder when there is no stream yet.
 */
export default function ParticipantVideo({
  stream,
  user,
  label,
  isLocal = false,
  audioOn = true,
  videoOn = true,
  screen = false,
  placeholder, // node shown instead of the video (e.g. waiting for partner)
  connecting = false,
  compact = false,
  className = '',
}) {
  const videoRef = useRef(null);
  const level = useAudioLevel(stream, audioOn);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) el.srcObject = stream || null;
    if (stream) el.play?.().catch(() => { /* autoplay will resume on next user gesture */ });
  }, [stream]);

  const showVideo = Boolean(stream) && (videoOn || screen) && !placeholder;
  const speaking = audioOn && level > 0.12;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 28 }}
      className={cn(
        'group relative overflow-hidden rounded-2xl bg-gradient-to-br from-navy-900 to-navy-950 ring-1 ring-white/10 transition-shadow duration-300',
        speaking && 'ring-2 ring-emerald-400/80 shadow-[0_0_0_4px_rgba(52,211,153,0.15)]',
        className
      )}
    >
      {/* The <video> stays mounted so the audio keeps playing while the camera is off. */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isLocal}
        className={cn(
          'h-full w-full transition-opacity duration-300',
          screen ? 'object-contain bg-black' : 'object-cover',
          isLocal && !screen && 'scale-x-[-1]',
          showVideo ? 'opacity-100' : 'opacity-0'
        )}
      />

      <AnimatePresence>
        {!showVideo && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 grid place-items-center p-4 text-center">
            {placeholder || (
              <div className="flex flex-col items-center gap-3">
                <div className="relative">
                  {speaking && <span className="absolute -inset-2 animate-ping rounded-full bg-emerald-400/25" />}
                  <Avatar user={user} size={compact ? 'md' : 'xl'} />
                </div>
                {!compact && (
                  <p className="flex items-center gap-1.5 text-sm text-white/70">
                    {connecting ? <><Loader2 size={14} className="animate-spin" /> Connecting…</> : <><VideoOff size={14} /> Camera is off</>}
                  </p>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {!placeholder && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/60 to-transparent p-2.5">
          <span className="flex min-w-0 items-center gap-1.5 rounded-lg bg-black/40 px-2 py-1 text-xs font-medium text-white backdrop-blur">
            {screen && <MonitorUp size={12} className="shrink-0 text-sky-300" />}
            <span className="truncate">{label || user?.name}{isLocal ? ' (You)' : ''}</span>
          </span>
          <span className="flex items-center gap-1.5">
            {!videoOn && !screen && (
              <span className="grid h-7 w-7 place-items-center rounded-full bg-black/40 text-white backdrop-blur"><VideoOff size={13} /></span>
            )}
            <MicIndicator on={audioOn} level={level} />
          </span>
        </div>
      )}
    </motion.div>
  );
}
