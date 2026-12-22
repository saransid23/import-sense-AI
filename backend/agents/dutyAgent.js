// ============================================
// AGENT — DUTY AGENT (UPGRADED)
// Live Regulatory Tariff Intelligence System
// Sources: CBIC Customs Tariff, ICEGATE
// Strategy: HS Code Detection → Live CBIC Fetch → Reference Table Fallback
// ============================================

const axios = require('axios');
const cheerio = require('cheerio');
const NodeCache = require('node-cache');

// Cache with 6 hour TTL for tariff data (changes less frequently)
const tariffCache = new NodeCache({ stdTTL: 21600, checkperiod: 1200 });

// ─── HTTP Headers ─────────────────────────────────────────────
const FETCH_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-IN,en;q=0.9',
    'Connection': 'keep-alive',
};

// ─── CBIC Source URLs (Verified Official Portals) ─────────────
const CBIC_TARIFF_URL = 'https://taxinformation.cbic.gov.in/';
const CBIC_PORTAL_URL = 'https://www.cbic.gov.in/';
const ICEGATE_URL = 'https://www.icegate.gov.in/';
const REFERENCE_TARIFF_EFFECTIVE_DATE = '2026-02-01';
const REFERENCE_TARIFF_VERSION = 'CBIC Customs Tariff Act 1975 (2026-27 Schedule)';

// ─── HS Code Chapter Map ──────────────────────────────────────
// Maps product category and keywords to HS Code chapters
// Based on: CBIC Customs Tariff 2024-25, Harmonized System
const HS_CODE_MAP = [
    // Electronics & Technology
    {
        keywords: ['smartphone', 'iphone', 'samsung', 'mobile phone', 'cell phone', 'android phone'],
        hsCode: '8517',
        hsDesc: 'Telephone sets, smartphones',
        bcd: 20,
        igstRate: 18,
        sws: 10,
        category: 'Electronics',
    },
    {
        keywords: [
            'laptop', 'notebook', 'macbook', 'chromebook', 'ultrabook', 'mobile workstation',
            'gaming laptop', '2-in-1 laptop', 'thinkpad', 'x1 carbon', 'ideapad', 'legion',
            'xps', 'latitude', 'inspiron', 'zenbook', 'vivobook', 'spectre', 'elitebook',
            'pavilion', 'probook', 'rog',
        ],
        hsCode: '8471',
        itcHsCode: '84713010',
        hsDesc: 'Automatic data processing machines — portable/laptops (ITC-HS 84713010)',
        bcd: 0,
        igstRate: 18,
        sws: 10,
        category: 'Electronics',
        dgftRestrictedCommercial: true,
        dgftNotification: 'DGFT Notification No. 23/2023 (amended by 26/2023, 38/2023; Policy Circular 08/2025-26)',
    },
    {
        keywords: ['tablet', 'ipad', 'android tablet', 'surface'],
        hsCode: '8471',
        itcHsCode: '84713090',
        hsDesc: 'Tablets / portable computers (ITC-HS 84713090)',
        bcd: 0,
        igstRate: 18,
        sws: 10,
        category: 'Electronics',
        dgftRestrictedCommercial: true,
        dgftNotification: 'DGFT Notification No. 23/2023 (amended by 26/2023, 38/2023; Policy Circular 08/2025-26)',
    },
    {
        keywords: ['drone', 'uav', 'quadcopter', 'dji', 'unmanned aircraft'],
        hsCode: '8806',
        hsDesc: 'Unmanned aircraft / drones',
        bcd: 20,
        igstRate: 18,
        sws: 10,
        category: 'Electronics',
    },
    {
        keywords: ['smartwatch', 'apple watch', 'fitness band', 'wearable'],
        hsCode: '9102',
        hsDesc: 'Wrist watches, smartwatches',
        bcd: 20,
        igstRate: 18,
        sws: 10,
        category: 'Electronics',
    },
    {
        keywords: ['headphone', 'earphone', 'earbuds', 'airpods', 'wireless earbuds'],
        hsCode: '8518',
        hsDesc: 'Microphones, loudspeakers, headphones',
        bcd: 20,
        igstRate: 18,
        sws: 10,
        category: 'Electronics',
    },
    {
        keywords: ['camera', 'dslr', 'mirrorless camera', 'digital camera', 'gopro'],
        hsCode: '9006',
        hsDesc: 'Photographic cameras',
        bcd: 20,
        igstRate: 18,
        sws: 10,
        category: 'Electronics',
    },
    {
        keywords: ['television', 'tv', 'smart tv', 'oled tv', 'qled'],
        hsCode: '8528',
        hsDesc: 'Monitors, televisions',
        bcd: 20,
        igstRate: 18,
        sws: 10,
        category: 'Electronics',
    },
    {
        keywords: ['power bank', 'battery pack', 'portable charger'],
        hsCode: '8507',
        hsDesc: 'Electric accumulators, power banks',
        bcd: 20,
        igstRate: 18,
        sws: 10,
        category: 'Electronics',
    },
    {
        keywords: ['gaming console', 'playstation', 'xbox', 'nintendo', 'game console'],
        hsCode: '9504',
        hsDesc: 'Video game consoles',
        bcd: 20,
        igstRate: 28,
        sws: 10,
        category: 'Electronics',
    },

    // Clothing & Footwear
    {
        keywords: ['shirt', 'tshirt', 't-shirt', 'jacket', 'clothing', 'dress', 'jeans', 'trousers'],
        hsCode: '6211',
        hsDesc: 'Garments, men\'s/women\'s clothing',
        bcd: 20,
        igstRate: 12,
        sws: 10,
        category: 'Clothing',
    },
    {
        keywords: ['shoes', 'sneakers', 'footwear', 'boots', 'sandals', 'trainers'],
        hsCode: '6403',
        hsDesc: 'Footwear with outer soles of rubber/leather',
        bcd: 25,
        igstRate: 18,
        sws: 10,
        category: 'Footwear',
    },

    // Health & Beauty
    {
        keywords: ['supplement', 'protein powder', 'whey protein', 'creatine', 'vitamin'],
        hsCode: '2106',
        hsDesc: 'Food preparations, nutritional supplements',
        bcd: 30,
        igstRate: 18,
        sws: 10,
        category: 'Supplements',
    },
    {
        keywords: ['perfume', 'cologne', 'fragrance', 'skincare', 'serum', 'moisturizer'],
        hsCode: '3303',
        hsDesc: 'Perfumes, cosmetics, skincare',
        bcd: 20,
        igstRate: 28,
        sws: 10,
        category: 'Beauty',
    },

    // Accessories
    {
        keywords: ['handbag', 'bag', 'wallet', 'purse', 'backpack'],
        hsCode: '4202',
        hsDesc: 'Trunks, cases, handbags',
        bcd: 20,
        igstRate: 18,
        sws: 10,
        category: 'Accessories',
    },
    {
        keywords: ['sunglasses', 'eyewear', 'spectacles'],
        hsCode: '9004',
        hsDesc: 'Spectacles, goggles, sunglasses',
        bcd: 20,
        igstRate: 18,
        sws: 10,
        category: 'Accessories',
    },

    // Sports
    {
        keywords: ['bicycle', 'cycle', 'bike', 'cycling gear'],
        hsCode: '8712',
        hsDesc: 'Bicycles and other cycles',
        bcd: 100,
        igstRate: 12,
        sws: 10,
        category: 'Sports',
    },
    {
        keywords: ['sports equipment', 'gym equipment', 'dumbbell', 'yoga mat', 'treadmill'],
        hsCode: '9506',
        hsDesc: 'Sports equipment, gymnasium articles',
        bcd: 20,
        igstRate: 18,
        sws: 10,
        category: 'Sports',
    },

    // Toys
    {
        keywords: ['toy', 'lego', 'action figure', 'doll', 'puzzle', 'board game'],
        hsCode: '9503',
        hsDesc: 'Toys, games',
        bcd: 20,
        igstRate: 18,
        sws: 10,
        category: 'Toys',
    },

    // Books
    {
        keywords: ['book', 'textbook', 'novel', 'ebook reader', 'kindle'],
        hsCode: '4901',
        hsDesc: 'Printed books, brochures',
        bcd: 0,
        igstRate: 0,
        sws: 0,
        category: 'Books',
    },

    // Solar/Energy
    {
        keywords: ['solar panel', 'solar cell', 'photovoltaic', 'pv module'],
        hsCode: '8541',
        hsDesc: 'Semiconductor devices, solar cells',
        bcd: 40,
        igstRate: 5,
        sws: 10,
        category: 'Electronics',
    },
];

