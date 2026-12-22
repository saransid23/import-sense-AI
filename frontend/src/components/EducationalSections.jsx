import { useState } from 'react';

const HOW_IT_WORKS_STEPS = [
    {
        step: '01',
        title: 'Paste any product URL',
        desc: 'ProductAgent extracts the real title, currency, and price from supported global stores, or prompts you for verified manual entry if a site blocks automated access.',
        accent: '#10B981',
    },
    {
        step: '02',
        title: 'Live currency & HS classification',
        desc: 'CurrencyAgent converts the foreign price to INR, while DutyAgent matches the product to its Indian HS Code (e.g., 8518 for headphones, 9006 for cameras).',
        accent: '#06B6D4',
    },
    {
        step: '03',
        title: '7-agent regulatory & risk check',
        desc: 'ComplianceAgent queries DGFT, CBIC, ICEGATE, DoT/WPC, BIS, CDSCO, FSSAI, and CPCB rules while RiskAgent scores origin, category, and value risk.',
        accent: '#F59E0B',
    },
    {
        step: '04',
        title: 'Local price comparison & verdict',
        desc: 'PriceComparisonAgent checks Amazon India and Flipkart so RecommendationAgent can show whether importing or buying locally saves you money.',
        accent: '#EC4899',
    },
];

const EXAMPLE_BREAKDOWN_ROWS = [
    { component: 'Converted Product Base Price', formula: 'Foreign Price × Live Exchange Rate', sample: '₹20,000' },
    { component: 'Shipping & Insurance (CIF)', formula: '10% of Base Price (standard estimate)', sample: '₹2,000' },
    { component: 'Assessable Value (AV)', formula: 'Base Price + CIF Shipping', sample: '₹22,000' },
    { component: 'Basic Customs Duty (BCD)', formula: 'AV × HS Code BCD Rate (e.g., 20%)', sample: '₹4,400' },
    { component: 'Social Welfare Surcharge (SWS)', formula: '10% of BCD', sample: '₹440' },
    { component: 'Integrated GST (IGST)', formula: '(AV + BCD + SWS) × IGST Rate (e.g., 18%)', sample: '₹4,831' },
    { component: 'Total Estimated Landed Cost', formula: 'AV + BCD + SWS + IGST', sample: '₹31,671', highlight: true },
];

const SAMPLE_HS_CHAPTERS = [
    { code: '8471', category: 'Laptops & Computers', bcd: '0%', igst: '18%' },
    { code: '8517', category: 'Smartphones & Mobile Devices', bcd: '20%', igst: '18%' },
    { code: '8518', category: 'Headphones, Earbuds & Speakers', bcd: '20%', igst: '18%' },
    { code: '9006 / 8525', category: 'Cameras & Imaging Gear', bcd: '20%', igst: '18%' },
    { code: '6403', category: 'Footwear & Sneakers', bcd: '25%', igst: '18%' },
    { code: '2106', category: 'Health Supplements & Vitamins', bcd: '30%', igst: '18%' },
];

