const test = require('node:test');
const assert = require('node:assert/strict');
const orchestrate = require('../orchestrator');
const dutyAgent = require('../agents/dutyAgent');
const riskAgent = require('../agents/riskAgent');
const priceComparisonAgent = require('../agents/priceComparisonAgent');

test('1. Manual Lenovo ThinkPad X1 Carbon Gen 13 resolves Electronics category, brand/model, 84713010, and CTH 9804 personal_courier duty', async () => {
    const result = await orchestrate(
        'https://www.amazon.com/dp/B0THINKPADX1',
        {
            name: 'Lenovo ThinkPad X1 Carbon Gen 13',
            price: 1499,
            currency: 'USD',
            marketplace: 'Amazon US',
            importChannel: 'personal_courier',
        },
        null,
        {
            productAgent: async () => ({ agent: 'ProductAgent', success: true, data: {} }),
        }
    );

    assert.equal(result.success, true);
    assert.equal(result.product.category, 'Electronics');
    assert.equal(result.product.identity.brand, 'Lenovo');
    assert.ok(result.product.identity.model.toLowerCase().includes('thinkpad x1 carbon'));
    assert.notEqual(result.importCosts.HS_code, '9999');
    assert.equal(result.importCosts.HS_code, '8471');
    assert.equal(result.importCosts.dutyRate, '10%');
    assert.equal(result.importCosts.igstRate, '18%');
    // No fabricated marketplace prices
    assert.equal(result.localPrices.amazonIndia.available, false);
    assert.equal(result.localPrices.amazonIndia.matchStatus, 'unavailable');
    assert.equal(result.localPrices.flipkart.available, false);
    assert.equal(result.localPrices.bestPrice, null);
    // No fabricated inspection percentages
    assert.ok(!String(result.risk.customsInspectionChance).includes('%'));
    assert.equal(result.risk.assessmentBasis, 'heuristic_estimate_no_cbic_rms');
});

test('2. Explicitly supplied valid category is preserved while Other/missing category is auto-detected', async () => {
    const explicit = await orchestrate(
        'https://www.amazon.com/dp/B0TEST1234',
        {
            name: 'Custom Leather Travel Case',
            price: 80,
            currency: 'USD',
            category: 'Accessories',
            marketplace: 'Amazon US',
            importChannel: 'personal_courier',
        },
        null,
        {
            productAgent: async () => ({ agent: 'ProductAgent', success: true, data: {} }),
        }
    );
    assert.equal(explicit.product.category, 'Accessories');

    const withOther = await orchestrate(
        'https://www.amazon.com/dp/B0TEST5678',
        {
            name: 'Dell XPS 15 Laptop',
            price: 1299,
            currency: 'USD',
            category: 'Other',
            marketplace: 'Amazon US',
            importChannel: 'personal_courier',
        },
        null,
        {
            productAgent: async () => ({ agent: 'ProductAgent', success: true, data: {} }),
        }
    );
    assert.equal(withOther.product.category, 'Electronics');
    assert.equal(withOther.product.identity.brand, 'Dell');
});

test('3. Recognized laptop product lines map to 84713010 even when category is Other', async () => {
    const models = [
        'Lenovo ThinkPad X1 Carbon Gen 13',
        'Lenovo IdeaPad Slim 5',
        'Lenovo Legion Pro 7i',
        'Dell XPS 13',
        'Dell Latitude 7450',
        'Dell Inspiron 16',
        'ASUS ZenBook 14',
        'ASUS VivoBook S15',
        'HP Spectre x360',
        'HP EliteBook 840',
        'HP Pavilion 15',
        'HP ProBook 450',
        'ASUS ROG Zephyrus G16',
    ];

    for (const model of models) {
        const res = await dutyAgent(100000, 'Other', model, {
            importChannel: 'commercial',
            freightINR: 0,
            insuranceINR: 0,
            disableLiveFetch: true,
        });
        assert.equal(res.success, true, `Failed for ${model}`);
        assert.equal(res.data.HS_code, '8471', `Expected 8471 for ${model}`);
        assert.equal(res.data.itcHsCode, '84713010', `Expected 84713010 for ${model}`);
    }
});

test('4. RiskAgent returns qualitative heuristic scrutiny without fabricated percentage ranges', async () => {
    const res = await riskAgent('Electronics', 120000, 'US', { complianceLevel: 'SAFE' });
    assert.equal(res.success, true);
    assert.ok(!String(res.data.customsInspectionChance).includes('%'));
    assert.equal(res.data.assessmentBasis, 'heuristic_estimate_no_cbic_rms');
    assert.ok(res.data.heuristicNotice.includes('not derived from CBIC/ICEGATE RMS'));
});

test('5. PriceComparisonAgent never fabricates prices for unknown products and preserves demo-labeled matches', async () => {
    const unknown = await priceComparisonAgent('Lenovo ThinkPad X1 Carbon Gen 13', 'Electronics', 125000, {
        brand: 'Lenovo',
        model: 'ThinkPad X1 Carbon Gen 13',
        fullIdentity: 'Lenovo ThinkPad X1 Carbon Gen 13',
    });
    assert.equal(unknown.data.amazonIndia.available, false);
    assert.equal(unknown.data.amazonIndia.matchStatus, 'unavailable');
    assert.equal(unknown.data.flipkart.available, false);
    assert.equal(unknown.data.bestLocalPrice, null);
    assert.equal(unknown.data.isDemoData, false);

    const demoMatch = await priceComparisonAgent('Apple AirPods Pro 2', 'Electronics', 20000, {
        brand: 'Apple',
        model: 'AirPods Pro 2nd Gen',
        fullIdentity: 'Apple AirPods Pro 2nd Gen',
    });
    assert.equal(demoMatch.data.isDemoData, true);
    assert.ok(demoMatch.data.amazonIndia.title.includes('(Demo Data)'));
});

test('6. Existing URL-based demo product analysis remains functional', async () => {
    const demoUrlRes = await orchestrate('https://demo.importsense.ai/product/airpods-pro', {
        importChannel: 'personal_courier',
    });
    assert.equal(demoUrlRes.success, true);
    assert.equal(demoUrlRes.product.category, 'Electronics');
    assert.equal(demoUrlRes.importCosts.importChannel, 'personal_courier');
});
