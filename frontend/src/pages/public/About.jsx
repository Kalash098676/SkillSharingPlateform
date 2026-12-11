import { Link } from 'react-router-dom';
import { Heart, Scale, Eye, Users, ArrowRight } from 'lucide-react';

const VALUES = [
  [Heart, 'Knowledge as currency', 'Everyone has something worth teaching. SkillBridge removes money from the equation so learning is open to all.'],
  [Scale, 'Fair & reciprocal', 'Exchanges are two-way by design. Points, reviews and badges reward people who show up and share generously.'],
  [Eye, 'Transparent matching', 'Our recommendations use a clear, rule-based score — not a black box. Every match tells you exactly why it was suggested.'],
  [Users, 'Safe community', 'Chat only opens after both sides agree, and moderators review every report to keep the community respectful.'],
];

export default function About() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
      <div className="text-center">
        <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">About SkillBridge</p>
        <h1 className="mt-2 text-4xl font-extrabold sm:text-5xl">Learning should be a <span className="text-gradient">two-way street</span></h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-navy-500">
          SkillBridge connects people who want to learn with people who love to teach — and then lets them switch roles.
          A React developer teaches a Python engineer, who teaches them back. Nobody pays. Everybody grows.
        </p>
      </div>
      <div className="mt-14 grid gap-5 sm:grid-cols-2">
        {VALUES.map(([Icon, title, text]) => (
          <div key={title} className="card p-6">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-lavender-100 text-brand-700"><Icon size={20} /></span>
            <h3 className="mt-4 font-semibold">{title}</h3>
            <p className="mt-1.5 text-sm text-navy-500">{text}</p>
          </div>
        ))}
      </div>
      <div className="card mt-10 p-8">
        <h2 className="text-xl font-bold">How matching works</h2>
        <p className="mt-2 text-sm text-navy-500">Each potential partner gets a compatibility score out of 100:</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-4">
          {[['50', 'Reciprocal skills', 'You teach what they want, they teach what you want'], ['20', 'Experience fit', 'Teacher level vs. learner level'], ['15', 'Availability', 'Overlapping time slots'], ['15', 'Interests', 'Shared interests & learning style']].map(([pts, t, d]) => (
            <div key={t} className="rounded-2xl bg-lavender-50 p-4">
              <p className="font-display text-2xl font-extrabold text-brand-700">{pts}</p>
              <p className="text-sm font-semibold">{t}</p>
              <p className="mt-1 text-xs text-navy-500">{d}</p>
            </div>
          ))}
        </div>
        <p className="mt-5 text-xs text-navy-400">This is a rule-based algorithm, designed so an external AI service can be plugged in later for semantic skill similarity.</p>
      </div>
      <div className="mt-12 text-center">
        <Link to="/register" className="btn-primary px-6 py-3">Join the community <ArrowRight size={18} /></Link>
      </div>
    </div>
  );
}
