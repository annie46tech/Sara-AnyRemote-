export type BetaPlatform = 'windows_android' | 'windows_only' | 'android_only' | 'ios_waitlist';

export interface BetaRegistrationPayload {
  fullName: string;
  email: string;
  platform: BetaPlatform;
  gpuVendor: string;
  useCase: string;
  consentAccepted: boolean;
}

export interface ContactPayload {
  name: string;
  email: string;
  category: 'support' | 'security' | 'feedback' | 'partnership';
  message: string;
  consentAccepted: boolean;
}

export interface SubmissionResult {
  accepted: boolean;
  mode: 'development' | 'live';
  referenceId: string;
  message: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getApiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_BASE_URL as string | undefined;
  return (raw ?? '').trim().replace(/\/+$/, '');
}

export function isDevelopmentMode(): boolean {
  return getApiBaseUrl().length === 0;
}

export function validateBetaPayload(payload: BetaRegistrationPayload): string | null {
  if (payload.fullName.trim().length < 2) {
    return 'Please enter your name (at least 2 characters).';
  }
  if (!EMAIL_PATTERN.test(payload.email.trim())) {
    return 'Please enter a valid email address.';
  }
  if (!payload.consentAccepted) {
    return 'Explicit consent to receive beta communications is required before submitting.';
  }
  return null;
}

export function validateContactPayload(payload: ContactPayload): string | null {
  if (payload.name.trim().length < 2) {
    return 'Please enter your name (at least 2 characters).';
  }
  if (!EMAIL_PATTERN.test(payload.email.trim())) {
    return 'Please enter a valid email address.';
  }
  if (payload.message.trim().length < 10) {
    return 'Please include at least 10 characters in your message.';
  }
  if (!payload.consentAccepted) {
    return 'Please confirm consent so we can reply to your inquiry.';
  }
  return null;
}

function generateLocalReference(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-DEV-${randomPart}`;
}

export async function submitBetaRegistration(
  payload: BetaRegistrationPayload
): Promise<SubmissionResult> {
  const validationError = validateBetaPayload(payload);
  if (validationError) {
    throw new Error(validationError);
  }

  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    // Transparent Development Mode: never simulate live backend metrics or fabricate remote DB storage
    return {
      accepted: true,
      mode: 'development',
      referenceId: generateLocalReference('BETA'),
      message:
        'Development Mode active (no live backend connected yet). Your registration fields passed client-side validation locally; no data was transmitted to an external server.',
    };
  }

  const response = await fetch(`${baseUrl}/api/v1/beta/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Beta registration request failed (${response.status}).`);
  }

  const body = (await response.json()) as { referenceId?: string; message?: string };
  return {
    accepted: true,
    mode: 'live',
    referenceId: body.referenceId ?? 'BETA-LIVE',
    message: body.message ?? 'Beta registration recorded.',
  };
}

export async function submitContactInquiry(payload: ContactPayload): Promise<SubmissionResult> {
  const validationError = validateContactPayload(payload);
  if (validationError) {
    throw new Error(validationError);
  }

  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    return {
      accepted: true,
      mode: 'development',
      referenceId: generateLocalReference('MSG'),
      message:
        'Development Mode active (no live backend connected yet). Your message passed validation locally and was not sent over the network.',
    };
  }

  const response = await fetch(`${baseUrl}/api/v1/contact`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Contact submission failed (${response.status}).`);
  }

  const body = (await response.json()) as { referenceId?: string; message?: string };
  return {
    accepted: true,
    mode: 'live',
    referenceId: body.referenceId ?? 'MSG-LIVE',
    message: body.message ?? 'Inquiry submitted.',
  };
}
