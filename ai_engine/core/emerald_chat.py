# ============================================================
# ImportSense AI — Emerald Chat Assistant
# Result-Scoped AI Chatbot grounded in analysis context,
# FAISS Knowledge Base retrieval, and the Site Glossary.
# ============================================================

import os
import json
import re
from pathlib import Path
from typing import Optional, List, Dict, Any, AsyncIterator
import httpx
import structlog
from dotenv import load_dotenv

from core.site_knowledge import SITE_GLOSSARY
from core.knowledge_base import get_knowledge_base

ROOT_ENV_PATH = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(dotenv_path=ROOT_ENV_PATH)
logger = structlog.get_logger(__name__)

DEFAULT_OLLAMA_BASE_URL = "http://127.0.0.1:11434"
DEFAULT_OLLAMA_MODEL = "llama3.2:3b"
FALLBACK_OLLAMA_MODEL = "mistral:latest"
OLLAMA_NUM_CTX = 1536
OLLAMA_NUM_PREDICT = 350

_http_client: Optional[httpx.AsyncClient] = None


def _get_ollama_config() -> tuple[str, list[str]]:
    """Read Ollama base URL and primary/fallback models from environment."""
    base_url = os.getenv("OLLAMA_BASE_URL", DEFAULT_OLLAMA_BASE_URL).strip().rstrip("/")
    primary_model = os.getenv("OLLAMA_MODEL", DEFAULT_OLLAMA_MODEL).strip() or DEFAULT_OLLAMA_MODEL
    models = [primary_model]
    if FALLBACK_OLLAMA_MODEL not in models:
        models.append(FALLBACK_OLLAMA_MODEL)
    return base_url, models


def _get_http_client() -> httpx.AsyncClient:
    """Return a shared persistent AsyncClient to reuse TCP connections to Ollama."""
    global _http_client
    if _http_client is None or _http_client.is_closed:
        _http_client = httpx.AsyncClient(timeout=httpx.Timeout(120.0, connect=5.0))
    return _http_client


async def close_http_client() -> None:
    """Close the shared Ollama HTTP client on application shutdown."""
    global _http_client
    if _http_client is not None and not _http_client.is_closed:
        await _http_client.aclose()
        _http_client = None


async def warmup_ollama() -> None:
    """Pre-load the configured Ollama model into memory at startup without generating tokens."""
    base_url, models = _get_ollama_config()
    client = _get_http_client()
    for model_name in models:
        try:
            resp = await client.post(
                f"{base_url}/api/chat",
                json={
                    "model": model_name,
                    "messages": [],
                    "keep_alive": "15m",
                    "options": {"num_ctx": OLLAMA_NUM_CTX},
                },
                timeout=30.0,
            )
            if resp.status_code == 200:
                logger.info("emerald.ollama_warmed", model=model_name)
                return
        except Exception as err:
            logger.debug("emerald.ollama_warmup_skip", model=model_name, error=str(err))
            return


def _clean_plain_text(text: str) -> str:
    """Normalize excessive blank lines while preserving valid Markdown formatting."""
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _clean_stream_chunk(chunk: str) -> str:
    """Pass streamed Markdown tokens through directly."""
    return chunk


_GLOSSARY_KEYWORDS: Dict[str, tuple[str, ...]] = {
    "CIF": ("cif", "shipping", "freight", "insurance", "assessable"),
    "BCD": ("bcd", "basic customs", "customs duty", "duty", "tariff", "tax"),
    "SWS": ("sws", "social welfare", "surcharge", "duty", "tax"),
    "IGST": ("igst", "gst", "tax", "duty"),
    "Total Landed Cost": ("landed", "total cost", "final price", "duty", "numbers mean"),
    "HS Code": ("hs code", "hsn", "tariff", "chapter", "classification"),
    "DGFT": ("dgft", "directorate", "foreign trade", "policy", "license", "restricted"),
    "CBIC": ("cbic", "customs", "tariff", "duty"),
    "ICEGATE": ("icegate", "bill of entry", "clearance", "portal"),
    "WPC": ("wpc", "wireless", "bluetooth", "wifi", "radio", "eta", "drone"),
    "BIS": ("bis", "certification", "battery", "electronics"),
    "SAFE": ("safe", "legal", "allowed"),
    "MODERATE_RISK": ("moderate", "moderate_risk", "check required"),
    "RESTRICTED": ("restricted", "license", "banned"),
    "PROHIBITED": ("prohibited", "banned", "illegal"),
    "Import Intelligence Score": ("score", "intelligence score", "risk", "numbers mean", "rating"),
    "Compliance Score": ("compliance score", "score", "risk", "numbers mean"),
    "Country Origin Score": ("country", "origin", "score", "risk"),
    "Product Category Score": ("category", "score", "risk"),
    "Price Risk Score": ("price risk", "score", "risk", "scrutiny"),
    "matchQuality": ("match", "amazon", "flipkart", "exact", "approximate"),
    "matchScore": ("match", "score", "confidence"),
    "How ImportSense Works": ("how", "work", "pipeline", "agent", "importSense"),
}


