const test = require('node:test');
const assert = require('node:assert/strict');
const dutyAgent = require('../agents/dutyAgent');
const orchestrate = require('../orchestrator');

test('1. Gift duty boundary around 2026-04-01: pre-2026-04-01 (20% BCD, 0% SWS) vs post-2026-04-01 (10% BCD, 10% SWS)', async () => {
    const preApril = await dutyAgent(100000, 'Electronics', 'Dell XPS 13 Laptop', {
        importChannel: 'personal_courier',
        isGift: true,
        billOfEntryDate: '2026-03-31',
        freightINR: 0,
        insuranceINR: 0,
        disableLiveFetch: true,
    });

    // Pre-2026-04-01: 20% BCD = 20,000; SWS = 0 (exempt under 07/2025-Cus); IGST = 18% of 120,000 = 21,600
    assert.equal(preApril.success, true);
    assert.equal(preApril.data.customsDuty, 20000);
    assert.equal(preApril.data.swsAmount, 0);
    assert.equal(preApril.data.igst, 21600);
    assert.equal(preApril.data.totalLandedCost, 141600);
    assert.ok(preApril.data.taxNote.includes('07/2025-Customs'));

    const postApril = await dutyAgent(100000, 'Electronics', 'Dell XPS 13 Laptop', {
        importChannel: 'personal_courier',
        isGift: true,
        billOfEntryDate: '2026-04-01',
        freightINR: 0,
        insuranceINR: 0,
        disableLiveFetch: true,
    });

    // From 2026-04-01: 10% BCD (Finance Act 2026) = 10,000; 10% SWS (Notif. 03/2026-Cus) = 1,000; IGST = 18% of 111,000 = 19,980
    assert.equal(postApril.success, true);
    assert.equal(postApril.data.customsDuty, 10000);
    assert.equal(postApril.data.swsAmount, 1000);
    assert.equal(postApril.data.igst, 19980);
    assert.equal(postApril.data.totalLandedCost, 130980);
    assert.ok(postApril.data.taxNote.includes('03/2026-Customs'));

    const personalRes = await dutyAgent(100000, 'Electronics', 'Dell XPS 13 Laptop', {
        importChannel: 'personal_courier',
        isGift: false,
        billOfEntryDate: '2026-03-31',
        freightINR: 0,
        insuranceINR: 0,
        disableLiveFetch: true,
    });

    assert.equal(personalRes.data.customsDuty, 10000); // 10% personal-purchase concession
    assert.equal(personalRes.data.swsAmount, 1000);
});

test('2. Baggage Rules 2026: resident ₹75k, foreign tourist ₹25k, crew ₹2.5k, land ₹0, and used personal effects exempt', async () => {
    const oneLaptop = await dutyAgent(100000, 'Electronics', 'Apple MacBook Air Laptop', {
        importChannel: 'personal_baggage',
        passengerCategory: 'resident',
        passengerAge: 25,
        arrivalMode: 'air',
        quantity: 1,
        disableLiveFetch: true,
    });
    assert.equal(oneLaptop.data.totalLandedCost, 100000);
    assert.equal(oneLaptop.data.customsDuty, 0);

    const twoLaptopsResident = await dutyAgent(145000, 'Electronics', 'Apple MacBook Pro Laptop', {
        importChannel: 'personal_baggage',
        passengerCategory: 'resident',
        passengerAge: 30,
        arrivalMode: 'air',
        quantity: 2,
        disableLiveFetch: true,
    });
    // 2nd laptop (145k) - ₹75k = 70k dutiable at 38.5% = 26,950
    assert.equal(twoLaptopsResident.data.customsDuty, 24500);
    assert.equal(twoLaptopsResident.data.swsAmount, 2450);

    const foreignTourist = await dutyAgent(50000, 'Electronics', 'Apple MacBook Air Laptop', {
        importChannel: 'personal_baggage',
        passengerCategory: 'foreign_tourist',
        passengerAge: 30,
        arrivalMode: 'air',
        quantity: 2,
        disableLiveFetch: true,
    });
    // 2nd laptop (50k) - ₹25k foreign tourist allowance = 25k dutiable at 35% BCD + 10% SWS
    assert.equal(foreignTourist.data.customsDuty, 8750);
    assert.equal(foreignTourist.data.swsAmount, 875);

    const crewArrival = await dutyAgent(50000, 'Electronics', 'Apple MacBook Air Laptop', {
        importChannel: 'personal_baggage',
        passengerCategory: 'crew',
        isCrew: true,
        quantity: 1,
        disableLiveFetch: true,
    });
    // Crew is ineligible for 1-new-laptop exemption and gets ₹2,500 allowance -> 47,500 dutiable
    assert.equal(crewArrival.data.customsDuty, 16625);

    const landArrival = await dutyAgent(50000, 'Electronics', 'Apple MacBook Air Laptop', {
        importChannel: 'personal_baggage',
        arrivalMode: 'land',
        quantity: 1,
        disableLiveFetch: true,
    });
    // Land arrival gets ₹0 general allowance -> full 50,000 dutiable
    assert.equal(landArrival.data.customsDuty, 17500);

    const usedLaptop = await dutyAgent(80000, 'Electronics', 'Apple MacBook Air Laptop', {
        importChannel: 'personal_baggage',
        isUsedPersonalEffect: true,
        arrivalMode: 'land',
        quantity: 1,
        disableLiveFetch: true,
    });
    assert.equal(usedLaptop.data.customsDuty, 0);
});

