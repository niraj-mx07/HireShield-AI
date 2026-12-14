import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Link2, FileText, Upload, UserCheck, Mail, Sparkles, ArrowRight, ShieldCheck, CheckCircle2, AlertCircle, RotateCcw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  mockAnalysisHighRisk,
  mockAnalysisLowRisk,
  mockAnalysisModerateRisk,
  mockAnalysisIndiaScam,
  mockAnalysisTelegramScam,
} from '../data/mockData';
import { submitAssessment, submitAssessmentWithUpload, formatBackendResponse, wakeBackend } from '../services/api';

export const AnalyzePage = () => {
  const navigate = useNavigate();
  const { user, loadReport } = useAuth();
  const [activeTab, setActiveTab] = useState('url');

  useEffect(() => {
    wakeBackend();
  }, []);

  // Input States (Persist simultaneously across all tabs)
  const [urlInput, setUrlInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileObject, setFileObject] = useState(null);
  const [companyName, setCompanyName] = useState('');
  const [recruiterEmail, setRecruiterEmail] = useState('');
  const [recruiterName, setRecruiterName] = useState('');
  const [recruiterPhone, setRecruiterPhone] = useState('');
  const [messageInput, setMessageInput] = useState('');

  const [validationError, setValidationError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasAnyInput = !!(
    urlInput.trim() ||
    descInput.trim() ||
    fileName ||
    companyName.trim() ||
    recruiterEmail.trim() ||
    recruiterName.trim() ||
    recruiterPhone.trim() ||
    messageInput.trim()
  );

  const handleClearAll = () => {
    setUrlInput('');
    setDescInput('');
    setFileName('');
    setFileObject(null);
    setCompanyName('');
    setRecruiterEmail('');
    setRecruiterName('');
    setRecruiterPhone('');
    setMessageInput('');
    setValidationError('');
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setFileObject(file);
      setFileName(file.name);
      setValidationError('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setValidationError('');

    const trimmedUrl = urlInput.trim();
    const trimmedDesc = descInput.trim();
    const trimmedMsg = messageInput.trim();
    const trimmedCompany = companyName.trim();
    const trimmedRecruiterEmail = recruiterEmail.trim();
    const trimmedRecruiterName = recruiterName.trim();
    const trimmedRecruiterPhone = recruiterPhone.trim();

    // Check if at least one input across all tabs is provided
    if (
      !trimmedUrl &&
      !trimmedDesc &&
      !trimmedMsg &&
      !fileObject &&
      !trimmedCompany &&
      !trimmedRecruiterEmail &&
      !trimmedRecruiterName &&
      !trimmedRecruiterPhone
    ) {
      setValidationError('Please provide a Job URL, Description text, Company Name, Recruiter Email/Phone, or upload a Document.');
      return;
    }

    setIsSubmitting(true);

    try {
      let apiResult;
      if (fileObject) {
        const formData = new FormData();
        formData.append('document', fileObject);
        if (trimmedUrl) formData.append('url', trimmedUrl);
        if (trimmedDesc) formData.append('description', trimmedDesc);
        if (trimmedCompany) formData.append('company_name', trimmedCompany);
        if (trimmedRecruiterEmail) formData.append('recruiter_email', trimmedRecruiterEmail);
        if (trimmedRecruiterName) formData.append('recruiter_name', trimmedRecruiterName);
        if (trimmedRecruiterPhone) formData.append('recruiter_phone', trimmedRecruiterPhone);
        if (trimmedMsg) formData.append('message', trimmedMsg);
        if (user?.id) formData.append('user_id', user.id);
        if (user?.email) formData.append('user_email', user.email);
        formData.append('consent_for_external_lookups', 'true');
        apiResult = await submitAssessmentWithUpload(formData);
      } else {
        // Live API submission to FastAPI backend
        apiResult = await submitAssessment({
          url: trimmedUrl || undefined,
          description: trimmedDesc || undefined,
          company_name: trimmedCompany || undefined,
          recruiter_email: trimmedRecruiterEmail || undefined,
          recruiter_name: trimmedRecruiterName || undefined,
          recruiter_phone: trimmedRecruiterPhone || undefined,
          message: trimmedMsg || undefined,
          user_id: user?.id || undefined,
          user_email: user?.email || undefined,
          consent_for_external_lookups: true,
        });
      }

      const formatted = formatBackendResponse(apiResult, {
        url: trimmedUrl,
        description: trimmedDesc || trimmedMsg,
        company_name: trimmedCompany,
        recruiter_email: trimmedRecruiterEmail,
        recruiter_name: trimmedRecruiterName,
      });

      loadReport(formatted);
      setIsSubmitting(false);
      navigate('/analyze/processing');
    } catch (err) {
      // If validation error from backend (422), show it cleanly without navigating away
      const errMsg = err?.message || '';
      if (errMsg.includes('422')) {
        let cleanErr = 'Invalid input parameters. Please check your entered values.';
        try {
          const jsonStart = errMsg.indexOf('{');
          if (jsonStart !== -1) {
            const parsed = JSON.parse(errMsg.slice(jsonStart));
            if (parsed.detail && Array.isArray(parsed.detail)) {
              cleanErr = parsed.detail.map((d) => d.msg || d.loc?.join(' ')).join('; ');
            } else if (parsed.detail) {
              cleanErr = String(parsed.detail);
            }
          }
        } catch {
          // fallback to raw message
        }
        setValidationError(cleanErr);
        setIsSubmitting(false);
        return;
      }

      console.warn('Backend live API offline/error, falling back to local evaluation:', err);
      // Fallback matching
      const combined = (trimmedCompany + ' ' + trimmedUrl + ' ' + trimmedDesc + ' ' + trimmedMsg).toLowerCase();
      let baseMock = mockAnalysisHighRisk;
      if (combined.includes('stripe')) {
        baseMock = mockAnalysisLowRisk;
      } else if (combined.includes('excel') || combined.includes('deposit') || combined.includes('₹5,000') || combined.includes('5000')) {
        baseMock = mockAnalysisIndiaScam;
      } else if (combined.includes('crypto') || combined.includes('telegram') || combined.includes('task')) {
        baseMock = mockAnalysisTelegramScam;
      } else if (combined.includes('vanguard')) {
        baseMock = mockAnalysisModerateRisk;
      }

      const effectiveCompany = trimmedCompany || baseMock.company;
      const localizedMock = {
        ...baseMock,
        id: `HS-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
        company: effectiveCompany,
        jobTitle: trimmedCompany ? `${trimmedCompany} — Employment Assessment` : baseMock.jobTitle,
        url: trimmedUrl || baseMock.url,
        recruiterEmail: trimmedRecruiterEmail || baseMock.recruiterEmail,
        recruiterName: trimmedRecruiterName || baseMock.recruiterName,
        scanDate: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ' • ' + new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        isOfflineDemo: true,
      };
      loadReport(localizedMock);
      setIsSubmitting(false);
      navigate('/analyze/processing');
    }
  };

  // Tabs definition with active indicators when content exists
  const tabs = [
    { id: 'url', label: 'Job URL', icon: Link2, hasValue: !!urlInput.trim() },
    { id: 'description', label: 'Job Description', icon: FileText, hasValue: !!descInput.trim() },
    { id: 'document', label: 'Upload Document', icon: Upload, hasValue: !!fileName },
    { id: 'recruiter', label: 'Recruiter Details', icon: UserCheck, hasValue: !!(companyName.trim() || recruiterEmail.trim() || recruiterName.trim() || recruiterPhone.trim()) },
    { id: 'email', label: 'Email / Message', icon: Mail, hasValue: !!messageInput.trim() },
  ];

  return (
    <div className="max-w-[1000px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      
      {/* Header Banner */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-secondary-container text-primary text-xs font-semibold">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Multi-Modal Scam Analysis • Free & Open</span>
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ink">
          Analyze Job & Internship Opportunity
        </h1>
        <p className="text-sm text-ink-muted max-w-xl mx-auto">
          You can provide a <strong>Job URL</strong>, paste <strong>Job Description</strong> text, or <strong>both together</strong>. You can also attach offer letters or recruiter messages for deeper verification.
        </p>
      </div>

      {/* Main Analysis Card */}
      <div className="bg-surface rounded-3xl shadow-floating border border-ink/5 overflow-hidden">
        
        {/* Navigation Tabs with Active Dots */}
        <div className="flex border-b border-ink/5 overflow-x-auto scrollbar-none bg-surface-2/50 p-2 gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isCurrent = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-5 py-3 rounded-2xl text-xs font-semibold whitespace-nowrap transition-all relative ${
                  isCurrent
                    ? 'bg-primary text-surface shadow-subtle'
                    : 'text-ink-muted hover:text-ink hover:bg-surface/80'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
                {tab.hasValue && (
                  <span
                    className={`w-2 h-2 rounded-full ${isCurrent ? 'bg-secondary-container' : 'bg-primary'}`}
                    title="Contains data"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Form Content */}
        <form onSubmit={handleSubmit} className="p-6 sm:p-10 space-y-6">
          
          {validationError && (
            <div className="p-4 rounded-2xl bg-risk-high-bg border border-risk-high/20 text-risk-high text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          {/* TAB 1: JOB URL */}
          {activeTab === 'url' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Job Posting or Career Page URL
                </label>
                {descInput.trim() && (
                  <span className="text-[11px] text-primary font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Description text also provided in Tab 2
                  </span>
                )}
              </div>
              <input
                type="text"
                inputMode="url"
                value={urlInput}
                onChange={(e) => { setUrlInput(e.target.value); setValidationError(''); }}
                placeholder="https://company.com/careers/job-title or linkedin.com/jobs/view/..."
                className="w-full bg-canvas border border-ink/10 rounded-2xl px-5 py-3.5 text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-primary transition-all"
              />
              <p className="text-xs text-ink-subtle">
                HireShield checks WHOIS registrar age, SSL certificates, typosquatting, and official listing cross-indexes.
              </p>
            </div>
          )}

          {/* TAB 2: PASTE JOB DESCRIPTION */}
          {activeTab === 'description' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Pasted Job Description Text
                </label>
                {urlInput.trim() && (
                  <span className="text-[11px] text-primary font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Job URL also provided in Tab 1
                  </span>
                )}
              </div>
              <textarea
                rows={6}
                value={descInput}
                onChange={(e) => { setDescInput(e.target.value); setValidationError(''); }}
                placeholder="Paste the full job post, responsibilities, compensation terms, and contact instructions..."
                className="w-full bg-canvas border border-ink/10 rounded-2xl p-5 text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-primary transition-all resize-none font-sans"
              />
              <p className="text-xs text-ink-subtle">
                Our NLP engine inspects pay rate benchmarks, urgency phrasing, and equipment purchase clauses.
              </p>
            </div>
          )}

          {/* TAB 3: UPLOAD DOCUMENT */}
          {activeTab === 'document' && (
            <div className="space-y-4">
              <label className="block text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Upload Offer Letter or Contract PDF
              </label>
              <div className="border-2 border-dashed border-ink/15 bg-canvas rounded-3xl p-8 text-center space-y-4 hover:border-primary/40 transition-all">
                <label className="cursor-pointer block space-y-3">
                  <input
                    type="file"
                    accept=".pdf,.docx,.txt"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <div className="w-12 h-12 rounded-full bg-secondary-container text-primary flex items-center justify-center mx-auto">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      {fileName ? fileName : 'Click to select or drag PDF, DOCX, or TXT offer document'}
                    </p>
                    <p className="text-xs text-ink-subtle mt-1">Supports PDF, DOCX, TXT (Max 10MB)</p>
                  </div>
                </label>

                <div className="flex justify-center">
                  {fileName ? (
                    <button
                      type="button"
                      onClick={() => {
                        setFileObject(null);
                        setFileName('');
                        setValidationError('');
                      }}
                      className="px-4 py-1.5 rounded-full bg-surface border border-ink/10 text-xs font-semibold text-risk-high hover:bg-risk-high-bg transition-colors"
                    >
                      Remove Selected File
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const sampleOfferContent = [
                          'OFFER OF EMPLOYMENT — APEX GLOBAL SOLUTIONS INC.',
                          'Candidate Selection: Direct selection without interview based on resume.',
                          'Onboarding Requirement: Candidate must pay a refundable laptop security deposit of Rs 4,850 via UPI (hrfee@okaxis) before equipment dispatch.',
                          'Please contact HR on Telegram (@apex_hr_onboarding) or placement@gmail.com to confirm.',
                        ].join('\n\n');
                        const sampleFile = new File([sampleOfferContent], 'Sample_Offer_Letter.txt', {
                          type: 'text/plain',
                        });
                        setFileObject(sampleFile);
                        setFileName(sampleFile.name);
                        setValidationError('');
                      }}
                      className="px-4 py-1.5 rounded-full bg-surface border border-ink/10 text-xs font-semibold text-ink-muted hover:text-ink transition-colors"
                    >
                      Load Sample Offer Letter
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: RECRUITER DETAILS */}
          {activeTab === 'recruiter' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-2">
                  Company / Organization Name
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => { setCompanyName(e.target.value); setValidationError(''); }}
                  placeholder="e.g. Tata Consultancy Services, Stripe, Infosys"
                  className="w-full bg-canvas border border-ink/10 rounded-2xl px-5 py-3 text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-primary"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-2">
                    Recruiter Email Address
                  </label>
                  <input
                    type="email"
                    value={recruiterEmail}
                    onChange={(e) => { setRecruiterEmail(e.target.value); setValidationError(''); }}
                    placeholder="recruiter@company-hr.com"
                    className="w-full bg-canvas border border-ink/10 rounded-2xl px-5 py-3 text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-2">
                    Recruiter Name / Title
                  </label>
                  <input
                    type="text"
                    value={recruiterName}
                    onChange={(e) => { setRecruiterName(e.target.value); setValidationError(''); }}
                    placeholder="e.g. Sarah Jenkins (HR Director)"
                    className="w-full bg-canvas border border-ink/10 rounded-2xl px-5 py-3 text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-primary"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-2">
                  Recruiter Phone / WhatsApp Number
                </label>
                <input
                  type="tel"
                  value={recruiterPhone}
                  onChange={(e) => { setRecruiterPhone(e.target.value); setValidationError(''); }}
                  placeholder="e.g. +91 9876543210"
                  className="w-full bg-canvas border border-ink/10 rounded-2xl px-5 py-3 text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-primary"
                />
              </div>
              <p className="text-xs text-ink-subtle">
                Validates MX records, DMARC/SPF authentication headers, corporate directory alignment, and WhatsApp/Telegram identity.
              </p>
            </div>
          )}

          {/* TAB 5: EMAIL / MESSAGE */}
          {activeTab === 'email' && (
            <div className="space-y-4">
              <label className="block text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Pasted Email Message or Chat Transcript
              </label>
              <textarea
                rows={6}
                value={messageInput}
                onChange={(e) => { setMessageInput(e.target.value); setValidationError(''); }}
                placeholder="Paste the email, Telegram/WhatsApp interview message, or offer message received..."
                className="w-full bg-canvas border border-ink/10 rounded-2xl p-5 text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-primary transition-all resize-none font-sans"
              />
              <p className="text-xs text-ink-subtle">
                Detects messaging platform redirection (Telegram/Signal), check reimbursement language, and fake interview steps.
              </p>
            </div>
          )}

          {/* Cross-Tab Inputs Summary Banner */}
          {(urlInput.trim() && descInput.trim()) && (
            <div className="p-3.5 px-5 rounded-2xl bg-secondary-container/40 border border-primary/20 flex items-center gap-2 text-xs text-ink">
              <CheckCircle2 className="w-4 h-4 text-primary flex-shrink-0" />
              <span><strong>Cross-Verification Active:</strong> Both Job URL and Description text are provided and will be evaluated together.</span>
            </div>
          )}

          {/* Submit Action */}
          <div className="pt-4 border-t border-ink/5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span>Multi-layer AI verification protocol active (Free • No sign-in required)</span>
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto flex-shrink-0">
              {hasAnyInput && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="w-full sm:w-auto px-5 py-3 rounded-full bg-surface border border-ink/10 text-ink-muted hover:text-ink hover:bg-surface-2 text-xs font-semibold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Clear All</span>
                </button>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full sm:w-auto px-8 py-3.5 rounded-full bg-primary text-surface text-xs font-bold shadow-subtle hover:bg-primary-container transition-all flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap"
              >
                <span>{isSubmitting ? 'Scanning...' : 'Run HireShield Scan'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

        </form>
      </div>

    </div>
  );
};