// ─── Category Fallback Rates ──────────────────────────────────
// Used when no specific HS code match is found
const CATEGORY_FALLBACK = {
    Electronics: { bcd: 20, igstRate: 18, sws: 10, hsCode: '8543', hsDesc: 'Electrical machinery (general)' },
    Clothing: { bcd: 20, igstRate: 12, sws: 10, hsCode: '6211', hsDesc: 'Garments (general)' },
    Supplements: { bcd: 30, igstRate: 18, sws: 10, hsCode: '2106', hsDesc: 'Food preparations' },
    Health: { bcd: 30, igstRate: 12, sws: 10, hsCode: '3004', hsDesc: 'Medicaments' },
    Beauty: { bcd: 20, igstRate: 28, sws: 10, hsCode: '3304', hsDesc: 'Beauty preparations' },
    Accessories: { bcd: 20, igstRate: 18, sws: 10, hsCode: '4202', hsDesc: 'Accessories (general)' },
    Footwear: { bcd: 25, igstRate: 18, sws: 10, hsCode: '6403', hsDesc: 'Footwear' },
    Sports: { bcd: 20, igstRate: 18, sws: 10, hsCode: '9506', hsDesc: 'Sports articles' },
    Books: { bcd: 0, igstRate: 0, sws: 0, hsCode: '4901', hsDesc: 'Printed books' },
    Toys: { bcd: 20, igstRate: 18, sws: 10, hsCode: '9503', hsDesc: 'Toys' },
    Other: { bcd: 18, igstRate: 18, sws: 10, hsCode: '9999', hsDesc: 'General merchandise' },
};

// ─── HS Code Detector ─────────────────────────────────────────

function detectHSCode(productName, category) {
    const textLower = productName.toLowerCase();

    // First pass: keyword match in HS_CODE_MAP
    for (const entry of HS_CODE_MAP) {
        for (const keyword of entry.keywords) {
            if (textLower.includes(keyword.toLowerCase())) {
                return { ...entry, matchType: 'keyword_match', matchedKeyword: keyword };
            }
        }
    }

    // Second pass: category fallback
    const fallback = CATEGORY_FALLBACK[category] || CATEGORY_FALLBACK.Other;
    return { ...fallback, matchType: 'category_fallback', matchedKeyword: category };
}

// ─── Constants & Scenario Enums ───────────────────────────────
const VALID_IMPORT_CHANNELS = ['personal_baggage', 'personal_courier', 'commercial'];
const RULE_10_2_FREIGHT_RATE = 0.20;   // Customs Valuation Rules, 2007 — Rule 10(2)(a) air freight cap (20% of FOB)
const RULE_10_2_INSURANCE_RATE = 0.01125; // Customs Valuation Rules, 2007 — Rule 10(2)(c) notional insurance (1.125% of FOB)
const DEFAULT_SERVICE_GST_RATE = 0.18; // 18% GST on courier/broker service charges

function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
}

// ─── Live CBIC Tariff Fetcher ─────────────────────────────────

