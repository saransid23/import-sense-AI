const AGENT_STEPS = [
    { id: 'ProductAgent', name: 'Product Agent', desc: 'Extracting product details & identity...' },
    { id: 'CurrencyAgent', name: 'Currency Agent', desc: 'Converting to INR via live exchange rates...' },
    { id: 'ComplianceAgent', name: 'Compliance Agent', desc: 'Checking DGFT, CBIC & BIS regulatory rules...' },
    { id: 'DutyAgent', name: 'Duty Agent', desc: 'Mapping HS Code & customs tariff rates...' },
    { id: 'RiskAgent', name: 'Risk Agent', desc: 'Computing Import Intelligence Score...' },
    { id: 'PriceComparisonAgent', name: 'Price Comparison Agent', desc: 'Searching Amazon India & Flipkart...' },
    { id: 'RecommendationAgent', name: 'Recommendation Agent', desc: 'Preparing final import intelligence report...' },
];

export default function LoadingScreen({ stepStates = {} }) {
    const hasLiveUpdates = Object.keys(stepStates).length > 0;
    const completedCount = AGENT_STEPS.filter((s) => stepStates[s.id]?.status === 'success').length;
    const progressPct = Math.max(8, Math.round((completedCount / AGENT_STEPS.length) * 100));

    return (
        <div className="min-h-[75vh] flex flex-col items-center justify-center px-4 py-12 bg-[#021A0E]">
            <div className="max-w-lg w-full editorial-card p-6 sm:p-8 space-y-6">
                <div className="text-center space-y-2">
                    <div className="w-10 h-10 mx-auto border-[3px] border-[#10B981] border-t-transparent rounded-full animate-spin" />
                    <h2 className="text-2xl font-black text-slate-900">Analyzing Your Product</h2>
                    <p className="text-sm text-slate-600">
                        7 specialized AI agents are calculating duties, compliance, and local Indian prices.
                    </p>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-bold text-slate-500">
                        <span>Pipeline Progress</span>
                        <span className="text-[#059669]">{completedCount}/{AGENT_STEPS.length} Agents</span>
                    </div>
                    <div className="h-2 rounded-none bg-slate-100 overflow-hidden">
                        <div
                            className="h-full rounded-none bg-gradient-to-r from-[#10B981] to-[#059669] transition-all duration-300"
                            style={{ width: `${progressPct}%` }}
                        />
                    </div>
                </div>

                {/* Steps */}
                <div className="space-y-2.5">
                    {AGENT_STEPS.map((step, i) => {
                        const state = stepStates[step.id];
                        const isSuccess = state?.status === 'success';
                        const isRunning = state?.status === 'running' || (!hasLiveUpdates && i === 0);

                        return (
                            <div
                                key={step.id}
                                className={`flex items-center gap-3.5 px-4 py-3 rounded-none border transition-all ${
                                    isSuccess
                                        ? 'bg-emerald-50 border-emerald-200'
                                        : isRunning
                                            ? 'bg-white border-[#10B981] shadow-xs'
                                            : 'bg-slate-50 border-slate-200 opacity-60'
                                }`}
                            >
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <p className="font-bold text-slate-900 text-sm">{step.name}</p>
                                        {step.id === 'ComplianceAgent' && isSuccess && state?.extra && (
                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-none bg-emerald-100 text-[#059669]">
                                                {state.extra}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs text-slate-600">{step.desc}</p>
                                </div>
                                {isSuccess && <span className="text-[#059669] font-black text-base">✓</span>}
                                {isRunning && (
                                    <div className="w-4 h-4 border-2 border-[#10B981] border-t-transparent rounded-full animate-spin shrink-0" />
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