test('3. DGFT exemptions validate required evidence and reject unsupported claims', async () => {
    const validRnd = await dutyAgent(80000, 'Electronics', 'Lenovo ThinkPad Laptop', {
        importChannel: 'commercial',
        commercialPurpose: 'rnd_testing',
        quantity: 10,
        dgftEvidence: { nonSaleableDomestic: true, reexportOrDestroyUndertaking: true },
        freightINR: 0,
        insuranceINR: 0,
        disableLiveFetch: true,
    });
    assert.equal(validRnd.data.dgftPolicy.policyStatus, 'EXEMPT_COMMERCIAL_RND_20');
    assert.equal(validRnd.data.dgftPolicy.importLicenceRequired, false);

    const unsupportedRnd = await dutyAgent(80000, 'Electronics', 'Lenovo ThinkPad Laptop', {
        importChannel: 'commercial',
        commercialPurpose: 'rnd_testing',
        quantity: 10,
        freightINR: 0,
        insuranceINR: 0,
        disableLiveFetch: true,
    });
    assert.equal(unsupportedRnd.data.dgftPolicy.policyStatus, 'RESTRICTED_IMS_REQUIRED');
    assert.equal(unsupportedRnd.data.dgftPolicy.importLicenceRequired, true);
    assert.ok(unsupportedRnd.data.dgftPolicy.exemptionRejectedReason.includes('nonSaleableDomestic'));

    const overLimitRnd = await dutyAgent(80000, 'Electronics', 'Lenovo ThinkPad Laptop', {
        importChannel: 'commercial',
        commercialPurpose: 'rnd_testing',
        quantity: 25,
        dgftEvidence: { nonSaleableDomestic: true, reexportOrDestroyUndertaking: true },
        freightINR: 0,
        insuranceINR: 0,
        disableLiveFetch: true,
    });
    assert.equal(overLimitRnd.data.dgftPolicy.importLicenceRequired, true);
});

test('4. CBIC exchange rate is required for direct foreign-currency valuation and Bill of Entry dates are matched strictly', async () => {
    const rateTable = {
        '2026-11-01': { USD: 84.10 },
        '2026-12-15': { USD: 85.40 },
    };

    const matched = await dutyAgent(0, 'Electronics', 'MacBook Pro Laptop', {
        importChannel: 'commercial',
        originalPrice: 1000,
        currency: 'USD',
        billOfEntryDate: '2026-11-01',
        cbicExchangeRates: rateTable,
        freightINR: 0,
        insuranceINR: 0,
        disableLiveFetch: true,
    });
    assert.equal(matched.success, true);
    assert.equal(matched.data.basePrice, 84100);
    assert.equal(matched.data.currencyConversion.isCbicNotifiedRate, true);

    const missingDate = await dutyAgent(0, 'Electronics', 'MacBook Pro Laptop', {
        importChannel: 'commercial',
        originalPrice: 1000,
        currency: 'USD',
        billOfEntryDate: '2026-12-20',
        cbicExchangeRates: rateTable,
        disableLiveFetch: true,
    });
    assert.equal(missingDate.success, false);
    assert.equal(missingDate.data.cbicExchangeRateMissing, true);
});

test('5. Invalid quantity, price, missing importChannel, and 2025 outdated tariff dates are handled strictly', async () => {
    const noChannel = await dutyAgent(100000, 'Electronics', 'Laptop', { disableLiveFetch: true });
    assert.equal(noChannel.success, false);

    const fractionalQty = await dutyAgent(100000, 'Electronics', 'Laptop', {
        importChannel: 'commercial',
        quantity: 1.5,
        disableLiveFetch: true,
    });
    assert.equal(fractionalQty.success, false);

    const zeroPrice = await dutyAgent(0, 'Electronics', 'Laptop', {
        importChannel: 'commercial',
        disableLiveFetch: true,
    });
    assert.equal(zeroPrice.success, false);

    const staleTariff = await dutyAgent(100000, 'Electronics', 'Laptop', {
        importChannel: 'commercial',
        tariffData: { effectiveDate: '2025-06-01', bcd: 0, igstRate: 18, sws: 10 },
        disableLiveFetch: true,
    });
    assert.equal(staleTariff.data.tariffStatus, 'missing_or_outdated');
});

