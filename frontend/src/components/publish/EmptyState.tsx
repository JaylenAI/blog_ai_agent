export function EmptyState({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="pk-empty-state">
      {icon}
      <p className="pk-empty-title">{title}</p>
      <p className="pk-empty-desc">{description}</p>
    </div>
  );
}
