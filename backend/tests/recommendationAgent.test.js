const test = require('node:test');
const assert = require('node:assert/strict');

const recommendationAgent = require('../agents/recommendationAgent');
const riskAgent = require('../agents/riskAgent');

test('recommendationAgent returns neutral unavailable status when bestLocalPrice is null', async () => {
    const res = await recommendationAgent(
        39666.87,
        null,
        null,
        null,
        'Low',
        { min: 10, max: 20 },
        'Sony Alpha 7 IV Camera',
        { complianceLevel: 'SAFE', violations: [], warnings: [] }
    );

    assert.equal(res.data.recommendation, 'Local Price Unavailable — Check Manually');
    assert.equal(res.data.savingsText, 'No local price match found to calculate savings');
    assert.equal(res.data.hasLocalComparison, false);
    assert.equal(res.data.dealScore.label, 'Deal Score (No local price)');
    assert.ok(!res.data.dealScore.label.toLowerCase().includes('good deal'));
});

test('recommendationAgent recommends importing when landed cost is lower than bestLocalPrice', async () => {
    const res = await recommendationAgent(
        20000,
        25000,
        25000,
        26000,
        'Low',
        { min: 10, max: 20 },
        'Test Product',
        { complianceLevel: 'SAFE', violations: [], warnings: [] }
    );

    assert.equal(res.data.recommendation, 'Import the product');
    assert.equal(res.data.savings, 5000);
    assert.equal(res.data.savingsText, 'You save ₹5000 by importing');
    assert.equal(res.data.hasLocalComparison, true);
    assert.ok(res.data.dealScore.label.startsWith('Deal Score:'));
});

test('riskAgent importIntelligenceScore remains authoritative and independent of recommendation dealScore', async () => {
    const riskRes = await riskAgent('Electronics', 25000, 'US', { complianceLevel: 'SAFE' });
    assert.equal(riskRes.data.importIntelligenceScore, 80);
    assert.equal(riskRes.data.scoreLabel, 'Safe to Import');
});