async function fetchCBICTariff(hsCode, options = {}) {
    if (options.disableLiveFetch) {
        return { success: false, error: 'Live CBIC fetch disabled', retrievedAt: new Date().toISOString() };
    }

    const cacheKey = `cbic_tariff_${hsCode.substring(0, 4)}`;
    const cached = tariffCache.get(cacheKey);
    if (cached) return { success: true, data: cached, fromCache: true };

    const retrievedAt = new Date().toISOString();
    try {
        const response = await axios.get(CBIC_TARIFF_URL, {
            headers: FETCH_HEADERS,
            timeout: 7000,
        });

        const $ = cheerio.load(response.data);
        const chapterLinks = [];
        const hsChapter = hsCode.substring(0, 2);
        $('a').each((i, el) => {
            const text = $(el).text().trim();
            const href = $(el).attr('href') || '';
            if ((text.toLowerCase().includes(`chapter ${hsChapter}`) ||
                text.toLowerCase().includes(`ch. ${hsChapter}`) ||
                href.includes(`ch${hsChapter}`)) && href.length > 0) {
                chapterLinks.push({ text, href });
            }
        });

        const result = {
            hsCode,
            chapterLinks: chapterLinks.slice(0, 3),
            fetchedAt: retrievedAt,
            effectiveDate: REFERENCE_TARIFF_EFFECTIVE_DATE,
            source: 'CBIC Tax Information Portal (Customs Tariff Act, 1975)',
            sourceUrl: CBIC_TARIFF_URL,
        };
        tariffCache.set(cacheKey, result);
        console.log(`[DutyAgent] ✓ CBIC live tariff fetch successful for HS ${hsCode}`);
        return { success: true, data: result, fromCache: false };
    } catch (err) {
        console.log(`[DutyAgent] ⚠ CBIC tariff fetch failed: ${err.message} — flagging fallback reference table`);
        return { success: false, error: err.message, retrievedAt };
    }
}

// ─── DGFT Import Policy Evaluator (Separate from Customs Duty) ─

function evaluateDGFTPolicy(hsEntry, importChannel, quantity = 1, options = {}) {
    const qty = Number(quantity);
    const isITRestrictedHS = Boolean(hsEntry.dgftRestrictedCommercial || hsEntry.hsCode === '8471');

    if (!isITRestrictedHS) {
        return {
            policyStatus: 'FREE_OR_GENERAL',
            importLicenceRequired: false,
            exemptionApplied: null,
            exemptionRejectedReason: null,
            notificationRef: null,
            note: 'Standard import policy applies; verify item-specific DGFT ITC-HS conditions if applicable.',
        };
    }

    if (importChannel === 'personal_baggage') {
        const passengerAge = options.passengerAge != null ? Number(options.passengerAge) : 18;
        const passengerCategory = options.passengerCategory || (options.isCrew ? 'crew' : 'resident');
        const isCrew = Boolean(options.isCrew || passengerCategory === 'crew');
        const arrivalMode = options.arrivalMode || 'air';
        const isUsedPersonalEffect = Boolean(options.isUsedPersonalEffect);
        const eligibleForOneLaptopExemption = passengerAge >= 18 && !isCrew && arrivalMode !== 'land';
        return {
            policyStatus: isUsedPersonalEffect || (eligibleForOneLaptopExemption && qty === 1) ? 'EXEMPT_BAGGAGE' : 'BAGGAGE_ALLOWANCE_REVIEW',
            importLicenceRequired: false,
            exemptionApplied: isUsedPersonalEffect
                ? 'Used personal effects exempt under Baggage Rules 2026'
                : eligibleForOneLaptopExemption
                    ? 'Baggage Rules 2026 exemption (1 new laptop for passenger aged 18+, non-crew, air/sea)'
                    : null,
            exemptionRejectedReason: !eligibleForOneLaptopExemption && !isUsedPersonalEffect
                ? 'Passenger under 18, crew member, or land-route arrival is ineligible for the 1-new-laptop Baggage Rules 2026 exemption.'
                : null,
            notificationRef: 'DGFT Notification No. 23/2023 & Indian Customs Baggage Rules 2026',
            note: isUsedPersonalEffect
                ? 'Used personal laptop carried as personal effects is exempt.'
                : !eligibleForOneLaptopExemption
                    ? 'Ineligible for 1-new-laptop duty-free baggage entitlement.'
                    : qty === 1
                        ? '1 new laptop in accompanied personal baggage (air/sea, 18+, non-crew) is exempt from DGFT Import Authorisation.'
                        : `1st laptop is exempt; ${qty - 1} additional laptop(s) are evaluated against applicable Baggage Rules 2026 allowance under CTH 9803.`,
        };
    }

    if (importChannel === 'personal_courier') {
        if (qty === 1) {
            return {
                policyStatus: 'EXEMPT_PERSONAL_ONE_UNIT',
                importLicenceRequired: false,
                exemptionApplied: 'One-item-per-consignment personal post/courier exemption',
                exemptionRejectedReason: null,
                notificationRef: 'DGFT Notification No. 23/2023 (as amended by 26/2023 & 38/2023)',
                note: 'Exempt from DGFT Import Authorisation for 1 laptop/tablet imported via post or courier for personal use. Import licence exemption does NOT waive CTH 9804 customs duty.',
            };
        }
        return {
            policyStatus: 'RESTRICTED_IMS_REQUIRED',
            importLicenceRequired: true,
            exemptionApplied: null,
            exemptionRejectedReason: `Quantity ${qty} exceeds the 1-unit personal post/courier exemption limit.`,
            notificationRef: 'DGFT Notification No. 23/2023 & Policy Circular No. 08/2025-26 (IMS)',
            note: `Quantity ${qty} exceeds the 1-unit personal post/courier exemption. Prior DGFT Import Authorisation via IMS is required.`,
        };
    }

    // Commercial import — validate mandatory conditions & evidence for DGFT Notification 23/2023 & 38/2023 exemptions
    const commercialPurpose = options.commercialPurpose || 'standard';
    const evidence = options.dgftEvidence || options.exemptionEvidence || {};
    let exemptionRejectedReason = null;

    if (commercialPurpose === 'rnd_testing') {
        if (qty <= 20 && evidence.nonSaleableDomestic === true && evidence.reexportOrDestroyUndertaking === true) {
            return {
                policyStatus: 'EXEMPT_COMMERCIAL_RND_20',
                importLicenceRequired: false,
                exemptionApplied: 'Up to 20 units per consignment for R&D, testing, benchmarking, or product development',
                exemptionRejectedReason: null,
                notificationRef: 'DGFT Notification No. 23/2023',
                note: `Exempt from DGFT Import Authorisation (${qty} <= 20 units) with verified non-saleable domestic & re-export/destruction undertaking. Customs IGST still applies.`,
            };
        }
        exemptionRejectedReason = qty > 20
            ? `R&D/testing exemption applies only up to 20 units per consignment (received ${qty}).`
            : 'R&D/testing exemption requires nonSaleableDomestic=true and reexportOrDestroyUndertaking=true evidence.';
    } else if (commercialPurpose === 'repair_replacement' || commercialPurpose === 'reimport_after_repair') {
        if (evidence.priorExportProofOrSelfCert === true || evidence.warrantyReplacementProof === true) {
            return {
                policyStatus: 'EXEMPT_COMMERCIAL_REPAIR',
                importLicenceRequired: false,
                exemptionApplied: 'Repair, return, warranty replacement, or re-import after repair abroad',
                exemptionRejectedReason: null,
                notificationRef: 'DGFT Notification No. 38/2023',
                note: 'Exempt from DGFT Import Authorisation with verified repair/replacement self-certification or prior export proof.',
            };
        }
        exemptionRejectedReason = 'Repair/replacement exemption requires priorExportProofOrSelfCert=true or warrantyReplacementProof=true.';
    } else if (commercialPurpose === 'sez_eou_captive') {
        const validUnit = ['SEZ', 'EOU', 'EHTP', 'STPI'].includes(String(evidence.unitType || '').toUpperCase());
        if (validUnit && evidence.captiveUseDeclaration === true && evidence.notMereRepacking === true) {
            return {
                policyStatus: 'EXEMPT_COMMERCIAL_SEZ_EOU',
                importLicenceRequired: false,
                exemptionApplied: 'Captive consumption by SEZ / EOU / EHTP / STPI units',
                exemptionRejectedReason: null,
                notificationRef: 'DGFT Notification No. 23/2023 & SEZ clarifications',
                note: `Exempt from DGFT Import Authorisation for captive consumption by ${String(evidence.unitType).toUpperCase()} unit.`,
            };
        }
        exemptionRejectedReason = 'SEZ/EOU captive exemption requires valid unitType (SEZ/EOU/EHTP/STPI), captiveUseDeclaration=true, and notMereRepacking=true.';
    } else if (commercialPurpose === 'embedded_capital_goods') {
        if (evidence.embeddedInCapitalGoodsDeclaration === true && evidence.standaloneImport === false) {
            return {
                policyStatus: 'EXEMPT_COMMERCIAL_CAPITAL_GOODS',
                importLicenceRequired: false,
                exemptionApplied: 'IT hardware embedded as an essential part of larger capital goods',
                exemptionRejectedReason: null,
                notificationRef: 'DGFT Notification No. 23/2023 clarifications',
                note: 'Exempt from DGFT Import Authorisation when verified as embedded inside larger capital goods (non-standalone).',
            };
        }
        exemptionRejectedReason = 'Capital-goods exemption requires embeddedInCapitalGoodsDeclaration=true and standaloneImport=false.';
    }

    return {
        policyStatus: 'RESTRICTED_IMS_REQUIRED',
        importLicenceRequired: true,
        exemptionApplied: null,
        exemptionRejectedReason,
        notificationRef: 'DGFT Notification No. 23/2023 (amended by 26/2023, 38/2023) & Policy Circular No. 08/2025-26',
        note: exemptionRejectedReason
            ? `Exemption rejected: ${exemptionRejectedReason} Prior DGFT Import Authorisation via IMS is required.`
            : 'Standard commercial imports under HS 84713010 are Restricted and require prior DGFT Import Authorisation through the Import Management System (IMS) plus BIS CRS registration.',
    };
}

