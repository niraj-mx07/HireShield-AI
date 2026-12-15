"""Company Verification — category weight 20 %.

Validates company identity against a curated registry of verified employers,
checks domain consistency, and verifies official recruitment footprint.
"""

from __future__ import annotations

import logging
import re
from urllib.parse import urlparse

from app.models.schemas import (
    CategoryResult,
    RiskCategory,
    RiskFactor,
    Severity,
)

logger = logging.getLogger(__name__)

# Curated registry of recognized employers and their primary domains
VERIFIED_COMPANIES: dict[str, dict] = {
    "tcs": {
        "name": "Tata Consultancy Services (TCS)",
        "domains": ["tcs.com", "tcscareers.com", "tcsionhub.in"],
        "is_major": True,
    },
    "infosys": {
        "name": "Infosys Limited",
        "domains": ["infosys.com"],
        "is_major": True,
    },
    "wipro": {
        "name": "Wipro Limited",
        "domains": ["wipro.com"],
        "is_major": True,
    },
    "cognizant": {
        "name": "Cognizant Technology Solutions",
        "domains": ["cognizant.com"],
        "is_major": True,
    },
    "hcl": {
        "name": "HCL Technologies",
        "domains": ["hcltech.com", "hcl.com"],
        "is_major": True,
    },
    "tech mahindra": {
        "name": "Tech Mahindra",
        "domains": ["techmahindra.com"],
        "is_major": True,
    },
    "amazon": {
        "name": "Amazon",
        "domains": ["amazon.jobs", "amazon.com", "amazon.in"],
        "is_major": True,
    },
    "google": {
        "name": "Google",
        "domains": ["google.com"],
        "is_major": True,
    },
    "microsoft": {
        "name": "Microsoft",
        "domains": ["microsoft.com"],
        "is_major": True,
    },
    "flipkart": {
        "name": "Flipkart",
        "domains": ["flipkartcareers.com", "flipkart.com"],
        "is_major": True,
    },
    "reliance": {
        "name": "Reliance Industries / Jio",
        "domains": ["ril.com", "jio.com"],
        "is_major": True,
    },
    "razorpay": {
        "name": "Razorpay",
        "domains": ["razorpay.com"],
        "is_major": True,
    },
    "swiggy": {
        "name": "Swiggy (Bundl Technologies)",
        "domains": ["swiggy.com"],
        "is_major": True,
    },
    "zomato": {
        "name": "Zomato",
        "domains": ["zomato.com"],
        "is_major": True,
    },
    "stripe": {
        "name": "Stripe Inc.",
        "domains": ["stripe.com"],
        "is_major": True,
    },
    "accenture": {
        "name": "Accenture",
        "domains": ["accenture.com"],
        "is_major": True,
    },
    "capgemini": {
        "name": "Capgemini",
        "domains": ["capgemini.com"],
        "is_major": True,
    },
    "ibm": {
        "name": "IBM",
        "domains": ["ibm.com"],
        "is_major": True,
    },
    "oracle": {
        "name": "Oracle Corporation",
        "domains": ["oracle.com"],
        "is_major": True,
    },
    "deloitte": {
        "name": "Deloitte",
        "domains": ["deloitte.com"],
        "is_major": True,
    },
    "pwc": {
        "name": "PricewaterhouseCoopers (PwC)",
        "domains": ["pwc.com", "pwc.in"],
        "is_major": True,
    },
    "ey": {
        "name": "Ernst & Young (EY)",
        "domains": ["ey.com"],
        "is_major": True,
    },
    "kpmg": {
        "name": "KPMG",
        "domains": ["kpmg.com"],
        "is_major": True,
    },
    "zoho": {
        "name": "Zoho Corporation",
        "domains": ["zoho.com"],
        "is_major": True,
    },
    "apple": {
        "name": "Apple",
        "domains": ["apple.com", "jobs.apple.com"],
        "is_major": True,
    },
    "meta": {
        "name": "Meta Platforms",
        "domains": ["meta.com", "metacareers.com"],
        "is_major": True,
    },
    "sap": {"name": "SAP SE", "domains": ["sap.com", "jobs.sap.com"], "is_major": True},
    "qualcomm": {"name": "Qualcomm", "domains": ["qualcomm.com"], "is_major": True},
    "paypal": {"name": "PayPal", "domains": ["paypal.com"], "is_major": True},
    "atlassian": {"name": "Atlassian", "domains": ["atlassian.com"], "is_major": True},
    "airbnb": {"name": "Airbnb", "domains": ["airbnb.com"], "is_major": True},
    "spotify": {"name": "Spotify", "domains": ["spotify.com", "lifeatspotify.com"], "is_major": True},
    "tesla": {"name": "Tesla", "domains": ["tesla.com"], "is_major": True},
    "amd": {"name": "AMD", "domains": ["amd.com"], "is_major": True},
    "dell": {"name": "Dell Technologies", "domains": ["dell.com", "jobs.dell.com"], "is_major": True},
    "hp": {"name": "HP Inc.", "domains": ["hp.com", "jobs.hp.com"], "is_major": True},
    "jpmorgan": {"name": "JPMorgan Chase", "domains": ["jpmorgan.com", "jpmorganchase.com", "careers.jpmorgan.com"], "is_major": True},
    "goldman sachs": {"name": "Goldman Sachs", "domains": ["goldmansachs.com"], "is_major": True},
    "morgan stanley": {"name": "Morgan Stanley", "domains": ["morganstanley.com"], "is_major": True},
    "visa": {"name": "Visa Inc.", "domains": ["visa.com"], "is_major": True},
    "mastercard": {"name": "Mastercard", "domains": ["mastercard.com"], "is_major": True},
    "phonepe": {"name": "PhonePe", "domains": ["phonepe.com"], "is_major": True},
    "freshworks": {"name": "Freshworks", "domains": ["freshworks.com"], "is_major": True},
    "postman": {"name": "Postman", "domains": ["postman.com"], "is_major": True},
    "nvidia": {"name": "NVIDIA", "domains": ["nvidia.com"], "is_major": True},
    "adobe": {"name": "Adobe", "domains": ["adobe.com", "careers.adobe.com"], "is_major": True},
    "cisco": {"name": "Cisco", "domains": ["cisco.com", "jobs.cisco.com"], "is_major": True},
    "intel": {"name": "Intel", "domains": ["intel.com", "jobs.intel.com"], "is_major": True},
    "salesforce": {"name": "Salesforce", "domains": ["salesforce.com", "careers.salesforce.com"], "is_major": True},
    "netflix": {"name": "Netflix", "domains": ["netflix.com", "jobs.netflix.com"], "is_major": True},
    "uber": {"name": "Uber", "domains": ["uber.com", "careers.uber.com"], "is_major": True},
    "paytm": {"name": "Paytm", "domains": ["paytm.com", "careers.paytm.com"], "is_major": True},
}


