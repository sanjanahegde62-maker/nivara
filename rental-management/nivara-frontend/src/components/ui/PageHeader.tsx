import type { ReactNode } from 'react';

export default function PageHeader({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <header className="mb-6 flex flex-col gap-4 border-b border-[#e3e1d9] pb-5 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
      <h1 className="font-display text-3xl font-medium tracking-tight text-[#172F3B] sm:text-[2rem]">{title}</h1>
      <p className="mt-1.5 max-w-2xl text-sm leading-6 text-[#738080]">{description}</p>
    </div>
    {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
  </header>;
}
