// Placeholder for pages that later phases build. It shows the route works and is protected
// by the right role, and says which phase adds the real page.
import { Hammer } from 'lucide-react';
import { EmptyState } from '../components/ui/EmptyState.jsx';

export default function ComingSoon({ title, phase }) {
  return (
    <EmptyState icon={Hammer} title={title}>
      This page is built in Phase {phase}.
    </EmptyState>
  );
}
