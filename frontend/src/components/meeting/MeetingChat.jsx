import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { Send, Paperclip, FileText, Download, Loader2, Image as ImageIcon, FolderOpen, MessageSquare } from 'lucide-react';
import api, { getErrorMessage } from '../../services/api';
import { cn, formatTime } from '../../utils/format';

const ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.gif,.txt,.md,.csv,.doc,.docx,.ppt,.pptx,.xls,.xlsx';
const MAX_MB = 10;

export const formatBytes = (n = 0) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);

/** Download a participant-only file with the auth header, then hand it to the browser. */
export async function downloadMeetingFile(roomId, file) {
  try {
    const res = await api.get(`/meetings/${roomId}/files/${file._id}`, { responseType: 'blob', timeout: 120000 });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (err) {
    toast.error(getErrorMessage(err, 'Could not download the file'));
  }
}

export function FileChip({ roomId, file, mine }) {
  const isImage = file.mimeType?.startsWith('image/');
  const Icon = isImage ? ImageIcon : FileText;
  return (
    <button
      type="button"
      onClick={() => downloadMeetingFile(roomId, file)}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-xl p-2.5 text-left transition',
        mine ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-surface ring-1 ring-navy-100 hover:ring-brand-300'
      )}
    >
      <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-lg', mine ? 'bg-white/20' : 'bg-brand-50 text-brand-600')}><Icon size={16} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{file.name}</span>
        <span className={cn('block text-[11px]', mine ? 'text-white/70' : 'text-navy-400')}>{formatBytes(file.size)}</span>
      </span>
      <Download size={15} className="shrink-0 opacity-70" />
    </button>
  );
}

/** Real-time chat with file sharing. Messages live only for the meeting; they are not stored. */
export default function MeetingChat({ roomId, socket, me, messages, files, typingName }) {
  const [text, setText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [showFiles, setShowFiles] = useState(false);
  const listRef = useRef(null);
  const fileRef = useRef(null);
  const typingTimer = useRef(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages.length, showFiles]);

  const send = (e) => {
    e.preventDefault();
    const value = text.trim();
    if (!value || !socket) return;
    socket.emit('meeting:chat', { roomId, text: value }, (res) => {
      if (!res?.ok && res?.message) toast.error(res.message);
    });
    socket.emit('meeting:typing', { roomId, isTyping: false });
    setText('');
  };

  const onType = (v) => {
    setText(v);
    socket?.emit('meeting:typing', { roomId, isTyping: true });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => socket?.emit('meeting:typing', { roomId, isTyping: false }), 1500);
  };

  const upload = async (file) => {
    if (!file) return;
    if (file.size > MAX_MB * 1048576) return toast.error(`Files can be up to ${MAX_MB} MB`);
    const form = new FormData();
    form.append('file', file);
    setUploading(true);
    try {
      await api.post(`/meetings/${roomId}/files`, form, { timeout: 120000 });
      toast.success('File shared');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Upload failed'));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-1 border-b border-navy-100 p-2">
        <button type="button" onClick={() => setShowFiles(false)} className={cn('tab flex-1 py-1.5 text-xs', !showFiles && 'tab-active')}><MessageSquare size={13} className="mr-1 inline" />Messages</button>
        <button type="button" onClick={() => setShowFiles(true)} className={cn('tab flex-1 py-1.5 text-xs', showFiles && 'tab-active')}><FolderOpen size={13} className="mr-1 inline" />Files{files.length ? ` (${files.length})` : ''}</button>
      </div>

      <div ref={listRef} className="scrollbar-thin min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {showFiles ? (
          files.length === 0 ? (
            <p className="py-10 text-center text-sm text-navy-400">No files shared yet. Use the paperclip to share notes, PDFs or slides.</p>
          ) : (
            [...files].reverse().map((f) => <FileChip key={f._id} roomId={roomId} file={f} />)
          )
        ) : messages.length === 0 ? (
          <div className="py-10 text-center text-sm text-navy-400">
            <p className="font-medium text-navy-600">Say hi 👋</p>
            <p className="mt-1">Share links, questions and resources here. Messages disappear when the meeting ends.</p>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {messages.map((m) => {
              const mine = String(m.userId) === String(me._id);
              return (
                <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cn('flex flex-col', mine ? 'items-end' : 'items-start')}>
                  <span className="mb-0.5 px-1 text-[11px] text-navy-400">{mine ? 'You' : m.name} · {formatTime(m.at)}</span>
                  {m.kind === 'file' ? (
                    <div className={cn('w-60 rounded-2xl p-1.5', mine ? 'bg-brand-600' : 'bg-navy-50')}>
                      <FileChip roomId={roomId} file={m.file} mine={mine} />
                    </div>
                  ) : (
                    <p className={cn('max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm', mine ? 'rounded-br-md bg-brand-600 text-white' : 'rounded-bl-md bg-navy-50 text-navy-800')}>
                      {m.text}
                    </p>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>

      <div className="h-5 px-4 text-[11px] text-navy-400">{typingName ? `${typingName} is typing…` : ''}</div>
      <form onSubmit={send} className="flex items-end gap-2 border-t border-navy-100 p-2.5">
        <input ref={fileRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
        <button type="button" className="btn-ghost h-10 w-10 shrink-0 p-0" onClick={() => fileRef.current?.click()} disabled={uploading} aria-label="Share a file">
          {uploading ? <Loader2 size={18} className="animate-spin" /> : <Paperclip size={18} />}
        </button>
        <textarea
          rows={1}
          value={text}
          maxLength={2000}
          onChange={(e) => onType(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) send(e); }}
          placeholder="Message…"
          className="input max-h-28 min-h-10 resize-none py-2"
        />
        <button type="submit" className="btn-primary h-10 w-10 shrink-0 p-0" disabled={!text.trim()} aria-label="Send message"><Send size={16} /></button>
      </form>
    </div>
  );
}
