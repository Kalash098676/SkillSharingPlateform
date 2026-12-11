import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MessageSquare, Lock } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import useSocketEvent from '../../hooks/useSocketEvent';
import { useAuth } from '../../context/AuthContext';
import ConversationList from '../../components/chat/ConversationList';
import ChatWindow from '../../components/chat/ChatWindow';
import SearchInput from '../../components/common/SearchInput';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import { SkeletonRows } from '../../components/common/Skeleton';
import { cn } from '../../utils/format';

export default function Chat() {
  const { conversationId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, loading, error, refetch, setData } = useFetch('/conversations');
  const [q, setQ] = useState('');

  const conversations = useMemo(() => data?.conversations || [], [data]);
  const active = conversations.find((c) => c._id === conversationId);
  const filtered = conversations.filter((c) => c.otherUser.name.toLowerCase().includes(q.toLowerCase()));

  // Keep previews, ordering and unread counts live.
  const bump = useCallback(
    (m) => {
      setData((d) => {
        if (!d) return d;
        const exists = d.conversations.some((c) => String(c._id) === String(m.conversationId));
        if (!exists) {
          refetch();
          return d;
        }
        const list = d.conversations.map((c) => {
          if (String(c._id) !== String(m.conversationId)) return c;
          const fromOther = String(m.sender) !== String(user._id);
          const viewing = String(c._id) === String(conversationId);
          return { ...c, lastMessage: m, lastMessageAt: m.createdAt, unreadCount: fromOther && !viewing ? c.unreadCount + 1 : viewing ? 0 : c.unreadCount };
        });
        list.sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));
        return { ...d, conversations: list };
      });
    },
    [setData, refetch, user._id, conversationId]
  );
  useSocketEvent('message:new', bump);
  useSocketEvent('exchange:updated', () => refetch());

  // Opening a conversation clears its unread badge.
  const activeUnread = active?.unreadCount || 0;
  useEffect(() => {
    if (!activeUnread) return;
    setData((d) => ({ ...d, conversations: d.conversations.map((c) => (c._id === conversationId ? { ...c, unreadCount: 0 } : c)) }));
  }, [activeUnread, conversationId, setData]);

  if (error) return <ErrorState message={error} onRetry={refetch} />;

  return (
    <div className="card flex h-[calc(100vh-8.5rem)] min-h-[480px] overflow-hidden">
      <aside className={cn('flex w-full flex-col border-r border-navy-50 md:w-80 md:shrink-0', conversationId && 'hidden md:flex')}>
        <div className="border-b border-navy-50 p-4">
          <h1 className="mb-3 text-lg font-bold">Messages</h1>
          <SearchInput value={q} onChange={setQ} placeholder="Search conversations" />
        </div>
        <div className="flex-1 overflow-y-auto scrollbar-thin">
          {loading ? (
            <SkeletonRows rows={6} />
          ) : conversations.length === 0 ? (
            <EmptyState
              icon={Lock}
              title="No conversations yet"
              description="Chat unlocks once an exchange request is accepted."
              compact
              action={<Link to="/matches" className="btn-primary btn-sm">Find a partner</Link>}
            />
          ) : (
            <ConversationList conversations={filtered} />
          )}
        </div>
      </aside>

      <section className={cn('min-w-0 flex-1', !conversationId && 'hidden md:block')}>
        {active ? (
          <ChatWindow key={active._id} conversation={active} onMessage={bump} onBack={() => navigate('/chat')} />
        ) : conversationId && !loading ? (
          <div className="grid h-full place-items-center">
            <EmptyState icon={MessageSquare} title="Conversation not found" description="It may not exist or you may not have access." action={<Link to="/chat" className="btn-secondary">Back to messages</Link>} />
          </div>
        ) : (
          <div className="grid h-full place-items-center bg-gradient-to-b from-lavender-50/50 to-surface">
            <EmptyState icon={MessageSquare} title="Select a conversation" description="Pick someone from the list to start chatting." />
          </div>
        )}
      </section>
    </div>
  );
}