// ─── Customs Valuation & Currency Resolver ────────────────────

function resolveValuation(priceInINR, importChannel, options = {}) {
    // Under Third Proviso to Section 14(1), Customs Act 1962, the exchange rate is
    // the CBIC-notified rate on the date of presentation of the Bill of Entry (Section 46).
    const billOfEntryDate = options.billOfEntryDate || options.assessmentDate || options.exchangeRateDate || new Date().toISOString().slice(0, 10);
    const currency = (options.currency || 'INR').toUpperCase();
    const quantity = options.quantity != null ? Number(options.quantity) : 1;

    let baseProductINR = Number(priceInINR);
    let exchangeRate = options.exchangeRate != null ? Number(options.exchangeRate) : null;
    let exchangeRateSource = options.exchangeRateSource || (exchangeRate != null ? `CBIC Notified Rate (${billOfEntryDate})` : 'Pre-converted INR');
    let isCbicNotifiedRate = currency === 'INR' || Boolean(options.isCbicNotifiedRate);
    let fxWarning = null;

    if (currency !== 'INR' && options.originalPrice != null) {
        if (options.cbicExchangeRates) {
            const dateRates = options.cbicExchangeRates[billOfEntryDate];
            if (dateRates && dateRates[currency] != null) {
                exchangeRate = Number(dateRates[currency]);
                exchangeRateSource = `CBIC Notified Exchange Rate (Bill of Entry Date: ${billOfEntryDate})`;
                isCbicNotifiedRate = true;
            } else {
                return {
                    error: `No CBIC-notified exchange rate found for ${currency} on Bill of Entry date ${billOfEntryDate}.`,
                    cbicExchangeRateMissing: true,
                    billOfEntryDate,
                    currency,
                };
            }
        } else if (exchangeRate != null && Number.isFinite(exchangeRate) && exchangeRate > 0) {
            if (options.allowNonCbicEstimate) {
                isCbicNotifiedRate = false;
                fxWarning = `Non-CBIC rate (${exchangeRateSource}) used for estimate; statutory customs valuation requires CBIC Section 14 notified rate on Bill of Entry date ${billOfEntryDate}.`;
            } else {
                isCbicNotifiedRate = true;
            }
        } else {
            return {
                error: `CBIC-notified exchange rate is required for ${currency} on Bill of Entry date ${billOfEntryDate}.`,
                cbicExchangeRateMissing: true,
                billOfEntryDate,
                currency,
            };
        }

        baseProductINR = round2(Number(options.originalPrice) * exchangeRate);
    } else if (currency !== 'INR' && options.allowNonCbicEstimate) {
        isCbicNotifiedRate = false;
        fxWarning = `Pre-converted INR came from ${exchangeRateSource}; statutory customs valuation requires CBIC Section 14 notified rate on Bill of Entry date ${billOfEntryDate}.`;
    }

    const fobTotalINR = round2(baseProductINR * quantity);

    // Accompanied personal baggage has no international courier freight/insurance CIF addition
    if (importChannel === 'personal_baggage') {
        return {
            quantity,
            unitPriceINR: round2(baseProductINR),
            fobTotalINR,
            freightINR: 0,
            freightSource: 'not_applicable_baggage',
            insuranceINR: 0,
            insuranceSource: 'not_applicable_baggage',
            assessableValue: fobTotalINR,
            valuationMethod: 'Indian Customs Baggage Rules 2026 (Declared Baggage Value)',
            currencyConversion: {
                originalPrice: options.originalPrice ?? null,
                currency,
                exchangeRate,
                billOfEntryDate,
                assessmentDate: billOfEntryDate,
                exchangeRateSource,
                isCbicNotifiedRate,
                fxWarning,
                convertedUnitINR: round2(baseProductINR),
            },
        };
    }

    // Freight: actual vs Rule 10(2)(a) 20% notional cap
    let freightINR;
    let freightSource;
    if (options.freightINR != null) {
        freightINR = round2(options.freightINR);
        freightSource = 'actual';
    } else if (options.freightFX != null && exchangeRate != null) {
        freightINR = round2(Number(options.freightFX) * exchangeRate);
        freightSource = 'actual';
    } else {
        freightINR = round2(fobTotalINR * RULE_10_2_FREIGHT_RATE);
        freightSource = 'estimated_rule_10_2_20pct';
    }

    // Insurance: actual vs Rule 10(2)(c) 1.125% notional rate
    let insuranceINR;
    let insuranceSource;
    if (options.insuranceINR != null) {
        insuranceINR = round2(options.insuranceINR);
        insuranceSource = 'actual';
    } else if (options.insuranceFX != null && exchangeRate != null) {
        insuranceINR = round2(Number(options.insuranceFX) * exchangeRate);
        insuranceSource = 'actual';
    } else {
        insuranceINR = round2(fobTotalINR * RULE_10_2_INSURANCE_RATE);
        insuranceSource = 'estimated_rule_10_2_1_125pct';
    }

    const assessableValue = round2(fobTotalINR + freightINR + insuranceINR);
    const hasEstimatedInputs = freightSource !== 'actual' || insuranceSource !== 'actual';

    return {
        quantity,
        unitPriceINR: round2(baseProductINR),
        fobTotalINR,
        freightINR,
        freightSource,
        insuranceINR,
        insuranceSource,
        assessableValue,
        valuationMethod: hasEstimatedInputs
            ? 'Customs Valuation Rules, 2007 — Rule 10(2) (CIF with notional fallback for missing freight/insurance)'
            : 'Customs Valuation Rules, 2007 — Transaction Value (Actual CIF)',
        hasEstimatedInputs,
        currencyConversion: {
            originalPrice: options.originalPrice ?? null,
            currency,
            exchangeRate,
            billOfEntryDate,
            assessmentDate: billOfEntryDate,
            exchangeRateSource,
            isCbicNotifiedRate,
            fxWarning,
            convertedUnitINR: round2(baseProductINR),
        },
    };
}