def _select_relevant_glossary(question: str, max_items: int = 4) -> str:
    """Select only SITE_GLOSSARY entries relevant to the user's question to save prompt tokens."""
    q_lower = question.lower()
    selected: List[str] = []
    for key, desc in SITE_GLOSSARY.items():
        triggers = _GLOSSARY_KEYWORDS.get(key, (key.lower(),))
        if key.lower() in q_lower or any(t in q_lower for t in triggers):
            selected.append(f"{key}: {desc}")
            if len(selected) >= max_items:
                break
    if not selected:
        return ""
    return "RELEVANT GLOSSARY:\n" + "\n".join(selected) + "\n\n"


def _build_messages(
    system_prompt: str,
    history: List[Dict[str, Any]],
    question: str,
) -> List[Dict[str, str]]:
    """Construct compact Ollama chat messages with capped history."""
    messages: List[Dict[str, str]] = [{"role": "system", "content": system_prompt}]
    for msg in history[-4:]:
        role = "user" if msg.get("role") == "user" else "assistant"
        content = str(msg.get("content", "")).strip()
        if content:
            if len(content) > 350:
                content = content[:350] + "..."
            messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": question})
    return messages


def _ollama_payload(model_name: str, messages: List[Dict[str, str]], stream: bool) -> Dict[str, Any]:
    """Build tuned Ollama /api/chat payload."""
    return {
        "model": model_name,
        "messages": messages,
        "stream": stream,
        "keep_alive": "15m",
        "options": {
            "num_ctx": OLLAMA_NUM_CTX,
            "num_predict": OLLAMA_NUM_PREDICT,
            "temperature": 0.35,
            "top_p": 0.9,
            "repeat_penalty": 1.15,
        },
    }


async def _call_ollama(
    system_prompt: str,
    history: List[Dict[str, Any]],
    question: str,
) -> Optional[str]:
    """Query the local Ollama /api/chat endpoint and return a cleaned plain-text reply, or None."""
    base_url, models_to_try = _get_ollama_config()
    messages = _build_messages(system_prompt, history, question)
    client = _get_http_client()

    try:
        for model_name in models_to_try:
            payload = _ollama_payload(model_name, messages, stream=False)
            resp = await client.post(f"{base_url}/api/chat", json=payload)
            if resp.status_code == 404:
                logger.warning("emerald.ollama_model_missing", model=model_name)
                continue
            if resp.status_code != 200:
                logger.warning(
                    "emerald.ollama_http_error",
                    status_code=resp.status_code,
                    model=model_name,
                    body=resp.text[:200],
                )
                return None
            data = resp.json()
            text = (data.get("message") or {}).get("content", "").strip()
            if text:
                logger.info("emerald.llm_success", provider="ollama", model=model_name)
                return _clean_plain_text(text)
        return None
    except Exception as err:
        logger.warning("emerald.ollama_unavailable", base_url=base_url, models=models_to_try, error=str(err))
        return None


def _to_inr_int(val: Any, default: int = 0) -> int:
    """Round a numeric INR value to the nearest whole rupee instead of truncating."""
    if val is None or val == "":
        return default
    try:
        return int(round(float(val)))
    except (TypeError, ValueError):
        return default


def _get_duty_rates(costs: Dict[str, Any]) -> tuple[str, str]:
    """Read BCD and IGST rate strings supporting both orchestrator and legacy field names."""
    bcd_rate = costs.get("dutyRate") or costs.get("dutyRatePercent") or "N/A"
    igst_rate = costs.get("igstRate") or costs.get("igstRatePercent") or "N/A"
    return str(bcd_rate), str(igst_rate)


