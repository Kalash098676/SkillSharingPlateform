import { Link } from 'react-router-dom';
import { GraduationCap, BookOpen } from 'lucide-react';
import { iconFor } from '../../utils/icons';

export default function SkillCard({ skill }) {
  const Icon = iconFor(skill.category?.icon);
  return (
    <Link to={`/skills/${skill._id}`} className="card-hover group flex flex-col p-5">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-lavender-100 text-brand-700 transition group-hover:bg-brand-600 group-hover:text-white">
          <Icon size={20} />
        </span>
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-navy-900">{skill.name}</h3>
          <p className="text-xs text-navy-400">{skill.category?.name}</p>
        </div>
      </div>
      {skill.description && <p className="mt-3 line-clamp-2 text-sm text-navy-500">{skill.description}</p>}
      <div className="mt-4 flex gap-3 text-xs">
        <span className="flex items-center gap-1 font-medium text-brand-700"><GraduationCap size={14} /> {skill.teachCount || 0} teaching</span>
        <span className="flex items-center gap-1 font-medium text-sky-700"><BookOpen size={14} /> {skill.learnCount || 0} learning</span>
      </div>
    </Link>
  );
}
