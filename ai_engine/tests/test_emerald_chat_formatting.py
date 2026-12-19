import asyncio
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from core.emerald_chat import (
    answer,
    build_compact_context,
    generate_templated_fallback,
)


class TestEmeraldChatFormatting(unittest.TestCase):
    def _make_orchestrator_ctx(self):
        return {
            "product": {
                "name": "Apple AirPods Pro 2nd Generation USB-C",
                "category": "Electronics",
                "country": "USA",
                "marketplace": "Amazon US",
                "originalCurrency": "USD",
                "originalPrice": 199.99,
                "priceInINR": 18493.08,
            },
            "compliance": {
                "complianceLevel": "SAFE",
                "status": {"shortMsg": "Allowed for personal import"},
            },
            "importCosts": {
                "basePrice": 18493.08,
                "shipping": 1849.31,
                "customsDuty": 4068.48,
                "swsAmount": 406.85,
                "igst": 4467.19,
                "totalLandedCost": 29284.91,
                "dutyRate": "20%",
                "igstRate": "18%",
                "HS_code": "8518",
            },
            "risk": {
                "importIntelligenceScore": 71,
                "riskLevel": "LOW",
                "scoreBreakdown": {
                    "complianceScore": 100,
                    "categoryRiskScore": 55,
                    "priceRiskScore": 75,
                    "countryOriginScore": 85,
                },
            },
            "localPrices": {
                "amazonIndia": {"available": True, "price": 20990, "matchStatus": "exact"},
                "flipkart": {"available": True, "price": 21490, "matchStatus": "exact"},
                "bestPrice": 20990,
                "matchQuality": "exact",
            },
            "recommendation": {
                "recommendation": "Buy locally in India",
                "reason": "Amazon India is cheaper.",
            },
        }

    def test_orchestrator_duty_and_igst_rates_and_rounding_in_context(self):
        ctx = self._make_orchestrator_ctx()
        compact = build_compact_context(ctx)
        self.assertIn("BCD ₹4,068 (20%)", compact)
        self.assertIn("IGST ₹4,467 (18%)", compact)
        self.assertIn("SWS ₹407", compact)
        self.assertIn("Total Landed ₹29,285", compact)
        self.assertNotIn("N/A)", compact)

    def test_orchestrator_duty_breakdown_and_score_breakdown(self):
        ctx = self._make_orchestrator_ctx()
        duty_res = asyncio.run(answer("Explain the customs duty breakdown", ctx))
        duty_ans = duty_res["answer"]
        self.assertIn("BCD 20% (₹4,068)", duty_ans)
        self.assertIn("IGST 18% (₹4,467)", duty_ans)
        self.assertIn("₹407", duty_ans)
        self.assertIn("₹29,285", duty_ans)
        self.assertNotIn("N/A", duty_ans)

        score_res = generate_templated_fallback("What do these numbers mean?", ctx, [])
        score_ans = score_res["answer"]
        self.assertIn("BCD 20% (₹4,068)", score_ans)
        self.assertIn("IGST 18% (₹4,467)", score_ans)
        self.assertIn("₹29,285", score_ans)

    def test_backward_compatibility_with_legacy_rate_keys(self):
        ctx = self._make_orchestrator_ctx()
        del ctx["importCosts"]["dutyRate"]
        del ctx["importCosts"]["igstRate"]
        ctx["importCosts"]["dutyRatePercent"] = "25%"
        ctx["importCosts"]["igstRatePercent"] = "28%"

        compact = build_compact_context(ctx)
        self.assertIn("BCD ₹4,068 (25%)", compact)
        self.assertIn("IGST ₹4,467 (28%)", compact)

        duty_res = generate_templated_fallback("Explain the customs duty breakdown", ctx, [])
        self.assertIn("BCD 25% (₹4,068)", duty_res["answer"])
        self.assertIn("IGST 28% (₹4,467)", duty_res["answer"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
