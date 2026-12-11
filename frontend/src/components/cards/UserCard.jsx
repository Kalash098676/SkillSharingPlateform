import { Link } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import Avatar from '../common/Avatar';
import StarRating from '../common/StarRating';
import StatusBadge from '../common/StatusBadge';
import { useSocket } from '../../context/SocketContext';

export default function UserCard({ user, footer, extra }) {
  const { isOnline } = useSocket();
  return (
    <div className="card-hover flex flex-col p-5">
      <div className="flex items-start gap-3">
        <Avatar user={user} size="md" online={isOnline(user._id) || user.online} />
        <div className="min-w-0 flex-1">
          <Link to={`/users/${user._id}`} className="block truncate font-semibold text-navy-900 hover:text-brand-700">{user.name}</Link>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-navy-400">
            {user.location && <span className="flex items-center gap-1"><MapPin size={12} />{user.location}</span>}
            <StarRating value={user.averageRating} count={user.ratingCount} size={12} showValue />
          </div>
        </div>
        {user.experienceLevel && <StatusBadge status={user.experienceLevel} />}
      </div>
      {user.bio && <p className="mt-3 line-clamp-2 text-sm text-navy-500">{user.bio}</p>}
      {extra}
      {(user.skillsOffered?.length > 0 || user.skillsWanted?.length > 0) && (
        <div className="mt-4 space-y-2">
          {user.skillsOffered?.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <span className="w-full text-[11px] font-semibold uppercase tracking-wide text-navy-400">Teaches</span>
              {user.skillsOffered.slice(0, 4).map((s) => <span key={s._id} className="chip-teach">{s.name}</span>)}
            </div>
          )}
          {user.skillsWanted?.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <span className="w-full text-[11px] font-semibold uppercase tracking-wide text-navy-400">Wants to learn</span>
              {user.skillsWanted.slice(0, 4).map((s) => <span key={s._id} className="chip-learn">{s.name}</span>)}
            </div>
          )}
        </div>
      )}
      <div className="mt-auto pt-4">{footer || <Link to={`/users/${user._id}`} className="btn-secondary w-full">View profile</Link>}</div>
    </div>
  );
}
