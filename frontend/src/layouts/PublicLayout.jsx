import { Outlet } from 'react-router-dom';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import PageTransition from '../components/common/PageTransition';

export default function PublicLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-col bg-hero">
      <Navbar />
      <main className="flex-1">
        <PageTransition>{children || <Outlet />}</PageTransition>
      </main>
      <Footer />
    </div>
  );
}