export default function EducationalSections({ onOpenChat }) {
    const [showFormulaDetail, setShowFormulaDetail] = useState(false);

    return (
        <>
            {/* How International Importing Works */}
            <section id="how-it-works" className="py-16 sm:py-20 bg-[#021A0E] border-b border-emerald-500/15">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="max-w-3xl mb-12">
                        <span className="inline-block text-xs font-extrabold uppercase tracking-widest text-[#34D399] bg-emerald-500/10 border border-emerald-400/30 px-3 py-1 rounded-full mb-3">
                            How It Works
                        </span>
                        <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
                            From foreign checkout price to true Indian landed cost
                        </h2>
                        <p className="text-sm sm:text-base text-emerald-100/75 mt-3 leading-relaxed">
                            Sticker prices on international websites rarely tell the full story. ImportSense AI runs a transparent 7-agent pipeline so you know the taxes, compliance rules, and local Indian alternatives before you pay.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                        {HOW_IT_WORKS_STEPS.map((item) => (
                            <div
                                key={item.step}
                                className="editorial-card p-6 flex flex-col justify-between"
                                style={{ borderTopWidth: '3px', borderTopColor: item.accent }}
                            >
                                <div>
                                    <h3 className="text-lg font-extrabold text-slate-900 mb-2">{item.title}</h3>
                                    <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Landed Cost & Import Duty Calculation Example */}
            <section id="import-duty" className="py-16 sm:py-20 bg-[#032213] border-b border-emerald-500/15">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                        <div className="lg:col-span-5 space-y-5">
                            <span className="inline-block text-xs font-extrabold uppercase tracking-widest text-[#34D399] bg-emerald-500/10 border border-emerald-400/30 px-3 py-1 rounded-full">
                                Landed Cost Methodology
                            </span>
                            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                                How ImportSense calculates Indian customs duty &amp; IGST
                            </h2>
                            <p className="text-sm sm:text-base text-emerald-100/75 leading-relaxed">
                                Indian customs taxes are compounded rather than added flatly. IGST is charged on top of the Assessable Value <em>plus</em> Basic Customs Duty and Social Welfare Surcharge.
                            </p>

                            <div className="p-4 rounded-xl bg-[#064E3B]/45 border border-emerald-400/30 text-sm text-emerald-50 space-y-1.5">
                                <p className="font-extrabold text-[#34D399]">Why taxes feel higher than expected</p>
                                <p className="text-emerald-100/80 leading-relaxed">
                                    A 20% BCD + 10% SWS + 18% IGST does not equal 38%—because IGST compounds on the duty-paid value, effective taxes on many electronics reach ~44.4% of the CIF value.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => setShowFormulaDetail((v) => !v)}
                                aria-expanded={showFormulaDetail}
                                className="inline-flex items-center gap-2 text-sm font-bold text-[#34D399] hover:text-white cursor-pointer"
                            >
                                <span>{showFormulaDetail ? 'Hide exact mathematical formulas' : 'View exact mathematical formulas'}</span>
                                <span>{showFormulaDetail ? '−' : '+'}</span>
                            </button>

                            {showFormulaDetail && (
                                <div className="p-4 rounded-xl bg-[#021A0E] border border-emerald-500/30 text-xs font-mono text-emerald-100/85 space-y-1.5">
                                    <p>AV = BaseINR + ShippingCIF</p>
                                    <p>BCD = AV × (BCD_Rate / 100)</p>
                                    <p>SWS = BCD × 0.10</p>
                                    <p>IGST = (AV + BCD + SWS) × (IGST_Rate / 100)</p>
                                    <p className="font-bold text-[#34D399]">Total Landed = AV + BCD + SWS + IGST</p>
                                </div>
                            )}
                        </div>

                        <div className="lg:col-span-7">
                            <div className="editorial-card overflow-hidden">
                                <div className="px-6 py-4 bg-[#064E3B] text-white flex items-center justify-between gap-2 flex-wrap">
                                    <div>
                                        <p className="text-xs font-bold uppercase tracking-wider text-[#34D399]">Illustrative Example Only</p>
                                        <p className="text-sm font-bold">Sample ₹20,000 Electronics Import (20% BCD, 18% IGST)</p>
                                    </div>
                                    <span className="text-[11px] font-semibold px-2.5 py-1 rounded-none bg-white/10 text-emerald-100">
                                        Formula Walkthrough
                                    </span>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse text-sm">
                                        <thead>
                                            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
                                                <th className="px-6 py-3">Cost Component</th>
                                                <th className="px-6 py-3">How It Is Calculated</th>
                                                <th className="px-6 py-3 text-right">Example Amount</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-200">
                                            {EXAMPLE_BREAKDOWN_ROWS.map((row) => (
                                                <tr
                                                    key={row.component}
                                                    className={row.highlight ? 'bg-emerald-50 font-extrabold text-slate-900' : 'text-slate-700'}
                                                >
                                                    <td className="px-6 py-3.5">{row.component}</td>
                                                    <td className="px-6 py-3.5 text-xs text-slate-500">{row.formula}</td>
                                                    <td className={`px-6 py-3.5 text-right ${row.highlight ? 'text-[#059669] text-base' : 'font-semibold'}`}>
                                                        {row.sample}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* HS Code Lookup & Currency Converter Reference */}
            <section id="hs-code-lookup" className="py-16 sm:py-20 bg-[#021A0E] border-b border-emerald-500/15">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
                    <div id="currency-converter" className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                        <div className="editorial-card p-6 sm:p-8 space-y-4">
                            <span className="inline-block text-xs font-extrabold uppercase tracking-widest text-[#06B6D4] bg-cyan-50 border border-cyan-200 px-3 py-1 rounded-none">
                                HS Code &amp; Tariff Reference
                            </span>
                            <h3 className="text-xl sm:text-2xl font-black text-slate-900">
                                Common Indian HS Chapters &amp; Duty Rates
                            </h3>
                            <p className="text-sm text-slate-600 leading-relaxed">
                                DutyAgent automatically maps your product name and category to its Indian HS Code. Below are common reference chapters from the project’s CBIC-based tariff table.
                            </p>
                            <div className="overflow-x-auto border border-slate-200 rounded-none bg-white">
                                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                                    <thead>
                                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[11px]">
                                            <th className="px-4 py-2.5">HS Code</th>
                                            <th className="px-4 py-2.5">Category</th>
                                            <th className="px-4 py-2.5">BCD</th>
                                            <th className="px-4 py-2.5">IGST</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200">
                                        {SAMPLE_HS_CHAPTERS.map((item) => (
                                            <tr key={item.code} className="text-slate-700">
                                                <td className="px-4 py-2.5 font-mono font-bold text-[#059669]">{item.code}</td>
                                                <td className="px-4 py-2.5">{item.category}</td>
                                                <td className="px-4 py-2.5 font-semibold">{item.bcd}</td>
                                                <td className="px-4 py-2.5 font-semibold">{item.igst}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        <div id="marketplace-analysis" className="editorial-card p-6 sm:p-8 space-y-4">
                            <span className="inline-block text-xs font-extrabold uppercase tracking-widest text-[#F59E0B] bg-amber-50 border border-amber-200 px-3 py-1 rounded-none">
                                Currency &amp; Marketplace Intelligence
                            </span>
                            <h3 className="text-xl sm:text-2xl font-black text-slate-900">
                                Live FX conversion + Indian price comparison
                            </h3>
                            <p className="text-sm text-slate-600 leading-relaxed">
                                ImportSense detects the listing currency from structured product data or ISO symbols (USD, EUR, GBP, JPY, AUD, CAD, AED, and 25+ others), converts it to INR via live exchange rates, and checks Amazon India and Flipkart to see if buying domestically is cheaper.
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                                <div className="p-4 rounded-none bg-slate-50 border border-slate-200">
                                    <p className="text-xs font-bold text-[#06B6D4] uppercase">Supported Origins</p>
                                    <p className="text-sm font-bold text-slate-900 mt-1">US, UK, EU, Japan, China, UAE &amp; more</p>
                                </div>
                                <div className="p-4 rounded-none bg-slate-50 border border-slate-200">
                                    <p className="text-xs font-bold text-[#EC4899] uppercase">Local Benchmarks</p>
                                    <p className="text-sm font-bold text-slate-900 mt-1">Amazon India &amp; Flipkart</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Customs Guide, Regulations & Why ImportSense */}
            <section id="customs-guide" className="py-16 sm:py-20 bg-[#032213] border-b border-emerald-500/15">
                <div id="import-regulations" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div id="resources" className="text-center max-w-3xl mx-auto mb-12">
                        <span className="inline-block text-xs font-extrabold uppercase tracking-widest text-[#34D399] bg-emerald-500/10 border border-emerald-400/30 px-3 py-1 rounded-full mb-3">
                            Customs &amp; Regulatory Clarity
                        </span>
                        <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
                            Why shoppers check ImportSense before ordering abroad
                        </h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="editorial-card p-6 space-y-2.5 border-t-[3px] border-t-[#10B981]">
                            <h3 className="text-lg font-extrabold text-slate-900">No surprise customs bills</h3>
                            <p className="text-sm text-slate-600 leading-relaxed">
                                See Base Price, CIF Shipping, BCD, SWS, and IGST separately before checkout so you know the real landed cost in INR.
                            </p>
                        </div>

                        <div className="editorial-card p-6 space-y-2.5 border-t-[3px] border-t-[#F59E0B]">
                            <h3 className="text-lg font-extrabold text-slate-900">Honest compliance verdicts</h3>
                            <p className="text-sm text-slate-600 leading-relaxed">
                                Distinguishes <strong>VERIFIED</strong>, <strong>RESTRICTED</strong>, and <strong>INSUFFICIENT_EVIDENCE</strong>—never claiming &ldquo;Legal to Import&rdquo; from generic portal text.
                            </p>
                        </div>

                        <div className="editorial-card p-6 space-y-2.5 border-t-[3px] border-t-[#06B6D4]">
                            <h3 className="text-lg font-extrabold text-slate-900">Ask Emerald anytime</h3>
                            <p className="text-sm text-slate-600 leading-relaxed">
                                Have questions about a specific HS code, duty rule, or local price comparison? Ask Emerald AI directly in the assistant panel.
                            </p>
                            {onOpenChat && (
                                <button
                                    type="button"
                                    onClick={onOpenChat}
                                    className="text-xs font-bold text-[#059669] hover:text-[#064E3B] cursor-pointer pt-1"
                                >
                                    Open Emerald AI →
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </section>
        </>
    );
}
