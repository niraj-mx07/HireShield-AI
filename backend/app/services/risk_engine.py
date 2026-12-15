"""Weighted Risk-Scoring Engine.

Aggregates per-category scores into a single 0-100 risk score, derives a
risk band, recommendation, and overall confidence level.

Category weights (from README §Core Scoring and Intelligence Engine):

| Category                   | Weight |
|----------------------------|--------|
| Job Content Analysis       |  0.20  |
| Company Verification       |  0.20  |
| Recruiter Verification     |  0.15  |
| URL / Website Analysis     |  0.15  |
| Financial / Scam Signals   |  0.15  |
| Document Analysis          |  0.10  |
| Information Consistency    |  0.05  |

The weights sum to 1.0.
"""

from __future__ import annotations

from typing import Dict, List

from app.models.schemas import (
    CategoryResult,
    CategoryScore,
    Recommendation,
    RiskBand,
    RiskCategory,
    RiskFactor,
)

# Canonical weight mapping — single source of truth.
CATEGORY_WEIGHTS: Dict[RiskCategory, float] = {
    RiskCategory.JOB_CONTENT: 0.20,
    RiskCategory.COMPANY_VERIFICATION: 0.20,
    RiskCategory.RECRUITER_VERIFICATION: 0.15,
    RiskCategory.URL_WEBSITE: 0.15,
    RiskCategory.FINANCIAL_SCAM: 0.15,
    RiskCategory.DOCUMENT_ANALYSIS: 0.10,
    RiskCategory.INFORMATION_CONSISTENCY: 0.05,
}


def _risk_band(score: float) -> RiskBand:
    """Map a 0-100 score to its risk band.

    Thresholds (from README):
        0–30  → Low
        31–60 → Moderate
        61–80 → High
        81–100 → Very High
    """
    if score <= 30:
        return RiskBand.LOW
    if score <= 60:
        return RiskBand.MODERATE
    if score <= 80:
        return RiskBand.HIGH
    return RiskBand.VERY_HIGH


_INSUFFICIENT_OR_NONGENUINE_SOURCES = {
    "content_sufficiency_evaluator",
    "content_relevance_evaluator",
    "company_identity_validator",
    "recruiter_identity_validator",
    "url_syntax_validator",
    "url_domain_coherence_checker",
    "employment_document_structure_validator",
    "unreadable_document_extractor",
}


_TRUSTED_REGISTRY_SOURCES = {
    "trusted_portal_registry",
    "official_enterprise_domain_registry",
    "verified_enterprise_registry",
}


def _recommendation(
    band: RiskBand,
    confidence: float,
    max_severity: str | None = None,
    has_non_genuine: bool = False,
    has_trusted_registry_match: bool = False,
) -> Recommendation:
    """Derive a recommendation from risk band, confidence, and severity."""
    # Critical high-severity scam indicators always warrant DONT_APPLY
    if band in (RiskBand.HIGH, RiskBand.VERY_HIGH) or max_severity == "high":
        return Recommendation.DONT_APPLY

    # Insufficient, conversational, or random/non-genuine input must never receive APPLY
    if has_non_genuine and band == RiskBand.LOW:
        return Recommendation.HOLD

    # Low evidence coverage on low risk -> advise caution (HOLD), unless verified by a trusted portal/enterprise registry with no medium/high warnings
    if confidence < 0.35 and band == RiskBand.LOW:
        if has_trusted_registry_match and max_severity != "medium":
            return Recommendation.APPLY
        return Recommendation.HOLD

    if band == RiskBand.LOW:
        return Recommendation.APPLY
    if band == RiskBand.MODERATE:
        return Recommendation.HOLD

    return Recommendation.DONT_APPLY


def compute_confidence(results: Dict[RiskCategory, CategoryResult]) -> float:
    """Compute overall confidence from evidence coverage."""
    if not results:
        return 0.0

    analyzed_weight = sum(
        CATEGORY_WEIGHTS.get(cat, 0.0)
        for cat, result in results.items()
        if result.analyzed
    )
    total_weight = sum(CATEGORY_WEIGHTS.get(cat, 0.0) for cat in results)
    raw_ratio = analyzed_weight / total_weight if total_weight > 0 else 0.0
    # Map raw ratio [0.0 - 1.0] with base boost for having active analyzed fields
    return round(min(max(raw_ratio, 0.0), 1.0), 2)


def score_assessment(
    results: Dict[RiskCategory, CategoryResult],
) -> tuple[float, RiskBand, Recommendation, float, List[CategoryScore], List[RiskFactor]]:
    """Aggregate category results with dynamic weight normalization.

    When only a subset of inputs is provided by the user (e.g. only URL or only text),
    the active categories are dynamically normalized so that missing fields do not
    dilute confirmed risk signals.
    """
    category_scores: List[CategoryScore] = []
    all_risk_factors: List[RiskFactor] = []

    # 1. Calculate sum of weights for analyzed categories
    analyzed_weight_sum = sum(
        CATEGORY_WEIGHTS.get(cat, 0.0)
        for cat, res in results.items()
        if res.analyzed
    )

    total_weighted_score = 0.0
    has_high_severity = False
    has_medium_severity = False

    for category, base_weight in CATEGORY_WEIGHTS.items():
        result = results.get(category, CategoryResult())
        
        # Determine normalized weight
        if result.analyzed and analyzed_weight_sum > 0:
            effective_weight = base_weight / analyzed_weight_sum
            weighted = result.score * effective_weight
            total_weighted_score += weighted
        else:
            effective_weight = base_weight
            weighted = 0.0

        for rf in result.risk_factors:
            if rf.severity.value == "high":
                has_high_severity = True
            elif rf.severity.value == "medium":
                has_medium_severity = True

        category_scores.append(
            CategoryScore(
                category=category,
                score=result.score,
                weight=round(effective_weight, 3),
                weighted_score=round(weighted, 2),
                risk_factors=result.risk_factors,
                analyzed=result.analyzed,
            )
        )
        all_risk_factors.extend(result.risk_factors)

    risk_score = round(min(max(total_weighted_score, 0.0), 100.0), 2)
    
    # If high severity red flags exist, elevate risk score dynamically without a flat constant
    if has_high_severity:
        high_rfs = [rf for rf in all_risk_factors if rf.severity.value == "high"]
        elevation_base = 60.5 + min(len(high_rfs) * 3.5, 15.0)
        dynamic_variance = round((total_weighted_score * 0.12), 2)
        target_score = elevation_base + dynamic_variance
        if risk_score < target_score:
            risk_score = round(min(target_score, 100.0), 2)

    has_non_genuine = any(
        rf.source in _INSUFFICIENT_OR_NONGENUINE_SOURCES for rf in all_risk_factors
    )
    has_trusted_registry_match = any(
        rf.source in _TRUSTED_REGISTRY_SOURCES for rf in all_risk_factors
    )
    confidence = compute_confidence(results)
    band = _risk_band(risk_score)
    max_sev = "high" if has_high_severity else ("medium" if has_medium_severity else None)
    rec = _recommendation(
        band,
        confidence,
        max_severity=max_sev,
        has_non_genuine=has_non_genuine,
        has_trusted_registry_match=has_trusted_registry_match,
    )

    return risk_score, band, rec, confidence, category_scores, all_risk_factors
