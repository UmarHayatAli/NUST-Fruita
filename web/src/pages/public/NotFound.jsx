// 404 page (spec 12.2): any address that does not exist.
import { Link } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState.jsx';

export default function NotFound() {
  return (
    <EmptyState
      display
      icon={SearchX}
      title="Page not found"
      action={
        <Link
          to="/"
          className="rounded-full bg-brand px-4 py-2 font-semibold text-white transition-[background-color,transform] duration-150 ease-out hover:bg-brand-dark active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        >
          Back to the home page
        </Link>
      }
    >
      This page does not exist. It may have moved, or the link is wrong.
    </EmptyState>
  );
}
