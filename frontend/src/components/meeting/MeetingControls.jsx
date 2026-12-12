import { motion } from 'framer-motion';
import { Mic, MicOff, Video, VideoOff, MonitorUp, MonitorX, PenLine, MessageSquare, NotebookPen, Maximize2, Minimize2, PhoneOff } from 'lucide-react';
import { cn } from '../../utils/format';

function ControlButton({ active = true, danger = false, highlight = false, disabled = false, onClick, label, icon: Icon, badge }) {
  return (
    <div className="group relative">
      <motion.button
        whileTap={{ scale: 0.92 }}
        whileHover={{ y: -2 }}
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        aria-pressed={highlight || undefined}
        className={cn(
          'relative grid h-11 w-11 place-items-center rounded-2xl transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 disabled:cursor-not-allowed disabled:opacity-40 sm:h-12 sm:w-12',
          danger
            ? 'bg-rose-600 text-white hover:bg-rose-500'
            : !active
              ? 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/40 hover:bg-rose-500/25'
              : highlight
                ? 'bg-brand-600 text-white hover:bg-brand-500'
                : 'bg-white/10 text-white hover:bg-white/20'
        )}
      >
        <Icon size={20} />
        {badge > 0 && (
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {badge > 9 ? '9+' : badge}
          </motion.span>
        )}
      </motion.button>
      <span className="pointer-events-none absolute -top-9 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-black/80 px-2 py-1 text-[11px] text-white opacity-0 transition group-hover:opacity-100 md:block">
        {label}
      </span>
    </div>
  );
}

/** Bottom control bar of the meeting room. */
export default function MeetingControls({
  audioOn, videoOn, hasAudio, hasVideo, onToggleAudio, onToggleVideo,
  screenSharing, onToggleScreen, canShareScreen,
  whiteboardOpen, onToggleWhiteboard,
  panel, onTogglePanel, unreadChat = 0,
  fullscreen, onToggleFullscreen,
  onLeave,
}) {
  return (
    <motion.div
      initial={{ y: 24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 26, delay: 0.1 }}
      className="flex flex-wrap items-center justify-center gap-2 rounded-3xl bg-navy-900/80 px-3 py-2.5 ring-1 ring-white/10 backdrop-blur-xl sm:gap-3 sm:px-4"
    >
      <ControlButton label={!hasAudio ? 'No microphone' : audioOn ? 'Mute microphone' : 'Unmute microphone'} icon={audioOn ? Mic : MicOff} active={audioOn} disabled={!hasAudio} onClick={onToggleAudio} />
      <ControlButton label={!hasVideo ? 'No camera' : videoOn ? 'Turn camera off' : 'Turn camera on'} icon={videoOn ? Video : VideoOff} active={videoOn} disabled={!hasVideo} onClick={onToggleVideo} />
      <ControlButton label={screenSharing ? 'Stop sharing' : 'Share screen'} icon={screenSharing ? MonitorX : MonitorUp} highlight={screenSharing} disabled={!canShareScreen} onClick={onToggleScreen} />
      <span className="mx-0.5 hidden h-8 w-px bg-white/10 sm:block" />
      <ControlButton label={whiteboardOpen ? 'Back to video' : 'Whiteboard'} icon={PenLine} highlight={whiteboardOpen} onClick={onToggleWhiteboard} />
      <ControlButton label="Chat & files" icon={MessageSquare} highlight={panel === 'chat'} onClick={() => onTogglePanel('chat')} badge={panel === 'chat' ? 0 : unreadChat} />
      <ControlButton label="Notes & goals" icon={NotebookPen} highlight={panel === 'notes'} onClick={() => onTogglePanel('notes')} />
      <ControlButton label={fullscreen ? 'Exit full screen' : 'Full screen'} icon={fullscreen ? Minimize2 : Maximize2} onClick={onToggleFullscreen} />
      <span className="mx-0.5 hidden h-8 w-px bg-white/10 sm:block" />
      <ControlButton label="Leave meeting" icon={PhoneOff} danger onClick={onLeave} />
    </motion.div>
  );
}
