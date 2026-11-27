import React from 'react';
import { PWAInstallButton } from './PWAInstallButton';

export type WorkspaceSection = 'studio' | 'generate' | 'effects' | 'exports';

interface HeaderProps {
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  exportCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  activeSection,
  onSelectSection,
  exportCount,
}) => {
  const navItems: Array<{ id: WorkspaceSection; label: string }> = [
    { id: 'studio', label: 'Studio' },
    { id: 'generate', label: 'Generate Photo' },
    { id: 'effects', label: 'Effects' },
    { id: 'exports', label: exportCount > 0 ? `Exports (${exportCount})` : 'Exports' },
  ];

  return (
    <header className="sticky top-0 z-30 h-14 lg:h-16 bg-[#0B0D12]/95 backdrop-blur-md border-b border-white/8 px-4 lg:px-6 flex items-center justify-between gap-8">
      {/* Zone 1: Single text element wordmark */}
      <a
        href="#studio"
        onClick={(e) => {
          e.preventDefault();
          onSelectSection('studio');
        }}
        className="text-lg lg:text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
      >
        ED Multi Editor
      </a>

      {/* Zone 2: 4 single-line navigation links */}
      <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
        {navItems.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                isActive
                  ? 'text-white border-amber-500'
                  : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: 1 primary action (Install App button) */}
      <div className="flex items-center shrink-0">
        <PWAInstallButton />
      </div>
    </header>
  );
};
