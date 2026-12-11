import { Link } from 'react-router-dom';
import { Github, Linkedin, Twitter, Instagram } from 'lucide-react';
import Logo from '../common/Logo';

const COLS = [
  { title: 'Platform', links: [['Explore Skills', '/explore'], ['How It Works', '/#how-it-works'], ['Get Started', '/register'], ['Login', '/login']] },
  { title: 'Company', links: [['About', '/about'], ['FAQ', '/#faq'], ['Testimonials', '/#testimonials']] },
  { title: 'Community', links: [['Leaderboard', '/leaderboard'], ['Smart Matches', '/matches'], ['Sessions', '/sessions']] },
];

export default function Footer() {
  return (
    <footer className="bg-navy-950 text-navy-200">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-5">
        <div className="md:col-span-2">
          <Logo light />
          <p className="mt-4 max-w-xs text-sm text-navy-300">Share What You Know. Learn What You Love. A community where knowledge is the only currency.</p>
          <div className="mt-5 flex gap-2">
            {[[Github, 'https://github.com'], [Linkedin, 'https://linkedin.com'], [Twitter, 'https://x.com'], [Instagram, 'https://instagram.com']].map(([Icon, href]) => (
              <a key={href} href={href} target="_blank" rel="noreferrer" className="grid h-9 w-9 place-items-center rounded-lg bg-white/5 text-navy-200 transition hover:bg-brand-600 hover:text-white" aria-label={href}>
                <Icon size={16} />
              </a>
            ))}
          </div>
        </div>
        {COLS.map((c) => (
          <div key={c.title}>
            <h4 className="mb-3 text-sm font-semibold text-white">{c.title}</h4>
            <ul className="space-y-2 text-sm">
              {c.links.map(([label, to]) => (
                <li key={label}><Link to={to} className="text-navy-300 transition hover:text-white">{label}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-navy-400">© {new Date().getFullYear()} SkillBridge. Built for learners, by learners.</div>
    </footer>
  );
}
