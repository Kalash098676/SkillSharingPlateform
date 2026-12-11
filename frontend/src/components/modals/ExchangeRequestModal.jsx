import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeftRight } from 'lucide-react';
import Modal from '../common/Modal';
import Avatar from '../common/Avatar';
import FormField from '../common/FormField';
import LoadingSpinner from '../common/LoadingSpinner';
import api, { getErrorMessage } from '../../services/api';

/**
 * Send an exchange request. `target` is the other user; `theirSkills` are skills they teach.
 * `suggest` (optional) pre-selects { teach: skillId, learn: skillId } from a match.
 */
export default function ExchangeRequestModal({ open, onClose, target, theirSkills = [], suggest, onSent }) {
  const [mySkills, setMySkills] = useState(null);
  const [form, setForm] = useState({ teachingSkillId: '', learningSkillId: '', message: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    api.get('/users/me/skills').then(({ data }) => {
      setMySkills(data.teach);
      setForm({
        teachingSkillId: suggest?.teach || data.teach[0]?.skill._id || '',
        learningSkillId: suggest?.learn || theirSkills[0]?._id || '',
        message: `Hi ${target?.name?.split(' ')[0] || ''}! I'd love to exchange skills with you.`,
      });
    }).catch((err) => toast.error(getErrorMessage(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, target?._id]);

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.teachingSkillId) errs.teachingSkillId = 'Choose a skill you will teach';
    if (!form.learningSkillId) errs.learningSkillId = 'Choose a skill you want to learn';
    if (form.message.length > 500) errs.message = 'Message must be at most 500 characters';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const { data } = await api.post('/exchanges', { receiverId: target._id, ...form });
      toast.success(`Request sent to ${target.name}!`);
      onSent?.(data.exchange);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Send exchange request"
      description="Propose what you'll teach in return for what you'd like to learn."
      footer={
        mySkills?.length ? (
          <>
            <button className="btn-secondary" onClick={onClose}>Cancel</button>
            <button className="btn-primary" form="exchange-form" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
          </>
        ) : null
      }
    >
      {!mySkills ? (
        <div className="py-8 text-center"><LoadingSpinner label="Loading your skills…" /></div>
      ) : mySkills.length === 0 ? (
        <div className="py-4 text-center text-sm text-navy-600">
          <p>You need at least one skill in your <b>Can teach</b> list before sending requests.</p>
          <Link to="/profile" className="btn-primary mt-4" onClick={onClose}>Add skills to my profile</Link>
        </div>
      ) : theirSkills.length === 0 ? (
        <p className="py-4 text-center text-sm text-navy-600">{target?.name} hasn't listed any skills they can teach yet.</p>
      ) : (
        <form id="exchange-form" onSubmit={submit} className="space-y-4">
          <div className="flex items-center gap-3 rounded-2xl bg-lavender-50 p-3">
            <Avatar user={target} size="sm" />
            <p className="text-sm">Request to <b>{target?.name}</b></p>
          </div>
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
            <FormField label="I will teach" error={errors.teachingSkillId}>
              <select className="input" value={form.teachingSkillId} onChange={(e) => setForm({ ...form, teachingSkillId: e.target.value })}>
                {mySkills.map((s) => <option key={s.skill._id} value={s.skill._id}>{s.skill.name} ({s.proficiencyLevel})</option>)}
              </select>
            </FormField>
            <ArrowLeftRight className="mx-auto mb-3 hidden text-brand-500 sm:block" size={18} />
            <FormField label="I want to learn" error={errors.learningSkillId}>
              <select className="input" value={form.learningSkillId} onChange={(e) => setForm({ ...form, learningSkillId: e.target.value })}>
                {theirSkills.map((s) => <option key={s._id} value={s._id}>{s.name}{s.proficiencyLevel ? ` (${s.proficiencyLevel})` : ''}</option>)}
              </select>
            </FormField>
          </div>
          <FormField label="Introduction (optional)" error={errors.message} hint={`${form.message.length}/500`}>
            <textarea className="input min-h-[100px]" maxLength={500} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
          </FormField>
        </form>
      )}
    </Modal>
  );
}
