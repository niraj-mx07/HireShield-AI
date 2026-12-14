import React, { useState } from 'react';
import { ShieldCheck, Lock, CheckCircle2, X } from 'lucide-react';
import { Link } from 'react-router-dom';

const POLICY_DETAILS = {
  privacy: {
    title: 'Privacy Policy',
    body: 'HireShield-AI minimizes collection of personal data and redacts sensitive identifiers (emails, phone numbers, Aadhaar, PAN, SSN, and payment cards) from logs and summaries. Uploaded offer letters are analyzed in memory and never resold or shared with third parties.',
  },
  terms: {
    title: 'Terms of Service',
    body: 'HireShield-AI provides probabilistic risk indicators, domain verification, and rule-based evidence to support candidate due diligence. Assessments are decision-support tools and do not constitute legal advice or definitive legal determinations.',
  },
  security: {
    title: 'Security Standards',
    body: 'Passwords are salted and hashed with SHA-256, sessions use signed HS256 JWT tokens, and external DNS/RDAP lookups respect explicit consent controls with strict request timeouts.',
  },
};

export const Footer = () => {
  const [activePolicy, setActivePolicy] = useState(null);

  return (
    <footer className="bg-surface-2 border-t border-ink/5 pt-16 pb-12 mt-20">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-12">
          
          {/* Col 1: Brand & Mission */}
          <div className="md:col-span-1 space-y-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-surface">
                <ShieldCheck className="w-4 h-4 text-surface" />
              </div>
              <span className="font-serif text-lg font-semibold text-ink">
                HireShield<span className="text-primary font-bold">.ai</span>
              </span>
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              AI-powered job scam detection engine. Validating offer letters, recruiter domains, company registrations, and financial clauses before you apply.
            </p>
            <div className="flex items-center gap-2 text-[11px] text-ink-subtle">
              <Lock className="w-3.5 h-3.5 text-primary" />
              <span>Zero Data Resale • Privacy Protected</span>
            </div>
          </div>

          {/* Col 2: Navigation */}
          <div>
            <h4 className="font-serif text-sm font-semibold text-ink mb-4">Platform</h4>
            <ul className="space-y-2.5 text-xs text-ink-muted">
              <li><Link to="/" className="hover:text-primary transition-colors">Home</Link></li>
              <li><Link to="/analyze" className="hover:text-primary transition-colors">Submit Job Scan</Link></li>
              <li><Link to="/dashboard" className="hover:text-primary transition-colors">Analytics Dashboard</Link></li>
              <li><Link to="/history" className="hover:text-primary transition-colors">Saved Reports History</Link></li>
            </ul>
          </div>

          {/* Col 3: Detection Layers */}
          <div>
            <h4 className="font-serif text-sm font-semibold text-ink mb-4">What We Check</h4>
            <ul className="space-y-2.5 text-xs text-ink-muted">
              <li className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-primary" /> WHOIS Domain Age & DNS</li>
              <li className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-primary" /> Recruiter Email SPF / DKIM</li>
              <li className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-primary" /> Advance Equipment Fee NLP</li>
              <li className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-primary" /> State SOS Business Records</li>
            </ul>
          </div>

          {/* Col 4: Platform Security */}
          <div>
            <h4 className="font-serif text-sm font-semibold text-ink mb-4">Security & Trust</h4>
            <p className="text-xs text-ink-muted leading-relaxed mb-3">
              Multi-layer verification engine validating job authentications, email headers, domains, and business registry records in real time.
            </p>
            <div className="inline-block px-3 py-1 rounded-full bg-secondary-container text-primary text-[11px] font-semibold">
              System Status: Operational
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="pt-8 border-t border-ink/10 flex flex-col sm:flex-row items-center justify-between text-xs text-ink-subtle gap-4">
          <p>© 2026 HireShield-AI. All rights reserved.</p>
          <div className="flex gap-6">
            <button type="button" onClick={() => setActivePolicy(POLICY_DETAILS.privacy)} className="hover:text-ink cursor-pointer">
              Privacy Policy
            </button>
            <button type="button" onClick={() => setActivePolicy(POLICY_DETAILS.terms)} className="hover:text-ink cursor-pointer">
              Terms of Service
            </button>
            <button type="button" onClick={() => setActivePolicy(POLICY_DETAILS.security)} className="hover:text-ink cursor-pointer">
              Security Standards
            </button>
          </div>
        </div>
      </div>

      {activePolicy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 backdrop-blur-sm">
          <div className="relative w-full max-w-md bg-surface border border-ink/10 rounded-3xl shadow-floating p-6 space-y-3">
            <button
              type="button"
              onClick={() => setActivePolicy(null)}
              className="absolute top-4 right-4 p-1.5 rounded-full text-ink-muted hover:text-ink hover:bg-surface-2"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="font-serif text-xl font-semibold text-ink">{activePolicy.title}</h3>
            <p className="text-xs text-ink-muted leading-relaxed">{activePolicy.body}</p>
          </div>
        </div>
      )}
    </footer>
  );
};
