import React, { useState } from 'react';
import { CheckCircle2, ClipboardCheck } from 'lucide-react';
import { StatusBanner } from '../components/StatusBanner';
import {
  submitBetaRegistration,
  type BetaPlatform,
  type BetaRegistrationPayload,
  type SubmissionResult,
} from '../api/betaApi';

const INITIAL_BETA: BetaRegistrationPayload = {
  fullName: '',
  email: '',
  platform: 'windows_android',
  gpuVendor: 'AMD Radeon',
  useCase: '',
  consentAccepted: false,
};

export const BetaPage: React.FC = () => {
  const [form, setForm] = useState<BetaRegistrationPayload>(INITIAL_BETA);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmissionResult | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await submitBetaRegistration(form);
      setResult(response);
      setForm(INITIAL_BETA);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register for beta.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="section-shell py-14 lg:py-20">
      <div className="mx-auto max-w-2xl">
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
          <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
          <span>Invite-Only Private Beta</span>
        </div>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
          Register for the AnyRemote Beta Wave
        </h1>
        <p className="mt-3 text-slate-600 dark:text-slate-400">
          Controlled private-beta waitlist for explicitly invited Windows Host, Android APK, and
          Chrome/Edge/Firefox Web Console testers. Public registration and open downloads remain
          disabled; privacy policy &amp; terms drafts remain under pre-GA legal review.
        </p>

        <div className="mt-6">
          <StatusBanner
            title="Closed Pilot Access Policy (Invite Required)"
            description="Signaling registration requires a single-use, expiring invite code issued by operators. This portal form validates requests locally until backend waitlist persistence is authorized."
          />
        </div>

        <div className="surface-card mt-8">
          {result ? (
            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                <span className="font-semibold">
                  Validated Locally ({result.referenceId})
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">{result.message}</p>
              <button
                type="button"
                onClick={() => setResult(null)}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Reset Form
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div>
                <label
                  htmlFor="beta-name"
                  className="block text-sm font-medium text-slate-900 dark:text-slate-200"
                >
                  Full Name
                </label>
                <input
                  id="beta-name"
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="Jordan Lee"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="beta-email"
                  className="block text-sm font-medium text-slate-900 dark:text-slate-200"
                >
                  Email Address
                </label>
                <input
                  id="beta-email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="jordan@example.com"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="beta-platform"
                    className="block text-sm font-medium text-slate-900 dark:text-slate-200"
                  >
                    Target Platforms
                  </label>
                  <select
                    id="beta-platform"
                    value={form.platform}
                    onChange={(e) =>
                      setForm({ ...form, platform: e.target.value as BetaPlatform })
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="windows_android">Windows Host + Android</option>
                    <option value="windows_only">Windows Host Only</option>
                    <option value="android_only">Android Client Only</option>
                    <option value="ios_waitlist">iOS TestFlight Waitlist</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="beta-gpu"
                    className="block text-sm font-medium text-slate-900 dark:text-slate-200"
                  >
                    Windows Host GPU
                  </label>
                  <select
                    id="beta-gpu"
                    value={form.gpuVendor}
                    onChange={(e) => setForm({ ...form, gpuVendor: e.target.value })}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="AMD Radeon">AMD Radeon (AMF)</option>
                    <option value="NVIDIA GeForce / RTX">NVIDIA GeForce / RTX (NVENC)</option>
                    <option value="Intel Arc / QuickSync">Intel Arc / Iris Xe (QSV)</option>
                    <option value="Software / Other">Other / Integrated</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="beta-usecase"
                  className="block text-sm font-medium text-slate-900 dark:text-slate-200"
                >
                  Primary Remote Workflow (Optional)
                </label>
                <input
                  id="beta-usecase"
                  type="text"
                  value={form.useCase}
                  onChange={(e) => setForm({ ...form, useCase: e.target.value })}
                  placeholder="IDE access, home lab checks, troubleshooting..."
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
                  I explicitly consent to receive AnyRemote beta test release notices and verify
                  that I read the Privacy notice.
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
                className="w-full rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-60"
              >
                {submitting ? 'Validating Registration...' : 'Request Beta Access'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