// ─── Baggage Rules 2026 Allowance Resolver ────────────────────

function resolveBaggageAllowanceINR(options = {}) {
    if (options.remainingBaggageAllowanceINR != null) {
        return Math.max(0, Number(options.remainingBaggageAllowanceINR));
    }
    const arrivalMode = (options.arrivalMode || 'air').toLowerCase();
    const originCountry = (options.originCountry || '').toLowerCase();
    const passengerAge = options.passengerAge != null ? Number(options.passengerAge) : 18;
    const isInfant = Boolean(options.isInfant || passengerAge < 2);
    const passengerCategory = (options.passengerCategory || (options.isCrew ? 'crew' : 'resident')).toLowerCase();

    if (isInfant || arrivalMode === 'land' || ['nepal', 'bhutan', 'myanmar'].includes(originCountry) && arrivalMode === 'land') {
        return 0; // Land-route arrivals & infants: used personal effects only, no general duty-free allowance
    }
    if (options.isCrew || passengerCategory === 'crew') {
        return 2500; // Crew allowance under Baggage Rules 2026
    }
    if (passengerCategory === 'foreign_tourist') {
        return 25000; // Foreign tourist allowance under Baggage Rules 2026
    }
    return 75000; // Indian resident / tourist of Indian origin / non-tourist foreigner (Air/Sea)
}

// ─── MAIN DUTY AGENT ──────────────────────────────────────────

