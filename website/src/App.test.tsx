import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AppRoutes } from './App';
import { RELEASE_ARTIFACTS } from './data/releases';
import { normalizeManifest, sanitizeExternalUrl } from './hooks/useReleaseManifest';

function renderAt(path: string) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </ThemeProvider>
  );
}

describe('Sara (AnyRemote) Official 3D Website', () => {
  it('renders Home hero headline, CTAs, WebGL fallback, and verified telemetry caption', () => {
    renderAt('/');
    expect(
      screen.getByRole('heading', { name: /Your PC\. Anywhere\. Anytime\./i })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Connect to your computer from anywhere with Sara\./i)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Download Sara/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Explore Features/i })).toBeInTheDocument();
    // In headless jsdom without WebGL, graceful fallback previews render cleanly
    expect(screen.getByTestId('webgl-fallback-hero')).toBeInTheDocument();
    expect(screen.getByTestId('webgl-fallback-connectivity')).toBeInTheDocument();
    expect(screen.getAllByText(/1728×1080 stream, 22 FPS/i).length).toBeGreaterThanOrEqual(1);
  });

  it('toggles dark/light theme and reduced-motion mode cleanly via navbar controls', () => {
    renderAt('/');
    const themeBtn = screen.getByRole('button', {
      name: /switch to light theme|switch to dark theme/i,
    });
    const initialDark = document.documentElement.classList.contains('dark');
    fireEvent.click(themeBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(!initialDark);

    const motionBtn = screen.getByRole('button', {
      name: /enable reduced motion mode|enable 3d motion effects/i,
    });
    const before = motionBtn.getAttribute('aria-pressed');
    fireEvent.click(motionBtn);
    expect(motionBtn.getAttribute('aria-pressed')).toBe(before === 'true' ? 'false' : 'true');
  });

  it('switches interactive Connectivity Explorer modes and explains TURN fallback', () => {
    renderAt('/');
    fireEvent.click(screen.getByRole('tab', { name: /Direct P2P \(STUN\)/i }));
    expect(screen.getByText(/STUN discovers external reflexive mappings/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /TURN Relay/i }));
    expect(
      screen.getByText(/Fallback path used only when direct LAN or P2P NAT traversal fails/i)
    ).toBeInTheDocument();
  });

  it('renders all 7 interactive product features on Home', () => {
    renderAt('/');
    const titles = [
      /Remote Desktop Streaming/i,
      /Keyboard and Mouse Control/i,
      /Cross-Platform Connectivity/i,
      /Secure Device Pairing/i,
      /Low-Latency Connections/i,
      /Automatic Reconnection/i,
      /Connection Diagnostics/i,
    ];
    for (const pattern of titles) {
      expect(screen.getAllByText(pattern).length).toBeGreaterThanOrEqual(1);
    }

    fireEvent.click(screen.getByRole('button', { name: /Secure Device Pairing/i }));
    expect(screen.getByText(/RFC 9180 HPKE envelope encryption/i)).toBeInTheDocument();
  });

  it('renders all 9 required routes cleanly', () => {
    const routes = [
      { path: '/', heading: /Your PC\. Anywhere\. Anytime\./i },
      { path: '/features', heading: /Features Built for Real-World Remote Control/i },
      { path: '/downloads', heading: /Verified Release Artifacts/i },
      { path: '/how-it-works', heading: /Inside the AnyRemote Streaming/i },
      { path: '/docs', heading: /Setup, Requirements & Troubleshooting Guide/i },
      { path: '/security', heading: /Zero-Trust Pairing/i },
      { path: '/about', heading: /Mobile-First Remote Desktop Engineering/i },
      { path: '/contact', heading: /Send Feedback or Report an Issue/i },
      { path: '/beta', heading: /Register for the AnyRemote Beta Wave/i },
    ];

    for (const r of routes) {
      const { unmount } = renderAt(r.path);
      expect(screen.getByRole('heading', { level: 1, name: r.heading })).toBeInTheDocument();
      unmount();
    }
  });

  it('exposes verified GitHub Release downloads and validates manifest security', () => {
    const winArtifact = RELEASE_ARTIFACTS.find((a) => a.id === 'windows-host');
    const androidArtifact = RELEASE_ARTIFACTS.find((a) => a.id === 'android-client');
    const iosArtifact = RELEASE_ARTIFACTS.find((a) => a.id === 'ios-client');

    expect(winArtifact?.status).toBe('ready');
    expect(winArtifact?.downloadUrl).toContain(
      'https://github.com/annie46tech/Sara-AnyRemote-/releases/download/v0.2.0-rc.2/'
    );
    expect(androidArtifact?.status).toBe('ready');
    expect(androidArtifact?.downloadUrl).toContain(
      'https://github.com/annie46tech/Sara-AnyRemote-/releases/download/v0.2.0-rc.2/'
    );
    expect(iosArtifact?.status).toBe('coming_soon');
    expect(iosArtifact?.downloadUrl).toBeNull();

    expect(sanitizeExternalUrl('http://insecure.example.com/app.exe')).toBeNull();
    expect(sanitizeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeExternalUrl('https://github.com/annie46tech/Sara-AnyRemote-/releases')).toBe(
      'https://github.com/annie46tech/Sara-AnyRemote-/releases'
    );

    const normalized = normalizeManifest({
      artifacts: [
        {
          id: 'test-win',
          channel: 'rc',
          name: 'Test',
          platformLabel: 'Windows',
          fileType: '.exe',
          version: '0.2.0-rc.2',
          releaseDate: '2026-12-07',
          fileSize: '50 MB',
          sha256: 'abc',
          signingState: 'Unsigned',
          status: 'ready',
          statusReason: 'test',
          downloadUrl: 'http://downgrade-blocked.example.com/a.exe',
          minRequirements: [],
          installSteps: [],
          changelog: [],
        },
      ],
    });
    expect(normalized.artifacts[0].status).toBe('coming_soon');
    expect(normalized.artifacts[0].downloadUrl).toBeNull();

    // Malformed / empty manifests gracefully fall back to preserved static artifacts
    expect(normalizeManifest(null).artifacts.length).toBeGreaterThanOrEqual(3);
    expect(normalizeManifest({ artifacts: [] }).artifacts.length).toBeGreaterThanOrEqual(3);

    renderAt('/downloads');
    expect(screen.getByText(/^win-x64$/i)).toBeInTheDocument();
    expect(screen.getByText(/\(code 4\)/i)).toBeInTheDocument();
    const downloadLinks = screen.getAllByRole('link', { name: /Download Verified Build/i });
    expect(downloadLinks.length).toBe(2);
    expect(downloadLinks[0]).toHaveAttribute(
      'href',
      'https://github.com/annie46tech/Sara-AnyRemote-/releases/download/v0.2.0-rc.2/AnyRemote-Host-Setup-0.2.0-rc.2.exe'
    );
    expect(downloadLinks[1]).toHaveAttribute(
      'href',
      'https://github.com/annie46tech/Sara-AnyRemote-/releases/download/v0.2.0-rc.2/AnyRemote-Android-0.2.0-rc.2.4.apk'
    );
  });

  it('requires explicit consent on Beta registration and submits in Development Mode', async () => {
    renderAt('/beta');
    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Sam Taylor' } });
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'sam@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Request Beta Access/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/consent/i);

    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Request Beta Access/i }));

    await waitFor(() => {
      expect(screen.getByText(/Validated Locally \(BETA-DEV-/i)).toBeInTheDocument();
      expect(screen.getByText(/Development Mode active/i)).toBeInTheDocument();
    });
  });

  it('requires explicit consent on Contact inquiry and validates in Development Mode', async () => {
    renderAt('/contact');
    fireEvent.change(screen.getByLabelText(/Your Name/i), { target: { value: 'Maya Lin' } });
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'maya@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^Message$/i), {
      target: { value: 'Testing AMD AMF 1080p capture latency on Windows 11.' },
    });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Validate & Submit Feedback/i }));

    await waitFor(() => {
      expect(screen.getByText(/Validated \(MSG-DEV-/i)).toBeInTheDocument();
    });
  });

  it('opens checksum dialog on Downloads page', () => {
    renderAt('/downloads');
    const buttons = screen.getAllByRole('button', { name: /Checksums & Install/i });
    fireEvent.click(buttons[0]);
    expect(
      screen.getByText(/2a2f68649ee83ae2eaa351969338e4ea2436b57b33590ab15b8ccdcf051016f5/i)
    ).toBeInTheDocument();
  });

  it('displays SARA branding, official app logo, Founder photo & links, Portfolio link, and clean JASKI ecosystem', () => {
    renderAt('/');
    expect(screen.getAllByText(/Smart Autonomous Reasoning Agent/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/More by JASKI/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Founder & Connect/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Ishan Jotshi/i).length).toBeGreaterThanOrEqual(2);

    const officialLogos = screen.getAllByAltText(/SARA Official App Logo/i);
    expect(officialLogos.length).toBeGreaterThanOrEqual(2);
    expect(officialLogos[0]).toHaveAttribute('src', '/sara-logo.png');

    const founderPhotos = screen.getAllByAltText(/Ishan Jotshi/i);
    expect(founderPhotos.length).toBeGreaterThanOrEqual(2);
    expect(founderPhotos[0]).toHaveAttribute('src', '/ishan-photo.jpg');

    const portfolioLink = screen.getAllByRole('link', { name: /Portfolio/i })[0];
    expect(portfolioLink).toHaveAttribute('href', 'https://ishan-jotshi.vercel.app/');
    const annieLink = screen.getAllByRole('link', { name: /Annie AI/i })[0];
    expect(annieLink).toHaveAttribute('href', 'https://annie-ai-seven.vercel.app/');
    const xLink = screen.getAllByRole('link', { name: /X \(Twitter\)/i })[0];
    expect(xLink).toHaveAttribute('href', 'https://x.com/IshanJotshi_');
    const linkedInLink = screen.getAllByRole('link', { name: /LinkedIn/i })[0];
    expect(linkedInLink).toHaveAttribute('href', 'https://www.linkedin.com/in/ishanjotshi');
    const emailLink = screen.getAllByRole('link', { name: /Email Founder/i })[0];
    expect(emailLink).toHaveAttribute('href', 'mailto:anniebusiness46@gmail.com');

    expect(screen.queryByText(/Startup Audience Platform/i)).not.toBeInTheDocument();

    const downloadLinks = screen.getAllByRole('link', { name: /^Downloads$/i });
    expect(downloadLinks.every((el) => el.getAttribute('href') === '/downloads')).toBe(true);
  });

  it('redirects legacy /download route to /downloads cleanly', () => {
    renderAt('/download');
    expect(
      screen.getByRole('heading', { name: /Verified Release Artifacts & System Requirements/i })
    ).toBeInTheDocument();
  });
});
