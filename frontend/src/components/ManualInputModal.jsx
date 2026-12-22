import { useState } from 'react';

const CATEGORIES = [
    'Electronics', 'Clothing', 'Footwear', 'Supplements', 'Health',
    'Beauty', 'Accessories', 'Sports', 'Books', 'Toys', 'Other',
];

const MARKETPLACES = [
    'Amazon US', 'Amazon UK', 'Amazon DE', 'Amazon CA', 'Amazon AU',
    'eBay US', 'eBay UK', 'Walmart', 'AliExpress', 'Shein', 'iHerb',
    'Temu', 'Alibaba', 'Best Buy', 'Apple Store', 'Samsung Store',
    'International Store',
];

const PLACEHOLDER_NAMES = new Set(['international product', 'unknown product', 'product']);

function isValidHttpUrl(value) {
    if (!value || typeof value !== 'string') return false;
    try {
        const parsed = new URL(value.trim());
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

const CURRENCIES = [
    { code: 'USD', label: 'USD — US Dollar', symbol: '$' },
    { code: 'EUR', label: 'EUR — Euro', symbol: '€' },
    { code: 'GBP', label: 'GBP — British Pound', symbol: '£' },
    { code: 'CNY', label: 'CNY — Chinese Yuan', symbol: '¥' },
    { code: 'JPY', label: 'JPY — Japanese Yen', symbol: '¥' },
    { code: 'AUD', label: 'AUD — Australian Dollar', symbol: 'A$' },
    { code: 'CAD', label: 'CAD — Canadian Dollar', symbol: 'C$' },
    { code: 'AED', label: 'AED — UAE Dirham', symbol: 'د.إ' },
    { code: 'SAR', label: 'SAR — Saudi Riyal', symbol: '﷼' },
    { code: 'SGD', label: 'SGD — Singapore Dollar', symbol: 'S$' },
    { code: 'KRW', label: 'KRW — Korean Won', symbol: '₩' },
    { code: 'HKD', label: 'HKD — Hong Kong Dollar', symbol: 'HK$' },
    { code: 'TWD', label: 'TWD — Taiwan Dollar', symbol: 'NT$' },
    { code: 'MYR', label: 'MYR — Malaysian Ringgit', symbol: 'RM' },
    { code: 'THB', label: 'THB — Thai Baht', symbol: '฿' },
    { code: 'VND', label: 'VND — Vietnamese Dong', symbol: '₫' },
    { code: 'PHP', label: 'PHP — Philippine Peso', symbol: '₱' },
    { code: 'IDR', label: 'IDR — Indonesian Rupiah', symbol: 'Rp' },
    { code: 'BRL', label: 'BRL — Brazilian Real', symbol: 'R$' },
    { code: 'MXN', label: 'MXN — Mexican Peso', symbol: '$' },
    { code: 'TRY', label: 'TRY — Turkish Lira', symbol: '₺' },
    { code: 'CHF', label: 'CHF — Swiss Franc', symbol: 'Fr' },
    { code: 'SEK', label: 'SEK — Swedish Krona', symbol: 'kr' },
    { code: 'NOK', label: 'NOK — Norwegian Krone', symbol: 'kr' },
    { code: 'DKK', label: 'DKK — Danish Krone', symbol: 'kr' },
    { code: 'PLN', label: 'PLN — Polish Zloty', symbol: 'zł' },
    { code: 'CZK', label: 'CZK — Czech Koruna', symbol: 'Kč' },
    { code: 'HUF', label: 'HUF — Hungarian Forint', symbol: 'Ft' },
    { code: 'QAR', label: 'QAR — Qatari Riyal', symbol: 'ر.ق' },
    { code: 'KWD', label: 'KWD — Kuwaiti Dinar', symbol: 'K.D.' },
    { code: 'NZD', label: 'NZD — New Zealand Dollar', symbol: 'NZ$' },
    { code: 'ZAR', label: 'ZAR — South African Rand', symbol: 'R' },
    { code: 'RUB', label: 'RUB — Russian Ruble', symbol: '₽' },
    { code: 'INR', label: 'INR — Indian Rupee', symbol: '₹' },
];

const IMPORT_CHANNELS = [
    { value: 'personal_courier', label: 'Personal Courier / Post' },
    { value: 'personal_baggage', label: 'Personal Baggage (Travel)' },
    { value: 'commercial', label: 'Commercial Import' },
];

export default function ManualInputModal({ partialData, url, onSubmit, onCancel }) {
    const initialName = partialData?.name && !PLACEHOLDER_NAMES.has(partialData.name.trim().toLowerCase())
        ? partialData.name
        : '';

    const [price, setPrice] = useState('');
    const [currency, setCurrency] = useState(partialData?.currency || 'USD');
    const [category, setCategory] = useState(partialData?.category || 'Electronics');
    const [name, setName] = useState(initialName);
    const [marketplace, setMarketplace] = useState(partialData?.marketplace || 'International Store');
    const [importChannel, setImportChannel] = useState(partialData?.importChannel || 'personal_courier');
    const [productUrl, setProductUrl] = useState(url || '');
    const [validationError, setValidationError] = useState('');

    const validateForm = () => {
        const trimmedName = name.trim();
        const trimmedUrl = productUrl.trim();
        const parsedPrice = Number(price);

        if (trimmedName.length < 3 || PLACEHOLDER_NAMES.has(trimmedName.toLowerCase())) {
            return 'Please enter a real product name (at least 3 characters).';
        }
        if (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice >= 100000000) {
            return 'Please enter a valid price greater than 0.';
        }
        if (!/^[A-Z]{3}$/.test(currency)) {
            return 'Please select a valid 3-letter currency.';
        }
        if (!marketplace || marketplace.trim().length < 2) {
            return 'Please select a marketplace.';
        }
        if (!IMPORT_CHANNELS.some((ch) => ch.value === importChannel)) {
            return 'Please select a valid import channel.';
        }
        if (!isValidHttpUrl(trimmedUrl)) {
            return 'Please enter a valid HTTP or HTTPS product URL.';
        }
        return '';
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        const err = validateForm();
        if (err) {
            setValidationError(err);
            return;
        }
        setValidationError('');
        onSubmit({
            url: productUrl.trim(),
            price: Number(price),
            currency,
            category,
            name: name.trim(),
            marketplace,
            importChannel,
        });
    };

    const statusDescription = partialData?.scrapeStatus === 'blocked_or_captcha'
        ? 'This site blocked automated access (CAPTCHA/403). Enter the product details manually below to continue.'
        : partialData?.scrapeStatus === 'invalid_url'
            ? 'The submitted URL could not be validated. Fix the URL and enter the product details below.'
            : "We couldn't automatically extract the price from this page. Please provide the product details below for accurate analysis.";

    const inputClasses = "w-full px-3.5 py-2.5 rounded-none bg-white border border-slate-300 text-slate-900 font-medium placeholder-slate-400 outline-none focus:border-[#10B981] focus:ring-2 focus:ring-emerald-500/20 transition-all text-sm";
    const selectClasses = "w-full px-3 py-2.5 rounded-none bg-white border border-slate-300 text-slate-900 font-medium outline-none focus:border-[#10B981] focus:ring-2 focus:ring-emerald-500/20 transition-all cursor-pointer text-sm";

    return (
        <div className="min-h-[75vh] flex items-center justify-center px-4 py-12 bg-[#021A0E]">
            <div className="editorial-card p-6 sm:p-8 max-w-lg w-full animate-fade-in">
                {/* Header */}
                <div className="text-center mb-6">
                    <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider text-[#F59E0B] bg-amber-50 border border-amber-200 px-3 py-1 rounded-none mb-2">
                        Manual Verification Required
                    </span>
                    <h2 className="text-2xl font-black text-slate-900 mb-2">Product Details Needed</h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                        {statusDescription}
                    </p>
                </div>

                {/* Detected info */}
                {partialData && (
                    <div className="mb-5 px-4 py-3 rounded-none text-xs bg-emerald-50 border border-emerald-200">
                        <p className="text-[#059669] font-bold mb-0.5">Auto-detected from URL:</p>
                        <p className="text-slate-700 font-medium">
                            {initialName && <><span className="text-slate-900 font-bold">{initialName}</span> · </>}
                            {partialData.marketplace} · {partialData.country}
                        </p>
                    </div>
                )}

                {validationError && (
                    <div className="mb-4 px-4 py-2.5 rounded-none bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                        {validationError}
                    </div>
                )}

                {/* Form */}
                <form onSubmit={handleSubmit} className="space-y-4" id="manual-input-form">
                    {/* Product Name */}
                    <div>
                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 block">
                            Product Name <span className="text-rose-500">*</span>
                        </label>
                        <input
                            id="manual-name"
                            type="text"
                            value={name}
                            onChange={(e) => { setName(e.target.value); setValidationError(''); }}
                            placeholder="e.g. Apple AirPods Pro"
                            required
                            className={inputClasses}
                        />
                    </div>

                    {/* Price + Currency Row */}
                    <div className="grid grid-cols-5 gap-3">
                        <div className="col-span-3">
                            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 block">
                                Price <span className="text-rose-500">*</span>
                            </label>
                            <input
                                id="manual-price"
                                type="number"
                                step="0.01"
                                min="0.01"
                                value={price}
                                onChange={(e) => setPrice(e.target.value)}
                                placeholder="e.g. 199.99"
                                required
                                className={inputClasses}
                            />
                        </div>
                        <div className="col-span-2">
                            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 block">
                                Currency
                            </label>
                            <select
                                id="manual-currency"
                                value={currency}
                                onChange={(e) => setCurrency(e.target.value)}
                                className={selectClasses}
                            >
                                {CURRENCIES.map((c) => (
                                    <option key={c.code} value={c.code}>
                                        {c.code} ({c.symbol})
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Category + Marketplace Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 block">
                                Product Category
                            </label>
                            <select
                                id="manual-category"
                                value={category}
                                onChange={(e) => setCategory(e.target.value)}
                                className={selectClasses}
                            >
                                {CATEGORIES.map((cat) => (
                                    <option key={cat} value={cat}>
                                        {cat}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 block">
                                Marketplace <span className="text-rose-500">*</span>
                            </label>
                            <select
                                id="manual-marketplace"
                                value={marketplace}
                                onChange={(e) => { setMarketplace(e.target.value); setValidationError(''); }}
                                className={selectClasses}
                            >
                                {MARKETPLACES.map((mp) => (
                                    <option key={mp} value={mp}>
                                        {mp}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Import Channel */}
                    <div>
                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 block">
                            Import Channel <span className="text-rose-500">*</span>
                        </label>
                        <select
                            id="manual-import-channel"
                            value={importChannel}
                            onChange={(e) => { setImportChannel(e.target.value); setValidationError(''); }}
                            className={selectClasses}
                        >
                            {IMPORT_CHANNELS.map((ch) => (
                                <option key={ch.value} value={ch.value}>
                                    {ch.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Editable Product URL */}
                    <div>
                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 block">
                            Product URL <span className="text-rose-500">*</span>
                        </label>
                        <input
                            id="manual-url"
                            type="url"
                            value={productUrl}
                            onChange={(e) => { setProductUrl(e.target.value); setValidationError(''); }}
                            placeholder="https://www.amazon.com/dp/..."
                            required
                            className={inputClasses}
                        />
                    </div>

                    {/* Buttons */}
                    <div className="flex gap-3 pt-2">
                        <button
                            type="button"
                            onClick={onCancel}
                            className="flex-1 px-4 py-3 rounded-none border border-slate-300 text-slate-700 hover:bg-slate-100 transition-all cursor-pointer font-bold text-sm"
                        >
                            Cancel
                        </button>
                        <button
                            id="manual-submit"
                            type="submit"
                            className="btn-gradient flex-1 px-4 py-3 rounded-none text-sm cursor-pointer"
                        >
                            Analyse Product
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
