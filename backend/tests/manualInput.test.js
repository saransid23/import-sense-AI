const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');

const analyzeRouter = require('../routes/analyze');
const orchestrate = require('../orchestrator');

const { validateManualOverrides } = analyzeRouter;

test('validateManualOverrides rejects placeholder names, invalid prices, currencies, and URLs', () => {
    const placeholder = validateManualOverrides('https://www.ebay.com/itm/123', {
        name: 'International Product',
        price: 199.99,
        currency: 'USD',
        marketplace: 'eBay US',
    });
    assert.equal(placeholder.valid, false);

    const badPrice = validateManualOverrides('https://www.ebay.com/itm/123', {
        name: 'Sony Alpha 7 IV',
        price: -10,
        currency: 'USD',
        marketplace: 'eBay US',
    });
    assert.equal(badPrice.valid, false);

    const badUrl = validateManualOverrides('not-a-url', {
        name: 'Sony Alpha 7 IV',
        price: 199.99,
        currency: 'USD',
        marketplace: 'eBay US',
    });
    assert.equal(badUrl.valid, false);

    const badCurrency = validateManualOverrides('https://www.ebay.com/itm/123', {
        name: 'Sony Alpha 7 IV',
        price: 199.99,
        currency: 'US',
        marketplace: 'eBay US',
    });
    assert.equal(badCurrency.valid, false);

    const ok = validateManualOverrides('https://www.ebay.com/itm/123', {
        name: 'Sony Alpha 7 IV Camera',
        price: '2498.00',
        currency: 'usd',
        category: 'Electronics',
        marketplace: 'eBay US',
        importChannel: 'personal_courier',
    });
    assert.equal(ok.valid, true);
    assert.equal(ok.overrides.price, 2498);
    assert.equal(ok.overrides.currency, 'USD');
    assert.equal(ok.overrides.marketplace, 'eBay US');
    assert.equal(ok.overrides.importChannel, 'personal_courier');
});

test('orchestrate skips ProductAgent re-scraping when complete manual inputs are provided and runs 7-agent pipeline', async () => {
    let scrapeCalls = 0;
    const spyProductAgent = async () => {
        scrapeCalls += 1;
        return { agent: 'ProductAgent', success: true, data: {} };
    };

    const result = await orchestrate(
        'https://www.ebay.com/itm/186259876543',
        {
            name: 'Sony WH-1000XM5 Headphones',
            price: 299.99,
            currency: 'USD',
            category: 'Electronics',
            marketplace: 'eBay US',
            importChannel: 'personal_courier',
        },
        null,
        { productAgent: spyProductAgent }
    );

    assert.equal(scrapeCalls, 0);
    assert.equal(result.success, true);
    assert.equal(result.product.name, 'Sony WH-1000XM5 Headphones');
    assert.equal(result.product.originalPrice, 299.99);
    assert.equal(result.product.originalCurrency, 'USD');
    assert.equal(result.product.marketplace, 'eBay US');
    assert.ok(result.importCosts.totalLandedCost > result.importCosts.basePrice);
    assert.ok(result.compliance);
    assert.ok(result.risk);
    assert.ok(result.recommendation);
    assert.equal(result.agentPipeline.length, 7);
});

test('POST /api/analyze and GET /api/analyze/stream return HTTP 400 for invalid manual overrides', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api', analyzeRouter);

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    try {
        const postResp = await fetch(`http://127.0.0.1:${port}/api/analyze`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                url: 'https://www.ebay.com/itm/123',
                name: 'International Product',
                price: 100,
                currency: 'USD',
                marketplace: 'eBay US',
            }),
        });
        assert.equal(postResp.status, 400);
        const postJson = await postResp.json();
        assert.equal(postJson.success, false);

        const streamResp = await fetch(
            `http://127.0.0.1:${port}/api/analyze/stream?url=${encodeURIComponent('https://www.ebay.com/itm/123')}&name=Sony+Headphones&price=-5&currency=USD&marketplace=eBay+US&importChannel=personal_courier`
        );
        assert.equal(streamResp.status, 400);

        const missingChannelResp = await fetch(`http://127.0.0.1:${port}/api/analyze`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                url: 'https://www.ebay.com/itm/123',
                name: 'Sony Headphones',
                price: 100,
                currency: 'USD',
                marketplace: 'eBay US',
            }),
        });
        assert.equal(missingChannelResp.status, 400);

        const invalidChannelResp = await fetch(
            `http://127.0.0.1:${port}/api/analyze/stream?url=${encodeURIComponent('https://www.ebay.com/itm/123')}&importChannel=smuggling`
        );
        assert.equal(invalidChannelResp.status, 400);
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
});
