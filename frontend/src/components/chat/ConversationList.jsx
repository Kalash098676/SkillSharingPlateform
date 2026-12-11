import { NavLink } from 'react-router-dom';
import Avatar from '../common/Avatar';
import { useSocket } from '../../context/SocketContext';
import { useAuth } from '../../context/AuthContext';
import { cn, timeAgo } from '../../utils/format';

export default function ConversationList({ conversations }) {
  const { isOnline } = useSocket();
  const { user } = useAuth();
  return (
    <ul className="divide-y divide-navy-50">
      {conversations.map((c) => {
        const last = c.lastMessage;
        const mine = last && String(last.sender) === String(user._id);
        const preview = last ? (last.messageType === 'resource' ? `📎 ${last.resourceTitle || 'Shared a resource'}` : last.content) : 'Say hello 👋';
        return (
          <li key={c._id}>
            <NavLink
              to={`/chat/${c._id}`}
              className={({ isActive }) => cn('flex items-center gap-3 px-4 py-3.5 transition', isActive ? 'bg-lavender-100/80' : 'hover:bg-lavender-50')}
            >
              <Avatar user={c.otherUser} size="md" online={isOnline(c.otherUser._id)} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className={cn('truncate text-sm', c.unreadCount ? 'font-bold text-navy-900' : 'font-semibold text-navy-800')}>{c.otherUser.name}</p>
                  <span className="shrink-0 text-[11px] text-navy-400">{timeAgo(c.lastMessageAt)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className={cn('truncate text-xs', c.unreadCount ? 'font-medium text-navy-700' : 'text-navy-400')}>
                    {mine && 'You: '}{preview}
                  </p>
                  {c.unreadCount > 0 && <span className="grid min-h-[18px] min-w-[18px] place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">{c.unreadCount}</span>}
                </div>
                {c.exchange && (
                  <p className="mt-0.5 truncate text-[11px] text-brand-600">{c.exchange.teachingSkill?.name} ⇄ {c.exchange.learningSkill?.name}</p>
                )}
              </div>
            </NavLink>
          </li>
        );
      })}
    </ul>
  );
}
