import { Sparkles, ArrowLeftRight, ShieldCheck } from 'lucide-react';
import Logo from '../../components/common/Logo';

export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-navy-900 via-navy-950 to-brand-900 p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -right-24 top-24 h-80 w-80 rounded-full bg-brand-500/30 blur-3xl" />
        <div className="absolute -left-20 bottom-10 h-72 w-72 rounded-full bg-sky-500/20 blur-3xl" />
        <Logo light />
        <div className="relative mt-auto max-w-md">
          <h2 className="text-4xl font-bold leading-tight">Share What You Know.<br /><span className="text-brand-300">Learn What You Love.</span></h2>
          <ul className="mt-8 space-y-4 text-navy-200">
            <li className="flex gap-3"><ArrowLeftRight className="shrink-0 text-brand-300" size={20} /> Swap skills one-to-one — no money involved.</li>
            <li className="flex gap-3"><Sparkles className="shrink-0 text-brand-300" size={20} /> Explainable compatibility scores for every match.</li>
            <li className="flex gap-3"><ShieldCheck className="shrink-0 text-brand-300" size={20} /> Moderated community with ratings and reviews.</li>
          </ul>
        </div>
      </div>
      <div className="flex flex-col bg-hero px-4 py-8 sm:px-8">
        <div className="lg:hidden"><Logo /></div>
        <div className="mx-auto my-auto w-full max-w-md animate-fade-up py-10">
          <h1 className="text-3xl font-bold text-navy-950">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-navy-500">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  );
}