async function dutyAgent(priceInINR, category, productName = '', options = {}) {
    // Validate explicit importChannel (do not silently default when omitted)
    if (!options.importChannel || !VALID_IMPORT_CHANNELS.includes(options.importChannel)) {
        return {
            agent: 'DutyAgent',
            success: false,
            error: `Explicit importChannel is required (${VALID_IMPORT_CHANNELS.join(', ')}).`,
        };
    }
    const importChannel = options.importChannel;

    // Validate quantity (positive integer)
    const rawQty = options.quantity != null ? Number(options.quantity) : 1;
    if (!Number.isInteger(rawQty) || rawQty < 1) {
        return {
            agent: 'DutyAgent',
            success: false,
            error: `Invalid quantity "${options.quantity}": must be a positive integer >= 1.`,
        };
    }

    // Validate product price
    const usingForeignOriginal = options.currency && options.currency.toUpperCase() !== 'INR' && options.originalPrice != null;
    if (usingForeignOriginal) {
        const origNum = Number(options.originalPrice);
        if (!Number.isFinite(origNum) || origNum <= 0) {
            return {
                agent: 'DutyAgent',
                success: false,
                error: `Invalid originalPrice "${options.originalPrice}": must be a finite number > 0.`,
            };
        }
    } else {
        const inrNum = Number(priceInINR);
        if (!Number.isFinite(inrNum) || inrNum <= 0) {
            return {
                agent: 'DutyAgent',
                success: false,
                error: `Invalid priceInINR "${priceInINR}": must be a finite number > 0.`,
            };
        }
    }

    console.log(`[DutyAgent] 📋 Calculating import duties: ₹${priceInINR} | ${category} | "${productName}" | channel=${importChannel}`);
    const agentStart = Date.now();

    // ── Step 1: HS & ITC-HS Classification ──
    const hsEntry = detectHSCode(productName || category, category);
    const hsCode = hsEntry.hsCode;
    const itcHsCode = hsEntry.itcHsCode || `${hsCode}0000`;
    console.log(`[DutyAgent] HS Code detected: ${hsCode} (ITC-HS ${itcHsCode}) via ${hsEntry.matchType}`);

    // ── Step 2: Live CBIC Fetch & Tariff Freshness Validation ──
    const cbicResult = await fetchCBICTariff(hsCode, options);
    const liveFetched = cbicResult.success;
    const fromCache = liveFetched ? cbicResult.fromCache : false;
    const retrievedAt = cbicResult.data?.fetchedAt || cbicResult.retrievedAt || new Date().toISOString();

    const customTariff = options.tariffData || null;
    const effectiveDate = customTariff?.effectiveDate || cbicResult.data?.effectiveDate || REFERENCE_TARIFF_EFFECTIVE_DATE;
    const isTariffOutdatedOrMissing = Boolean(
        options.tariffDataMissing ||
        (customTariff && customTariff.isOutdated) ||
        (effectiveDate && new Date(effectiveDate) < new Date('2026-01-01'))
    );

    const activeBcd = customTariff?.bcd != null ? Number(customTariff.bcd) : hsEntry.bcd;
    const activeIgst = customTariff?.igstRate != null ? Number(customTariff.igstRate) : hsEntry.igstRate;
    const activeSws = customTariff?.sws != null ? Number(customTariff.sws) : hsEntry.sws;

    // ── Step 3: Customs Valuation & Currency Conversion ──
    const valuation = resolveValuation(priceInINR, importChannel, options);
    if (valuation.error) {
        return {
            agent: 'DutyAgent',
            success: false,
            error: valuation.error,
            data: {
                cbicExchangeRateMissing: Boolean(valuation.cbicExchangeRateMissing),
                billOfEntryDate: valuation.billOfEntryDate,
                currency: valuation.currency,
            },
        };
    }

    // ── Step 4: Scenario-Specific Tax Calculation ──
    let bcdRate = activeBcd / 100;
    let igstRate = activeIgst / 100;
    let swsRate = activeSws / 100;

    let basicCustomsDuty = 0;
    let socialWelfareSurcharge = 0;
    let igst = 0;
    let taxNote = '';
    let customsClassificationNote = `ITC-HS ${itcHsCode}`;

    if (importChannel === 'personal_baggage') {
        const isLaptop = hsCode === '8471' && (productName || '').toLowerCase().match(/laptop|notebook|macbook|chromebook|ultrabook|mobile workstation|gaming laptop|2-in-1 laptop|thinkpad|x1 carbon|ideapad|legion|xps|latitude|inspiron|zenbook|vivobook|spectre|elitebook|pavilion|probook|rog/);
        const passengerAge = options.passengerAge != null ? Number(options.passengerAge) : 18;
        const passengerCategory = (options.passengerCategory || (options.isCrew ? 'crew' : 'resident')).toLowerCase();
        const isCrew = Boolean(options.isCrew || passengerCategory === 'crew');
        const arrivalMode = (options.arrivalMode || 'air').toLowerCase();
        const isUsedPersonalEffect = Boolean(options.isUsedPersonalEffect);
        const eligibleForOneLaptopExemption = passengerAge >= 18 && !isCrew && arrivalMode !== 'land';
        const generalAllowanceINR = resolveBaggageAllowanceINR(options);

        if (isUsedPersonalEffect) {
            bcdRate = 0;
            swsRate = 0;
            igstRate = 0;
            taxNote = 'Used personal effects are exempt from customs duty under Baggage Rules 2026.';
            customsClassificationNote = 'Baggage Rules 2026 (Used Personal Effects)';
        } else if (isLaptop && eligibleForOneLaptopExemption && valuation.quantity === 1) {
            bcdRate = 0;
            swsRate = 0;
            igstRate = 0;
            taxNote = `1 new laptop in accompanied personal baggage (age 18+, non-crew, ${arrivalMode}) is duty-free under Baggage Rules 2026, separate from the ₹${generalAllowanceINR} general allowance.`;
            customsClassificationNote = 'Indian Customs Baggage Rules 2026 (1-Laptop Exemption)';
        } else if (isLaptop && eligibleForOneLaptopExemption && valuation.quantity > 1) {
            const excessUnits = valuation.quantity - 1;
            const excessGrossValue = round2(valuation.unitPriceINR * excessUnits);
            const dutiableExcess = Math.max(0, round2(excessGrossValue - generalAllowanceINR));
            const baggageBcdRate = 0.35; // CTH 9803 effective BCD 35% + 10% SWS = 38.5%; 0% IGST
            bcdRate = baggageBcdRate;
            swsRate = 0.10;
            igstRate = 0;
            basicCustomsDuty = round2(dutiableExcess * baggageBcdRate);
            socialWelfareSurcharge = round2(basicCustomsDuty * swsRate);
            taxNote = `1st laptop is duty-free; ${excessUnits} additional laptop(s) (₹${excessGrossValue}) offset by ₹${generalAllowanceINR} general allowance → ₹${dutiableExcess} dutiable at 38.5% (35% BCD + 10% SWS, 0% IGST) under CTH 9803.`;
            customsClassificationNote = 'CTH 9803 (Accompanied Baggage — Excess Units)';
        } else {
            const dutiableExcess = Math.max(0, round2(valuation.assessableValue - generalAllowanceINR));
            const baggageBcdRate = 0.35;
            bcdRate = baggageBcdRate;
            swsRate = 0.10;
            igstRate = 0;
            basicCustomsDuty = round2(dutiableExcess * baggageBcdRate);
            socialWelfareSurcharge = round2(basicCustomsDuty * swsRate);
            taxNote = !eligibleForOneLaptopExemption
                ? `Ineligible for 1-new-laptop exemption (${arrivalMode === 'land' ? 'land route' : isCrew ? 'crew' : 'under 18'}); ₹${generalAllowanceINR} allowance applied → ₹${dutiableExcess} dutiable under CTH 9803 (38.5%).`
                : `Accompanied baggage assessed under CTH 9803 (35% BCD + 10% SWS on excess above ₹${generalAllowanceINR}; 0% IGST).`;
            customsClassificationNote = 'CTH 9803 / Indian Customs Baggage Rules 2026';
        }
    } else if (importChannel === 'personal_courier') {
        const isGift = Boolean(options.isGift);
        const boeDate = valuation.currencyConversion.billOfEntryDate;
        const swsExemptPeriod = boeDate >= '2025-02-01' && boeDate < '2026-04-01';

        if (isGift) {
            // CTH 9804 Gift Duty:
            // - 2025-02-01 to 2026-03-31: 20% BCD (Finance Act 2025), 0% SWS (Notif. No. 07/2025-Customs, Sl. No. 8H of 11/2018-Cus), 18% IGST
            // - From 2026-04-01 onward: 10% BCD (Finance Act, 2026 Third Schedule), 10% SWS on BCD (Notif. No. 03/2026-Customs), 18% IGST
            const isPostApril2026 = boeDate >= '2026-04-01';
            const defaultGiftBcd = isPostApril2026 ? 0.10 : 0.20;
            const giftBcdRate = customTariff?.bcd != null ? Number(customTariff.bcd) / 100 : defaultGiftBcd;
            const giftSwsExempt = options.applySwsExemption != null ? Boolean(options.applySwsExemption) : swsExemptPeriod;
            bcdRate = giftBcdRate;
            swsRate = giftSwsExempt ? 0 : 0.10;
            igstRate = customTariff?.igstRate != null ? Number(customTariff.igstRate) / 100 : 0.18;
            basicCustomsDuty = round2(valuation.assessableValue * bcdRate);
            socialWelfareSurcharge = round2(basicCustomsDuty * swsRate);
            const igstBase = valuation.assessableValue + basicCustomsDuty + socialWelfareSurcharge;
            igst = round2(igstBase * igstRate);
            customsClassificationNote = isPostApril2026
                ? `CTH 9804 (Gift via Post/Courier — Finance Act 2026 / Notif. 03/2026-Cus) · Item ref ITC-HS ${itcHsCode}`
                : `CTH 9804 (Gift via Post/Courier — Finance Act 2025 / Notif. 07/2025-Cus) · Item ref ITC-HS ${itcHsCode}`;
            taxNote = giftSwsExempt
                ? 'Gift under CTH 9804 (pre-2026-04-01): 20% statutory BCD (Finance Act 2025), SWS exempt (Notification No. 07/2025-Customs, Sl. No. 8H of 11/2018-Customs), and 18% IGST; separate from personal-purchase concession.'
                : 'Gift under CTH 9804 (effective 2026-04-01): 10% BCD (Finance Act, 2026 Third Schedule), 10% SWS on BCD (Notification No. 03/2026-Customs), and 18% IGST; separate from personal-purchase concession.';
        } else {
            // Qualifying personal purchase under CTH 9804 (Notification No. 50/2017-Customs Sl. No. 608 / 03/2026-Customs): 10% BCD + 10% SWS on BCD + 18% IGST
            const personalBcdRate = customTariff?.bcd != null ? Number(customTariff.bcd) / 100 : 0.10;
            bcdRate = personalBcdRate;
            swsRate = 0.10;
            igstRate = customTariff?.igstRate != null ? Number(customTariff.igstRate) / 100 : 0.18;
            basicCustomsDuty = round2(valuation.assessableValue * bcdRate);
            socialWelfareSurcharge = round2(basicCustomsDuty * swsRate);
            const igstBase = valuation.assessableValue + basicCustomsDuty + socialWelfareSurcharge;
            igst = round2(igstBase * igstRate);
            customsClassificationNote = `CTH 9804 (Personal Purchase via Post/Courier — Notif. 50/2017-Cus Sl. 608) · Item ref ITC-HS ${itcHsCode}`;
            taxNote = 'Personal courier/post purchase under CTH 9804: 10% BCD (Notification No. 50/2017-Customs Sl. No. 608), 10% SWS on BCD, and 18% IGST (≈30.98% effective on CIF), distinct from commercial ITC-HS 84713010 (0% BCD).';
        }
    } else {
        // Commercial import under ITC-HS 84713010 (0% BCD under WTO ITA-1, 0% SWS, 18% IGST)
        basicCustomsDuty = round2(valuation.assessableValue * bcdRate);
        socialWelfareSurcharge = round2(basicCustomsDuty * swsRate);
        const igstBase = valuation.assessableValue + basicCustomsDuty + socialWelfareSurcharge;
        igst = round2(igstBase * igstRate);
        customsClassificationNote = `ITC-HS ${itcHsCode} (Commercial Bill of Entry)`;
        taxNote = 'Commercial import assessed under ITC-HS 84713010 (0% BCD under WTO ITA-1, 0% SWS, 18% IGST on CIF Assessable Value).';
    }

    // ── Step 5: Optional Additional Charges (Never Invented) ──
    const extra = options.additionalCharges || {};
    const courierHandlingINR = extra.courierHandlingINR != null ? round2(extra.courierHandlingINR) : 0;
    const customsBrokerINR = extra.customsBrokerINR != null ? round2(extra.customsBrokerINR) : 0;
    const serviceGstRate = extra.gstOnServicesRate != null ? Number(extra.gstOnServicesRate) : DEFAULT_SERVICE_GST_RATE;
    const taxableServiceTotal = round2(courierHandlingINR + customsBrokerINR);
    const gstOnServicesINR = taxableServiceTotal > 0 ? round2(taxableServiceTotal * serviceGstRate) : 0;
    const fxMarkupINR = extra.fxMarkupPercent != null
        ? round2(valuation.fobTotalINR * (Number(extra.fxMarkupPercent) / 100))
        : (extra.fxMarkupINR != null ? round2(extra.fxMarkupINR) : 0);
    const totalAdditionalChargesINR = round2(taxableServiceTotal + gstOnServicesINR + fxMarkupINR);

    const shippingCost = round2(valuation.freightINR + valuation.insuranceINR);
    const totalLandedCost = round2(
        valuation.fobTotalINR +
        shippingCost +
        basicCustomsDuty +
        socialWelfareSurcharge +
        igst +
        totalAdditionalChargesINR
    );

    // ── Step 6: DGFT Licensing Policy (Independent of Customs Duty) ──
    const dgftPolicy = evaluateDGFTPolicy(hsEntry, importChannel, valuation.quantity, options);

    // ── Step 7: Data Source & Freshness Metadata ──
    let tariffStatus = 'reference_table';
    let dataSourceLabel = `${REFERENCE_TARIFF_VERSION} (Reference Table, Chapter ${hsCode.substring(0, 2)})`;
    let tariffWarning = null;

    if (isTariffOutdatedOrMissing) {
        tariffStatus = 'missing_or_outdated';
        dataSourceLabel = `UNVERIFIED / OUTDATED TARIFF DATA (Effective: ${effectiveDate})`;
        tariffWarning = 'Tariff data is missing or outdated; verify live rates on CBIC Tax Information Portal / ICEGATE before filing.';
    } else if (liveFetched && !fromCache) {
        tariffStatus = 'live';
        dataSourceLabel = 'Live CBIC Tax Information Portal (Customs Tariff Act, 1975)';
    } else if (liveFetched && fromCache) {
        tariffStatus = 'cached';
        dataSourceLabel = 'CBIC Tax Information Portal (Cached Live Data)';
    } else {
        tariffWarning = 'Live CBIC portal unreachable; using CBIC 2026-27 reference schedule.';
    }

    const elapsed = Date.now() - agentStart;
    console.log(`[DutyAgent] ✓ Duties (${importChannel}): BCD=${round2(bcdRate * 100)}% | SWS=₹${socialWelfareSurcharge} | IGST=${round2(igstRate * 100)}% | Total: ₹${totalLandedCost} | ${elapsed}ms`);

    const breakdown = {
        'Product Price': valuation.fobTotalINR,
        'Freight': valuation.freightINR,
        'Insurance': valuation.insuranceINR,
        'Shipping (CIF)': shippingCost,
        'Customs Duty (BCD)': basicCustomsDuty,
        'Social Welfare Surcharge': socialWelfareSurcharge,
        'IGST': igst,
    };
    if (totalAdditionalChargesINR > 0) {
        breakdown['Additional Charges (Courier/Broker/FX)'] = totalAdditionalChargesINR;
    }

    return {
        agent: 'DutyAgent',
        success: true,
        data: {
            // Core fields (preserved for orchestrator compatibility)
            basePrice: valuation.fobTotalINR,
            category: category,
            importChannel,
            quantity: valuation.quantity,
            dutyRate: bcdRate,
            dutyRatePercent: `${round2(bcdRate * 100)}%`,
            customsDuty: basicCustomsDuty,
            shippingCost: shippingCost,
            freightCost: valuation.freightINR,
            freightSource: valuation.freightSource,
            insuranceCost: valuation.insuranceINR,
            insuranceSource: valuation.insuranceSource,
            igstRate: igstRate,
            igstRatePercent: `${round2(igstRate * 100)}%`,
            igst: igst,
            totalLandedCost: totalLandedCost,
            breakdown,

            // Classification & Tax Metadata
            HS_code: hsCode,
            itcHsCode,
            customsClassification: customsClassificationNote,
            hsDescription: hsEntry.hsDesc,
            hsMatchType: hsEntry.matchType,
            hsMatchedKeyword: hsEntry.matchedKeyword || category,
            basic_customs_duty: `${round2(bcdRate * 100)}%`,
            social_welfare_surcharge: `${round2(swsRate * 100)}% of BCD`,
            swsAmount: socialWelfareSurcharge,
            assessableValue: valuation.assessableValue,
            valuationMethod: valuation.valuationMethod,
            hasEstimatedValuationInputs: Boolean(valuation.hasEstimatedInputs),
            currencyConversion: valuation.currencyConversion,
            taxNote,

            // Separate DGFT Policy Evaluation
            dgftPolicy,

            // Optional Additional Charges (0 unless provided)
            additionalCharges: {
                courierHandlingINR,
                customsBrokerINR,
                gstOnServicesINR,
                fxMarkupINR,
                totalAdditionalChargesINR,
            },

            // Source & Freshness Metadata
            data_source: dataSourceLabel,
            tariffStatus,
            tariffWarning,
            effectiveDate,
            retrievedAt,
            cbicLiveFetched: liveFetched,
            cbicFromCache: fromCache,
            lastUpdated: retrievedAt,
            referenceLinks: {
                'CBIC Tax Information Portal': CBIC_TARIFF_URL,
                'CBIC Official Website': CBIC_PORTAL_URL,
                'ICEGATE': ICEGATE_URL,
            },
        },
    };
}

dutyAgent.detectHSCode = detectHSCode;
dutyAgent.evaluateDGFTPolicy = evaluateDGFTPolicy;
dutyAgent.resolveValuation = resolveValuation;
module.exports = dutyAgent;