test('6. Ultrabook and mobile workstation classify under ITC-HS 84713010', async () => {
    const ultrabook = await dutyAgent(100000, 'Electronics', 'ASUS Zenbook Ultrabook', {
        importChannel: 'commercial',
        freightINR: 0,
        insuranceINR: 0,
        disableLiveFetch: true,
    });
    const workstation = await dutyAgent(150000, 'Electronics', 'Dell Precision Mobile Workstation', {
        importChannel: 'commercial',
        freightINR: 0,
        insuranceINR: 0,
        disableLiveFetch: true,
    });

    assert.equal(ultrabook.data.itcHsCode, '84713010');
    assert.equal(workstation.data.itcHsCode, '84713010');
});

test('7. Orchestrator enforces explicit importChannel across all 3 channels, passes billOfEntryDate, and distinguishes CBIC vs market FX', async () => {
    const missingChannel = await orchestrate(
        'https://www.ebay.com/itm/186259876543',
        { name: 'Lenovo ThinkPad Ultrabook', price: 1000, currency: 'USD', category: 'Electronics', marketplace: 'eBay US' },
        null,
        { productAgent: async () => ({ agent: 'ProductAgent', success: true, data: {} }) }
    );
    assert.equal(missingChannel.success, false);
    assert.ok(missingChannel.error.includes('importChannel'));

    for (const channel of ['personal_courier', 'personal_baggage', 'commercial']) {
        const result = await orchestrate(
            'https://www.ebay.com/itm/186259876543',
            {
                name: 'Lenovo ThinkPad Ultrabook',
                price: 1000,
                currency: 'USD',
                category: 'Electronics',
                marketplace: 'eBay US',
                importChannel: channel,
                billOfEntryDate: '2026-12-22',
            },
            null,
            {
                productAgent: async () => ({ agent: 'ProductAgent', success: true, data: {} }),
            }
        );

        assert.equal(result.success, true);
        assert.equal(result.importCosts.importChannel, channel);
        assert.equal(result.importCosts.importChannelSource, 'explicit');
        assert.equal(result.importCosts.currencyConversion.billOfEntryDate, '2026-12-22');
        assert.equal(result.importCosts.currencyConversion.isCbicNotifiedRate, false);
        assert.ok(result.importCosts.currencyConversion.fxWarning.includes('Non-CBIC'));
    }

    const cbicResult = await orchestrate(
        'https://www.ebay.com/itm/186259876543',
        {
            name: 'Lenovo ThinkPad Ultrabook',
            price: 1000,
            currency: 'USD',
            category: 'Electronics',
            marketplace: 'eBay US',
            importChannel: 'commercial',
            billOfEntryDate: '2026-12-22',
            cbicExchangeRate: 85.40,
        },
        null,
        {
            productAgent: async () => ({ agent: 'ProductAgent', success: true, data: {} }),
        }
    );
    assert.equal(cbicResult.importCosts.currencyConversion.isCbicNotifiedRate, true);
    assert.equal(cbicResult.importCosts.currencyConversion.fxWarning, null);
});

test('8. Frontend UI includes all 3 import channels and CBIC vs Market FX disclosures', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const landing = fs.readFileSync(path.join(__dirname, '../../frontend/src/components/LandingPage.jsx'), 'utf8');
    const modal = fs.readFileSync(path.join(__dirname, '../../frontend/src/components/ManualInputModal.jsx'), 'utf8');
    const dashboard = fs.readFileSync(path.join(__dirname, '../../frontend/src/components/ResultsDashboard.jsx'), 'utf8');

    for (const ch of ['personal_courier', 'personal_baggage', 'commercial']) {
        assert.ok(landing.includes(ch), `LandingPage missing ${ch}`);
        assert.ok(modal.includes(ch), `ManualInputModal missing ${ch}`);
    }
    assert.ok(dashboard.includes('CBIC Section 14 Notified Rate'));
    assert.ok(dashboard.includes('Market FX Estimate (Not CBIC Rate)'));
    assert.ok(dashboard.includes('fxWarning'));
    assert.ok(dashboard.includes('isCbicNotifiedRate'));
});
