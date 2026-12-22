export default function Footer({ onNavigateHome, onOpenChat }) {
    const go = (target) => {
        if (target === 'emerald-ai') {
            if (onOpenChat) onOpenChat();
            return;
        }
        if (onNavigateHome) {
            onNavigateHome(target);
        }
    };

    return (
        <footer className="bg-[#021A0E] text-white border-t border-emerald-900/60 mt-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
                <div className="grid grid-cols-2 md:grid-cols-5 gap-8 pb-12 border-b border-emerald-900/70">
                    {/* Brand Column */}
                    <div className="col-span-2 md:col-span-1 space-y-3">
                        <span className="inline-block text-base font-black tracking-tight text-white">
                            Import<span className="text-[#34D399]">Sense</span> AI
                        </span>
                        <p className="text-xs text-slate-300 leading-relaxed">
                            Indian import intelligence platform combining customs duty estimation, DGFT/CBIC regulatory checks, and local marketplace price comparison.
                        </p>
                    </div>

                    {/* Column 1: Products */}
                    <div>
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#34D399] mb-3">Products</h3>
                        <ul className="space-y-2 text-sm text-slate-300">
                            <li>
                                <button type="button" onClick={() => go('import-calculator')} className="hover:text-white transition-colors cursor-pointer">
                                    Import Calculator
                                </button>
                            </li>
                            <li>
                                <button type="button" onClick={() => go('marketplace-analysis')} className="hover:text-white transition-colors cursor-pointer">
                                    Marketplace Analysis
                                </button>
                            </li>
                            <li>
                                <button type="button" onClick={() => go('emerald-ai')} className="hover:text-white transition-colors cursor-pointer">
                                    Emerald AI
                                </button>
                            </li>
                        </ul>
                    </div>

                    {/* Column 2: Import Tools */}
                    <div>
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#34D399] mb-3">Import Tools</h3>
                        <ul className="space-y-2 text-sm text-slate-300">
                            <li>
                                <button type="button" onClick={() => go('hs-code-lookup')} className="hover:text-white transition-colors cursor-pointer">
                                    HS Code Lookup
                                </button>
                            </li>
                            <li>
                                <button type="button" onClick={() => go('currency-converter')} className="hover:text-white transition-colors cursor-pointer">
                                    Currency Converter
                                </button>
                            </li>
                            <li>
                                <button type="button" onClick={() => go('import-duty')} className="hover:text-white transition-colors cursor-pointer">
                                    Duty Calculator
                                </button>
                            </li>
                        </ul>
                    </div>

                    {/* Column 3: Resources */}
                    <div>
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#34D399] mb-3">Resources</h3>
                        <ul className="space-y-2 text-sm text-slate-300">
                            <li>
                                <button type="button" onClick={() => go('customs-guide')} className="hover:text-white transition-colors cursor-pointer">
                                    Import Guides
                                </button>
                            </li>
                            <li>
                                <button type="button" onClick={() => go('import-regulations')} className="hover:text-white transition-colors cursor-pointer">
                                    Customs Information
                                </button>
                            </li>
                            <li>
                                <button type="button" onClick={() => go('faqs')} className="hover:text-white transition-colors cursor-pointer">
                                    FAQs
                                </button>
                            </li>
                            <li>
                                <button type="button" onClick={() => go('how-it-works')} className="hover:text-white transition-colors cursor-pointer">
                                    Methodology
                                </button>
                            </li>
                        </ul>
                    </div>

                    {/* Column 4: Company & Team */}
                    <div>
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#34D399] mb-3">Project &amp; Team</h3>
                        <ul className="space-y-2 text-sm text-slate-300">
                            <li>
                                <button type="button" onClick={() => go('how-it-works')} className="hover:text-white transition-colors cursor-pointer">
                                    About ImportSense AI
                                </button>
                            </li>
                            <li>
                                <a
                                    href="https://github.com/saransid23/import-sense-AI/graphs/contributors"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:text-white transition-colors"
                                >
                                    Contributors
                                </a>
                            </li>
                            <li>
                                <a
                                    href="https://github.com/saransid23/import-sense-AI"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:text-white transition-colors"
                                >
                                    GitHub
                                </a>
                            </li>
                            <li>
                                <a
                                    href="https://github.com/saransid23/import-sense-AI/issues"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:text-white transition-colors"
                                >
                                    Contact / Issues
                                </a>
                            </li>
                        </ul>
                    </div>
                </div>

                {/* Legal & Data Sources Disclaimer */}
                <div className="pt-8 space-y-2 text-xs text-slate-400 leading-relaxed">
                    <p>
                        <strong className="text-slate-200">Data Sources:</strong> Exchange rates are fetched from live FX APIs with fallback reference rates. Customs tariff classifications and duty rates are derived from CBIC Customs Tariff schedules and HS Code reference tables; regulatory checks query DGFT, CBIC, ICEGATE, DoT/WPC, BIS, CDSCO, FSSAI, CPCB, and MeitY sources where available.
                    </p>
                    <p>
                        <strong className="text-slate-200">Disclaimer:</strong> ImportSense AI provides informational landed-cost estimates and automated compliance screening. Final customs duty, IGST, and import eligibility are determined by Indian Customs (CBIC / ICEGATE) at the time of clearance. Always verify restricted or unverified items with a licensed customs broker before purchasing.
                    </p>
                </div>
            </div>
        </footer>
    );
}
