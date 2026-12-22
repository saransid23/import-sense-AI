import { useState } from 'react';
import EducationalSections from './EducationalSections';
import FaqAccordion from './FaqAccordion';

const DEMO_PRODUCTS = [
    { id: 'airpods-pro', name: 'Apple AirPods Pro 2', url: 'https://demo.importsense.ai/product/airpods-pro', tag: 'Electronics' },
    { id: 'logitech-mx-master', name: 'Logitech MX Master 3S', url: 'https://demo.importsense.ai/product/logitech-mx-master', tag: 'Peripherals' },
    { id: 'nike-air-max', name: 'Nike Air Max 90', url: 'https://demo.importsense.ai/product/nike-air-max', tag: 'Footwear' },
    { id: 'vitamin-d3', name: 'NOW Vitamin D3', url: 'https://demo.importsense.ai/product/vitamin-d3', tag: 'Supplements' },
    { id: 'samsung-galaxy-watch', name: 'Samsung Galaxy Watch 6', url: 'https://demo.importsense.ai/product/samsung-galaxy-watch', tag: 'Wearables' },
    { id: 'shein-dress', name: 'SHEIN Maxi Dress', url: 'https://demo.importsense.ai/product/shein-dress', tag: 'Clothing' },
];

const SUPPORTED_MARKETPLACES = [
    'Amazon US / UK / DE / CA / AU',
    'eBay US / UK',
    'Walmart',
    'AliExpress',
    'Shein',
    'iHerb',
    'Apple & Samsung Stores',
    'Nike & Adidas',
];

const IMPORT_CHANNELS = [
    { value: 'personal_courier', label: 'Personal Courier / Post' },
    { value: 'personal_baggage', label: 'Personal Baggage (Travel)' },
    { value: 'commercial', label: 'Commercial Import' },
];

export default function LandingPage({ onAnalyze, error, onOpenChat }) {
    const [url, setUrl] = useState('');
    const [importChannel, setImportChannel] = useState('personal_courier');
    const [showDemo, setShowDemo] = useState(false);

    const handleSubmit = (e) => {
        e.preventDefault();
        if (url.trim()) {
            onAnalyze(url.trim(), { importChannel });
        }
    };

    const handleDemoClick = (demoUrl) => {
        setUrl(demoUrl);
        onAnalyze(demoUrl, { importChannel });
    };

    return (
        <div id="top">
            {/* Editorial Hero Section */}
            <section id="import-calculator" className="hero-emerald-bg py-14 sm:py-20 px-4 sm:px-6 lg:px-8 border-b border-emerald-900/50">
                <div className="max-w-5xl mx-auto text-center">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-950/80 border border-emerald-400/35 text-xs font-bold text-[#34D399] mb-6">
                        <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                        Indian Import Duty, Compliance &amp; Price Intelligence
                    </div>

                    <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-[1.1] mb-5">
                        Know the{' '}
                        <span className="text-[#34D399]">Real Landed Cost</span>
                        <br className="hidden sm:block" /> Before You Import to India
                    </h1>

                    <p className="text-base sm:text-lg text-slate-200 max-w-2xl mx-auto mb-8 leading-relaxed">
                        Paste any international product URL. ImportSense AI converts currencies, estimates Indian BCD, SWS, and IGST, screens DGFT/CBIC compliance, and compares against Amazon India and Flipkart.
                    </p>

                    {/* Calculator / URL Submission Card */}
                    <form onSubmit={handleSubmit} id="analyze-form" className="max-w-3xl mx-auto mb-5">
                        <div className="bg-[#ECFDF5] rounded-none p-2 shadow-2xl border border-[#A7F3D0] flex flex-col sm:flex-row items-stretch gap-2">
                            <div className="flex-1 flex items-center gap-3 px-4 min-w-0">
                                <svg className="w-5 h-5 text-[#059669] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                                </svg>
                                <input
                                    id="product-url-input"
                                    type="text"
                                    value={url}
                                    onChange={(e) => setUrl(e.target.value)}
                                    placeholder="Paste product URL (e.g. https://www.amazon.com/dp/...)"
                                    className="w-full py-3.5 text-sm sm:text-base text-slate-900 placeholder-slate-400 font-medium bg-transparent border-none outline-none"
                                />
                            </div>
                            <select
                                id="import-channel-select"
                                aria-label="Import channel"
                                value={importChannel}
                                onChange={(e) => setImportChannel(e.target.value)}
                                className="px-3 py-3.5 text-xs sm:text-sm font-bold text-slate-800 bg-white border border-[#A7F3D0] rounded-none outline-none focus:border-[#10B981] cursor-pointer"
                            >
                                {IMPORT_CHANNELS.map((ch) => (
                                    <option key={ch.value} value={ch.value}>
                                        {ch.label}
                                    </option>
                                ))}
                            </select>
                            <button
                                id="analyze-button"
                                type="submit"
                                disabled={!url.trim()}
                                className="btn-gradient px-7 py-3.5 rounded-none text-sm sm:text-base cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                Analyse Product
                            </button>
                        </div>
                    </form>

                    {/* Error Alert */}
                    {error && (
                        <div className="max-w-2xl mx-auto mb-5 px-4 py-3 rounded-xl bg-rose-950/70 border border-rose-400/50 text-rose-200 text-sm font-semibold">
                            {error}
                        </div>
                    )}

                    {/* Sample / Demo Products Toggle */}
                    <div className="mb-8">
                        <button
                            id="toggle-demo-btn"
                            type="button"
                            onClick={() => setShowDemo((s) => !s)}
                            className="text-xs sm:text-sm font-bold text-[#34D399] hover:text-white transition-colors cursor-pointer underline underline-offset-4"
                        >
                            {showDemo ? 'Hide sample products' : 'Try a sample product analysis →'}
                        </button>

                        {showDemo && (
                            <div className="mt-4 max-w-3xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-left">
                                {DEMO_PRODUCTS.map((item) => (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => handleDemoClick(item.url)}
                                        className="p-3 rounded-none bg-[#ECFDF5] border border-[#A7F3D0] hover:border-[#10B981] hover:bg-[#D1FAE5] transition-all cursor-pointer flex items-center justify-between gap-2 shadow-sm"
                                    >
                                        <span className="text-xs font-bold text-slate-900 truncate">{item.name}</span>
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-none bg-emerald-50 text-[#059669] border border-emerald-200 shrink-0">
                                            {item.tag}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Supported Marketplaces */}
                    <div className="pt-6 border-t border-emerald-800/60">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300/80 mb-3">
                            Supported International Marketplaces (with Manual Fallback if Blocked)
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                            {SUPPORTED_MARKETPLACES.map((mp) => (
                                <span
                                    key={mp}
                                    className="text-xs font-medium px-3 py-1 rounded-full bg-white/10 text-slate-100 border border-white/15"
                                >
                                    {mp}
                                </span>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            {/* Educational Content & FAQ */}
            <EducationalSections onOpenChat={onOpenChat} />
            <FaqAccordion />
        </div>
    );
}
