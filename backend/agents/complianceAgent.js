// ============================================
// AGENT — IMPORT COMPLIANCE AGENT (AI-DRIVEN)
// Fully autonomous, self-learning compliance platform.
// Forwards requests to the Python AI Engine (FastAPI)
// which evaluates across 7 specialised agents.
// ============================================

const axios = require('axios');
const { detectHSCode } = require('./dutyAgent');

// ─── Status Config (for backward compatibility w/ UI) ─────────
const STATUS_CONFIG = {
    PROHIBITED: {
        label: 'Import Prohibited',
        color: 'red',
        icon: '🚫',
        badge: '❌ Restricted Product',
        shortMsg: 'This product is BANNED from import into India.',
        recommendation: 'Import Not Recommended — This product violates Indian import regulations. Do not attempt to import.',
    },
    RESTRICTED: {
        label: 'Import Restricted',
        color: 'orange',
        icon: '⚠️',
        badge: '⚠ Requires Certification',
        shortMsg: 'This product requires special certification/license for import into India.',
        recommendation: 'Import Requires Authorization — Obtain necessary certifications before importing.',
    },
    MODERATE: {
        label: 'Certification Required',
        color: 'yellow',
        icon: '📋',
        badge: '⚠ Compliance Check Required',
        shortMsg: 'This product may require compliance checks or certifications for import.',
        recommendation: 'Verify Compliance — Ensure product meets Indian standards before importing.',
    },
    SAFE: {
        label: 'Legal to Import',
        color: 'green',
        icon: '✅',
        badge: '✔ Legal to Import',
        shortMsg: 'Product-specific regulatory checks found no import restrictions for this product.',
        recommendation: null,
    },
    INSUFFICIENT_EVIDENCE: {
        label: 'Unverified — Insufficient Evidence',
        color: 'amber',
        icon: '⚠️',
        badge: '⚠ Unverified — Insufficient Evidence',
        shortMsg: 'No product-specific regulatory evidence was found in retrieved government texts. Verify ITC-HS and BIS requirements manually before importing.',
        recommendation: 'Verify Compliance Manually — Generic regulatory references were found, but no product-specific clearance or restriction rule was verified.',
    },
};

const AI_ENGINE_BASE = process.env.PYTHON_AI_ENGINE_URL || 'http://127.0.0.1:8000';
const PYTHON_AI_ENGINE_URL = `${AI_ENGINE_BASE.replace(/\/$/, '')}/api/v1/classify`;

function extractAnalyzedKeywords(productName = '', category = '', description = '') {
    const stopwords = new Set([
        'the', 'and', 'for', 'with', 'from', 'into', 'this', 'that', 'new',
        'pro', 'max', 'plus', 'mini', 'gen', 'generation', 'series', 'edition',
        'full', 'frame', 'inch', 'usb', 'black', 'white', 'silver', 'gold',
        'blue', 'red', 'green', 'gray', 'grey', 'import', 'india', 'product', 'other',
    ]);
    const tokens = `${productName} ${category} ${description}`
        .toLowerCase()
        .match(/[a-z0-9]{3,}/g) || [];
    const unique = [];
    for (const tok of tokens) {
        if (stopwords.has(tok)) continue;
        if (!unique.includes(tok)) unique.push(tok);
    }
    return unique;
}

/**
 * Compliance Agent
 * Acts as a bridge to the Python AI Engine, querying all 7 agents.
 */
