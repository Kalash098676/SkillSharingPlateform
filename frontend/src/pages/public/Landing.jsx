import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, Compass, UserPlus, GraduationCap, Target, Sparkles, Handshake, Users, BookOpen, CalendarCheck,
  ChevronDown, Quote, ShieldCheck, MessageSquare, Trophy, ArrowLeftRight,
} from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import Avatar from '../../components/common/Avatar';
import StarRating from '../../components/common/StarRating';
import Skeleton from '../../components/common/Skeleton';
import { iconFor } from '../../utils/icons';
import { compact } from '../../utils/format';

const STEPS = [
  { icon: UserPlus, title: 'Create your profile', text: 'Sign up free and tell the community who you are.' },
  { icon: GraduationCap, title: 'Add skills you can teach', text: 'Code, design, languages, music — everything counts.' },
  { icon: Target, title: 'Select skills to learn', text: 'Pick what you want to master next.' },
  { icon: Sparkles, title: 'Find your perfect match', text: 'Our transparent scoring finds two-way skill partners.' },
  { icon: Handshake, title: 'Exchange knowledge', text: 'Chat, schedule sessions and grow together.' },
];

const FAQ = [
  ['Is SkillBridge really free?', 'Yes. SkillBridge is built on exchange, not payment: you teach something you know in return for learning something new. There are no fees or paid tiers.'],
  ['How does matching work?', 'We use a transparent, rule-based compatibility score out of 100: reciprocal skills (50), experience fit (20), availability overlap (15) and shared interests (15). Every match shows exactly why it was recommended.'],
  ['Do I need to be an expert to teach?', 'Not at all. Intermediate knowledge is often perfect for beginners, and you set your own proficiency level for each skill.'],
  ['When can I chat with someone?', 'Chat unlocks once an exchange request is accepted. This keeps inboxes spam-free and conversations purposeful.'],
  ['How are sessions held?', 'You decide: add a video-call link when scheduling, or meet in person. SkillBridge handles proposals, confirmations, reminders and progress tracking.'],
  ['What if someone behaves badly?', 'You can report any user from their profile. Our moderators review every report and can warn or suspend accounts.'],
];

