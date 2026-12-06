import React, { useState } from 'react';
import { CheckCircle2, Mail, Send } from 'lucide-react';
import { StatusBanner } from '../components/StatusBanner';
import {
  submitContactInquiry,
  type ContactPayload,
  type SubmissionResult,
} from '../api/betaApi';

const INITIAL_FORM: ContactPayload = {
  name: '',
  email: '',
  category: 'feedback',
  message: '',
  consentAccepted: false,
};

export const ContactPage: React.FC = () => {
  const [form, setForm] = useState<ContactPayload>(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmissionResult | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await submitContactInquiry(form);
      setResult(response);
      setForm(INITIAL_FORM);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process message.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="section-shell py-14 lg:py-20">
      <div className="mx-auto max-w-2xl">
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
          <Mail className="h-4 w-4" aria-hidden="true" />
          <span>Contact &amp; Feedback</span>
        </div>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
          Send Feedback or Report an Issue
        </h1>
        <p className="mt-3 text-slate-600 dark:text-slate-400">
          Share GPU compatibility reports, mobile UX suggestions, or security disclosures.
        </p>

        <div className="mt-6">
          <StatusBanner
            title="Form Status"
            description="No backend email or ticketing API is wired in Phase 2. Submitting validates your message strictly inside this browser session without faking delivery."
          />
        </div>

        <div className="surface-card mt-8">
          {result ? (
            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                <span className="font-semibold">
                  Validated ({result.referenceId})
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">{result.message}</p>
              <button
                type="button"
                onClick={() => setResult(null)}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Draft Another Message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div>
                <label
                  htmlFor="contact-name"
                  className="block text-sm font-medium text-slate-900 dark:text-slate-200"
                >
                  Your Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Alex Mercer"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-email"
                  className="block text-sm font-medium text-slate-900 dark:text-slate-200"
                >
                  Email Address
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="alex@example.com"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-category"
                  className="block text-sm font-medium text-slate-900 dark:text-slate-200"
                >
                  Topic
                </label>
                <select
                  id="contact-category"
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value as ContactPayload['category'] })
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="feedback">Product Feedback</option>
                  <option value="support">Technical Support / Bug Report</option>
                  <option value="security">Security Disclosure</option>
                  <option value="partnership">General Inquiry</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="contact-message"
                  className="block text-sm font-medium text-slate-900 dark:text-slate-200"
                >
                  Message
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  required
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  placeholder="Describe your hardware setup, question, or feedback..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={form.consentAccepted}
                  onChange={(e) => setForm({ ...form, consentAccepted: e.target.checked })}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  I consent to AnyRemote reviewing this message to respond to my inquiry.
                </span>
              </label>

              {error && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-60"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'Validating...' : 'Validate & Submit Feedback'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