async function complianceAgent(productName, category, productDescription = '') {
    console.log(`[ComplianceAgent] 🤖 Routing to Python AI Engine: "${productName}" (${category})`);
    const agentStart = Date.now();
    const hsInfo = typeof detectHSCode === 'function' ? detectHSCode(productName, category) : null;
    const hsCode = hsInfo?.hsCode || '';
    const fallbackKeywords = extractAnalyzedKeywords(productName, category, `${productDescription} ${hsCode}`);

    try {
        // Query the Python AI engine (runs all 7 agents concurrently)
        const response = await axios.post(PYTHON_AI_ENGINE_URL, {
            product_name: productName,
            category: category,
            description: productDescription,
            hs_code: hsCode,
            agent: 'all'
        }, { timeout: 25000 });

        const aiResult = response.data;
        const aggregateLevel = aiResult.aggregate_compliance_level || 'SAFE';

        // Extract issues/violations from all agents
        const violations = [];
        const warnings = [];
        const allMatchedSources = [];
        let totalLiveMatches = 0;
        let totalKbSize = 0;

        const aiKeywordSet = new Set();
        let anyInsufficientEvidence = false;
        for (const [agentName, agentData] of Object.entries(aiResult.agents)) {
            if (!agentData || !agentData.success) continue;

            if (agentData.ai_reasoning?.insufficient_evidence) {
                anyInsufficientEvidence = true;
            }

            const agentKeywords = agentData.ai_reasoning?.keywords_analyzed || [];
            for (const kw of agentKeywords) {
                aiKeywordSet.add(kw);
            }

            totalKbSize += agentData.knowledge_base?.vectors_indexed || 0;
            const matchesCount = agentData.ai_reasoning?.semantic_matches_found || 0;
            totalLiveMatches += matchesCount;

            const activeKeywords = agentKeywords.length > 0 ? agentKeywords : fallbackKeywords;
            const agentMatches = (agentData.ai_reasoning?.top_matches || []).map(m => {
                const textLower = (m.text || '').toLowerCase();
                const hasKeywordOverlap = activeKeywords.some(kw => textLower.includes(kw));
                const isProductSpecific = (m.similarity_score || 0) >= 0.45 && hasKeywordOverlap;
                return {
                    agent: agentName,
                    text: m.text,
                    source: m.source,
                    similarity_score: m.similarity_score,
                    is_product_specific: isProductSpecific,
                };
            });
            allMatchedSources.push(...agentMatches);

            const level = agentData.compliance_level;

            // Reformat AI evidence into UI-compatible "issue" card format
            if (level !== 'SAFE') {
                const issueEvidence = agentMatches.slice(0, 2).map(m => ({
                    text: m.text,
                    source: m.source,
                    similarity_score: m.similarity_score,
                }));

                const issue = {
                    id: `${agentName.toUpperCase()}_ALERT`,
                    level: level === 'MODERATE' ? 'MODERATE_RISK' : level,
                    title: agentData.description,
                    authority: agentData.authority,
                    message: agentData.recommendations.join(' '),
                    icon: level === 'PROHIBITED' ? '🚫' : (level === 'RESTRICTED' ? '⚠️' : '📋'),
                    sourceRef: `${agentName} AI Reasoning (Confidence: ${agentData.confidence_pct}%)`,
                    evidence: issueEvidence,
                };

                if (level === 'PROHIBITED' || level === 'RESTRICTED') {
                    violations.push(issue);
                } else {
                    warnings.push(issue);
                }
            }
        }

        const matchedSources = allMatchedSources
            .sort((a, b) => (b.similarity_score || 0) - (a.similarity_score || 0))
            .slice(0, 6);

        const hasProductSpecificEvidence =
            violations.length > 0 ||
            warnings.length > 0 ||
            matchedSources.some(m => m.is_product_specific);
        const insufficientEvidence =
            aggregateLevel === 'SAFE' && (anyInsufficientEvidence || !hasProductSpecificEvidence);

        const verificationStatus = aggregateLevel !== 'SAFE'
            ? (aggregateLevel === 'MODERATE' ? 'MODERATE_RISK' : aggregateLevel)
            : (insufficientEvidence ? 'INSUFFICIENT_EVIDENCE' : 'VERIFIED');

        const elapsed = Date.now() - agentStart;
        const statusKey = verificationStatus === 'INSUFFICIENT_EVIDENCE'
            ? 'INSUFFICIENT_EVIDENCE'
            : (aggregateLevel === 'MODERATE' ? 'MODERATE' : aggregateLevel);
        const status = STATUS_CONFIG[statusKey] || STATUS_CONFIG.INSUFFICIENT_EVIDENCE;

        console.log(`[ComplianceAgent] ✓ AI Engine complete: ${aggregateLevel} (${verificationStatus}) | ${violations.length} violations | ${matchedSources.length} sources | ${elapsed}ms`);

        // Format to match existing orchestrator/UI expectations
        return {
            agent: 'ComplianceAgent',
            success: true,
            data: {
                complianceLevel: aggregateLevel === 'MODERATE' ? 'MODERATE_RISK' : aggregateLevel,
                verificationStatus,
                hsCode: hsCode || null,
                isProhibited: aggregateLevel === 'PROHIBITED',
                isRestricted: aggregateLevel === 'RESTRICTED',
                isModerate: aggregateLevel === 'MODERATE',
                isSafe: aggregateLevel === 'SAFE' && !insufficientEvidence,
                status: status,
                violations,
                warnings,
                matchedSources,
                insufficientEvidence,
                insufficientEvidenceNote: insufficientEvidence
                    ? 'No product-specific restrictions found in retrieved regulatory texts; only generic/low-confidence references were available.'
                    : null,
                liveIntelligence: {
                    dgftConnected: totalKbSize > 0,
                    cbicConnected: totalKbSize > 0,
                    liveMatchesFound: totalLiveMatches,
                    productKeywordsAnalyzed: aiKeywordSet.size > 0 ? Array.from(aiKeywordSet) : fallbackKeywords,
                    insufficientEvidence,
                    lastFetchAttempt: new Date().toISOString(),
                    aiEngineUsed: true,
                    agentsRun: Object.keys(aiResult.agents).length,
                    totalVectors: totalKbSize,
                },
                data_source: `Python AI Engine (${totalKbSize} FAISS vectors)`,
                lastUpdated: new Date().toISOString(),
                authorities: [
                    'DGFT', 'CBIC', 'ICEGATE', 'FSSAI', 'CDSCO', 'DoT', 'WPC', 'MeitY', 'BIS', 'MNRE'
                ],
                complianceRecommendation: status.recommendation,
                referenceLinks: {
                    AI_Engine_Stats: 'http://127.0.0.1:8000/docs'
                },
            },
        };

    } catch (err) {
        console.error(`[ComplianceAgent] ❌ Python AI Engine unreachable or failed: ${err.message}`);

        // Failsafe fallback if Python server is down, but heavily discouraged now
        return {
            agent: 'ComplianceAgent',
            success: true,
            data: {
                complianceLevel: 'SAFE',
                verificationStatus: 'INSUFFICIENT_EVIDENCE',
                hsCode: hsCode || null,
                isProhibited: false,
                isRestricted: false,
                isModerate: false,
                isSafe: false,
                insufficientEvidence: true,
                insufficientEvidenceNote: 'AI Engine was unreachable; no product-specific regulatory verification could be performed.',
                status: STATUS_CONFIG.INSUFFICIENT_EVIDENCE,
                violations: [],
                warnings: [],
                matchedSources: [],
                data_source: 'Fallback - AI Engine Unavailable',
                liveIntelligence: {
                    dgftConnected: false,
                    cbicConnected: false,
                    liveMatchesFound: 0,
                    productKeywordsAnalyzed: fallbackKeywords,
                }
            }
        };
    }
}

module.exports = complianceAgent;
