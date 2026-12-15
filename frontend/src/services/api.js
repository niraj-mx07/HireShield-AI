/**
 * HireShield-AI API Client
 *
 * Communicates with the FastAPI backend assessment endpoints.
 * Automatically adapts to VITE_API_BASE_URL for production deployment (Render, Vercel, Railway).
 */

const PROD_BACKEND_URL = 'https://hireshield-api-x1yt.onrender.com';
const API_BASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE_URL) ||
  (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1'
    ? PROD_BACKEND_URL
    : 'http://127.0.0.1:8000');

/**
 * Send a lightweight ping to wake sleeping backend instances (e.g. Render free tier).
 */
export function wakeBackend() {
  try {
    fetch(`${API_BASE_URL}/health`, { method: 'GET', keepalive: true }).catch(() => {});
  } catch {
    // Ignore warmup errors
  }
}

/**
 * Fetch wrapper with timeout and single retry for transient cold-start 502/503/504 or network errors.
 */
async function _fetchWithColdStartRetry(url, options, timeoutMs = 45000, maxAttempts = 2) {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timer);
      if ([502, 503, 504].includes(response.status) && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 2500));
        continue;
      }
      return response;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 2500));
        continue;
      }
    }
  }
  throw lastError || new Error('Backend request failed');
}

/**
 * Submit an assessment request with JSON body.
 */
export async function submitAssessment(payload) {
  const url = `${API_BASE_URL}/api/v1/assessments`;
  const response = await _fetchWithColdStartRetry(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      url: payload.url || undefined,
      description: payload.description || undefined,
      company_name: payload.company_name || undefined,
      recruiter_email: payload.recruiter_email || undefined,
      recruiter_name: payload.recruiter_name || undefined,
      recruiter_phone: payload.recruiter_phone || undefined,
      message: payload.message || undefined,
      user_id: payload.user_id || undefined,
      user_email: payload.user_email || undefined,
      consent_for_external_lookups: true,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`API Error ${response.status}: ${errText}`);
  }

  return response.json();
}

/**
 * Submit an assessment with an uploaded document (PDF/text).
 */
export async function submitAssessmentWithUpload(formData) {
  const url = `${API_BASE_URL}/api/v1/assessments/upload`;
  const response = await _fetchWithColdStartRetry(url, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`API Error ${response.status}: ${errText}`);
  }

  return response.json();
}

/**
 * MongoDB Auth & User Profile API calls
 */
export async function apiSignup(userData) {
  const url = `${API_BASE_URL}/api/v1/auth/signup`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(userData),
  });

  if (!response.ok) {
    let errMessage = `Signup Error ${response.status}`;
    try {
      const errJson = await response.json();
      if (errJson && errJson.detail) {
        errMessage = errJson.detail;
      }
    } catch {
      const errText = await response.text().catch(() => '');
      if (errText) errMessage = errText;
    }
    throw new Error(errMessage);
  }

  return response.json();
}

export async function apiLogin(credentials) {
  const url = `${API_BASE_URL}/api/v1/auth/login`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  });

  if (!response.ok) {
    let errMessage = `Login Error ${response.status}`;
    try {
      const errJson = await response.json();
      if (errJson && errJson.detail) {
        errMessage = errJson.detail;
      }
    } catch {
      const errText = await response.text().catch(() => '');
      if (errText) errMessage = errText;
    }
    throw new Error(errMessage);
  }

  return response.json();
}

export async function apiGoogleAuth(payload) {
  const url = `${API_BASE_URL}/api/v1/auth/google`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    let errMessage = `Google Auth Error ${response.status}`;
    try {
      const errJson = await response.json();
      if (errJson && errJson.detail) {
        errMessage = errJson.detail;
      }
    } catch {
      const errText = await response.text().catch(() => '');
      if (errText) errMessage = errText;
    }
    throw new Error(errMessage);
  }

  return response.json();
}

export async function apiGetUser(userEmailOrId) {
  const url = `${API_BASE_URL}/api/v1/auth/user/${encodeURIComponent(userEmailOrId)}`;
  const response = await fetch(url);
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`User Fetch Error ${response.status}: ${errText}`);
  }
  return response.json();
}

/**
 * MongoDB User History API calls
 */
export async function apiGetUserHistory(userEmailOrId) {
  const url = `${API_BASE_URL}/api/v1/users/${encodeURIComponent(userEmailOrId)}/history`;
  const response = await fetch(url);
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`History Fetch Error ${response.status}: ${errText}`);
  }
  return response.json();
}

export async function apiSaveUserHistory(userEmailOrId, items) {
  const url = `${API_BASE_URL}/api/v1/users/${encodeURIComponent(userEmailOrId)}/history`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(Array.isArray(items) ? items : [items]),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`History Save Error ${response.status}: ${errText}`);
  }

  return response.json();
}

export async function apiDeleteHistoryItem(userEmailOrId, itemId) {
  const url = `${API_BASE_URL}/api/v1/users/${encodeURIComponent(userEmailOrId)}/history/${encodeURIComponent(itemId)}`;
  const response = await fetch(url, {
    method: 'DELETE',
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`History Delete Error ${response.status}: ${errText}`);
  }

  return response.json();
}

export async function apiClearUserHistory(userEmailOrId) {
  const url = `${API_BASE_URL}/api/v1/users/${encodeURIComponent(userEmailOrId)}/history`;
  const response = await fetch(url, {
    method: 'DELETE',
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`History Clear Error ${response.status}: ${errText}`);
  }

  return response.json();
}

