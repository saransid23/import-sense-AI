const test = require('node:test');
const assert = require('node:assert/strict');
const cheerio = require('cheerio');

const productAgent = require('../agents/productAgent');
const { validateExtractedPrice } = require('../utils/priceValidation');

const {
    matchDemoProduct,
    isValidHttpUrl,
    isBlockedOrCaptchaHtml,
    extractFromJSONLD,
    extractFromMetaTags,
    extractFromMarketplaceSelectors,
    extractPriceHeuristic,
    extractCurrencySymbolNearContext,
} = productAgent._internal;

function withMockFetch(mockFn, run) {
    const originalFetch = global.fetch;
    global.fetch = mockFn;
    return Promise.resolve()
        .then(run)
        .finally(() => {
            global.fetch = originalFetch;
        });
}

test('demo matching is strictly scoped to demo.importsense.ai URLs', () => {
    const demo = matchDemoProduct('https://demo.importsense.ai/product/shein-dress');
    assert.ok(demo);
    assert.equal(demo.id, 'shein-dress');

    assert.equal(matchDemoProduct('https://www.shein.com/Floral-Maxi-Dress-p-999.html'), null);
    assert.equal(matchDemoProduct('https://www.amazon.com/Sony-PlayStation-5-Console/dp/B0CL61F39H'), null);
    assert.equal(matchDemoProduct('https://www.samsung.com/us/smartphones/galaxy-s24-ultra/'), null);
    assert.equal(matchDemoProduct('https://www.nike.com/t/air-max-90-mens-shoes'), null);
});

test('URL validation rejects invalid and non-HTTP URLs', async () => {
    assert.equal(isValidHttpUrl('not-a-url'), false);
    assert.equal(isValidHttpUrl('ftp://example.com/item'), false);
    assert.equal(isValidHttpUrl('https://www.amazon.com/dp/B001'), true);

    const res = await productAgent('not-a-valid-url');
    assert.equal(res.data.price, null);
    assert.equal(res.data.needsManualInput, true);
    assert.equal(res.data.scrapeStatus, 'invalid_url');
});

test('blocked HTTP 403 and CAPTCHA HTML return structured manual-input response without fabricating data', async () => {
    await withMockFetch(
        async () => ({ ok: false, status: 403, text: async () => 'Forbidden' }),
        async () => {
            const res = await productAgent('https://www.amazon.com/Sony-PlayStation-5/dp/B0CL61F39H');
            assert.equal(res.data.price, null);
            assert.equal(res.data.needsManualInput, true);
            assert.equal(res.data.scrapeStatus, 'blocked_or_captcha');
            assert.notEqual(res.data.name, 'Sony WH-1000XM5 Wireless Noise Cancelling Headphones Black');
        }
    );

    const captchaHtml = '<html><head><title>Robot Check</title></head><body>Enter the characters you see below</body></html>';
    assert.equal(isBlockedOrCaptchaHtml(captchaHtml), true);

    await withMockFetch(
        async () => ({ ok: true, status: 200, text: async () => captchaHtml }),
        async () => {
            const res = await productAgent('https://www.amazon.com/dp/B0CL61F39H');
            assert.equal(res.data.price, null);
            assert.equal(res.data.needsManualInput, true);
            assert.equal(res.data.scrapeStatus, 'blocked_or_captcha');
        }
    );
});

test('Amazon fixture preserves full title, scopes #corePrice_feature_div, and detects USD/EUR/GBP', async () => {
    const amazonUsHtml = `
      <html>
        <head><title>Amazon.com: Apple iPhone 16 Pro Max 256GB Desert Titanium</title></head>
        <body>
          <div class="nav-promo"><span class="a-price"><span class="a-offscreen">$19.99</span></span></div>
          <div id="corePrice_feature_div">
            <span class="a-price"><span class="a-offscreen">$1,199.00</span></span>
          </div>
          <span id="productTitle">Apple iPhone 16 Pro Max 256GB Desert Titanium</span>
          <img id="landingImage" src="https://example.com/iphone16.jpg" />
        </body>
      </html>
    `;

    await withMockFetch(
        async () => ({ ok: true, status: 200, text: async () => amazonUsHtml }),
        async () => {
            const res = await productAgent('https://www.amazon.com/dp/B0DGH12345');
            assert.equal(res.data.name, 'Apple iPhone 16 Pro Max 256GB Desert Titanium');
            assert.equal(res.data.price, 1199);
            assert.equal(res.data.currency, 'USD');
            assert.equal(res.data.needsManualInput, false);
            assert.equal(res.data.identity.brand, 'Apple');
            assert.equal(res.data.identity.storage, '256GB');
        }
    );

    const $de = cheerio.load('<span id="productTitle">Sony Alpha A7 IV</span><div id="corePrice_feature_div"><span class="a-price"><span class="a-offscreen">€2.499,00</span></span></div>');
    const deRes = extractFromMarketplaceSelectors($de, 'Amazon DE', 'https://www.amazon.de/dp/B09JZT6YK5');
    assert.equal(deRes.currency, 'EUR');
    assert.equal(deRes.price, 2499);

    const $uk = cheerio.load('<span id="productTitle">Dyson Airwrap</span><div id="corePrice_feature_div"><span class="a-price"><span class="a-offscreen">£479.99</span></span></div>');
    const ukRes = extractFromMarketplaceSelectors($uk, 'Amazon UK', 'https://www.amazon.co.uk/dp/B0B12345');
    assert.equal(ukRes.currency, 'GBP');
    assert.equal(ukRes.price, 479.99);
});

