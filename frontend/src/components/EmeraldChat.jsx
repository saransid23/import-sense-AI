import { useState, useEffect, useRef } from 'react';
import MarkdownMessage from './MarkdownMessage';

const CAPABILITIES = [
    {
        title: 'DGFT Policies',
        desc: 'Import rules & bans',
        icon: '🛡️',
    },
    {
        title: 'Customs Duties',
        desc: 'BCD, SWS & IGST',
        icon: '📊',
    },
    {
        title: 'Import Analysis',
        desc: 'Landed cost & risk',
        icon: '🌐',
    },
    {
        title: 'Product URL Analysis',
        desc: 'Global vs local price',
        icon: '🔗',
    },
];

const LAUNCHER_VARIANTS = [
    { id: 'pulse-glow', name: 'Pulse Glow', desc: 'Subtle pulsing emerald aura' },
    { id: 'orbital-sparkles', name: 'Orbital Sparkles', desc: 'Dual-orbit glowing particles' },
    { id: 'holographic-emerald', name: 'Holographic Emerald', desc: 'Iridescent spinning prism ring' },
    { id: 'energy-ripple', name: 'Energy Ripple', desc: 'Concentric shockwave rings' },
    { id: 'floating-3d-gem', name: 'Floating 3D Gem', desc: 'Smooth 3D levitating tilt' },
    { id: 'ai-energy-core', name: 'AI Energy Core', desc: 'Counter-rotating cyber rings' },
];

