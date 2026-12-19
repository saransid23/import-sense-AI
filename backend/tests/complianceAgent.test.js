const test = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');

const complianceAgent = require('../agents/complianceAgent');

test('complianceAgent passes HS 9006 and returns INSUFFICIENT_EVIDENCE (not Legal to Import) for generic matches', async () => {
    const originalPost = axios.post;
    let capturedPayload = null;
    axios.post = async (_url, payload) => {
        capturedPayload = payload;
        return {
            data: {
                aggregate_compliance_level: 'SAFE',
                agents: {
                    import_compliance: {
                        success: true,
                        compliance_level: 'SAFE',
                        verification_status: 'INSUFFICIENT_EVIDENCE',
                        confidence_pct: 23,
                        description: 'General import policy',
                        authority: 'DGFT',
                        recommendations: ['Appears importable'],
                        knowledge_base: { vectors_indexed: 109 },
                        ai_reasoning: {
                            semantic_matches_found: 12,
                            keywords_analyzed: ['sony', 'alpha', 'mirrorless', 'camera', '9006', 'electronics'],
                            insufficient_evidence: true,
                            top_matches: [
                                {
                                    text: 'I4C (Indian Customs Compendium on Codes & Compliance)',
                                    source: 'ICEGATE:tariff',
                                    similarity_score: 0.38,
                                },
                            ],
                        },
                    },
                },
            },
        };
    };

    try {
        const res = await complianceAgent(
            'Sony Alpha 7 IV Full-frame Mirrorless Interchangeable Lens Camera',
            'Electronics'
        );
        assert.equal(capturedPayload.hs_code, '9006');
        assert.equal(res.data.hsCode, '9006');
        assert.equal(res.data.complianceLevel, 'SAFE');
        assert.equal(res.data.verificationStatus, 'INSUFFICIENT_EVIDENCE');
        assert.equal(res.data.isSafe, false);
        assert.equal(res.data.status.label, 'Unverified — Insufficient Evidence');
        assert.notEqual(res.data.status.label, 'Legal to Import');
        assert.ok(!res.data.status.shortMsg.includes('No import restrictions found'));
        assert.equal(res.data.insufficientEvidence, true);
        assert.equal(res.data.matchedSources[0].is_product_specific, false);
        assert.ok(res.data.liveIntelligence.productKeywordsAnalyzed.includes('9006'));
    } finally {
        axios.post = originalPost;
    }
});

test('complianceAgent returns VERIFIED and Legal to Import when product-specific SAFE evidence exists', async () => {
    const originalPost = axios.post;
    axios.post = async () => ({
        data: {
            aggregate_compliance_level: 'SAFE',
            agents: {
                import_compliance: {
                    success: true,
                    compliance_level: 'SAFE',
                    verification_status: 'VERIFIED',
                    confidence_pct: 72,
                    description: 'General import policy',
                    authority: 'DGFT',
                    recommendations: ['Freely importable.'],
                    knowledge_base: { vectors_indexed: 109 },
                    ai_reasoning: {
                        semantic_matches_found: 1,
                        keywords_analyzed: ['sony', 'alpha', 'camera', '9006', 'electronics'],
                        insufficient_evidence: false,
                        top_matches: [
                            {
                                text: 'Photographic cameras under HS 9006 are freely importable into India.',
                                source: 'DGFT:itchs',
                                similarity_score: 0.72,
                            },
                        ],
                    },
                },
            },
        },
    });

    try {
        const res = await complianceAgent('Sony Alpha 7 IV Camera', 'Electronics');
        assert.equal(res.data.verificationStatus, 'VERIFIED');
        assert.equal(res.data.status.label, 'Legal to Import');
        assert.equal(res.data.insufficientEvidence, false);
        assert.equal(res.data.matchedSources[0].is_product_specific, true);
    } finally {
        axios.post = originalPost;
    }
});

test('complianceAgent distinguishes product-specific high-confidence evidence from generic matches', async () => {
    const originalPost = axios.post;
    axios.post = async () => ({
        data: {
            aggregate_compliance_level: 'RESTRICTED',
            agents: {
                import_compliance: {
                    success: true,
                    compliance_level: 'RESTRICTED',
                    confidence_pct: 78,
                    description: 'Drone policy',
                    authority: 'DGFT',
                    recommendations: ['Obtain DGFT authorization.'],
                    knowledge_base: { vectors_indexed: 109 },
                    ai_reasoning: {
                        semantic_matches_found: 2,
                        keywords_analyzed: ['dji', 'mini', 'drone', 'electronics'],
                        insufficient_evidence: false,
                        top_matches: [
                            {
                                text: 'Import of drone and UAV equipment requires prior DGFT authorization.',
                                source: 'DGFT:notifications',
                                similarity_score: 0.78,
                            },
                            {
                                text: 'General customs portal overview.',
                                source: 'ICEGATE:tariff',
                                similarity_score: 0.35,
                            },
                        ],
                    },
                },
            },
        },
    });

    try {
        const res = await complianceAgent('DJI Mini 4 Pro Drone', 'Electronics');
        assert.equal(res.data.complianceLevel, 'RESTRICTED');
        assert.equal(res.data.insufficientEvidence, false);
        assert.equal(res.data.matchedSources[0].is_product_specific, true);
        assert.equal(res.data.matchedSources[1].is_product_specific, false);
    } finally {
        axios.post = originalPost;
    }
});

test('complianceAgent populates fallback productKeywordsAnalyzed when AI engine is unreachable', async () => {
    const originalPost = axios.post;
    axios.post = async () => {
        throw new Error('connect ECONNREFUSED');
    };

    try {
        const res = await complianceAgent('Sony Alpha 7 IV Camera', 'Electronics');
        assert.equal(res.data.complianceLevel, 'SAFE');
        assert.ok(Array.isArray(res.data.liveIntelligence.productKeywordsAnalyzed));
        assert.ok(res.data.liveIntelligence.productKeywordsAnalyzed.includes('sony'));
        assert.ok(res.data.liveIntelligence.productKeywordsAnalyzed.includes('camera'));
    } finally {
        axios.post = originalPost;
    }
});