def build_compact_context(ctx: Dict[str, Any]) -> str:
    """Build a tight, complete, structured text summary of the current analysis result."""
    if not ctx or not ctx.get("product"):
        return (
            "No product analysis is currently loaded. "
            "Answer general Indian import compliance, customs duty, or site glossary questions directly."
        )

    product = ctx.get("product", {})
    compliance = ctx.get("compliance", {})
    costs = ctx.get("importCosts", {})
    risk = ctx.get("risk", {})
    rec = ctx.get("recommendation", {})
    local = ctx.get("localPrices", {})

    amazon = local.get("amazonIndia", {})
    flipkart = local.get("flipkart", {})

    amazon_str = (
        f"₹{_to_inr_int(amazon.get('price')):,} ({amazon.get('matchStatus', 'found')})"
        if (amazon.get("available") and amazon.get("price"))
        else "Not found"
    )
    flipkart_str = (
        f"₹{_to_inr_int(flipkart.get('price')):,} ({flipkart.get('matchStatus', 'found')})"
        if (flipkart.get("available") and flipkart.get("price"))
        else "Not found"
    )

    b_price = _to_inr_int(costs.get("basePrice", product.get("priceInINR", 0)))
    ship = _to_inr_int(costs.get("shipping", 0))
    bcd = _to_inr_int(costs.get("customsDuty", 0))
    sws = _to_inr_int(costs.get("swsAmount", 0))
    igst = _to_inr_int(costs.get("igst", 0))
    landed = _to_inr_int(costs.get("totalLandedCost", 0))
    bcd_rate, igst_rate = _get_duty_rates(costs)
    best_local_val = local.get("bestPrice")
    best_price_str = f"₹{_to_inr_int(best_local_val):,}" if best_local_val else "None"

    lines = [
        f"Product: {product.get('name', 'Unknown')} | Category: {product.get('category', 'N/A')} | Origin: {product.get('country', 'N/A')} | Source: {product.get('marketplace', 'N/A')}",
        f"Compliance: {compliance.get('complianceLevel', 'SAFE')} — {compliance.get('status', {}).get('shortMsg', 'No restrictions')}",
    ]

    for v in compliance.get("violations", []):
        lines.append(f"Violation [{v.get('title', 'Violation')}]: {v.get('message', v.get('description', ''))}")
    for w in compliance.get("warnings", []):
        lines.append(f"Warning [{w.get('title', 'Warning')}]: {w.get('message', w.get('description', ''))}")

    sb = risk.get("scoreBreakdown", {})
    lines.extend([
        f"Import Costs: Base ₹{b_price:,}, Shipping ₹{ship:,}, BCD ₹{bcd:,} ({bcd_rate}), SWS ₹{sws:,}, IGST ₹{igst:,} ({igst_rate}), Total Landed ₹{landed:,} | HS: {costs.get('HS_code', 'N/A')}",
        f"Risk Score: {risk.get('importIntelligenceScore', 'N/A')}/100 ({risk.get('riskLevel', 'N/A')}) [Compliance={sb.get('complianceScore', 'N/A')}, Category={sb.get('categoryRiskScore', 'N/A')}, Price={sb.get('priceRiskScore', 'N/A')}, Country={sb.get('countryOriginScore', 'N/A')}]",
        f"Local Prices: Amazon India={amazon_str} | Flipkart={flipkart_str} | Best Local={best_price_str} | Match={local.get('matchQuality', 'N/A')}",
        f"Verdict: {rec.get('recommendation', 'N/A')} — {rec.get('reason', '')} {rec.get('savingsText', '')}".strip(),
    ])

    return "\n".join(lines)