export default function EmeraldChat({ data }) {
    const [isOpen, setIsOpen] = useState(false);
    const [launcherVariant, setLauncherVariant] = useState('pulse-glow');
    const [animPaused, setAnimPaused] = useState(false);
    const [showPlayground, setShowPlayground] = useState(false);
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [llmAvailable, setLlmAvailable] = useState(true);
    const [showNudge, setShowNudge] = useState(false);
    const [dismissedNudges, setDismissedNudges] = useState(() => {
        try {
            return JSON.parse(sessionStorage.getItem('emerald_dismissed_nudges') || '{}');
        } catch {
            return {};
        }
    });

    const messagesEndRef = useRef(null);
    const product = data?.product;
    const compliance = data?.compliance;
    const risk = data?.risk;
    const productId = product?.name || 'current_product';

    // Auto-scroll to bottom of chat
    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages, loading]);

    // Allow external navigation / footer triggers to open Emerald Chat
    useEffect(() => {
        const onOpen = () => {
            setIsOpen(true);
            setShowNudge(false);
        };
        window.addEventListener('open-emerald-chat', onOpen);
        return () => window.removeEventListener('open-emerald-chat', onOpen);
    }, []);

    // Proactive Nudge on new result
    useEffect(() => {
        if (!data || !product?.name) return;

        if (!dismissedNudges[productId] && !isOpen) {
            const timer = setTimeout(() => {
                setShowNudge(true);
            }, 1000);
            return () => clearTimeout(timer);
        }
    }, [productId, data]);

    const markNudgeDismissed = () => {
        setShowNudge(false);
        const updated = { ...dismissedNudges, [productId]: true };
        setDismissedNudges(updated);
        try {
            sessionStorage.setItem('emerald_dismissed_nudges', JSON.stringify(updated));
        } catch (e) {
            console.error(e);
        }
    };

    // Formulate quick-reply chips based on analysis result
    const getQuickReplies = () => {
        const chips = [];
        if (compliance?.complianceLevel && compliance.complianceLevel !== 'SAFE') {
            chips.push('Why is this restricted?');
        }
        if (risk?.importIntelligenceScore != null && risk.importIntelligenceScore < 60) {
            chips.push('Why is buying locally suggested?');
        }
        if (data) {
            chips.push('What do these numbers mean?');
            chips.push('Explain the customs duty breakdown');
            chips.push('What is CIF and BCD?');
        } else {
            chips.push('What is DGFT?');
            chips.push('What are BCD and IGST?');
            chips.push('How are customs duties calculated?');
        }
        return chips.slice(0, 3);
    };

    const handleSend = async (queryText = null) => {
        const textToSend = queryText || input;
        if (!textToSend || typeof textToSend !== 'string' || textToSend.trim().length === 0) return;

        const userMsg = {
            id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            role: 'user',
            content: textToSend.trim(),
        };
        const assistantMsgId = `assistant-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const updatedMessages = [...messages, userMsg];

        setMessages(updatedMessages);
        if (!queryText) setInput('');
        setLoading(true);

        if (showNudge) {
            markNudgeDismissed();
        }

        if (!isOpen) {
            setIsOpen(true);
        }

        try {
            // Trim analysis data to necessary fields to keep payload light
            const contextPayload = data ? {
                product: data.product,
                compliance: data.compliance,
                importCosts: data.importCosts,
                risk: data.risk,
                recommendation: data.recommendation,
                localPrices: data.localPrices,
            } : {};

            const historyPayload = updatedMessages.slice(-6).map((m) => ({
                role: m.role,
                content: m.content,
            }));

            const response = await fetch('/api/chat/stream', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    question: textToSend.trim(),
                    analysis_context: contextPayload,
                    history: historyPayload,
                }),
            });

            if (!response.ok || !response.body) {
                throw new Error(`HTTP ${response.status}`);
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            let streamedContent = '';

            const upsertAssistantMessage = (content, sources = [], isFinal = false) => {
                setMessages((prev) => {
                    const idx = prev.findIndex((m) => m.id === assistantMsgId);
                    if (idx === -1) {
                        return [...prev, { id: assistantMsgId, role: 'assistant', content, sources }];
                    }
                    const next = [...prev];
                    const existing = next[idx];
                    next[idx] = {
                        ...existing,
                        content,
                        sources: isFinal ? sources : (existing.sources || []),
                    };
                    return next;
                });
            };

            while (true) {
                const { value, done } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const events = buffer.split('\n\n');
                buffer = events.pop() || '';

                for (const evt of events) {
                    const line = evt.split('\n').find((l) => l.startsWith('data: '));
                    if (!line) continue;
                    try {
                        const payload = JSON.parse(line.slice(6));
                        if (payload.type === 'token' && payload.content) {
                            streamedContent += payload.content;
                            setLoading(false);
                            upsertAssistantMessage(streamedContent, [], false);
                        } else if (payload.type === 'done') {
                            setLlmAvailable(payload.llm_available !== false);
                            upsertAssistantMessage(
                                streamedContent || 'I could not generate an answer right now.',
                                payload.sources_used || [],
                                true
                            );
                        }
                    } catch {
                        // Ignore malformed partial SSE frames
                    }
                }
            }

            if (!streamedContent) {
                upsertAssistantMessage('I could not generate an answer right now.', [], true);
            }
        } catch (err) {
            console.error('[Emerald Chat] Fetch error:', err);
            setMessages((prev) => [
                ...prev,
                {
                    role: 'assistant',
                    content: 'Emerald is currently offline or unreachable. Please verify backend connection.',
                    sources: [],
                },
            ]);
        } finally {
            setLoading(false);
        }
    };

    const handleQuickReply = (chipText) => {
        handleSend(chipText);
    };

    const quickReplies = getQuickReplies();

    return (
        <div className="fixed bottom-3 right-3 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end max-w-[calc(100vw-1.5rem)]">
            {/* Proactive Speech Bubble Nudge */}
            {showNudge && !isOpen && (
                <div className="mb-3 w-[calc(100vw-2rem)] max-w-xs sm:w-80 glass-card p-4 rounded-2xl border border-emerald-400/50 shadow-2xl animate-card-pop relative">
                    <button
                        onClick={markNudgeDismissed}
                        className="absolute top-2 right-3 text-white/60 hover:text-white text-xs font-bold cursor-pointer"
                    >
                        ✕
                    </button>
                    <div className="flex items-center gap-2 mb-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                        <p className="text-xs font-black text-emerald-300 uppercase tracking-wider">Emerald Assistant</p>
                    </div>
                    <p className="text-xs text-white leading-relaxed font-medium mb-3">
                        New here? I can walk you through this result — ask me anything about costs, compliance, or ratings.
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                        {quickReplies.map((chip, idx) => (
                            <button
                                key={idx}
                                onClick={() => handleQuickReply(chip)}
                                className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30 transition-colors text-left cursor-pointer"
                            >
                                {chip}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Main Chat Panel */}
            {isOpen ? (
                <div className="w-[calc(100vw-2rem)] max-w-md sm:w-[420px] h-[480px] sm:h-[530px] max-h-[82vh] glass-card flex flex-col border border-emerald-500/40 shadow-2xl overflow-hidden animate-card-pop">
                    {/* Header */}
                    <div className="p-3.5 border-b border-white/15 flex items-center justify-between bg-emerald-950/60">
                        <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-full bg-emerald-950/80 p-1 border border-emerald-400/50 flex items-center justify-center shadow-lg shadow-emerald-950/50 overflow-hidden">
                                <img src="/emerald-icon.png" alt="Emerald Gem" className="w-full h-full object-contain filter drop-shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <h4 className="text-sm font-black text-white leading-none">Emerald</h4>
                                    {!llmAvailable && (
                                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                                            Basic mode
                                        </span>
                                    )}
                                </div>
                                <p className="text-[10px] text-emerald-300 font-semibold mt-0.5">Import Intelligence Assistant</p>
                            </div>
                        </div>
                        <button
                            onClick={() => setIsOpen(false)}
                            className="w-7 h-7 rounded-full glass-card flex items-center justify-center text-white/70 hover:text-white text-xs font-bold cursor-pointer transition-colors"
                        >
                            ✕
                        </button>
                    </div>

                    {/* Messages Area */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                        {/* Empty-State Landing Screen (hidden once conversation starts) */}
                        {messages.length === 0 && (
                            <div className="space-y-4 py-1 animate-fade-in">
                                {/* Welcome Section */}
                                <div className="text-center space-y-1.5 px-2">
                                    <div className="w-11 h-11 mx-auto rounded-2xl bg-emerald-950/80 border border-emerald-400/40 p-2 flex items-center justify-center shadow-lg shadow-emerald-950/50">
                                        <img
                                            src="/emerald-icon.png"
                                            alt="Emerald AI"
                                            className="w-full h-full object-contain filter drop-shadow-[0_0_8px_rgba(16,185,129,0.75)]"
                                        />
                                    </div>
                                    <h5 className="text-sm font-black text-white tracking-tight">
                                        Hi, I&apos;m Emerald
                                    </h5>
                                    <p className="text-[11px] text-white/75 leading-relaxed max-w-[290px] mx-auto">
                                        {product?.name ? (
                                            <>Ask anything about <span className="text-emerald-300 font-semibold">{product.name}</span> — duties, compliance, or local prices.</>
                                        ) : (
                                            <>Your AI assistant for Indian import compliance, customs duties, and landed cost insights.</>
                                        )}
                                    </p>
                                </div>

                                {/* Capability Cards */}
                                <div className="grid grid-cols-2 gap-2">
                                    {CAPABILITIES.map((cap) => (
                                        <div
                                            key={cap.title}
                                            className="p-2.5 rounded-xl bg-emerald-950/45 border border-emerald-500/20 flex items-start gap-2"
                                        >
                                            <span className="text-sm leading-none mt-0.5" aria-hidden="true">{cap.icon}</span>
                                            <div className="min-w-0">
                                                <p className="text-[11px] font-bold text-white leading-tight truncate">
                                                    {cap.title}
                                                </p>
                                                <p className="text-[10px] text-emerald-200/70 leading-snug mt-0.5">
                                                    {cap.desc}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Quick Question Suggestions */}
                                {quickReplies.length > 0 && (
                                    <div className="space-y-1.5">
                                        <p className="text-[10px] font-bold text-white/60 uppercase tracking-wider px-0.5">
                                            Try asking
                                        </p>
                                        <div className="flex flex-col gap-1.5">
                                            {quickReplies.map((chip, idx) => (
                                                <button
                                                    key={idx}
                                                    type="button"
                                                    onClick={() => handleQuickReply(chip)}
                                                    className="w-full flex items-center justify-between gap-2 text-[11px] font-semibold px-3 py-2 rounded-xl bg-white/[0.06] text-emerald-100 border border-emerald-500/25 hover:bg-emerald-500/20 hover:border-emerald-400/50 hover:text-white transition-all cursor-pointer text-left"
                                                >
                                                    <span>{chip}</span>
                                                    <span className="text-emerald-300 text-xs shrink-0">→</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Conversation History */}
                        {messages.map((m, idx) => (
                            <div key={m.id || idx} className={`flex flex-col gap-1 ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                                <span className={`text-[10px] font-bold uppercase tracking-wider px-1 ${m.role === 'user' ? 'text-emerald-300/80' : 'text-white/60'}`}>
                                    {m.role === 'user' ? 'You' : 'Emerald'}
                                </span>
                                <div
                                    className={
                                        m.role === 'user'
                                            ? 'bg-emerald-600/90 text-white rounded-2xl rounded-tr-none px-3.5 py-2.5 text-xs leading-relaxed font-medium shadow-md border border-emerald-400/30 max-w-[85%] whitespace-pre-wrap break-words'
                                            : 'glass-card px-3.5 py-3 rounded-2xl rounded-tl-none text-xs leading-relaxed text-white max-w-[90%] bg-emerald-950/60 border border-emerald-500/30 space-y-2'
                                    }
                                >
                                    {m.role === 'user' ? (
                                        m.content
                                    ) : (
                                        <MarkdownMessage content={m.content} />
                                    )}
                                    {m.sources && m.sources.length > 0 && (
                                        <div className="pt-1.5 border-t border-white/10 flex flex-wrap gap-1">
                                            {m.sources.map((src, i) => (
                                                <span key={i} className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                                                    {src}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}

                        {/* Typing indicator */}
                        {loading && (
                            <div className="flex items-center gap-1.5 glass-card px-3.5 py-2.5 rounded-2xl rounded-tl-none w-20 bg-emerald-950/60 border border-emerald-500/30">
                                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" style={{ animationDelay: '0.2s' }} />
                                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" style={{ animationDelay: '0.4s' }} />
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    {/* Input Footer */}
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            handleSend();
                        }}
                        className="p-3 border-t border-white/15 bg-black/40 flex items-center gap-2"
                    >
                        <input
                            type="text"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            placeholder="Ask Emerald about this import..."
                            className="flex-1 bg-black/40 text-white placeholder-white/50 border border-white/15 focus:border-emerald-400 text-xs px-3 py-2 rounded-xl focus:outline-none transition-colors"
                        />
                        <button
                            type="submit"
                            disabled={loading || !input.trim()}
                            className="btn-gradient px-3.5 py-2 text-xs font-extrabold rounded-xl disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                            Send
                        </button>
                    </form>
                </div>
            ) : (
                <div className="flex flex-col items-end gap-2">
                    {/* Dev-only Launcher Animation Playground */}
                    {import.meta.env.DEV && showPlayground && (
                        <div className="w-72 glass-card p-3.5 rounded-2xl border border-emerald-500/40 shadow-2xl space-y-2.5 animate-card-pop">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-extrabold text-emerald-300 uppercase tracking-wider">
                                    Launcher Playground
                                </span>
                                <div className="flex items-center gap-1">
                                    <button
                                        type="button"
                                        onClick={() => setAnimPaused((p) => !p)}
                                        className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/10 text-white hover:bg-emerald-500/30 border border-white/15 cursor-pointer transition-colors"
                                    >
                                        {animPaused ? 'Resume' : 'Pause'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setLauncherVariant('pulse-glow');
                                            setAnimPaused(false);
                                        }}
                                        className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/10 text-emerald-200 hover:bg-emerald-500/30 border border-white/15 cursor-pointer transition-colors"
                                    >
                                        Reset
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setShowPlayground(false)}
                                        className="text-[10px] font-bold px-1.5 py-0.5 rounded-md text-white/70 hover:text-white cursor-pointer"
                                        aria-label="Close playground"
                                    >
                                        ✕
                                    </button>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                                {LAUNCHER_VARIANTS.map((v) => {
                                    const active = launcherVariant === v.id;
                                    return (
                                        <button
                                            key={v.id}
                                            type="button"
                                            onClick={() => setLauncherVariant(v.id)}
                                            title={v.desc}
                                            className={`text-left px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition-all cursor-pointer ${
                                                active
                                                    ? 'bg-emerald-500/25 border-emerald-400 text-white shadow-sm'
                                                    : 'bg-white/[0.05] border-white/10 text-white/80 hover:bg-white/10 hover:text-white'
                                            }`}
                                        >
                                            <span className="block truncate">{v.name}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <div className="flex items-center gap-2">
                        {/* Floating Action Button (Actual Launcher) */}
                        <button
                            type="button"
                            onClick={() => {
                                setIsOpen(true);
                                if (showNudge) markNudgeDismissed();
                            }}
                            className={`relative w-14 h-14 rounded-full bg-slate-950/90 flex items-center justify-center shadow-[0_0_25px_rgba(16,185,129,0.4)] cursor-pointer border-2 border-emerald-400/60 p-2.5 hover:scale-110 hover:border-emerald-300 transition-all duration-300 group overflow-visible ${
                                launcherVariant === 'pulse-glow' ? 'pulse-glow' : ''
                            } ${animPaused ? 'emerald-anim-paused' : ''}`}
                            style={launcherVariant === 'floating-3d-gem' ? { perspective: '240px' } : undefined}
                            title="Ask Emerald Assistant"
                            aria-label="Open Emerald Assistant"
                        >
                            {launcherVariant === 'orbital-sparkles' && (
                                <>
                                    <span className="pointer-events-none absolute -inset-2 rounded-full emerald-orbit-ring z-20">
                                        <span className="absolute -top-0.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-emerald-300 shadow-[0_0_10px_#6ee7b7]" />
                                        <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-cyan-300 shadow-[0_0_8px_#67e8f9]" />
                                    </span>
                                    <span className="pointer-events-none absolute -inset-3 rounded-full emerald-orbit-ring-reverse z-20 opacity-85">
                                        <span className="absolute top-1/2 -right-0.5 -translate-y-1/2 w-2 h-2 rounded-full bg-emerald-200 shadow-[0_0_8px_#a7f3d0]" />
                                        <span className="absolute top-1/2 -left-0.5 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-teal-300 shadow-[0_0_6px_#5eead4]" />
                                    </span>
                                </>
                            )}

                            {launcherVariant === 'holographic-emerald' && (
                                <>
                                    <span className="pointer-events-none absolute -inset-[3px] rounded-full p-[3px] emerald-holo-ring z-0">
                                        <span className="block w-full h-full rounded-full bg-slate-950/95" />
                                    </span>
                                    <span className="pointer-events-none absolute inset-0 rounded-full overflow-hidden z-20">
                                        <span className="block w-1/2 h-full emerald-scan-beam" />
                                    </span>
                                </>
                            )}

                            {launcherVariant === 'energy-ripple' && (
                                <>
                                    <span className="pointer-events-none absolute inset-0 rounded-full border-2 border-emerald-400/85 emerald-ripple-wave" />
                                    <span className="pointer-events-none absolute inset-0 rounded-full border-2 border-cyan-300/70 emerald-ripple-wave-delay" />
                                </>
                            )}

                            {launcherVariant === 'floating-3d-gem' && (
                                <span className="pointer-events-none absolute inset-0 rounded-full overflow-hidden z-20 opacity-60">
                                    <span className="block w-1/3 h-full emerald-scan-beam" />
                                </span>
                            )}

                            {launcherVariant === 'ai-energy-core' && (
                                <>
                                    <span className="pointer-events-none absolute inset-1 rounded-full emerald-core-aura z-0" />
                                    <span className="pointer-events-none absolute -inset-1.5 rounded-full border-2 border-dashed border-emerald-400/80 emerald-orbit-ring z-20" />
                                    <span className="pointer-events-none absolute -inset-2.5 rounded-full border border-dotted border-cyan-400/70 emerald-orbit-ring-reverse z-20" />
                                </>
                            )}

                            <img
                                src="/emerald-icon.png"
                                alt="Emerald Assistant"
                                className={`relative z-10 w-full h-full object-contain filter drop-shadow-[0_0_10px_rgba(16,185,129,0.9)] transition-transform duration-300 ${
                                    launcherVariant === 'floating-3d-gem'
                                        ? 'emerald-float-3d-gem'
                                        : launcherVariant === 'ai-energy-core'
                                            ? 'emerald-core-img'
                                            : 'emerald-gem-breathe group-hover:rotate-12'
                                }`}
                            />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
