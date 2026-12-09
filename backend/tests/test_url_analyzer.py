"""Tests for the URL and domain analysis module."""

from __future__ import annotations

import pytest
from app.analyzers import url_analysis
from app.models.schemas import Severity


@pytest.mark.asyncio
async def test_url_shortener_flagged():
    """Test URL shorteners like bit.ly trigger High severity risk factor."""
    result = await url_analysis.analyze(url="https://bit.ly/3xY1zAb")
    assert result.analyzed is True
    assert result.score >= 40.0
    assert any(rf.severity == Severity.HIGH for rf in result.risk_factors)
    assert any("shortener" in rf.description.lower() for rf in result.risk_factors)


@pytest.mark.asyncio
async def test_free_hosting_flagged():
    """Test free hosts like webnode, wixsite, or google forms are flagged."""
    result = await url_analysis.analyze(url="https://forms.gle/xyz123abc")
    assert result.analyzed is True
    assert result.score >= 50.0
    assert any("free" in rf.description.lower() or "google form" in rf.description.lower() for rf in result.risk_factors)


@pytest.mark.asyncio
async def test_mnc_brand_impersonation_flagged():
    """Test fake brand domain e.g., tcs-jobs-careers.com is flagged as impersonation."""
    result = await url_analysis.analyze(url="https://tcs-jobs-careers.com/apply")
    assert result.analyzed is True
    assert result.score >= 60.0
    assert any("impersonation" in rf.description.lower() for rf in result.risk_factors)


@pytest.mark.asyncio
async def test_legitimate_mnc_url_low_risk():
    """Test genuine official MNC career portal has low risk."""
    result = await url_analysis.analyze(url="https://careers.google.com/jobs/results/123456")
    assert result.analyzed is True
    assert result.score < 30.0


@pytest.mark.asyncio
async def test_empty_url_unanalyzed():
    """Test empty URL returns analyzed=False."""
    result = await url_analysis.analyze(url="")
    assert result.analyzed is False


@pytest.mark.asyncio
async def test_newly_registered_domain_flagged(monkeypatch):
    """Test newly registered domain (< 60 days old) triggers high severity via RDAP."""
    async def mock_rdap(domain):
        return {
            "root_domain": "scamcareers-fake.com",
            "created_date": "2026-09-20",
            "age_days": 10,
        }

    monkeypatch.setattr(url_analysis, "_check_domain_rdap", mock_rdap)

    result = await url_analysis.analyze(
        url="https://scamcareers-fake.com/job/123",
        consent=True,
    )
    assert result.analyzed is True
    assert result.score >= 45.0
    assert any("newly registered" in rf.description.lower() for rf in result.risk_factors)


@pytest.mark.asyncio
async def test_offline_dns_unreachable_does_not_false_flag(monkeypatch):
    """Test network/DoH unavailability (None) does not falsely flag valid domain as unresolvable."""
    async def mock_dns_unreachable(domain):
        return None

    async def mock_rdap_none(domain):
        return None

    monkeypatch.setattr(url_analysis, "_check_domain_dns_resolution", mock_dns_unreachable)
    monkeypatch.setattr(url_analysis, "_check_domain_rdap", mock_rdap_none)

    result = await url_analysis.analyze(
        url="https://career.infosys.com/job/123",
        company_name="Infosys",
        consent=True,
    )
    assert result.analyzed is True
    assert result.score < 30.0
    assert not any("unresolvable" in rf.description.lower() for rf in result.risk_factors)


@pytest.mark.asyncio
async def test_malformed_and_gibberish_urls_flagged():
    """Bare random wordings and gibberish domains must be flagged high risk, not 0.0."""
    res_bare = await url_analysis.analyze(url="hbdvflwhvblwh", consent=False)
    assert res_bare.analyzed is True
    assert res_bare.score >= 70.0
    assert any(rf.severity == Severity.HIGH for rf in res_bare.risk_factors)

    res_gib_domain = await url_analysis.analyze(url="https://hbdvflwhvblwh.com/jobs", consent=False)
    assert res_gib_domain.analyzed is True
    assert res_gib_domain.score >= 60.0
    assert any("gibberish" in rf.description.lower() for rf in res_gib_domain.risk_factors)