/**
 * Transform a backend AssessmentResponse into the frontend report format.
 */
export function formatBackendResponse(apiData, userInputs = {}) {
  const verdictMap = {
    APPLY: 'APPLY',
    HOLD: 'HOLD',
    "DON'T APPLY": "DON'T APPLY",
    DONT_APPLY: "DON'T APPLY",
  };

  const riskBand = (apiData.risk_band || 'low').toLowerCase();
  const verdict = verdictMap[apiData.recommendation] || (riskBand === 'high' || riskBand === 'very_high' ? "DON'T APPLY" : riskBand === 'moderate' ? 'HOLD' : 'APPLY');

  const riskFactors = (apiData.risk_factors || []).map((rf, idx) => {
    const sourceLabel = rf.source
      ? rf.source.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      : 'HireShield Analysis Engine';
    const confPct = Math.round((rf.confidence ?? 0.8) * 100);
    return {
      id: `rf-live-${idx + 1}`,
      severity: rf.severity || 'low',
      severityScore: confPct,
      category: rf.category ? rf.category.replace(/_/g, ' ').toUpperCase() : 'GENERAL',
      headline: rf.description || 'Risk Indicator Detected',
      description: `Detected by ${sourceLabel} (${confPct}% signal confidence).`,
      evidence: rf.evidence || rf.description || 'Verified against HireShield rule and ML models.',
      categoryType:
        rf.category === 'url_website'
          ? 'accent-url'
          : rf.category === 'recruiter_verification'
          ? 'accent-recruiter'
          : 'accent-document',
    };
  });

  const matrix = (apiData.category_scores || []).map((cs) => {
    const isAnalyzed = cs.analyzed;
    const catScore = cs.score || 0;
    let status = 'PASS';
    if (!isAnalyzed) {
      status = 'CAUTION';
    } else if (catScore >= 60) {
      status = 'FAIL';
    } else if (catScore >= 30) {
      status = 'CAUTION';
    }

    const nameFormatted = cs.category
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');

    return {
      checkName: `${nameFormatted} Check`,
      status,
      explanation: isAnalyzed
        ? `Score: ${catScore.toFixed(1)}/100 (Effective Weight: ${(cs.weight * 100).toFixed(1)}%)`
        : 'Not provided or unanalyzed in this scan',
      evidenceFooter: cs.risk_factors && cs.risk_factors.length > 0 ? cs.risk_factors[0].evidence : 'Standard parameters verified',
    };
  });

  let detectedCompany = userInputs.company_name || '';
  if (!detectedCompany && Array.isArray(apiData.risk_factors)) {
    for (const rf of apiData.risk_factors) {
      const match =
        rf.description?.match(/corporate portal for ([^.]+)/i) ||
        rf.description?.match(/official corporate domain \(([^)]+)\)/i) ||
        rf.description?.match(/Company '([^']+)'/i) ||
        rf.evidence?.match(/company identity '([^']+)'/i) ||
        rf.evidence?.match(/reputable aggregator '([^']+)'/i);
      if (match && match[1]) {
        detectedCompany = match[1].trim();
        break;
      }
    }
  }

  const formattedScore = Math.round(Number(apiData.risk_score) || 0);
  const effectiveCompany = detectedCompany || 'Hiring Organization';
  const resolvedTitle =
    userInputs.title || detectedCompany
      ? `${userInputs.title || 'Opportunity Assessment'} — ${effectiveCompany}`
      : 'Opportunity Assessment';

  const isNonEmploymentOrUnreadableDoc = Array.isArray(apiData.risk_factors) && apiData.risk_factors.some(
    (rf) => rf.source === 'employment_document_structure_validator' || rf.source === 'unreadable_document_extractor'
  );

  return {
    id: `HS-${(apiData.id || '').slice(0, 8).toUpperCase()}`,
      jobTitle: resolvedTitle,
      title: resolvedTitle,
      company: effectiveCompany,
      url: userInputs.url || '',
      recruiterEmail: userInputs.recruiter_email || '',
      recruiterName: userInputs.recruiter_name || '',
      scanDate: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ' • ' + new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      date: new Date().toISOString().split('T')[0],
      score: formattedScore,
      riskScore: formattedScore,
      verdict,
      recommendation: verdict,
      riskLevel: riskBand === 'very_high' || riskBand === 'high' ? 'high' : riskBand === 'moderate' ? 'moderate' : 'low',
      confidence: `${Math.round((apiData.confidence || 0.85) * 100)}%`,
      summary: isNonEmploymentOrUnreadableDoc
        ? `Document validation notice (${formattedScore}/100): The uploaded file does not appear to be a text-readable offer letter or employment document. Upload a text-based PDF/DOCX offer letter or paste the job description for a full credibility scan.`
        : apiData.risk_score >= 60
        ? `High-risk indicators identified. The opportunity received a risk score of ${formattedScore}/100. Critical signals include ${riskFactors.map((r) => r.headline).slice(0, 2).join(' and ')}.`
        : apiData.risk_score >= 30
        ? `Moderate risk detected (${formattedScore}/100). Exercise caution before sharing sensitive documents or signing agreements.`
        : `Verified low-risk opportunity (${formattedScore}/100). All analyzed parameters align with verified employment standards.`,
      riskFactors,
      matrix,
    };
}
