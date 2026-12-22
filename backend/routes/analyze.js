// ============================================
// API ROUTES
// Endpoints for product analysis
// ============================================

const express = require('express');
const router = express.Router();
const axios = require('axios');
const orchestrate = require('../orchestrator');
const demoProducts = require('../data/demoProducts');

const PLACEHOLDER_PRODUCT_NAMES = new Set([
    'international product',
    'unknown product',
    'product',
]);

const VALID_IMPORT_CHANNELS = new Set([
    'personal_courier',
    'personal_baggage',
    'commercial',
]);

function isValidHttpUrl(url) {
    if (!url || typeof url !== 'string') return false;
    try {
        const parsed = new URL(url.trim());
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

/**
 * Validate and normalize optional manual override fields.
 * Returns { valid, errors, overrides }.
 */
function validateManualOverrides(url, raw = {}) {
    const errors = [];
    const overrides = {};
    const hasAnyOverride = ['price', 'currency', 'category', 'name', 'marketplace'].some(
        (k) => raw[k] !== undefined && raw[k] !== null && String(raw[k]).trim() !== ''
    );

    if (hasAnyOverride && !isValidHttpUrl(url)) {
        errors.push('Please provide a valid HTTP or HTTPS product URL');
    }

    if (raw.price !== undefined && raw.price !== null && String(raw.price).trim() !== '') {
        const parsedPrice = Number(raw.price);
        if (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice >= 100000000) {
            errors.push('Price must be a valid number greater than 0');
        } else {
            overrides.price = parsedPrice;
        }
    }

    if (raw.currency !== undefined && raw.currency !== null && String(raw.currency).trim() !== '') {
        const cur = String(raw.currency).trim().toUpperCase();
        if (!/^[A-Z]{3}$/.test(cur)) {
            errors.push('Currency must be a valid 3-letter ISO code');
        } else {
            overrides.currency = cur;
        }
    }

    if (raw.name !== undefined && raw.name !== null && String(raw.name).trim() !== '') {
        const cleanName = String(raw.name).trim();
        if (cleanName.length < 3 || cleanName.length > 200 || PLACEHOLDER_PRODUCT_NAMES.has(cleanName.toLowerCase())) {
            errors.push('Please enter a valid product name (at least 3 characters, not a generic placeholder)');
        } else {
            overrides.name = cleanName;
        }
    }

    if (raw.marketplace !== undefined && raw.marketplace !== null && String(raw.marketplace).trim() !== '') {
        const cleanMarketplace = String(raw.marketplace).trim();
        if (cleanMarketplace.length < 2 || cleanMarketplace.length > 80) {
            errors.push('Please select a valid marketplace');
        } else {
            overrides.marketplace = cleanMarketplace;
        }
    }

    if (raw.category !== undefined && raw.category !== null && String(raw.category).trim() !== '') {
        overrides.category = String(raw.category).trim();
    }

    if (raw.importChannel !== undefined && raw.importChannel !== null && String(raw.importChannel).trim() !== '') {
        const channel = String(raw.importChannel).trim().toLowerCase();
        if (!VALID_IMPORT_CHANNELS.has(channel)) {
            errors.push('Import channel must be personal_courier, personal_baggage, or commercial');
        } else {
            overrides.importChannel = channel;
        }
    } else {
        errors.push('Please select an import channel (personal_courier, personal_baggage, or commercial)');
    }

    return { valid: errors.length === 0, errors, overrides };
}

/**
 * POST /api/analyze
 * Analyze a product URL and return full import intelligence
 *
 * Body:
 * - url (required): Product URL
 * - price (optional): Manual price override
 * - currency (optional): Manual currency override (e.g. "USD", "EUR")
 * - category (optional): Manual category override
 * - name (optional): Manual product name override
 * - marketplace (optional): Manual marketplace override
 */
router.post('/analyze', async (req, res) => {
    try {
        const { url, price, currency, category, name, marketplace, importChannel } = req.body;

        if (!url || typeof url !== 'string' || url.trim().length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Please provide a valid product URL',
            });
        }

        const { valid, errors, overrides } = validateManualOverrides(url.trim(), {
            price, currency, category, name, marketplace, importChannel,
        });
        if (!valid) {
            return res.status(400).json({
                success: false,
                error: errors[0],
                errors,
            });
        }

        const result = await orchestrate(url.trim(), overrides);
        return res.json(result);

    } catch (error) {
        console.error('[API] Analysis error:', error);
        return res.status(500).json({
            success: false,
            error: 'Analysis failed. Please try again.',
        });
    }
});

