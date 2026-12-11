import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Check, CheckCheck, ExternalLink, Link2, Paperclip, Send, X } from 'lucide-react';
import Avatar from '../common/Avatar';
import LoadingSpinner from '../common/LoadingSpinner';
import api, { getErrorMessage } from '../../services/api';
import { useSocket } from '../../context/SocketContext';
import { useAuth } from '../../context/AuthContext';
import useSocketEvent from '../../hooks/useSocketEvent';
import { cn, formatDate, formatTime, timeAgo } from '../../utils/format';

const URL_RX = /(https?:\/\/[^\s]+)/g;

function MessageBody({ m, mine }) {
  if (m.messageType === 'resource') {
    return (
      <a href={m.content} target="_blank" rel="noopener noreferrer" className={cn('flex items-center gap-2 rounded-xl p-2.5', mine ? 'bg-white/15' : 'bg-lavender-50')}>
        <Paperclip size={16} className="shrink-0" />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{m.resourceTitle || 'Learning resource'}</span>
          <span className="block truncate text-xs opacity-80">{m.content}</span>
        </span>
        <ExternalLink size={14} className="shrink-0 opacity-70" />
      </a>
    );
  }
  return (
    <p className="whitespace-pre-wrap break-words">
      {m.content.split(URL_RX).map((part, i) =>
        /^https?:\/\//.test(part) ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{part}</a>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </p>
  );
}

export default function ChatWindow({ conversation, onMessage, onBack }) {
  const { user } = useAuth();
  const { socket, isOnline } = useSocket();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const [resource, setResource] = useState(null); // { title, url } when the share form is open
  const listRef = useRef(null);
  const stickToBottom = useRef(true);
  const typingTimer = useRef(null);
  const amTyping = useRef(false);
  const cid = conversation._id;
  const other = conversation.otherUser;

  const markRead = useCallback(() => {
    socket?.emit('messages:read', { conversationId: cid });
    api.patch(`/conversations/${cid}/read`).catch(() => {});
  }, [socket, cid]);

  // Load history
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setMessages([]);
    stickToBottom.current = true;
    api.get(`/conversations/${cid}/messages?limit=30`).then(({ data }) => {
      if (cancelled) return;
      setMessages(data.messages);
      setHasMore(data.hasMore);
      setLoading(false);
      markRead();
    }).catch((err) => { toast.error(getErrorMessage(err)); setLoading(false); });
    return () => { cancelled = true; };
  }, [cid, markRead]);

  // Join the conversation room for typing/read events
  useEffect(() => {
    if (!socket) return undefined;
    const join = () => socket.emit('conversation:join', cid);
    join();
    socket.on('connect', join);
    return () => {
      socket.off('connect', join);
      socket.emit('typing', { conversationId: cid, isTyping: false });
      socket.emit('conversation:leave', cid);
    };
  }, [socket, cid]);

  useLayoutEffect(() => {
    if (stickToBottom.current && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, typing]);

  useSocketEvent('message:new', (m) => {
    if (String(m.conversationId) !== String(cid)) return;
    setMessages((prev) => (prev.some((x) => x._id === m._id) ? prev : [...prev, m]));
    if (String(m.sender) !== String(user._id)) {
      setTyping(false);
      stickToBottom.current = true;
      if (document.visibilityState === 'visible') markRead();
    }
  });
  useSocketEvent('typing', ({ conversationId, userId, isTyping }) => {
    if (String(conversationId) === String(cid) && String(userId) !== String(user._id)) setTyping(isTyping);
  });
  useSocketEvent('messages:read', ({ conversationId, userId }) => {
    if (String(conversationId) !== String(cid)) return;
    setMessages((prev) => prev.map((m) => (m.readBy?.includes(userId) ? m : { ...m, readBy: [...(m.readBy || []), userId] })));
  });

  const loadOlder = async () => {
    if (!messages.length) return;
    const el = listRef.current;
    const prevHeight = el.scrollHeight;
    stickToBottom.current = false;
    const { data } = await api.get(`/conversations/${cid}/messages?limit=30&before=${encodeURIComponent(messages[0].createdAt)}`);
    setMessages((prev) => [...data.messages, ...prev]);
    setHasMore(data.hasMore);
    requestAnimationFrame(() => { el.scrollTop = el.scrollHeight - prevHeight; });
  };

  const emitTyping = (value) => {
    if (!socket) return;
    if (value && !amTyping.current) {
      amTyping.current = true;
      socket.emit('typing', { conversationId: cid, isTyping: true });
    }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      amTyping.current = false;
      socket.emit('typing', { conversationId: cid, isTyping: false });
    }, 1500);
  };

  const send = async (payload) => {
    setSending(true);
    stickToBottom.current = true;
    try {
      const { data } = await api.post(`/conversations/${cid}/messages`, payload);
      setMessages((prev) => (prev.some((x) => x._id === data.message._id) ? prev : [...prev, data.message]));
      onMessage?.(data.message);
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err));
      return false;
    } finally {
      setSending(false);
    }
  };

  const submitText = async (e) => {
    e.preventDefault();
    const content = text.trim();
    if (!content || sending) return;
    setText('');
    clearTimeout(typingTimer.current);
    amTyping.current = false;
    socket?.emit('typing', { conversationId: cid, isTyping: false });
    if (!(await send({ content }))) setText(content);
  };

  const submitResource = async (e) => {
    e.preventDefault();
    if (!/^https?:\/\/\S+$/i.test(resource.url.trim())) return toast.error('Enter a valid http(s) link');
    if (await send({ content: resource.url.trim(), messageType: 'resource', resourceTitle: resource.title.trim() })) setResource(null);
  };

  // Group by day for date separators
  let lastDay = '';
  const online = isOnline(other._id);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-navy-50 px-4 py-3">
        {onBack && (
          <button onClick={onBack} className="rounded-lg p-1.5 text-navy-500 hover:bg-lavender-100 md:hidden" aria-label="Back to conversations">
            <ArrowLeft size={18} />
          </button>
        )}
        <Avatar user={other} size="md" online={online} />
        <div className="min-w-0 flex-1">
          <Link to={`/users/${other._id}`} className="block truncate font-semibold hover:text-brand-700">{other.name}</Link>
          <p className="text-xs text-navy-400">
            {typing ? <span className="text-brand-600">typing…</span> : online ? <span className="text-emerald-600">Online</span> : `Last seen ${timeAgo(other.lastSeen)}`}
          </p>
        </div>
        {conversation.exchange && (
          <span className="hidden rounded-full bg-lavender-100 px-3 py-1 text-xs font-medium text-brand-700 sm:block">
            {conversation.exchange.teachingSkill?.name} ⇄ {conversation.exchange.learningSkill?.name}
          </span>
        )}
      </div>

      <div ref={listRef} onScroll={(e) => { const el = e.currentTarget; stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }} className="flex-1 space-y-1.5 overflow-y-auto bg-gradient-to-b from-lavender-50/40 to-surface px-4 py-4 scrollbar-thin">
        {loading ? (
          <div className="grid h-full place-items-center"><LoadingSpinner label="Loading messages…" /></div>
        ) : (
          <>
            {hasMore && (
              <div className="text-center"><button onClick={loadOlder} className="btn-ghost btn-sm">Load older messages</button></div>
            )}
            {messages.length === 0 && (
              <div className="grid h-full place-items-center text-center text-sm text-navy-400">
                <div><p className="text-3xl">👋</p><p className="mt-2">Start the conversation — introduce yourself and plan your first session.</p></div>
              </div>
            )}
            {messages.map((m) => {
              const mine = String(m.sender) === String(user._id);
              const day = formatDate(m.createdAt);
              const showDay = day !== lastDay;
              lastDay = day;
              const read = (m.readBy || []).some((id) => String(id) === String(other._id));
              return (
                <div key={m._id}>
                  {showDay && <div className="my-3 text-center"><span className="rounded-full bg-surface px-3 py-1 text-[11px] font-medium text-navy-400 shadow-sm">{day}</span></div>}
                  <div className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                    <div className={cn('max-w-[80%] rounded-2xl px-3.5 py-2 text-sm shadow-sm sm:max-w-[65%]', mine ? 'rounded-br-md bg-gradient-to-br from-brand-600 to-brand-700 text-white' : 'rounded-bl-md bg-surface text-navy-800 ring-1 ring-navy-50')}>
                      <MessageBody m={m} mine={mine} />
                      <span className={cn('mt-1 flex items-center justify-end gap-1 text-[10px]', mine ? 'text-brand-100' : 'text-navy-400')}>
                        {formatTime(m.createdAt)}
                        {mine && (read ? <CheckCheck size={13} className="text-sky-300" aria-label="Read" /> : <Check size={13} aria-label="Sent" />)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
            {typing && (
              <div className="flex justify-start">
                <div className="flex gap-1 rounded-2xl rounded-bl-md bg-surface px-4 py-3 ring-1 ring-navy-50">
                  {[0, 150, 300].map((d) => <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-navy-300" style={{ animationDelay: `${d}ms` }} />)}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {resource ? (
        <form onSubmit={submitResource} className="space-y-2 border-t border-navy-50 p-3">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-sm font-semibold"><Link2 size={15} /> Share a learning resource</p>
            <button type="button" onClick={() => setResource(null)} className="rounded p-1 text-navy-400 hover:text-navy-700" aria-label="Close"><X size={16} /></button>
          </div>
          <input className="input" placeholder="Title (e.g. React docs – Hooks)" value={resource.title} maxLength={120} onChange={(e) => setResource({ ...resource, title: e.target.value })} />
          <div className="flex gap-2">
            <input className="input" placeholder="https://…" value={resource.url} onChange={(e) => setResource({ ...resource, url: e.target.value })} autoFocus />
            <button className="btn-primary" disabled={sending || !resource.url}>Share</button>
          </div>
        </form>
      ) : (
        <form onSubmit={submitText} className="flex items-end gap-2 border-t border-navy-50 p-3">
          <button type="button" onClick={() => setResource({ title: '', url: '' })} className="btn-ghost px-2.5" title="Share a link or resource" aria-label="Share a resource">
            <Paperclip size={18} />
          </button>
          <textarea
            rows={1}
            className="input max-h-32 min-h-[44px] resize-none"
            placeholder="Write a message…"
            value={text}
            maxLength={2000}
            onChange={(e) => { setText(e.target.value); emitTyping(e.target.value); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) submitText(e); }}
          />
          <button className="btn-primary px-3" disabled={!text.trim() || sending} aria-label="Send message">
            <Send size={18} />
          </button>
        </form>
      )}
    </div>
  );
}
