import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import Logo from '../../components/common/Logo';

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center bg-hero px-4 text-center">
      <div>
        <div className="mb-8 flex justify-center"><Logo /></div>
        <p className="font-display text-8xl font-extrabold text-gradient">404</p>
        <h1 className="mt-2 text-2xl font-bold">This bridge doesn't lead anywhere</h1>
        <p className="mt-2 text-navy-500">The page you're looking for doesn't exist or was moved.</p>
        <div className="mt-8 flex justify-center gap-3">
          <Link to="/" className="btn-primary">Go home</Link>
          <Link to="/explore" className="btn-secondary"><Compass size={16} /> Explore skills</Link>
        </div>
      </div>
    </div>
  );
}