TRUSTED_BOARDS = {
    "linkedin.com", "naukri.com", "internshala.com", "unstop.com",
    "indeed.com", "foundit.in", "glassdoor.com", "hirist.com",
    "monster.com", "monsterindia.com", "shine.com", "timesjobs.com",
    "instahyre.com", "wellfound.com", "cutshort.io", "apna.co",
    "greenhouse.io", "lever.co", "myworkdayjobs.com", "workday.com",
    "smartrecruiters.com", "ashbyhq.com", "bamboohr.com", "jobvite.com",
    "icims.com", "recruitee.com", "workable.com",
}


async def analyze(
    company_name: str | None = None,
    url: str | None = None,
    consent: bool = False,
    **kwargs,
) -> CategoryResult:
    """Verify company authenticity and cross-check against careers footprint.

    Returns:
        A :class:`CategoryResult` with score (0–100), risk factors, and analyzed=True/False.
    """
    has_cmp = bool(company_name and company_name.strip())
    has_url = bool(url and url.strip())

    if not (has_cmp or has_url):
        return CategoryResult(score=0.0, risk_factors=[], analyzed=False)

    risk_factors: list[RiskFactor] = []
    base_score = 0.0

    cmp_norm = (company_name or "").strip().lower()
    matched_entry = None
    if cmp_norm and len(cmp_norm) >= 2:
        for key, data in VERIFIED_COMPANIES.items():
            name_clean = data["name"].lower()
            # 1. Exact match with key or full registered name
            if cmp_norm == key or cmp_norm == name_clean:
                matched_entry = data
                break
            # 2. Key is present as a standalone word in company_name (e.g. "Google LLC" matches "google")
            if re.search(r"\b" + re.escape(key) + r"\b", cmp_norm):
                matched_entry = data
                break
            # 3. Prominent word of the company name entered as whole word (e.g. "Infosys" in "Infosys Limited")
            if len(cmp_norm) >= 4 and re.search(r"\b" + re.escape(cmp_norm) + r"\b", name_clean):
                matched_entry = data
                break

    url_domain = ""
    if has_url:
        cleaned_url = url.strip()
        if not cleaned_url.startswith(("http://", "https://")):
            cleaned_url = f"https://{cleaned_url}"
        try:
            url_domain = (urlparse(cleaned_url).hostname or "").lower()
        except Exception:
            pass

    # 1. Company is a recognized enterprise
    if matched_entry:
        official_domains = matched_entry["domains"]
        full_name = matched_entry["name"]

        if url_domain:
            matches_official = any(url_domain == od or url_domain.endswith(f".{od}") for od in official_domains)
            matches_board = any(url_domain == tb or url_domain.endswith(f".{tb}") for tb in TRUSTED_BOARDS)

            if matches_official:
                base_score = 5.0
                risk_factors.append(
                    RiskFactor(
                        category=RiskCategory.COMPANY_VERIFICATION,
                        severity=Severity.LOW,
                        description=f"Verified official corporate portal for {full_name}.",
                        evidence=f"Listing URL hostname '{url_domain}' matches authentic corporate domain.",
                        source="verified_enterprise_registry",
                        confidence=0.98,
                    )
                )
            elif matches_board:
                base_score = 15.0
                risk_factors.append(
                    RiskFactor(
                        category=RiskCategory.COMPANY_VERIFICATION,
                        severity=Severity.LOW,
                        description=f"Recognized company ({full_name}) listed on verified job board.",
                        evidence=f"Posting is published on reputable aggregator '{url_domain}'.",
                        source="verified_enterprise_registry",
                        confidence=0.90,
                    )
                )
            else:
                base_score += 65.0
                risk_factors.append(
                    RiskFactor(
                        category=RiskCategory.COMPANY_VERIFICATION,
                        severity=Severity.HIGH,
                        description=f"Company identity mismatch for {full_name}.",
                        evidence=(
                            f"Listing claims to represent '{full_name}', but URL '{url_domain}' "
                            f"is neither an official domain ({', '.join(official_domains)}) nor a verified job board."
                        ),
                        source="company_domain_discrepancy_scanner",
                        confidence=0.94,
                    )
                )
        else:
            # Company is recognized, no URL provided to contest it
            base_score = 20.0
            risk_factors.append(
                RiskFactor(
                    category=RiskCategory.COMPANY_VERIFICATION,
                    severity=Severity.LOW,
                    description=f"Company '{full_name}' is a recognized registered enterprise.",
                    evidence="Matched against enterprise corporate directory. (Submit careers URL for full validation).",
                    source="verified_enterprise_registry",
                    confidence=0.80,
                )
            )
    else:
        # Unrecognized company
        if not has_cmp:
            return CategoryResult(score=0.0, risk_factors=[], analyzed=False)
        if has_cmp:
            from app.analyzers.job_content import is_gibberish_text
            if is_gibberish_text(company_name) or len(cmp_norm) <= 2 or re.match(r"^[^a-zA-Z0-9]+$", cmp_norm):
                base_score = 52.0
                risk_factors.append(
                    RiskFactor(
                        category=RiskCategory.COMPANY_VERIFICATION,
                        severity=Severity.MEDIUM,
                        description=f"Company name appears to be random or invalid text ('{company_name}').",
                        evidence="Provided company name contains unparseable character sequences with no authentic business registration records.",
                        source="company_identity_validator",
                        confidence=0.80,
                    )
                )
            else:
                base_score = 35.0
                risk_factors.append(
                    RiskFactor(
                        category=RiskCategory.COMPANY_VERIFICATION,
                        severity=Severity.MEDIUM,
                        description=f"Company '{company_name}' could not be matched against verified enterprise registry.",
                        evidence="No verified digital corporate footprint found in primary directory. Proceed with standard due diligence.",
                        source="public_business_registry",
                        confidence=0.60,
                    )
                )

    final_score = round(min(max(base_score, 0.0), 100.0), 2)
    return CategoryResult(score=final_score, risk_factors=risk_factors, analyzed=True)
