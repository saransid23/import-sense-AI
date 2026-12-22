import { useState } from 'react';

const FAQ_ITEMS = [
    {
        id: 'what-is-import-duty',
        question: 'What is import duty?',
        answer:
            'Import duty is a tax collected by Indian Customs (CBIC) on goods brought into India from another country. For most consumer imports, the total tax burden is made up of Basic Customs Duty (BCD), Social Welfare Surcharge (SWS), and Integrated Goods and Services Tax (IGST).',
    },
    {
        id: 'how-customs-duty-calculated',
        question: 'How is customs duty calculated in India?',
        answer:
            'Indian Customs first determines the Assessable Value (AV), which is the product price plus shipping and insurance (CIF). Basic Customs Duty (BCD) is applied as a percentage of the Assessable Value, followed by a 10% Social Welfare Surcharge (SWS) on the BCD amount, and finally IGST on (Assessable Value + BCD + SWS).',
    },
    {
        id: 'what-is-igst',
        question: 'What is IGST?',
        answer:
            'Integrated Goods and Services Tax (IGST) is the GST component charged on imported goods in addition to customs duties. Depending on the HS category, standard IGST slabs are commonly 12%, 18%, or 28% (with 0% or 5% on select essentials like printed books or solar cells), calculated on the combined value of Assessable Value + BCD + SWS.',
    },
    {
        id: 'difference-bcd-igst',
        question: 'What is the difference between BCD and IGST?',
        answer:
            'BCD (Basic Customs Duty) is a tariff specific to the product’s HS Code and is calculated directly on the Assessable Value (CIF). IGST is India’s domestic Goods and Services Tax applied on imports, and its taxable base includes the Assessable Value plus BCD and SWS.',
    },
    {
        id: 'what-is-hs-code',
        question: 'What is an HS code?',
        answer:
            'A Harmonized System (HS) code is an international commodity classification code (8 digits in India’s ITC-HS schedule) used by CBIC and ICEGATE to identify a product’s category, applicable BCD and IGST rates, and whether any DGFT or BIS import restrictions apply.',
    },
    {
        id: 'how-total-landed-cost',
        question: 'How is the total landed cost calculated?',
        answer:
            'Total Landed Cost = Product Base Price (in INR) + Shipping & Insurance (CIF, estimated at 10% when not specified) + Basic Customs Duty (BCD) + Social Welfare Surcharge (SWS) + IGST. Comparing this total against Amazon India and Flipkart prices shows whether importing actually saves money.',
    },
    {
        id: 'import-restrictions',
        question: 'What happens if a product has import restrictions?',
        answer:
            'If a product is marked RESTRICTED (for example, drones requiring DGFT/WPC authorization or regulated medical items) or PROHIBITED, Indian Customs can detain, confiscate, or penalize the shipment if imported without valid permits. When automated checks only find generic references, ImportSense marks the item as Unverified — Insufficient Evidence so you can verify ITC-HS and BIS rules manually.',
    },
    {
        id: 'how-accurate-estimates',
        question: 'How accurate are Import Sense estimates?',
        answer:
            'ImportSense uses live exchange rates, CBIC-based HS tariff tables, and 7 specialized compliance agents to produce transparent estimates. Actual final duty at customs clearance can still differ if CBIC applies a different sub-heading, carrier brokerage/handling fees, or updated exchange rates on the date of filing the Bill of Entry.',
    },
];

export default function FaqAccordion() {
    const [openId, setOpenId] = useState(null);

    const toggle = (id) => {
        setOpenId((prev) => (prev === id ? null : id));
    };

    return (
        <section id="faqs" className="py-16 sm:py-20 bg-[#021A0E] border-t border-emerald-500/15">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="text-center mb-10 sm:mb-12">
                    <span className="inline-block text-xs font-extrabold uppercase tracking-widest text-[#34D399] bg-emerald-500/10 border border-emerald-400/30 px-3 py-1 rounded-full mb-3">
                        Frequently Asked Questions
                    </span>
                    <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
                        Everything you need to know about importing to India
                    </h2>
                    <p className="text-sm sm:text-base text-emerald-100/75 mt-3 max-w-2xl mx-auto">
                        Clear answers on Indian customs duty, IGST, HS codes, compliance checks, and how ImportSense estimates your landed cost.
                    </p>
                </div>

                <div className="divide-y divide-[#A7F3D0] border border-[#A7F3D0] rounded-none bg-[#ECFDF5] overflow-hidden shadow-xl">
                    {FAQ_ITEMS.map((item) => {
                        const isOpen = openId === item.id;
                        return (
                            <div key={item.id} className="bg-[#ECFDF5]">
                                <button
                                    type="button"
                                    id={`faq-btn-${item.id}`}
                                    aria-expanded={isOpen}
                                    aria-controls={`faq-panel-${item.id}`}
                                    onClick={() => toggle(item.id)}
                                    className="w-full flex items-center justify-between gap-4 px-5 sm:px-6 py-4 sm:py-5 text-left hover:bg-[#D1FAE5]/60 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
                                >
                                    <span className="text-sm sm:text-base font-bold text-slate-900">
                                        {item.question}
                                    </span>
                                    <span
                                        className={`w-7 h-7 rounded-none flex items-center justify-center shrink-0 border transition-transform duration-200 ${
                                            isOpen
                                                ? 'bg-[#10B981] text-white border-[#10B981] rotate-45'
                                                : 'bg-white text-[#059669] border-[#A7F3D0]'
                                        }`}
                                        aria-hidden="true"
                                    >
                                        +
                                    </span>
                                </button>
                                <div
                                    id={`faq-panel-${item.id}`}
                                    role="region"
                                    aria-labelledby={`faq-btn-${item.id}`}
                                    data-open={isOpen ? 'true' : 'false'}
                                    className="accordion-panel"
                                >
                                    <div className="accordion-inner">
                                        <p className="px-5 sm:px-6 pb-5 pt-0.5 text-sm text-slate-600 leading-relaxed">
                                            {item.answer}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