test('eBay, Walmart, JSON-LD, and Meta fixtures extract accurate title, price, and currency', () => {
    const jsonLdHtml = `
      <html><head>
        <script type="application/ld+json">
          {"@type":"Product","name":"Logitech G Pro X Superlight 2","brand":{"name":"Logitech"},"offers":{"price":"159.00","priceCurrency":"USD"}}
        </script>
      </head><body></body></html>
    `;
    const ld = extractFromJSONLD(jsonLdHtml);
    assert.equal(ld.name, 'Logitech G Pro X Superlight 2');
    assert.equal(ld.price, 159);
    assert.equal(ld.currency, 'USD');

    const $meta = cheerio.load(`
      <meta property="og:title" content="Keychron Q1 Pro Mechanical Keyboard - Walmart" />
      <meta property="product:price:amount" content="199.00" />
      <meta property="product:price:currency" content="USD" />
    `);
    const meta = extractFromMetaTags($meta);
    assert.equal(meta.name, 'Keychron Q1 Pro Mechanical Keyboard');
    assert.equal(meta.price, 199);
    assert.equal(meta.currency, 'USD');

    const $ebay = cheerio.load('<h1 class="x-item-title__mainTitle">Nintendo Switch OLED</h1><div class="x-price-primary">£289.99</div>');
    const ebayRes = extractFromMarketplaceSelectors($ebay, 'eBay UK', 'https://www.ebay.co.uk/itm/12345');
    assert.equal(ebayRes.name, 'Nintendo Switch OLED');
    assert.equal(ebayRes.price, 289.99);
    assert.equal(ebayRes.currency, 'GBP');

    const $walmart = cheerio.load('<h1 itemprop="name">PlayStation 5 Slim Console</h1><span itemprop="price">$499.00</span>');
    const walmartRes = extractFromMarketplaceSelectors($walmart, 'Walmart', 'https://www.walmart.com/ip/12345');
    assert.equal(walmartRes.name, 'PlayStation 5 Slim Console');
    assert.equal(walmartRes.price, 499);
    assert.equal(walmartRes.currency, 'USD');
});

test('cross-border USD prices pass validation for AliExpress and Shein', () => {
    const aliValidation = validateExtractedPrice({
        price: 45.5,
        currency: 'USD',
        category: 'Electronics',
        country: 'China',
        marketplace: 'AliExpress',
        source: 'specific',
    });
    assert.equal(aliValidation.valid, true);

    const sheinValidation = validateExtractedPrice({
        price: 29.99,
        currency: 'USD',
        category: 'Clothing',
        country: 'China',
        marketplace: 'Shein',
        source: 'specific',
    });
    assert.equal(sheinValidation.valid, true);
});

test('heuristic extraction ignores body noise and requires product containers', () => {
    const $bodyOnly = cheerio.load('<html><body><div>Sponsored item $19.99</div></body></html>');
    assert.equal(extractPriceHeuristic($bodyOnly, 'USD', 'International Store', 'https://example.com/p/1'), null);

    const $scoped = cheerio.load('<html><body><div>Ad $9.99</div><div id="product-detail">Price: $249.00 Add to Cart</div></body></html>');
    const h = extractPriceHeuristic($scoped, 'USD', 'International Store', 'https://example.com/p/1');
    assert.ok(h);
    assert.equal(h.price, 249);
    assert.equal(h.currency, 'USD');
});

test('ISO currency codes in price text are recognized accurately', () => {
    assert.equal(extractCurrencySymbolNearContext('INR\u00A016,741.82'), 'INR');
    assert.equal(extractCurrencySymbolNearContext('INR 16,741.82'), 'INR');
    assert.equal(extractCurrencySymbolNearContext('USD 249.00'), 'USD');
    assert.equal(extractCurrencySymbolNearContext('EUR 199,50'), 'EUR');
    assert.equal(extractCurrencySymbolNearContext('GBP 479.99'), 'GBP');
    assert.equal(extractCurrencySymbolNearContext('CAD 399.00'), 'CAD');
    assert.equal(extractCurrencySymbolNearContext('AUD 599.00'), 'AUD');
    assert.equal(extractCurrencySymbolNearContext('JPY 45000'), 'JPY');
});

test('Amazon page with only INR accessory prices and no main-product price returns null and needsManualInput', async () => {
    const amazonAccessoryOnlyHtml = `
      <html>
        <head><title>Amazon.com : Sony Alpha 7 IV Full-frame Mirrorless Interchangeable Lens Camera : Electronics</title></head>
        <body>
          <div id="centerCol">
            <span id="productTitle">Sony Alpha 7 IV Full-frame Mirrorless Interchangeable Lens Camera</span>
            <div id="emi-installment">Pay INR 3,200/month</div>
            <div class="a-carousel-card">
              <span class="a-price"><span class="a-offscreen">INR\u00A016,741.82</span></span>
            </div>
            <div class="a-carousel-card">
              <span class="a-price"><span class="a-offscreen">INR\u00A039,221.14</span></span>
            </div>
          </div>
        </body>
      </html>
    `;

    await withMockFetch(
        async () => ({ ok: true, status: 200, text: async () => amazonAccessoryOnlyHtml }),
        async () => {
            const res = await productAgent('https://www.amazon.com/dp/B09JZT6YK5');
            assert.equal(res.data.name, 'Sony Alpha 7 IV Full-frame Mirrorless Interchangeable Lens Camera');
            assert.equal(res.data.price, null);
            assert.equal(res.data.needsManualInput, true);
            assert.equal(res.data.scrapeStatus, 'price_not_found');
        }
    );
});