/**
 * GET /api/analyze/stream
 * SSE endpoint for live product analysis updates
 */
router.get('/analyze/stream', async (req, res) => {
    const { url, price, currency, category, name, marketplace, importChannel } = req.query;

    if (!url || typeof url !== 'string' || url.trim().length === 0) {
        return res.status(400).json({
            success: false,
            error: 'Please provide a valid product URL',
        });
    }

    const { valid, errors, overrides } = validateManualOverrides(url.trim(), {
        price, currency, category, name, marketplace, importChannel,
    });
    if (!valid) {
        return res.status(400).json({
            success: false,
            error: errors[0],
            errors,
        });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    if (res.flushHeaders) res.flushHeaders();

    let isClientConnected = true;
    req.on('close', () => {
        isClientConnected = false;
    });

    const onAgentUpdate = (agentName, status, extra) => {
        if (!isClientConnected) return;
        const payload = JSON.stringify({ agent: agentName, status, extra, timestamp: new Date().toISOString() });
        res.write(`event: agent-update\ndata: ${payload}\n\n`);
    };

    try {
        const result = await orchestrate(url.trim(), overrides, onAgentUpdate);
        if (isClientConnected) {
            if (result.success || result.needsManualInput) {
                res.write(`event: complete\ndata: ${JSON.stringify(result)}\n\n`);
            } else {
                res.write(`event: error\ndata: ${JSON.stringify({ error: result.error || 'Analysis failed' })}\n\n`);
            }
            res.end();
        }
    } catch (error) {
        console.error('[API Stream] Error:', error);
        if (isClientConnected) {
            res.write(`event: error\ndata: ${JSON.stringify({ error: 'Analysis failed. Please try again.' })}\n\n`);
            res.end();
        }
    }
});

/**
 * POST /api/feedback
 * Proxy feedback to Python AI Engine (/api/v1/feedback)
 */
router.post('/feedback', async (req, res) => {
    try {
        const aiEngineBase = (process.env.PYTHON_AI_ENGINE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
        const pythonRes = await axios.post(`${aiEngineBase}/api/v1/feedback`, {
            agent: agent || 'import_compliance',
            product_name: product_name || 'Unknown Product',
            predicted_level: predicted_level || 'SAFE',
            outcome: outcome || 'approved',
            notes: notes || '',
        }, { timeout: 5000 });

        return res.json(pythonRes.data);
    } catch (error) {
        console.error('[API Feedback] Proxy error:', error.message);
        return res.status(503).json({
            success: false,
            error: 'Feedback loop service temporarily unavailable',
        });
    }
});

/**
 * GET /api/demo-products
 * Returns list of demo products for quick testing
 */
router.get('/demo-products', (req, res) => {
    const demos = demoProducts.map(p => ({
        id: p.id,
        name: p.name,
        price: p.price,
        currency: p.currency,
        category: p.category,
        country: p.country,
        demoUrl: `https://demo.importsense.ai/product/${p.id}`,
    }));
    res.json({ success: true, products: demos });
});

/**
 * GET /api/health
 * Health check
 */
router.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        service: 'ImportSense AI',
        agents: 7,
        timestamp: new Date().toISOString(),
    });
});

router.validateManualOverrides = validateManualOverrides;
module.exports = router;