export default function Landing() {
  const stats = useFetch('/public/stats');
  const cats = useFetch('/skills/categories');
  const featured = useFetch('/public/featured');
  const testimonials = useFetch('/public/testimonials');
  const [openFaq, setOpenFaq] = useState(0);

  const tlist = testimonials.data?.testimonials || [];
  const S = stats.data?.stats;

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-20 pt-12 sm:px-6 lg:grid-cols-2 lg:pt-20">
          <div className="animate-fade-up">
            <span className="chip mb-5 bg-surface text-brand-700 shadow-sm ring-1 ring-brand-100"><Sparkles size={13} /> Share What You Know. Learn What You Love.</span>
            <h1 className="text-4xl font-extrabold leading-[1.08] text-navy-950 sm:text-5xl lg:text-6xl">
              Your Skills Are Valuable. <span className="text-gradient">Exchange Them.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-navy-500">
              Learn something new by sharing what you already know. Connect with learners and mentors around the world.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className="btn-primary px-6 py-3 text-base">Start Learning <ArrowRight size={18} /></Link>
              <Link to="/explore" className="btn-secondary px-6 py-3 text-base"><Compass size={18} /> Explore Skills</Link>
            </div>
            <div className="mt-8 flex items-center gap-3 text-sm text-navy-500">
              <ShieldCheck size={18} className="text-emerald-500" /> No fees. No subscriptions. Just knowledge for knowledge.
            </div>
          </div>

          {/* Illustration */}
          <div className="relative mx-auto w-full max-w-md lg:max-w-none">
            <div className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-br from-brand-200/60 via-lavender-200/40 to-sky-100/60 blur-2xl" />
            <div className="relative space-y-4">
              <div className="card ml-auto w-[85%] animate-fade-up p-4 [animation-delay:120ms]">
                <div className="flex items-center gap-3">
                  <Avatar user={{ name: 'Aarav S' }} size="md" />
                  <div className="flex-1">
                    <p className="text-sm font-semibold">Aarav · Frontend dev</p>
                    <div className="mt-1 flex gap-1"><span className="chip-teach">React</span><span className="chip-teach">CSS</span></div>
                  </div>
                  <span className="text-xs font-semibold text-brand-600">Teaches</span>
                </div>
              </div>
              <div className="flex items-center justify-center gap-3">
                <span className="h-px flex-1 bg-gradient-to-r from-transparent to-brand-300" />
                <span className="flex items-center gap-2 rounded-full bg-navy-900 px-4 py-2 text-sm font-semibold text-white shadow-lift">
                  <ArrowLeftRight size={16} /> 88% match
                </span>
                <span className="h-px flex-1 bg-gradient-to-l from-transparent to-brand-300" />
              </div>
              <div className="card w-[85%] animate-fade-up p-4 [animation-delay:240ms]">
                <div className="flex items-center gap-3">
                  <Avatar user={{ name: 'Priya N' }} size="md" />
                  <div className="flex-1">
                    <p className="text-sm font-semibold">Priya · Backend dev</p>
                    <div className="mt-1 flex gap-1"><span className="chip-learn">Python</span><span className="chip-learn">Django</span></div>
                  </div>
                  <span className="text-xs font-semibold text-sky-600">Teaches</span>
                </div>
              </div>
              <div className="card ml-6 flex w-[80%] items-center gap-3 p-3 [animation-delay:360ms]">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><CalendarCheck size={18} /></span>
                <div className="text-xs">
                  <p className="font-semibold text-navy-800">Session confirmed</p>
                  <p className="text-navy-400">React hooks ⇄ Python basics · Sat 6:00 PM</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="mx-auto -mt-6 max-w-6xl px-4 sm:px-6">
        <div className="card grid grid-cols-2 divide-navy-50 p-2 md:grid-cols-4 md:divide-x">
          {[
            [Users, 'Registered users', S?.users],
            [BookOpen, 'Skills available', S?.skills],
            [Handshake, 'Successful exchanges', S?.exchanges],
            [CalendarCheck, 'Learning sessions', S?.sessions],
          ].map(([Icon, label, value]) => (
            <div key={label} className="flex flex-col items-center gap-1 p-5 text-center">
              <Icon size={20} className="text-brand-500" />
              {stats.loading ? <Skeleton className="h-8 w-14" /> : <p className="font-display text-3xl font-extrabold text-navy-900">{compact(value || 0)}</p>}
              <p className="text-xs font-medium uppercase tracking-wide text-navy-400">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-24 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">How it works</p>
          <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Five steps to your next skill</h2>
          <p className="mt-3 text-navy-500">No money changes hands — your knowledge is your currency.</p>
        </div>
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map((s, i) => (
            <div key={s.title} className="card-hover relative p-6">
              <span aria-hidden="true" className="absolute right-5 top-4 font-display text-4xl font-extrabold text-lavender-200">{i + 1}</span>
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lift"><s.icon size={22} /></span>
              <h3 className="mt-5 font-semibold text-navy-900">{s.title}</h3>
              <p className="mt-1.5 text-sm text-navy-500">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Categories */}
      <section className="bg-surface py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">Popular categories</p>
              <h2 className="mt-2 text-3xl font-bold sm:text-4xl">What will you learn next?</h2>
            </div>
            <Link to="/explore" className="btn-secondary">Browse all skills <ArrowRight size={16} /></Link>
          </div>
          <div className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">
            {cats.loading
              ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-2xl" />)
              : cats.data?.categories.filter((c) => c.slug !== 'other').slice(0, 8).map((c) => {
                  const Icon = iconFor(c.icon);
                  return (
                    <Link key={c._id} to={`/explore?category=${c.slug}`} className="group rounded-2xl border border-navy-100 bg-gradient-to-br from-surface to-lavender-50 p-5 transition hover:-translate-y-1 hover:border-brand-200 hover:shadow-lift">
                      <span className="grid h-11 w-11 place-items-center rounded-xl bg-lavender-100 text-brand-700 transition group-hover:bg-brand-600 group-hover:text-white"><Icon size={20} /></span>
                      <h3 className="mt-4 font-semibold text-navy-900">{c.name}</h3>
                      <p className="text-xs text-navy-400">{c.skillCount} skills</p>
                    </Link>
                  );
                })}
          </div>
        </div>
      </section>

      {/* Featured members */}
      <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">Community</p>
          <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Featured mentors & learners</h2>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {featured.loading
            ? Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-48 rounded-2xl" />)
            : featured.data?.users.length === 0
              ? <p className="col-span-full text-center text-sm text-navy-500">Be one of the first members — <Link to="/register" className="font-semibold text-brand-600">join now</Link>.</p>
              : featured.data?.users.map((u) => (
                  <div key={u._id} className="card-hover p-6">
                    <div className="flex items-center gap-3">
                      <Avatar user={u} size="lg" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{u.name}</p>
                        <p className="truncate text-xs text-navy-400">{u.location || 'Global community'}</p>
                        <StarRating value={u.averageRating} count={u.ratingCount} size={12} showValue />
                      </div>
                    </div>
                    <p className="mt-3 line-clamp-2 text-sm text-navy-500">{u.bio}</p>
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {u.skillsOffered.slice(0, 3).map((s) => <span key={s._id} className="chip-teach">{s.name}</span>)}
                      {u.skillsWanted.slice(0, 2).map((s) => <span key={s._id} className="chip-learn">{s.name}</span>)}
                    </div>
                  </div>
                ))}
        </div>
      </section>

      {/* Feature strip */}
      <section className="bg-navy-950 py-20 text-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 md:grid-cols-4">
          {[
            [Sparkles, 'Smart matching', 'Explainable compatibility scores for every recommendation.'],
            [MessageSquare, 'Real-time chat', 'Typing indicators, read receipts and resource sharing.'],
            [CalendarCheck, 'Session scheduling', 'Propose, confirm, reschedule — with reminders.'],
            [Trophy, 'Gamified growth', 'Points, streaks, badges and monthly leaderboards.'],
          ].map(([Icon, t, d]) => (
            <div key={t}>
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/10 text-brand-300"><Icon size={20} /></span>
              <h3 className="mt-4 font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-navy-300">{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Testimonials */}
      <section id="testimonials" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-24 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">Testimonials</p>
          <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Loved by learners</h2>
        </div>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {!testimonials.loading && tlist.length === 0 && (
            <div className="card col-span-full p-10 text-center text-sm text-navy-500">
              <Quote className="mx-auto text-brand-200" size={28} />
              <p className="mt-3">Reviews from real completed exchanges will appear here. Complete an exchange and share your story!</p>
            </div>
          )}
          {tlist.slice(0, 3).map((t) => (
            <figure key={t._id} className="card p-6">
              <Quote className="text-brand-200" size={28} />
              <blockquote className="mt-3 text-sm leading-relaxed text-navy-600">“{t.feedback}”</blockquote>
              <figcaption className="mt-5 flex items-center gap-3">
                <Avatar user={t.reviewer} size="sm" />
                <div>
                  <p className="text-sm font-semibold">{t.reviewer?.name}</p>
                  <StarRating value={t.rating} size={12} />
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 bg-surface py-24">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">FAQ</p>
            <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Questions, answered</h2>
          </div>
          <div className="mt-10 space-y-3">
            {FAQ.map(([q, a], i) => (
              <div key={q} className="rounded-2xl border border-navy-100">
                <button className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-medium" onClick={() => setOpenFaq(openFaq === i ? -1 : i)} aria-expanded={openFaq === i}>
                  {q}
                  <ChevronDown size={18} className={`shrink-0 text-navy-400 transition ${openFaq === i ? 'rotate-180' : ''}`} />
                </button>
                {openFaq === i && <p className="animate-fade-up px-5 pb-5 text-sm leading-relaxed text-navy-500">{a}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-navy-800 px-8 py-14 text-center text-white shadow-lift">
          <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
          <h2 className="relative text-3xl font-bold sm:text-4xl">Ready to trade your first skill?</h2>
          <p className="relative mx-auto mt-3 max-w-xl text-brand-100">Join SkillBridge in under a minute and see who's waiting to learn from you.</p>
          <Link to="/register" className="btn relative mt-8 bg-surface px-6 py-3 text-base text-brand-700 hover:bg-lavender-50">Get Started — it's free <ArrowRight size={18} /></Link>
        </div>
      </section>
    </>
  );
}
