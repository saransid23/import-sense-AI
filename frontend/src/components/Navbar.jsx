import { useState } from 'react';

const MAIN_NAV = [
    { label: 'Home', target: 'top', action: 'home' },
    { label: 'Import Calculator', target: 'import-calculator' },
    { label: 'Marketplace Analysis', target: 'marketplace-analysis' },
    { label: 'How It Works', target: 'how-it-works' },
    { label: 'Resources', target: 'resources' },
    { label: 'Emerald AI', target: 'emerald-ai', action: 'chat' },
];

const SECONDARY_NAV = [
    { label: 'Import Duty', target: 'import-duty' },
    { label: 'HS Code Lookup', target: 'hs-code-lookup' },
    { label: 'Currency Converter', target: 'currency-converter' },
    { label: 'Customs Guide', target: 'customs-guide' },
    { label: 'Import Regulations', target: 'import-regulations' },
    { label: 'FAQs', target: 'faqs' },
];

export default function Navbar({ onNavigateHome, onOpenChat }) {
    const [mobileOpen, setMobileOpen] = useState(false);

    const handleNavClick = (item) => {
        setMobileOpen(false);
        if (item.action === 'chat') {
            if (onOpenChat) onOpenChat();
            return;
        }
        if (item.action === 'home') {
            if (onNavigateHome) onNavigateHome('top');
            return;
        }
        if (onNavigateHome) {
            onNavigateHome(item.target);
        } else {
            const el = document.getElementById(item.target);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    return (
        <header className="sticky top-0 z-40 bg-[#021A0E]/95 backdrop-blur-md border-b border-emerald-500/20">
            {/* Primary Navigation */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="h-16 flex items-center justify-between gap-4">
                    {/* Brand */}
                    <button
                        type="button"
                        onClick={() => handleNavClick({ action: 'home', target: 'top' })}
                        className="flex items-center cursor-pointer group focus:outline-none"
                    >
                        <span className="text-lg font-black tracking-tight text-white">
                            Import<span className="text-[#34D399]">Sense</span> AI
                        </span>
                    </button>

                    {/* Desktop Main Links */}
                    <nav className="hidden lg:flex items-center gap-1" aria-label="Main navigation">
                        {MAIN_NAV.map((item) => (
                            <button
                                key={item.label}
                                type="button"
                                onClick={() => handleNavClick(item)}
                                className={
                                    item.action === 'chat'
                                        ? 'ml-2 px-4 py-2 rounded-full text-sm font-bold bg-gradient-to-r from-[#10B981] to-[#059669] text-white hover:from-[#34D399] hover:to-[#10B981] transition-all cursor-pointer shadow-sm border border-emerald-400/30'
                                        : 'px-3.5 py-2 rounded-lg text-sm font-semibold text-emerald-100/80 hover:text-[#34D399] hover:bg-emerald-500/10 transition-colors cursor-pointer'
                                }
                            >
                                {item.label}
                            </button>
                        ))}
                    </nav>

                    {/* Mobile Menu Toggle */}
                    <div className="flex items-center gap-2 lg:hidden">
                        <button
                            type="button"
                            onClick={() => handleNavClick({ action: 'chat' })}
                            className="px-3 py-1.5 rounded-full text-xs font-bold bg-[#10B981] text-white hover:bg-[#059669] transition-colors cursor-pointer"
                        >
                            Emerald AI
                        </button>
                        <button
                            type="button"
                            onClick={() => setMobileOpen((o) => !o)}
                            className="p-2 rounded-lg border border-emerald-500/30 text-emerald-100 hover:bg-emerald-500/15 cursor-pointer"
                            aria-expanded={mobileOpen}
                            aria-label="Toggle navigation menu"
                        >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                {mobileOpen ? (
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                                ) : (
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
                                )}
                            </svg>
                        </button>
                    </div>
                </div>
            </div>

            {/* Secondary Navigation */}
            <div className="hidden md:block bg-[#032414] border-t border-emerald-500/15">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <nav className="h-10 flex items-center gap-6 overflow-x-auto" aria-label="Secondary navigation">
                        {SECONDARY_NAV.map((item) => (
                            <button
                                key={item.label}
                                type="button"
                                onClick={() => handleNavClick(item)}
                                className="text-xs font-semibold text-emerald-100/75 hover:text-[#34D399] whitespace-nowrap transition-colors cursor-pointer py-1 border-b-2 border-transparent hover:border-[#10B981]"
                            >
                                {item.label}
                            </button>
                        ))}
                    </nav>
                </div>
            </div>

            {/* Mobile Drawer */}
            {mobileOpen && (
                <div className="lg:hidden bg-[#032414] border-t border-emerald-500/20 px-4 py-4 space-y-4 shadow-2xl">
                    <div className="space-y-1">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#34D399] px-2">Navigation</p>
                        {MAIN_NAV.map((item) => (
                            <button
                                key={item.label}
                                type="button"
                                onClick={() => handleNavClick(item)}
                                className="w-full text-left px-3 py-2 rounded-lg text-sm font-semibold text-emerald-50 hover:bg-emerald-500/15 hover:text-[#34D399] cursor-pointer"
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>
                    <div className="pt-3 border-t border-emerald-500/20 space-y-1">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#06B6D4] px-2">Import Topics</p>
                        <div className="grid grid-cols-2 gap-1">
                            {SECONDARY_NAV.map((item) => (
                                <button
                                    key={item.label}
                                    type="button"
                                    onClick={() => handleNavClick(item)}
                                    className="text-left px-3 py-2 rounded-lg text-xs font-semibold text-emerald-100/80 hover:bg-emerald-500/15 hover:text-[#34D399] cursor-pointer"
                                >
                                    {item.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </header>
    );
}
