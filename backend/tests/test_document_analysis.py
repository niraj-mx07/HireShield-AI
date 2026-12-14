"""Tests for document analysis module."""

from __future__ import annotations

import pytest
from app.analyzers import document_analysis
from app.models.schemas import Severity


@pytest.mark.asyncio
async def test_scam_text_in_document():
    """Test extracted text from offer letter containing fee demands yields high risk."""
    doc_text = "OFFER LETTER\nTo claim your joining kit, candidate must deposit fee of Rs 5000 refundable security deposit to bank account below."
    result = await document_analysis.analyze(document_text=doc_text)
    assert result.analyzed is True
    assert result.score >= 50.0
    assert any(rf.severity == Severity.HIGH for rf in result.risk_factors)


@pytest.mark.asyncio
async def test_legitimate_document_text():
    """Test legitimate document text returns low risk."""
    doc_text = "OFFER OF EMPLOYMENT\nWe are pleased to offer you the role of Software Engineer at Acme Corp. Annual compensation is $120,000."
    result = await document_analysis.analyze(document_text=doc_text)
    assert result.analyzed is True
    assert result.score < 30.0


@pytest.mark.asyncio
async def test_empty_document_unanalyzed():
    """Test empty document text returns analyzed=False."""
    result = await document_analysis.analyze(document_text="")
    assert result.analyzed is False


@pytest.mark.asyncio
async def test_canva_pdf_metadata_flagged(monkeypatch):
    """Test PDF created in Canva or consumer design tool triggers high severity."""
    monkeypatch.setattr(
        document_analysis,
        "extract_pdf_metadata",
        lambda *args, **kwargs: {"creator": "Canva", "producer": "Canva PDF Exporter", "author": "Anonymous"},
    )
    result = await document_analysis.analyze(
        document_bytes=b"%PDF-mock",
        document_filename="offer_letter.pdf",
        document_text="Offer of employment at Tech Global Solutions",
    )
    assert result.analyzed is True
    assert result.score >= 40.0
    assert any("canva" in rf.description.lower() for rf in result.risk_factors)


@pytest.mark.asyncio
async def test_docx_offer_letter_extraction():
    """Verify DOCX ZIP/XML text extraction extracts readable offer content instead of raw ZIP bytes."""
    import io
    import zipfile

    buf = io.BytesIO()
    xml_content = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        "<w:body><w:p><w:r><w:t>OFFER OF EMPLOYMENT</w:t></w:r></w:p>"
        "<w:p><w:r><w:t>Software Engineer at Stripe Inc with annual salary $140,000 and health insurance.</w:t></w:r></w:p>"
        "</w:body></w:document>"
    )
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("word/document.xml", xml_content)

    extracted = document_analysis.extract_document_text(buf.getvalue(), "offer.docx")
    assert "OFFER OF EMPLOYMENT" in extracted
    assert "Stripe Inc" in extracted

    result = await document_analysis.analyze(document_bytes=buf.getvalue(), document_filename="offer.docx")
    assert result.analyzed is True
    assert result.score < 30.0


