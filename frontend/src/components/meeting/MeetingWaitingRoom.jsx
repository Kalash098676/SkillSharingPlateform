import { motion } from 'framer-motion';
import { Mic, MicOff, Video, VideoOff, RefreshCw, ArrowLeft, ShieldCheck, Sparkles, BookOpen, GraduationCap, Clock, MapPin, Star, AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';
import Avatar from '../common/Avatar';
import ParticipantVideo from './ParticipantVideo';
import { cn, formatDateTime } from '../../utils/format';

/**
 * Pre-join lobby: camera/mic preview and permissions, who you're meeting, and whether they
 * are already in the room. Joining is one click once the preview is ready (or skipped).
 */
export default function MeetingWaitingRoom({ me, other, session, media, partnerInRoom, partnerOnline, onJoin, joining }) {
  const iTeach = session.myRole === 'teacher';
  return (
    <div className="min-h-screen bg-hero">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:py-10">
        <Link to="/sessions" className="btn-ghost btn-sm w-fit"><ArrowLeft size={14} /> Back to sessions</Link>
        <div className="grid items-start gap-6 lg:grid-cols-[1.35fr_1fr]">
          {/* Preview */}
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="card overflow-hidden p-3">
            <div className="relative aspect-video">
              <ParticipantVideo
                className="absolute inset-0"
                stream={media.stream}
                user={me}
                isLocal
                audioOn={media.audioOn}
                videoOn={media.videoOn}
                placeholder={
                  media.status === 'requesting' ? (
                    <div className="flex flex-col items-center gap-3 text-white/80">
                      <span className="relative flex h-12 w-12"><span className="absolute inset-0 animate-ping rounded-full bg-brand-400/40" /><span className="relative grid h-12 w-12 place-items-center rounded-full bg-brand-600"><Video size={20} /></span></span>
                      <p className="text-sm">Allow camera and microphone access…</p>
                    </div>
                  ) : media.status === 'error' ? (
                    <div className="flex max-w-sm flex-col items-center gap-3 text-white/85">
                      <AlertTriangle size={26} className="text-amber-300" />
                      <p className="text-sm">{media.error}</p>
                      <button type="button" onClick={media.acquire} className="btn btn-sm bg-white/15 text-white hover:bg-white/25"><RefreshCw size={14} /> Try again</button>
                    </div>
                  ) : null
                }
              />
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 p-3">
              <button type="button" onClick={media.toggleAudio} disabled={!media.hasAudio}
                className={cn('btn', media.audioOn ? 'btn-secondary' : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100')}>
                {media.audioOn ? <Mic size={16} /> : <MicOff size={16} />} {media.hasAudio ? (media.audioOn ? 'Mic on' : 'Mic off') : 'No mic'}
              </button>
              <button type="button" onClick={media.toggleVideo} disabled={!media.hasVideo}
                className={cn('btn', media.videoOn ? 'btn-secondary' : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100')}>
                {media.videoOn ? <Video size={16} /> : <VideoOff size={16} />} {media.hasVideo ? (media.videoOn ? 'Camera on' : 'Camera off') : 'No camera'}
              </button>
            </div>
            {media.status === 'ready' && media.errorName === 'Partial' && <p className="px-3 pb-2 text-center text-xs text-amber-700">{media.error}</p>}
          </motion.div>

          {/* Session + partner */}
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="flex flex-col gap-4">
            <div className="card p-6">
              <span className="chip bg-emerald-50 text-emerald-700"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> Session active</span>
              <h1 className="mt-3 text-2xl font-bold text-navy-900">{session.title}</h1>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-navy-500">
                <span className="flex items-center gap-1">{iTeach ? <GraduationCap size={14} /> : <BookOpen size={14} />}{iTeach ? 'You teach' : 'You learn'} {session.skill?.name}</span>
                <span className="flex items-center gap-1"><Clock size={14} />{formatDateTime(session.scheduledDate)} · {session.duration} min</span>
              </div>

              <div className="mt-5 flex items-center gap-3 rounded-2xl bg-lavender-50 p-4">
                <Avatar user={other} size="lg" online={partnerOnline} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-navy-900">{other?.name}</p>
                  <p className="text-xs text-navy-500">{iTeach ? 'Learning from you' : 'Your teacher'}{other?.experienceLevel ? ` · ${other.experienceLevel}` : ''}</p>
                  <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-navy-400">
                    {other?.location && <span className="flex items-center gap-1"><MapPin size={11} />{other.location}</span>}
                    {other?.ratingCount > 0 && <span className="flex items-center gap-1"><Star size={11} className="fill-amber-400 text-amber-400" />{Number(other.averageRating).toFixed(1)}</span>}
                  </div>
                </div>
              </div>
              {other?.bio && <p className="mt-3 line-clamp-3 text-sm text-navy-500">{other.bio}</p>}

              <motion.div key={String(partnerInRoom)} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className={cn('mt-5 flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm', partnerInRoom ? 'bg-emerald-50 text-emerald-700' : 'bg-navy-50 text-navy-600')}>
                {partnerInRoom ? (
                  <><Sparkles size={15} /> {other?.name?.split(' ')[0]} is in the room and waiting for you.</>
                ) : (
                  <><span className="flex gap-1">{[0, 1, 2].map((i) => <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-navy-400" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }} />)}</span> {other?.name?.split(' ')[0]} hasn't joined yet. You can join and wait inside.</>
                )}
              </motion.div>

              <motion.button
                type="button"
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.98 }}
                onClick={onJoin}
                disabled={joining || media.status === 'requesting'}
                className="btn-primary relative mt-5 w-full overflow-hidden py-3 text-base"
              >
                <span className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/20 to-transparent" />
                <Video size={18} /> {joining ? 'Joining…' : 'Join Study Meeting'}
              </motion.button>
            </div>
            <p className="flex items-start gap-2 px-1 text-xs text-navy-400">
              <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" />
              Private room for you and {other?.name?.split(' ')[0]} only. Video and audio are encrypted between your browsers. Chat isn't stored, and admins can't see your notes or files.
            </p>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