def generate_templated_fallback(
    question: str,
    ctx: Dict[str, Any],
    history: List[Dict[str, Any]],
    allow_generic_default: bool = True,
) -> Optional[Dict[str, Any]]:
    """
    Grounded fallback engine used when no Gemini API key is configured.
    Performs specific intent recognition & mathematical reasoning over real analysis data.
    Outputs clean plain text without markdown syntax.
    """
    q_lower = question.lower().strip()
    product_name = ctx.get("product", {}).get("name", "this product")
    compliance = ctx.get("compliance", {})
    costs = ctx.get("importCosts", {})
    risk = ctx.get("risk", {})
    rec = ctx.get("recommendation", {})
    local = ctx.get("localPrices", {})

    amazon = local.get("amazonIndia", {})
    flipkart = local.get("flipkart", {})

    b_price = _to_inr_int(costs.get("basePrice", 0))
    ship = _to_inr_int(costs.get("shipping", 0))
    bcd = _to_inr_int(costs.get("customsDuty", 0))
    sws = _to_inr_int(costs.get("swsAmount", 0))
    igst = _to_inr_int(costs.get("igst", 0))
    landed = _to_inr_int(costs.get("totalLandedCost", 0))
    bcd_rate, igst_rate = _get_duty_rates(costs)

    amazon_price = _to_inr_int(amazon.get("price")) if (amazon.get("available") and amazon.get("price")) else None
    flipkart_price = _to_inr_int(flipkart.get("price")) if (flipkart.get("available") and flipkart.get("price")) else None
    best_local = _to_inr_int(local.get("bestPrice")) if local.get("bestPrice") else None

    sources_used = ["Import Analysis Context"]

    # 0. Conversational Greetings & Small Talk
    clean_q = "".join([c for c in q_lower if c.isalnum() or c.isspace()]).strip()
    greetings = ["hi", "hello", "hey", "hlo", "hy", "hola", "namaste", "good morning", "good afternoon", "good evening", "who are you", "what can you do", "help", "how are you", "who r u", "what is your name"]
    
    if clean_q in greetings or any(clean_q.startswith(g + " ") for g in ["hi", "hello", "hey", "good morning", "good evening", "hlo"]):
        sources_used.append("Emerald Conversational AI")
        p_name = f"for {product_name}" if product_name and product_name != "this product" else "for your product"
        return {
            "answer": f"Hello! I'm Emerald, your AI import colleague. I've analyzed the compliance, customs duties, and local price comparisons {p_name}. How can I help you today? Ask me about cheapest buying options, duty breakdowns, risk factors, or quantity scaling!",
            "sources_used": sources_used,
            "llm_available": False,
            "out_of_scope": False,
        }

    # Thanks & Polite Closings
    thanks_phrases = ["thank you", "thanks", "thank u", "thx", "great", "awesome", "perfect", "got it", "bye", "goodbye", "ok", "okay"]
    if clean_q in thanks_phrases or any(clean_q.startswith(t + " ") for t in ["thanks", "thank you"]):
        sources_used.append("Emerald Conversational AI")
        p_name = f"for {product_name}" if product_name and product_name != "this product" else "for your product"
        return {
            "answer": f"You're very welcome! Let me know whenever you need more import calculations or compliance checks {p_name}.",
            "sources_used": sources_used,
            "llm_available": False,
            "out_of_scope": False,
        }

    # 1. Glossary term lookups (direct terminology definitions)
    for term, definition in SITE_GLOSSARY.items():
        t_low = term.lower()
        is_def_query = (
            any(k in q_lower for k in ["what is", "define", "meaning", "definition", "stand for", "explain"])
            or q_lower == t_low
            or q_lower == f"what is {t_low}"
            or q_lower == f"what is {t_low}?"
        )
        # Check term matches
        term_matched = (
            (t_low in q_lower and len(t_low) >= 3)
            or (term == "CIF" and "cif" in q_lower)
            or (term == "BCD" and "bcd" in q_lower)
            or (term == "IGST" and "igst" in q_lower)
            or (term == "SWS" and "sws" in q_lower)
            or (term == "DGFT" and "dgft" in q_lower)
            or (term == "CBIC" and "cbic" in q_lower)
            or (term == "ICEGATE" and "icegate" in q_lower)
            or (term == "HS Code" and "hs code" in q_lower)
        )
        if is_def_query and term_matched and not any(rk in q_lower for rk in ["why is", "risk factor", "my score", "this product"]):
            sources_used.append("Site Knowledge Base")
            # Return clean plain text definition without asterisks
            clean_def = definition.replace("**", "").replace("*", "").replace("`", "")
            return {
                "answer": f"{term}: {clean_def}",
                "sources_used": sources_used,
                "llm_available": False,
                "out_of_scope": False,
            }

    if not ctx or not ctx.get("product"):
        if not allow_generic_default:
            return None
        return {
            "answer": (
                "No product analysis is loaded yet. Paste a product link or run an analysis first, "
                "or ask me about Indian customs terms like DGFT, BCD, SWS, IGST, or CIF."
            ),
            "sources_used": ["Site Knowledge Base"],
            "llm_available": False,
            "out_of_scope": False,
        }

    # 2. Risk factors & Intelligence Score questions
    if any(k in q_lower for k in ["risk factor", "risk score", "risk breakdown", "what are the risk", "what is the risk", "risk level", "intelligence score", "how risky"]):
        sources_used.append("Import Intelligence Risk Engine")
        score = risk.get("importIntelligenceScore", "N/A")
        risk_lvl = risk.get("riskLevel", "N/A")
        sb = risk.get("scoreBreakdown", {})
        explanation = risk.get("explanation", "Standard import assessment.")
        answer = (
            f"The Import Intelligence Score for {product_name} is {score}/100 ({risk_lvl} Risk). "
            f"Key risk factors evaluated: Compliance Score {sb.get('complianceScore', 'N/A')}/100, "
            f"Category Inspection Risk {sb.get('categoryRiskScore', 'N/A')}/100, "
            f"Price Valuation Risk {sb.get('priceRiskScore', 'N/A')}/100, "
            f"and Country of Origin Risk {sb.get('countryOriginScore', 'N/A')}/100. "
            f"Overall risk assessment: {explanation}"
        )
        return {"answer": answer, "sources_used": sources_used, "llm_available": False, "out_of_scope": False}

    # 3. "Where's it cheapest?" / Platform price comparison
    if any(k in q_lower for k in ["cheapest", "where to buy", "where can i get", "best price", "amazon vs flipkart", "cheaper", "which platform"]):
        sources_used.append("Marketplace Price Comparison Engine")
        
        found_sources = []
        if amazon_price:
            found_sources.append(("Amazon India", amazon_price))
        if flipkart_price:
            found_sources.append(("Flipkart", flipkart_price))
        
        if found_sources:
            found_sources.sort(key=lambda x: x[1])
            cheapest_local_name, cheapest_local_price = found_sources[0]
            
            missing_text = ""
            if not amazon_price:
                missing_text = " I couldn't find a matching listing on Amazon India to compare."
            elif not flipkart_price:
                missing_text = " I couldn't find a matching listing on Flipkart to compare."

            if landed > 0 and cheapest_local_price < landed:
                diff = landed - cheapest_local_price
                answer = (
                    f"{cheapest_local_name} has it for ₹{cheapest_local_price:,} — that's your cheapest option by a good margin, "
                    f"and ₹{diff:,} less than importing it yourself (₹{landed:,} landed).{missing_text} "
                    f"Unless you have a specific reason to import — a variant or color not sold locally, for instance — buying from {cheapest_local_name} is the clear move here."
                )
            elif landed > 0 and cheapest_local_price >= landed:
                diff = cheapest_local_price - landed
                answer = (
                    f"Importing it yourself at ₹{landed:,} total landed cost is your cheapest option — saving you ₹{diff:,} "
                    f"compared to buying locally on {cheapest_local_name} (₹{cheapest_local_price:,}).{missing_text} "
                    f"If you don't mind customs delivery timelines, importing offers the best financial value."
                )
            else:
                answer = (
                    f"{cheapest_local_name} has it for ₹{cheapest_local_price:,}.{missing_text} "
                    f"Buying locally gives you immediate delivery and standard domestic warranty."
                )
        else:
            if landed > 0:
                answer = (
                    f"Importing it yourself at ₹{landed:,} total landed cost is your primary confirmed option. "
                    f"I couldn't find matching active listings on Amazon India or Flipkart for this exact product."
                )
            else:
                answer = "No price comparison data was found for this product locally or for import."

        return {"answer": answer, "sources_used": sources_used, "llm_available": False, "out_of_scope": False}

    # 4. Missing platform check (e.g., "What about eBay?", "Is it on AliExpress?")
    other_platforms = ["ebay", "aliexpress", "walmart", "bestbuy", "croma", "reliance", "tata cliq", "tatacliq", "target"]
    for p in other_platforms:
        if p in q_lower:
            sources_used.append("Marketplace Scope Audit")
            cheapest_ref = f"Amazon India at ₹{amazon_price:,}" if amazon_price else (f"importing at ₹{landed:,} landed" if landed else "local retail")
            return {
                "answer": f"I only checked Amazon India and Flipkart for this analysis, so I don't have {p.capitalize()} price data to compare — you'd want to check that one manually. Based on what I do have, {cheapest_ref} is your best confirmed option.",
                "sources_used": sources_used,
                "llm_available": False,
                "out_of_scope": False,
            }

    # 5. Multiples / Quantity scaling ("What if I bought 2?", "If I buy 5")
    import re
    qty_match = re.search(r'\b(bought|buy|get|order)\s+(\d+)\b|\b(\d+)\s+(units|pieces|items|of these)\b', q_lower)
    if qty_match or "quantity" in q_lower or "bought 2" in q_lower or "buy 2" in q_lower:
        qty = 2
        if qty_match:
            nums = [int(g) for g in qty_match.groups() if g and g.isdigit()]
            if nums:
                qty = nums[0]

        sources_used.append("Cost Scaling Simulator")
        base_scaled = b_price * qty
        landed_scaled = landed * qty
        answer = (
            f"If you import {qty} units of {product_name}, your estimated base product cost would be ₹{base_scaled:,} "
            f"and total landed cost (including {qty}x shipping, BCD duty, SWS, and IGST) would be approximately ₹{landed_scaled:,}. "
            f"Note: Importing multiple identical units in a single shipment may attract higher customs scrutiny if deemed commercial quantity by ICEGATE officers."
        )
        return {"answer": answer, "sources_used": sources_used, "llm_available": False, "out_of_scope": False}

    # 6. Local availability ("Can I buy this in India?", "Is it available in India?")
    if any(k in q_lower for k in ["buy this in india", "available in india", "buy in india", "sold in india", "purchase in india"]):
        sources_used.append("Indian Retail Availability Check")
        if best_local and amazon_price:
            answer = (
                f"Yes, you can buy {product_name} directly in India. Amazon India has it listed for ₹{amazon_price:,}. "
                f"Unless you specifically need an overseas variant, buying locally in India avoids international shipping waits and customs clearance."
            )
        elif best_local and flipkart_price:
            answer = (
                f"Yes, {product_name} is available in India on Flipkart for ₹{flipkart_price:,}. "
                f"Purchasing locally ensures standard domestic warranty and hassle-free returns."
            )
        else:
            answer = (
                f"No matching active listings were found on Amazon India or Flipkart for {product_name}. "
                f"Importing it (total landed cost ₹{landed:,}) is currently your main route to acquire it."
            )
        return {"answer": answer, "sources_used": sources_used, "llm_available": False, "out_of_scope": False}

    # 7. "What do these numbers mean?" / Score breakdown explanation
    if any(k in q_lower for k in ["numbers mean", "explain numbers", "explain score", "score breakdown", "rating mean"]):
        sources_used.append("Import Intelligence Score Explainer")
        score = risk.get("importIntelligenceScore", "N/A")
        risk_lvl = risk.get("riskLevel", "N/A")
        sb = risk.get("scoreBreakdown", {})
        answer = (
            f"Here is what your analysis numbers represent: Import Intelligence Score {score}/100 ({risk_lvl} Risk) "
            f"with Compliance {sb.get('complianceScore', 'N/A')}/100, Category Inspection {sb.get('categoryRiskScore', 'N/A')}/100, "
            f"Price Risk {sb.get('priceRiskScore', 'N/A')}/100, and Country Origin Risk {sb.get('countryOriginScore', 'N/A')}/100. "
            f"Total Landed Cost of ₹{landed:,} includes Base Price ₹{b_price:,}, Shipping ₹{ship:,}, "
            f"BCD {bcd_rate} (₹{bcd:,}), SWS (₹{sws:,}), and IGST {igst_rate} (₹{igst:,})."
        )
        return {"answer": answer, "sources_used": sources_used, "llm_available": False, "out_of_scope": False}

    # 8. "Why is compliance SAFE / RESTRICTED?"
    if any(k in q_lower for k in ["why is", "why compliance", "why safe", "why restricted", "why prohibited"]):
        sources_used.append("Customs Policy Evaluator")
        level = compliance.get("complianceLevel", "SAFE")
        violations = compliance.get("violations", [])
        warnings = compliance.get("warnings", [])
        
        if level == "SAFE":
            answer = (
                f"The compliance level for {product_name} is SAFE because our agents found no special DGFT import bans, "
                f"mandatory WPC or BIS licensing blocks, or restricted tariff codes under HS Code {costs.get('HS_code', 'N/A')}. "
                f"It can be imported into India under standard customs declarations."
            )
        else:
            issues = violations + warnings
            issue_lines = " ".join([f"{i.get('title')}: {i.get('message', i.get('description'))}." for i in issues])
            answer = (
                f"The compliance level for {product_name} is {level} due to the following regulatory findings: {issue_lines} "
                f"Recommendation: {compliance.get('complianceRecommendation', 'Verify license requirements before purchasing.')}"
            )
        return {"answer": answer, "sources_used": sources_used, "llm_available": False, "out_of_scope": False}

    # 9. Duty & Tax breakdown
    if any(k in q_lower for k in ["duty", "tariff", "tax", "bcd", "igst", "sws", "cost breakdown"]):
        sources_used.append("CBIC Tariff & Duty Engine")
        answer = (
            f"Here is the exact duty and tax breakdown for importing {product_name}: Base Price ₹{b_price:,}, "
            f"Shipping ₹{ship:,}, Basic Customs Duty BCD {bcd_rate} (₹{bcd:,}), "
            f"Social Welfare Surcharge SWS 10% (₹{sws:,}), Integrated GST IGST {igst_rate} (₹{igst:,}), "
            f"bringing Total Landed Cost to ₹{landed:,} under HS Code {costs.get('HS_code', 'N/A')}."
        )
        return {"answer": answer, "sources_used": sources_used, "llm_available": False, "out_of_scope": False}

    if not allow_generic_default:
        return None

    # 10. General default fallback (Direct concise answer, plain text, no generic bullet dumps)
    sources_used.append("ImportSense Context Engine")
    best_price_str = f"₹{best_local:,}" if best_local else "Not listed locally"
    answer = (
        f"For {product_name}, the total landed import cost is ₹{landed:,} (including duties & IGST) "
        f"with a compliance rating of {compliance.get('complianceLevel', 'SAFE')} and Intelligence Score of {risk.get('importIntelligenceScore', 'N/A')}/100. "
        f"Best local price found: {best_price_str}. Ask me specific questions about cheapest buying options, risk factors, quantity scaling, duty breakdowns, or compliance rules."
    )
    return {"answer": answer, "sources_used": sources_used, "llm_available": False, "out_of_scope": False}


