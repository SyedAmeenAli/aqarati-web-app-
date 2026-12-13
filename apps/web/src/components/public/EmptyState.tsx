import type { ReactNode } from 'react';

export function EmptyState({ title, body, action, headingLevel = 2 }: { title: string; body: string; action?: ReactNode; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <div className="empty-state">
      <Heading>{title}</Heading>
      <p>{body}</p>
      {action}
    </div>
  );
}
