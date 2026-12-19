import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from agents.agent_base import (
    classify_from_matches,
    extract_product_keywords,
    is_portal_boilerplate,
)


class TestComplianceClassification(unittest.TestCase):
    def test_sony_alpha_7_iv_not_restricted_by_dgft_portal_boilerplate(self):
        keywords = extract_product_keywords(
            "Sony Alpha 7 IV Full-frame Mirrorless Interchangeable Lens Camera",
            "Electronics",
        )
        self.assertIn("camera", keywords)
        self.assertIn("sony", keywords)

        matches = [
            {
                "text": (
                    "Import Management System Import License for Restricted Items, "
                    "Steel Import Monitoring System (SIMS), Import License for Tariff Rate Quota (TRQ), "
                    "Registration Certificates. Click to explore the service"
                ),
                "source": "DGFT:notifications",
                "score": 0.62,
            },
            {
                "text": "I4C (Indian Customs Compendium on Codes & Compliance)",
                "source": "ICEGATE:tariff",
                "score": 0.49,
            },
        ]

        res = classify_from_matches(matches, product_keywords=keywords)
        self.assertEqual(res["level"], "SAFE")
        self.assertEqual(res["verification_status"], "INSUFFICIENT_EVIDENCE")
        self.assertEqual(res["evidence"], [])
        self.assertTrue(res["uncertain"])

    def test_hs_code_9006_propagation_and_verified_safe_outcome(self):
        keywords = extract_product_keywords("Sony Alpha 7 IV Camera", "Electronics", hs_code="9006")
        self.assertIn("9006", keywords)
        matches = [
            {
                "text": "Photographic cameras under HS 9006 are freely importable into India with no restriction.",
                "source": "DGFT:itchs",
                "score": 0.72,
            }
        ]
        res = classify_from_matches(matches, product_keywords=keywords)
        self.assertEqual(res["level"], "SAFE")
        self.assertEqual(res["verification_status"], "VERIFIED")
        self.assertFalse(res["uncertain"])

    def test_generic_portal_text_without_product_overlap_does_not_trigger_restricted(self):
        keywords = extract_product_keywords("Sony Alpha 7 IV Camera", "Electronics")
        matches = [
            {
                "text": "Import license required for import of restricted steel and chemical commodities.",
                "source": "DGFT:notifications",
                "score": 0.70,
            }
        ]
        res = classify_from_matches(matches, product_keywords=keywords)
        self.assertEqual(res["level"], "SAFE")

    def test_low_confidence_match_does_not_trigger_restricted(self):
        keywords = extract_product_keywords("Sony Alpha 7 IV Camera", "Electronics")
        matches = [
            {
                "text": "Camera modules require import license under special notification.",
                "source": "DGFT:notifications",
                "score": 0.36,
            }
        ]
        res = classify_from_matches(matches, product_keywords=keywords)
        self.assertEqual(res["level"], "SAFE")

    def test_genuinely_restricted_product_with_relevant_high_confidence_evidence_is_restricted(self):
        keywords = extract_product_keywords("DJI Mini 4 Pro Drone", "Electronics")
        matches = [
            {
                "text": "Import of drone and unmanned aerial vehicles is a restricted import; prior approval and import license required from DGFT.",
                "source": "DGFT:notifications",
                "score": 0.78,
            }
        ]
        res = classify_from_matches(matches, product_keywords=keywords)
        self.assertEqual(res["level"], "RESTRICTED")
        self.assertEqual(res["verification_status"], "RESTRICTED")
        self.assertGreaterEqual(res["confidence"], 70)
        self.assertEqual(len(res["evidence"]), 1)

    def test_portal_boilerplate_detector(self):
        self.assertTrue(is_portal_boilerplate("This website belongs to Directorate General of Foreign Trade, Ministry of Commerce"))
        self.assertTrue(is_portal_boilerplate("Click to explore the service"))
        self.assertFalse(is_portal_boilerplate("Lithium-ion batteries require BIS certification under CRS."))


if __name__ == "__main__":
    unittest.main(verbosity=2)
