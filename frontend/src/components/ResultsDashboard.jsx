import { useState } from 'react';
import IntelligenceScore from './IntelligenceScore';
import CostBreakdownChart from './CostBreakdownChart';
import PriceComparisonChart from './PriceComparisonChart';

function formatINR(value) {
    if (value == null) return 'N/A';
    return '₹' + Number(value).toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

function MatchBadge({ score, status }) {
    let cls = 'bg-rose-50 text-rose-700 border-rose-200';
    let label = 'No match';
    if (status === 'exact_match') {
        cls = 'bg-emerald-50 text-[#059669] border-emerald-200';
        label = `${score}% Exact`;
    } else if (status === 'simulated_match') {
        cls = 'bg-cyan-50 text-cyan-700 border-cyan-200';
        label = `${score}% Simulated`;
    } else if (status === 'approximate') {
        cls = 'bg-amber-50 text-amber-700 border-amber-200';
        label = `${score}% Approx`;
    }
    return (
        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-none border ${cls}`}>
            {label}
        </span>
    );
}

function ScoreRing({ score, label, color }) {
    const radius = 30;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (score / 100) * circumference;
    return (
        <div className="flex flex-col items-center gap-1.5">
            <div className="relative w-20 h-20">
                <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
                    <circle cx="40" cy="40" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="8" />
                    <circle
                        cx="40"
                        cy="40"
                        r={radius}
                        fill="none"
                        stroke={color || '#10b981'}
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={offset}
                        style={{ transition: 'stroke-dashoffset 0.8s ease-in-out' }}
                    />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-xl font-black text-slate-900">{score}</span>
                </div>
            </div>
            <p className="text-[11px] text-center text-slate-600 font-bold max-w-[110px] leading-tight">
                {label}
            </p>
        </div>
    );
}

function ScoreBar({ label, score, reason }) {
    const [expanded, setExpanded] = useState(false);
    const pct = Math.max(0, Math.min(100, score || 0));
    const barColor = pct >= 70 ? '#10B981' : pct >= 45 ? '#F59E0B' : '#ef4444';

    return (
        <div className="space-y-1">
            <button
                type="button"
                onClick={() => setExpanded((e) => !e)}
                className="w-full text-left cursor-pointer group"
                aria-expanded={expanded}
            >
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span className="group-hover:text-[#059669] transition-colors">{label}</span>
                    <span className="font-bold text-slate-900">{pct}/100</span>
                </div>
                <div className="mt-1 h-2 rounded-none bg-slate-200 overflow-hidden">
                    <div
                        className="h-full rounded-none transition-all duration-500"
                        style={{ width: `${pct}%`, backgroundColor: barColor }}
                    />
                </div>
            </button>
            {expanded && reason && (
                <p className="text-xs text-slate-600 bg-white border border-slate-200 rounded-none px-3 py-2">
                    {reason}
                </p>
            )}
        </div>
    );
}

function TariffBreakdownTable({ importCosts }) {
    const [showFormulas, setShowFormulas] = useState(false);
    const rows = [
        {
            label: 'Converted Base Price',
            value: formatINR(importCosts.basePrice),
            formula: 'Original Price × Exchange Rate',
            badge: 'Converted',
        },
        {
            label: 'Shipping & Insurance (CIF)',
            value: formatINR(importCosts.shipping),
            formula: '10% of Base Price (estimated CIF)',
            badge: 'Estimated',
        },
        {
            label: 'Assessable Value (AV)',
            value: formatINR(importCosts.assessableValue),
            formula: 'Base Price + Shipping (CIF)',
        },
        {
            label: `Basic Customs Duty (${importCosts.dutyRate || 'N/A'})`,
            value: formatINR(importCosts.customsDuty),
            formula: `AV × ${importCosts.dutyRate || 'BCD Rate'}`,
        },
        {
            label: `Social Welfare Surcharge (${importCosts.social_welfare_surcharge || '10% of BCD'})`,
            value: formatINR(importCosts.swsAmount),
            formula: '10% × Basic Customs Duty',
        },
        {
            label: `IGST (${importCosts.igstRate || 'N/A'})`,
            value: formatINR(importCosts.igst),
            formula: `(AV + BCD + SWS) × ${importCosts.igstRate || 'IGST Rate'}`,
        },
    ];

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Tax &amp; Duty Breakdown
                </span>
                <button
                    type="button"
                    onClick={() => setShowFormulas((s) => !s)}
                    className="text-xs font-bold text-[#059669] hover:text-[#064E3B] cursor-pointer"
                    aria-expanded={showFormulas}
                >
                    {showFormulas ? 'Hide formulas' : 'Show formulas'}
                </button>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-none overflow-hidden text-xs sm:text-sm">
                {rows.map((row) => (
                    <div key={row.label} className="px-4 py-2.5 bg-white flex items-center justify-between gap-2">
                        <div>
                            <div className="flex items-center gap-2">
                                <span className="font-medium text-slate-700">{row.label}</span>
                                {row.badge && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-none bg-slate-100 text-slate-600">
                                        {row.badge}
                                    </span>
                                )}
                            </div>
                            {showFormulas && (
                                <p className="text-[11px] font-mono text-slate-500 mt-0.5">{row.formula}</p>
                            )}
                        </div>
                        <span className="font-bold text-slate-900 shrink-0">{row.value}</span>
                    </div>
                ))}
                <div className="px-4 py-3 bg-emerald-50 flex items-center justify-between gap-2 font-extrabold">
                    <span className="text-[#064E3B]">Total Estimated Landed Cost</span>
                    <span className="text-base text-[#059669]">{formatINR(importCosts.totalLandedCost)}</span>
                </div>
            </div>
        </div>
    );
}

function EvidenceSnippetRow({ source, text, score, agent, isProductSpecific }) {
    const [expanded, setExpanded] = useState(false);
    const scorePct = Math.round((score || 0) * 100);
    const isLong = text && text.length > 120;
    const displayText = !expanded && isLong ? text.slice(0, 120) + '...' : text;

    return (
        <div className="p-3 rounded-none bg-slate-50 border border-slate-200 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-bold text-slate-900 truncate max-w-[240px]" title={source}>
                    {source || agent || 'Regulatory Source'}
                </span>
                <div className="flex items-center gap-1.5">
                    <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-none border ${
                            isProductSpecific
                                ? 'bg-emerald-50 text-[#059669] border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                    >
                        {isProductSpecific ? 'Product-Specific' : 'Generic Reference'}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-none bg-slate-200/70 text-slate-700">
                        {scorePct > 0 ? `${scorePct}% Match` : 'Rulebook Match'}
                    </span>
                </div>
            </div>
            <p className="text-slate-600 leading-relaxed">
                &ldquo;{displayText}&rdquo;
                {isLong && (
                    <button
                        type="button"
                        onClick={() => setExpanded(!expanded)}
                        className="ml-1.5 text-[#059669] font-bold hover:underline cursor-pointer"
                    >
                        {expanded ? 'show less' : 'show more'}
                    </button>
                )}
            </p>
        </div>
    );
}

function ComplianceIssueCard({ issue, severity }) {
    const isHigh = severity === 'high';
    return (
        <div
            className={`p-4 rounded-none border space-y-1.5 ${
                isHigh ? 'bg-rose-50 border-rose-200' : 'bg-amber-50 border-amber-200'
            }`}
        >
            <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-sm font-extrabold text-slate-900">{issue.title}</span>
                {issue.authority && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-none bg-white border border-slate-200 text-slate-700">
                        {issue.authority}
                    </span>
                )}
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{issue.message}</p>
            {issue.sourceRef && <p className="text-[11px] text-slate-500 font-medium">{issue.sourceRef}</p>}
        </div>
    );
}

function FeedbackWidget({ productName, complianceLevel }) {
    const [submitted, setSubmitted] = useState(false);
    const [showNotes, setShowNotes] = useState(false);
    const [notes, setNotes] = useState('');
    const [loading, setLoading] = useState(false);

    const submitFeedback = async (outcome, customNotes = '') => {
        setLoading(true);
        try {
            await fetch('/api/feedback', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    agent: 'import_compliance',
                    product_name: productName || 'Unknown Product',
                    predicted_level: complianceLevel || 'SAFE',
                    outcome,
                    notes: customNotes,
                }),
            });
        } catch (err) {
            console.error('[Feedback] Call failed:', err);
        } finally {
            setLoading(false);
            setSubmitted(true);
        }
    };

    return (
        <div className="mt-5 pt-4 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-none bg-slate-50 border border-slate-200">
                <span className="text-xs font-bold text-slate-800">Was this compliance check accurate?</span>
                {submitted ? (
                    <span className="text-xs font-bold text-[#059669]">✓ Thanks — feedback recorded</span>
                ) : (
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            disabled={loading}
                            onClick={() => submitFeedback('approved', '')}
                            className="px-3 py-1 text-xs font-bold rounded-none border border-emerald-300 text-[#059669] bg-emerald-50 hover:bg-emerald-100 cursor-pointer"
                        >
                            Accurate
                        </button>
                        <button
                            type="button"
                            disabled={loading}
                            onClick={() => setShowNotes(true)}
                            className="px-3 py-1 text-xs font-bold rounded-none border border-amber-300 text-amber-700 bg-amber-50 hover:bg-amber-100 cursor-pointer"
                        >
                            Flag Issue
                        </button>
                    </div>
                )}
            </div>

            {showNotes && !submitted && (
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        submitFeedback('flagged', notes);
                    }}
                    className="mt-3 p-3 rounded-none bg-slate-50 border border-slate-200 space-y-2"
                >
                    <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Optional: What was inaccurate or missing?"
                        rows={2}
                        className="w-full text-xs p-2.5 rounded-none bg-white text-slate-900 border border-slate-300 focus:outline-none focus:border-[#10B981]"
                    />
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => submitFeedback('flagged', '')}
                            className="px-3 py-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                            Skip &amp; Submit
                        </button>
                        <button
                            type="submit"
                            disabled={loading}
                            className="px-3 py-1.5 text-xs font-bold rounded-none bg-[#10B981] text-white hover:bg-[#059669] cursor-pointer"
                        >
                            Submit Feedback
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
}

export default function ResultsDashboard({ data, onReset }) {
    const { product, importCosts, localPrices, risk, compliance, recommendation, analysisTime } = data;
    const recData = recommendation;
    const scoreData = recData.dealScore || recData.importIntelligenceScore;
    const identity = product.identity;

    const isProhibited = compliance?.isProhibited || compliance?.isRestricted;
    const isInsufficient =
        compliance?.verificationStatus === 'INSUFFICIENT_EVIDENCE' ||
        (compliance?.complianceLevel === 'SAFE' && compliance?.insufficientEvidence);
    const hasLocalComparison =
        recData.hasLocalComparison !== false && !recData.recommendation.toLowerCase().includes('unavailable');
    const isImportBetter = !isProhibited && hasLocalComparison && recData.recommendation.toLowerCase().includes('import the');
    const isNeutralBanner = !isProhibited && !hasLocalComparison;

    const displayBadge = isInsufficient
        ? 'INSUFFICIENT_EVIDENCE'
        : compliance?.verificationStatus || compliance?.complianceLevel;
    const displayLabel = isInsufficient
        ? 'Unverified — Insufficient Evidence'
        : compliance?.status?.label || 'Compliance Status';
    const displayShortMsg = isInsufficient
        ? compliance?.insufficientEvidenceNote ||
          'No product-specific regulatory evidence was found in retrieved government texts. Verify ITC-HS and BIS requirements manually before importing.'
        : compliance?.status?.shortMsg || '';

    const allIssues = [...(compliance?.violations || []), ...(compliance?.warnings || [])];
    const matchedSources = compliance?.matchedSources || [];

    return (
        <div className="min-h-screen bg-[#021A0E] py-6 sm:py-8 px-4 sm:px-6 lg:px-8">
            <div className="max-w-6xl mx-auto space-y-6">
                {/* Report Top Bar */}
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                        <p className="text-xs font-extrabold uppercase tracking-widest text-[#34D399]">
                            Import Intelligence Report
                        </p>
                        <h1 className="text-xl sm:text-2xl font-black text-white mt-0.5">
                            {product.name}
                        </h1>
                    </div>
                    <button
                        id="new-analysis-btn"
                        type="button"
                        onClick={onReset}
                        className="px-4 py-2 rounded-xl bg-[#032816] border border-emerald-500/35 text-sm font-bold text-white hover:border-[#34D399] hover:text-[#34D399] transition-colors cursor-pointer"
                    >
                        ← Analyse Another Product
                    </button>
                </div>

                {/* Executive Verdict Banner */}
                <div
                    className={`editorial-card p-6 border-l-4 ${
                        isImportBetter
                            ? 'border-l-[#10B981]'
                            : isNeutralBanner
                              ? 'border-l-[#F59E0B]'
                              : 'border-l-rose-500'
                    }`}
                >
                    <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                        <div className="space-y-2 text-center md:text-left">
                            <span
                                className={`inline-block text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-none ${
                                    isImportBetter
                                        ? 'bg-emerald-50 text-[#059669] border border-emerald-200'
                                        : isNeutralBanner
                                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                          : 'bg-rose-50 text-rose-800 border border-rose-200'
                                }`}
                            >
                                AI Verdict
                            </span>
                            <h2 className="text-2xl sm:text-3xl font-black text-slate-900">{recData.recommendation}</h2>
                            <p className="text-sm sm:text-base max-w-2xl leading-relaxed text-slate-600">
                                {recData.reason}
                            </p>
                            <div
                                className={`inline-flex items-center px-3.5 py-1.5 rounded-none text-xs sm:text-sm font-bold ${
                                    isImportBetter
                                        ? 'bg-emerald-50 text-[#059669] border border-emerald-200'
                                        : isNeutralBanner
                                          ? 'bg-amber-50 text-amber-900 border border-amber-200'
                                          : 'bg-rose-50 text-rose-900 border border-rose-200'
                                }`}
                            >
                                {recData.savingsText}
                            </div>
                        </div>
                        <div className="shrink-0 rounded-none p-3 bg-[#021A0E]">
                            <IntelligenceScore score={scoreData.score} label={scoreData.label} color={scoreData.color} />
                        </div>
                    </div>
                </div>

                {/* Product Summary & Currency Conversion */}
                <div className="editorial-card p-6 space-y-5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#059669]">
                            Product &amp; Currency Summary
                        </h3>
                        {identity?.identityConfidence && (
                            <span className="text-xs font-bold px-2.5 py-1 rounded-none bg-emerald-50 text-[#059669] border border-emerald-200">
                                Identity Confidence: {identity.identityConfidence}
                            </span>
                        )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3 rounded-none bg-slate-50 border border-slate-200">
                            <p className="text-[11px] font-bold uppercase text-slate-500">Marketplace</p>
                            <p className="text-sm font-bold text-slate-900 mt-0.5">{product.marketplace}</p>
                        </div>
                        <div className="p-3 rounded-none bg-slate-50 border border-slate-200">
                            <p className="text-[11px] font-bold uppercase text-slate-500">Origin Country</p>
                            <p className="text-sm font-bold text-slate-900 mt-0.5">{product.country}</p>
                        </div>
                        <div className="p-3 rounded-none bg-slate-50 border border-slate-200">
                            <p className="text-[11px] font-bold uppercase text-slate-500">Category</p>
                            <p className="text-sm font-bold text-slate-900 mt-0.5">{product.category}</p>
                        </div>
                        <div className="p-3 rounded-none bg-slate-50 border border-slate-200">
                            <p className="text-[11px] font-bold uppercase text-slate-500">HS Code</p>
                            <p className="text-sm font-mono font-bold text-[#059669] mt-0.5">{importCosts.HS_code || 'N/A'}</p>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-200">
                        <div className="flex flex-wrap gap-8">
                            <div>
                                <p className="text-xs font-bold uppercase text-slate-500">Original Listed Price</p>
                                <p className="text-xl font-black text-slate-900">
                                    {product.originalCurrency} {product.originalPrice}
                                </p>
                            </div>
                            <div>
                                <p className="text-xs font-bold uppercase text-slate-500">Converted Base Price (INR)</p>
                                <p className="text-xl font-black text-[#059669]">{formatINR(product.priceInINR)}</p>
                            </div>
                        </div>
                        <div className="text-xs sm:text-sm font-semibold text-slate-600 space-y-1 sm:text-right">
                            <div>
                                Exchange Rate: <span className="font-bold text-slate-900">1 {product.originalCurrency} = ₹{product.exchangeRate}</span>
                            </div>
                            <div className="flex items-center sm:justify-end gap-2 flex-wrap">
                                <span
                                    className={`text-[11px] font-bold px-2 py-0.5 rounded-none border ${
                                        importCosts.currencyConversion?.isCbicNotifiedRate
                                            ? 'bg-emerald-50 text-[#059669] border-emerald-200'
                                            : 'bg-amber-50 text-amber-800 border-amber-200'
                                    }`}
                                >
                                    {importCosts.currencyConversion?.isCbicNotifiedRate
                                        ? 'CBIC Section 14 Notified Rate'
                                        : 'Market FX Estimate (Not CBIC Rate)'}
                                </span>
                                {importCosts.importChannel && (
                                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-none bg-slate-100 text-slate-700 border border-slate-200">
                                        Channel: {importCosts.importChannel}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    {importCosts.currencyConversion?.isCbicNotifiedRate === false && (
                        <div className="p-3 rounded-none bg-amber-50 border border-amber-200 text-xs text-amber-900">
                            <span className="font-bold">FX Estimate Notice: </span>
                            {importCosts.currencyConversion?.fxWarning ||
                                'A market/fallback exchange rate was used for this estimate. Official Indian customs valuation uses the CBIC Section 14 notified rate on the Bill of Entry date.'}
                        </div>
                    )}
                </div>

                {/* Cost Breakdown & Local Price Comparison */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="editorial-card p-6 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#059669]">
                                Customs Duty &amp; Landed Cost
                            </h3>
                            <span className="text-xs font-bold px-2.5 py-1 rounded-none bg-emerald-50 text-[#059669] border border-emerald-200">
                                {importCosts.dutyDataSource || 'CBIC Estimate'}
                            </span>
                        </div>
                        <CostBreakdownChart breakdown={importCosts.breakdown} />
                        <TariffBreakdownTable importCosts={importCosts} />
                    </div>

                    <div className="editorial-card p-6 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#06B6D4]">
                                Indian Marketplace Comparison
                            </h3>
                            <span className="text-xs font-bold px-2.5 py-1 rounded-none bg-slate-100 text-slate-700 border border-slate-200">
                                {localPrices.matchQuality === 'exact'
                                    ? 'Exact Match'
                                    : localPrices.matchQuality === 'approximate'
                                      ? 'Approximate'
                                      : 'No Local Match'}
                            </span>
                        </div>

                        <PriceComparisonChart
                            importCost={importCosts.totalLandedCost}
                            amazonPrice={localPrices.amazonIndia?.available ? localPrices.amazonIndia.price : 0}
                            flipkartPrice={localPrices.flipkart?.available ? localPrices.flipkart.price : 0}
                        />

                        <div className="space-y-2.5">
                            <div className="p-3.5 rounded-none bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                                <div>
                                    <p className="text-sm font-bold text-slate-900">Amazon India</p>
                                    <p className="text-xs text-slate-500">
                                        {localPrices.amazonIndia?.available ? localPrices.amazonIndia.title : 'No matching listing found'}
                                    </p>
                                </div>
                                <div className="text-right shrink-0 space-y-1">
                                    <p className="text-sm font-extrabold text-slate-900">
                                        {localPrices.amazonIndia?.available ? formatINR(localPrices.amazonIndia.price) : 'Unavailable'}
                                    </p>
                                    <MatchBadge score={localPrices.amazonIndia?.matchScore} status={localPrices.amazonIndia?.matchStatus} />
                                </div>
                            </div>

                            <div className="p-3.5 rounded-none bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                                <div>
                                    <p className="text-sm font-bold text-slate-900">Flipkart</p>
                                    <p className="text-xs text-slate-500">
                                        {localPrices.flipkart?.available ? localPrices.flipkart.title : 'No matching listing found'}
                                    </p>
                                </div>
                                <div className="text-right shrink-0 space-y-1">
                                    <p className="text-sm font-extrabold text-slate-900">
                                        {localPrices.flipkart?.available ? formatINR(localPrices.flipkart.price) : 'Unavailable'}
                                    </p>
                                    <MatchBadge score={localPrices.flipkart?.matchScore} status={localPrices.flipkart?.matchStatus} />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Risk Assessment & Compliance Assessment */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Risk Assessment */}
                    <div className="editorial-card p-6 space-y-4">
                        <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#F59E0B]">
                            Import Risk Assessment
                        </h3>
                        <div className="flex items-center gap-5">
                            {risk.importIntelligenceScore != null && (
                                <ScoreRing
                                    score={risk.importIntelligenceScore}
                                    label={
                                        isInsufficient && risk.scoreLabel === 'Safe to Import'
                                            ? 'Low Customs Risk (Unverified)'
                                            : risk.scoreLabel || 'Risk Score'
                                    }
                                    color={isInsufficient && risk.scoreLabel === 'Safe to Import' ? '#F59E0B' : risk.scoreColor || '#10B981'}
                                />
                            )}
                            <div className="space-y-1.5">
                                <span className="inline-block px-3 py-1 rounded-none text-xs font-extrabold bg-slate-100 text-slate-800 border border-slate-200">
                                    {risk.riskLevel} Risk
                                </span>
                                <p className="text-xs text-slate-600">
                                    Customs inspection: <strong className="text-slate-900">{risk.customsInspectionChance}</strong>
                                </p>
                                {isInsufficient && (
                                    <p className="text-[11px] font-semibold text-amber-700">
                                        Risk assessment only — does not confirm legal import eligibility.
                                    </p>
                                )}
                            </div>
                        </div>

                        {risk.scoreBreakdown && (
                            <div className="p-4 rounded-none bg-slate-50 border border-slate-200 space-y-3">
                                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                    Risk Score Breakdown (Click to expand)
                                </p>
                                <ScoreBar label="Compliance" score={risk.scoreBreakdown.complianceScore} reason={risk.scoreBreakdown.complianceReason} />
                                <ScoreBar label="Country Origin" score={risk.scoreBreakdown.countryOriginScore} reason={risk.scoreBreakdown.countryOriginReason || risk.countryProfile?.reason} />
                                <ScoreBar label="Product Category" score={risk.scoreBreakdown.categoryRiskScore} reason={risk.scoreBreakdown.categoryReason || risk.categoryProfile?.reason} />
                                <ScoreBar label="Price Risk" score={risk.scoreBreakdown.priceRiskScore} reason={risk.scoreBreakdown.priceReason} />
                            </div>
                        )}

                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{risk.explanation}</p>
                    </div>

                    {/* Compliance Assessment */}
                    <div className="editorial-card p-6 space-y-4">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                            <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#EC4899]">
                                Customs &amp; Trade Compliance
                            </h3>
                            <span
                                className={`text-xs font-black px-3 py-1 rounded-none border ${
                                    isInsufficient
                                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                                        : compliance?.isProhibited
                                          ? 'bg-rose-50 text-rose-800 border-rose-300'
                                          : compliance?.isRestricted
                                            ? 'bg-orange-50 text-orange-800 border-orange-300'
                                            : 'bg-emerald-50 text-[#059669] border-emerald-300'
                                }`}
                            >
                                {displayBadge}
                            </span>
                        </div>

                        {compliance?.liveIntelligence && (
                            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-none bg-slate-50 border border-slate-200 text-xs text-slate-700">
                                <span>
                                    {compliance.liveIntelligence.liveMatchesFound || 0} regulatory match(es)
                                </span>
                                <span className="font-semibold">
                                    {compliance.liveIntelligence.productKeywordsAnalyzed?.length ?? 0} keywords analyzed
                                </span>
                            </div>
                        )}

                        <div
                            className={`p-4 rounded-none border ${
                                isInsufficient
                                    ? 'bg-amber-50 border-amber-200'
                                    : isProhibited
                                      ? 'bg-rose-50 border-rose-200'
                                      : 'bg-emerald-50 border-emerald-200'
                            }`}
                        >
                            <p className="text-sm font-extrabold text-slate-900 mb-1">{displayLabel}</p>
                            <p className="text-xs text-slate-700 leading-relaxed">{displayShortMsg}</p>
                        </div>

                        {allIssues.length > 0 && (
                            <div className="space-y-2.5">
                                {(compliance?.violations || []).map((v, i) => (
                                    <ComplianceIssueCard key={i} issue={v} severity="high" />
                                ))}
                                {(compliance?.warnings || []).map((w, i) => (
                                    <ComplianceIssueCard key={i} issue={w} severity="medium" />
                                ))}
                            </div>
                        )}

                        <div className="space-y-2">
                            <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                                Evidence Reviewed
                            </p>
                            {matchedSources.length > 0 ? (
                                <div className="space-y-2">
                                    {matchedSources.map((item, idx) => (
                                        <EvidenceSnippetRow
                                            key={idx}
                                            source={item.source}
                                            text={item.text}
                                            score={item.similarity_score}
                                            agent={item.agent}
                                            isProductSpecific={Boolean(item.is_product_specific)}
                                        />
                                    ))}
                                </div>
                            ) : (
                                <p className="text-xs text-slate-500 italic">
                                    No live regulatory chunks matched this product.
                                </p>
                            )}
                        </div>

                        <FeedbackWidget productName={product.name} complianceLevel={compliance?.complianceLevel} />
                    </div>
                </div>

                {/* Methodology, Data Sources & Timestamps */}
                <div className="editorial-card p-6 text-xs text-slate-600 space-y-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                        Calculation Methodology, Data Sources &amp; Verification Status
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                        <div>
                            <p className="font-bold text-slate-800">Tariff &amp; Duty Source</p>
                            <p>{importCosts.dutyDataSource || 'HS Code Reference Table (CBIC-based)'}</p>
                        </div>
                        <div>
                            <p className="font-bold text-slate-800">Compliance Engine</p>
                            <p>{compliance?.data_source || 'Python AI Engine'}</p>
                        </div>
                        <div>
                            <p className="font-bold text-slate-800">Analysis Timestamp</p>
                            <p>
                                {compliance?.lastUpdated ? new Date(compliance.lastUpdated).toLocaleString() : 'Current session'}
                                {analysisTime ? ` (${analysisTime})` : ''}
                            </p>
                        </div>
                    </div>
                    <p className="pt-2 border-t border-slate-200 text-slate-500">
                        Estimates (such as 10% CIF shipping when not provided by the seller) are labeled explicitly above. Unavailable marketplace listings are never fabricated.
                    </p>
                </div>
            </div>
        </div>
    );
}