_REGULATORY_KEYWORDS = (
    "dgft", "cbic", "icegate", "wpc", "bis", "fssai", "cdsco", "scomet",
    "policy", "regulation", "rule", "license", "permit", "restricted",
    "prohibited", "banned", "legal", "clearance", "document", "customs",
)

_COMPLEX_QUERY_MARKERS = (
    "why should", "should i", "how do i", "what documents", "explain why",
    "compare with", "instead", "difference between", "pros and cons",
)


def _try_instant_answer(
    question: str,
    analysis_context: Dict[str, Any],
    history: List[Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    """Return an instant grounded answer (<5ms) for clear single-intent queries."""
    q_lower = question.lower().strip()
    if len(q_lower) > 120 or any(m in q_lower for m in _COMPLEX_QUERY_MARKERS):
        return None

    res = generate_templated_fallback(
        question,
        analysis_context,
        history,
        allow_generic_default=False,
    )
    if res is not None:
        res["llm_available"] = True
        logger.info("emerald.fast_path_hit", sources=res.get("sources_used"))
    return res


def _build_prompt_and_sources(question: str, analysis_context: Dict[str, Any]) -> tuple[str, List[str]]:
    """Build a compact, grounded system prompt and list of sources used."""
    compact_context = build_compact_context(analysis_context)
    sources_used = ["Import Analysis Context"]
    kb_text = ""

    q_lower = question.lower()
    if any(kw in q_lower for kw in _REGULATORY_KEYWORDS):
        try:
            kb = get_knowledge_base("import_compliance")
            matches = kb.search(question, top_k=2, min_score=0.25)
            if matches:
                kb_chunks = []
                for m in matches:
                    src_name = m.get("source", "Government Policy")
                    kb_chunks.append(f"[{src_name}]: {m.get('text', '')}")
                    if src_name not in sources_used:
                        sources_used.append(src_name)
                kb_text = "\n\nREGULATORY TEXTS:\n" + "\n".join(kb_chunks)
        except Exception as kb_err:
            logger.warning("emerald.kb_search_error", error=str(kb_err))

    glossary_section = _select_relevant_glossary(question)

    system_prompt = (
        "You are Emerald, a friendly, sharp Indian import and customs advisor.\n"
        "HOW TO ANSWER:\n"
        "- Answer the user's exact question directly in your very first sentence.\n"
        "- Write in simple, natural, beginner-friendly English — never sound robotic or overly formal.\n"
        "- For simple questions, reply in 1-3 clear sentences without forcing headings or bullet points.\n"
        "- For complex explanations, steps, or comparisons, use **bold** for key terms/amounts, short bullet or numbered lists, a Markdown table when comparing options, or fenced code blocks for code.\n"
        "- Include a quick concrete example using the current product's numbers when it helps clarify.\n"
        "- NEVER repeat the same facts in multiple sections, NEVER add generic intros/conclusions, and NEVER use internal labels like 'Import Analysis Context', 'Context', 'Relevant Glossary', or 'Verdict' as headings.\n"
        "ACCURACY:\n"
        "- Rely strictly on the data below; never invent prices, duty rates, or rules. If data is missing, say so plainly.\n"
        "- Only compare Amazon India, Flipkart, and Total Landed when prices exist; for unchecked sites (e.g. eBay), say you only checked Amazon India and Flipkart.\n"
        "- Format currency in whole rupees (₹20,990) and duties as percentages (BCD 10%).\n\n"
        f"{glossary_section}"
        f"CURRENT DATA:\n{compact_context}"
        f"{kb_text}"
    )
    return system_prompt, sources_used


async def answer(question: str, analysis_context: Dict[str, Any], history: List[Dict[str, Any]] = None) -> Dict[str, Any]:
    """
    Main Emerald Chat entry point.
    Uses local Ollama if available, otherwise falls back to the grounded
    deterministic reasoning engine.
    """
    if history is None:
        history = []

    try:
        instant = _try_instant_answer(question, analysis_context, history)
        if instant is not None:
            return instant

        system_prompt, sources_used = _build_prompt_and_sources(question, analysis_context)
        answer_text = await _call_ollama(system_prompt, history, question)

        if answer_text:
            return {
                "answer": answer_text,
                "sources_used": sources_used,
                "llm_available": True,
                "out_of_scope": False,
            }
        logger.info("emerald.llm_fallback_trigger", reason="Ollama unavailable, using fallback")
        fallback_res = generate_templated_fallback(question, analysis_context, history)
        fallback_res["llm_available"] = False
        return fallback_res

    except Exception as err:
        logger.error("emerald.llm_error", error=str(err))
        fallback_res = generate_templated_fallback(question, analysis_context, history)
        fallback_res["llm_available"] = False
        return fallback_res


async def answer_stream(
    question: str,
    analysis_context: Dict[str, Any],
    history: List[Dict[str, Any]] = None,
) -> AsyncIterator[Dict[str, Any]]:
    """
    Streaming Emerald Chat generator.
    Yields token events from Ollama and a final metadata event, falling back to
    the deterministic engine if Ollama is unavailable.
    """
    if history is None:
        history = []

    try:
        instant = _try_instant_answer(question, analysis_context, history)
        if instant is not None:
            yield {"type": "token", "content": instant.get("answer", "")}
            yield {
                "type": "done",
                "sources_used": instant.get("sources_used", []),
                "llm_available": True,
                "out_of_scope": instant.get("out_of_scope", False),
            }
            return

        system_prompt, sources_used = _build_prompt_and_sources(question, analysis_context)
        base_url, models_to_try = _get_ollama_config()
        messages = _build_messages(system_prompt, history, question)
        client = _get_http_client()

        for model_name in models_to_try:
            payload = _ollama_payload(model_name, messages, stream=True)
            emitted_any = False
            try:
                async with client.stream("POST", f"{base_url}/api/chat", json=payload) as resp:
                    if resp.status_code == 404:
                        logger.warning("emerald.ollama_model_missing", model=model_name)
                        continue
                    if resp.status_code != 200:
                        logger.warning("emerald.ollama_http_error", status_code=resp.status_code, model=model_name)
                        break

                    async for line in resp.aiter_lines():
                        if not line:
                            continue
                        try:
                            chunk_data = json.loads(line)
                        except json.JSONDecodeError:
                            continue
                        delta = (chunk_data.get("message") or {}).get("content", "")
                        if delta:
                            cleaned = _clean_stream_chunk(delta)
                            if cleaned:
                                emitted_any = True
                                yield {"type": "token", "content": cleaned}
                        if chunk_data.get("done"):
                            logger.info("emerald.llm_stream_success", provider="ollama", model=model_name)
                            yield {
                                "type": "done",
                                "sources_used": sources_used,
                                "llm_available": True,
                                "out_of_scope": False,
                            }
                            return

                if emitted_any:
                    yield {
                        "type": "done",
                        "sources_used": sources_used,
                        "llm_available": True,
                        "out_of_scope": False,
                    }
                    return
            except Exception as stream_err:
                logger.warning("emerald.ollama_stream_error", model=model_name, error=str(stream_err))
                if emitted_any:
                    yield {
                        "type": "done",
                        "sources_used": sources_used,
                        "llm_available": True,
                        "out_of_scope": False,
                    }
                    return
                break

        fallback_res = generate_templated_fallback(question, analysis_context, history)
        yield {"type": "token", "content": fallback_res.get("answer", "")}
        yield {
            "type": "done",
            "sources_used": fallback_res.get("sources_used", []),
            "llm_available": False,
            "out_of_scope": fallback_res.get("out_of_scope", False),
        }
    except Exception as err:
        logger.error("emerald.stream_error", error=str(err))
        fallback_res = generate_templated_fallback(question, analysis_context, history)
        yield {"type": "token", "content": fallback_res.get("answer", "")}
        yield {
            "type": "done",
            "sources_used": fallback_res.get("sources_used", []),
            "llm_available": False,
            "out_of_scope": fallback_res.get("out_of_scope", False),
        }

