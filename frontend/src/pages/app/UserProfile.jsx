import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  MapPin, Languages as LangIcon, Clock, Flag, MessageSquare, UserPlus, Github, Linkedin, Twitter, Globe, Edit3, Flame, Coins,
  CalendarCheck, Handshake, Star,
} from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import api, { getErrorMessage } from '../../services/api';
import Avatar from '../../components/common/Avatar';
import StarRating from '../../components/common/StarRating';
import StatusBadge from '../../components/common/StatusBadge';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';
import Skeleton from '../../components/common/Skeleton';
import ExchangeRequestModal from '../../components/modals/ExchangeRequestModal';
import ReportModal from '../../components/modals/ReportModal';
import { AVAILABILITY, LEARNING_PREFERENCES, labelOf } from '../../utils/constants';
import { formatDate, timeAgo } from '../../utils/format';
import { iconFor } from '../../utils/icons';

const SOCIAL = { github: Github, linkedin: Linkedin, twitter: Twitter, website: Globe };

export default function UserProfile() {
  const { id } = useParams();
  const { user: me, isAuthenticated } = useAuth();
  const { isOnline } = useSocket();
  const navigate = useNavigate();
  const { data, loading, error, refetch, refresh } = useFetch(`/users/${id}`, [id]);
  const [connectOpen, setConnectOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-48 rounded-3xl" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl lg:col-span-2" />
        </div>
      </div>
    );
  }

  const { user, skills, badges, reviews, stats, relationship } = data;
  const isMe = me && String(me._id) === String(user._id);
  const online = isOnline(user._id) || user.online;

  const openChat = async () => {
    try {
      const { data: convs } = await api.get('/conversations');
      const c = convs.conversations.find((x) => String(x.otherUser._id) === String(user._id));
      if (c) navigate(`/chat/${c._id}`);
      else toast.error('Conversation not found');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const action = () => {
    if (isMe) return <Link to="/profile" className="btn-secondary"><Edit3 size={16} /> Edit profile</Link>;
    if (!isAuthenticated) {
      return <Link to="/login" state={{ from: { pathname: `/users/${id}` } }} className="btn-primary"><UserPlus size={16} /> Log in to connect</Link>;
    }
    if (me.role === 'admin') return null;
    if (relationship?.status === 'accepted' || relationship?.status === 'completed') {
      return <button onClick={openChat} className="btn-primary"><MessageSquare size={16} /> Message</button>;
    }
    if (relationship?.status === 'pending') {
      return <Link to={`/exchanges?tab=${relationship.direction}`} className="btn-secondary">Request {relationship.direction} · view</Link>;
    }
    return <button onClick={() => setConnectOpen(true)} className="btn-primary"><UserPlus size={16} /> Connect</button>;
  };

  return (
    <div className="space-y-6">
      <section className="card overflow-hidden">
        <div className="h-28 bg-gradient-to-r from-brand-600 via-brand-700 to-navy-800 sm:h-36" />
        <div className="flex flex-col gap-4 px-6 pb-6 sm:flex-row sm:items-end">
          <div className="-mt-12"><Avatar user={user} size="xl" online={online} /></div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold">{user.name}</h1>
              <StatusBadge status={user.experienceLevel} />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-navy-500">
              {user.location && <span className="flex items-center gap-1"><MapPin size={14} />{user.location}</span>}
              <StarRating value={user.averageRating} count={user.ratingCount} showValue size={14} />
              <span className="flex items-center gap-1">
                <Clock size={14} />
                {online ? <span className="text-emerald-600">Online now</span> : `Active ${timeAgo(user.lastSeen)}`}
              </span>
            </div>
          </div>
          <div className="flex gap-2">
            {action()}
            {isAuthenticated && !isMe && me.role !== 'admin' && (
              <button onClick={() => setReportOpen(true)} className="btn-ghost px-2.5 text-navy-400 hover:text-rose-600" title="Report user" aria-label="Report user">
                <Flag size={16} />
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <aside className="space-y-6">
          <div className="card p-5">
            <h2 className="section-title">About</h2>
            <p className="mt-2 whitespace-pre-line text-sm text-navy-600">{user.bio || 'No bio yet.'}</p>
            <dl className="mt-4 space-y-3 text-sm">
              {user.languages?.length > 0 && (
                <div className="flex gap-2"><LangIcon size={16} className="mt-0.5 shrink-0 text-navy-400" /><span>{user.languages.join(', ')}</span></div>
              )}
              <div>
                <dt className="text-xs font-semibold uppercase text-navy-400">Availability</dt>
                <dd className="mt-1 flex flex-wrap gap-1">
                  {user.availability?.length ? user.availability.map((a) => <span key={a} className="chip-muted">{labelOf(AVAILABILITY, a)}</span>) : <span className="text-navy-400">Not set</span>}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase text-navy-400">Learning style</dt>
                <dd className="mt-1 flex flex-wrap gap-1">
                  {user.learningPreferences?.length
                    ? user.learningPreferences.map((a) => <span key={a} className="chip-muted">{labelOf(LEARNING_PREFERENCES, a)}</span>)
                    : <span className="text-navy-400">Not set</span>}
                </dd>
              </div>
              {user.interests?.length > 0 && (
                <div>
                  <dt className="text-xs font-semibold uppercase text-navy-400">Interests</dt>
                  <dd className="mt-1 flex flex-wrap gap-1">{user.interests.map((a) => <span key={a} className="chip-muted">#{a}</span>)}</dd>
                </div>
              )}
            </dl>
            {Object.values(user.socialLinks || {}).some(Boolean) && (
              <div className="mt-4 flex gap-2 border-t border-navy-50 pt-4">
                {Object.entries(user.socialLinks).filter(([, v]) => v).map(([k, v]) => {
                  const Icon = SOCIAL[k] || Globe;
                  return (
                    <a key={k} href={v} target="_blank" rel="noopener noreferrer nofollow" className="grid h-9 w-9 place-items-center rounded-lg bg-lavender-100 text-brand-700 hover:bg-brand-600 hover:text-white" aria-label={k}>
                      <Icon size={16} />
                    </a>
                  );
                })}
              </div>
            )}
            <p className="mt-4 text-xs text-navy-400">Member since {formatDate(user.createdAt, { day: undefined })}</p>
          </div>

          <div className="card grid grid-cols-2 gap-3 p-5">
            {[
              [Coins, 'Points', user.points],
              [Flame, 'Day streak', user.streak?.current || 0],
              [CalendarCheck, 'Sessions', stats.sessionsCompleted],
              [Handshake, 'Exchanges', stats.exchangesCompleted],
            ].map(([Icon, l, v]) => (
              <div key={l} className="rounded-xl bg-lavender-50 p-3">
                <Icon size={16} className="text-brand-600" />
                <p className="mt-1 font-display text-xl font-bold">{v}</p>
                <p className="text-xs text-navy-500">{l}</p>
              </div>
            ))}
          </div>
        </aside>

        <div className="space-y-6 lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-2">
            {[['teach', 'Can teach', 'chip-teach'], ['learn', 'Wants to learn', 'chip-learn']].map(([k, title, chip]) => (
              <div key={k} className="card p-5">
                <h2 className="section-title">{title}</h2>
                {skills[k].length === 0 ? (
                  <p className="mt-2 text-sm text-navy-400">Nothing listed yet.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {skills[k].map((us) => (
                      <li key={us._id} className="flex items-center justify-between gap-2">
                        <Link to={`/skills/${us.skill._id}`} className={`${chip} hover:opacity-80`}>{us.skill.name}</Link>
                        <StatusBadge status={us.proficiencyLevel} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          <div className="card p-5">
            <h2 className="section-title">Badges</h2>
            {badges.length === 0 ? (
              <p className="mt-2 text-sm text-navy-400">No badges earned yet.</p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-3">
                {badges.map((b) => {
                  const Icon = iconFor(b.icon);
                  return (
                    <div key={b._id} className="flex items-center gap-2 rounded-xl bg-gradient-to-br from-amber-50 to-surface px-3 py-2 ring-1 ring-amber-100" title={b.description}>
                      <Icon size={18} className="text-amber-600" />
                      <span className="text-sm font-medium">{b.name}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="card p-5">
            <h2 className="section-title">
              Reviews {user.ratingCount > 0 && <span className="text-navy-400">({user.ratingCount})</span>}
            </h2>
            {reviews.length === 0 ? (
              <EmptyState icon={Star} title="No reviews yet" description="Reviews appear after completed exchanges." compact />
            ) : (
              <ul className="mt-3 divide-y divide-navy-50">
                {reviews.map((r) => (
                  <li key={r._id} className="flex gap-3 py-4">
                    <Avatar user={r.reviewer} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link to={`/users/${r.reviewer?._id}`} className="text-sm font-semibold hover:text-brand-700">{r.reviewer?.name}</Link>
                        <span className="text-xs text-navy-400">{timeAgo(r.createdAt)}</span>
                      </div>
                      <StarRating value={r.rating} size={13} />
                      {r.feedback && <p className="mt-1 text-sm text-navy-600">{r.feedback}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {!isMe && isAuthenticated && (
        <>
          <ExchangeRequestModal
            open={connectOpen}
            onClose={() => setConnectOpen(false)}
            target={user}
            theirSkills={skills.teach.map((s) => ({ ...s.skill, proficiencyLevel: s.proficiencyLevel }))}
            onSent={() => refresh()}
          />
          <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} user={user} />
        </>
      )}
    </div>
  );
}
