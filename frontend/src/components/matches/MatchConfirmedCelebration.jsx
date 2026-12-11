import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRightLeft, MessageSquare } from 'lucide-react';
import Modal from '../common/Modal';
import Avatar from '../common/Avatar';
import { useAuth } from '../../context/AuthContext';

const BURST = Array.from({ length: 14 }, (_, i) => i);

/** Shown when the viewer's acceptance completes a mutual confirmation. */
export default function MatchConfirmedCelebration({ match, onClose }) {
  const { user } = useAuth();
  const reduce = useReducedMotion();
  return (
    <Modal open={Boolean(match)} onClose={onClose} title="Match Confirmed!" size="sm">
      {match && (
        <div className="relative flex flex-col items-center text-center">
          <div className="relative my-2 flex items-center">
            {!reduce && BURST.map((i) => {
              const angle = (i / BURST.length) * Math.PI * 2;
              return (
                <motion.span
                  key={i}
                  aria-hidden
                  className={`absolute left-1/2 top-1/2 h-2 w-2 rounded-full ${i % 3 === 0 ? 'bg-brand-500' : i % 3 === 1 ? 'bg-accent-400' : 'bg-emerald-400'}`}
                  initial={{ x: 0, y: 0, opacity: 1, scale: 0.6 }}
                  animate={{ x: Math.cos(angle) * 90, y: Math.sin(angle) * 70, opacity: 0, scale: 1 }}
                  transition={{ duration: 1.1, ease: 'easeOut', delay: 0.15 }}
                />
              );
            })}
            <motion.div initial={{ x: 24, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 20 }}>
              <Avatar user={user} size="xl" />
            </motion.div>
            <motion.span
              className="z-10 -mx-3 grid h-11 w-11 place-items-center rounded-full bg-emerald-500 text-white shadow-lg ring-4 ring-surface"
              initial={{ scale: 0, rotate: -90 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 400, damping: 15, delay: 0.25 }}
            >
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4, delay: 0.45 }} />
              </svg>
            </motion.span>
            <motion.div initial={{ x: -24, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 20 }}>
              <Avatar user={match.other} size="xl" />
            </motion.div>
          </div>
          <p className="mt-3 text-sm text-navy-600">
            You and <b className="text-navy-900">{match.other?.name}</b> both accepted. Your skill exchange is ready and chat is open.
          </p>
          <div className="mt-5 flex w-full flex-col gap-2 sm:flex-row">
            <Link to={`/matches/${match._id}`} onClick={onClose} className="btn-primary flex-1"><ArrowRightLeft size={16} /> Start Skill Exchange</Link>
            <Link to="/chat" onClick={onClose} className="btn-secondary flex-1"><MessageSquare size={16} /> Say hello</Link>
          </div>
        </div>
      )}
    </Modal>
  );
}
