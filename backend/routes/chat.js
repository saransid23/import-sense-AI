// ============================================
// ROUTE — EMERALD CHAT PROXY
// Proxy chat questions to Python AI Engine (/api/v1/chat)
// ============================================

const express = require('express');
const router = express.Router();
const axios = require('axios');

const AI_ENGINE_BASE = process.env.PYTHON_AI_ENGINE_URL || 'http://127.0.0.1:8000';
const PYTHON_CHAT_URL = `${AI_ENGINE_BASE.replace(/\/$/, '')}/api/v1/chat`;
const PYTHON_CHAT_STREAM_URL = `${AI_ENGINE_BASE.replace(/\/$/, '')}/api/v1/chat/stream`;

/**
 * POST /api/chat
 * Scoped AI Chat Proxy for Emerald
 */
router.post('/chat', async (req, res) => {
    try {
        const { question, analysis_context, history } = req.body;

        if (!question || typeof question !== 'string' || question.trim().length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Question is required',
            });
        }

        const response = await axios.post(
            PYTHON_CHAT_URL,
            {
                question: question.trim(),
                analysis_context: analysis_context || {},
                history: history || [],
            },
            { timeout: 120000 }
        );

        return res.json(response.data);
    } catch (error) {
        console.error('[API Chat Proxy] Error:', error.message);

        // Degraded fallback response if Python engine is unreachable
        return res.json({
            success: false,
            error: 'assistant unavailable',
            answer: 'Emerald is currently offline or unreachable. Make sure the Python AI Engine is running.',
            sources_used: [],
            llm_available: false,
        });
    }
});

/**
 * POST /api/chat/stream
 * Streaming SSE Proxy for Emerald
 */
router.post('/chat/stream', async (req, res) => {
    try {
        const { question, analysis_context, history } = req.body;

        if (!question || typeof question !== 'string' || question.trim().length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Question is required',
            });
        }

        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        if (typeof res.flushHeaders === 'function') {
            res.flushHeaders();
        }

        const response = await axios.post(
            PYTHON_CHAT_STREAM_URL,
            {
                question: question.trim(),
                analysis_context: analysis_context || {},
                history: history || [],
            },
            {
                responseType: 'stream',
                timeout: 120000,
            }
        );

        response.data.on('error', (streamErr) => {
            console.error('[API Chat Stream Proxy] Stream error:', streamErr.message);
            if (!res.writableEnded) {
                res.end();
            }
        });

        req.on('close', () => {
            if (response.data && typeof response.data.destroy === 'function') {
                response.data.destroy();
            }
        });

        response.data.pipe(res);
    } catch (error) {
        console.error('[API Chat Stream Proxy] Error:', error.message);
        if (!res.headersSent) {
            res.setHeader('Content-Type', 'text/event-stream');
            res.setHeader('Cache-Control', 'no-cache');
        }
        const fallbackToken = JSON.stringify({
            type: 'token',
            content: 'Emerald is currently offline or unreachable. Make sure the Python AI Engine is running.',
        });
        const fallbackDone = JSON.stringify({
            type: 'done',
            sources_used: [],
            llm_available: false,
            out_of_scope: false,
        });
        res.write(`data: ${fallbackToken}\n\n`);
        res.write(`data: ${fallbackDone}\n\n`);
        res.end();
    }
});

module.exports = router;
