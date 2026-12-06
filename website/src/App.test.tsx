import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AppRoutes } from './App';
import { RELEASE_ARTIFACTS } from './data/releases';

function renderAt(path: string) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </ThemeProvider>
  );
}

describe('AnyRemote Official Website', () => {
  it('renders Home hero statement and verified screenshot caption', () => {
    renderAt('/');
    expect(
      screen.getByRole('heading', { name: /Your Desktop\. Anywhere\. Under Your Control\./i })
    ).toBeInTheDocument();
    expect(screen.getByText(/1728×1080 stream, 22 FPS/i)).toBeInTheDocument();
  });

  it('toggles dark and light theme via navbar button', () => {
    renderAt('/');
    const btn = screen.getByRole('button', { name: /switch to light theme|switch to dark theme/i });
    const initialDark = document.documentElement.classList.contains('dark');
    fireEvent.click(btn);
    expect(document.documentElement.classList.contains('dark')).toBe(!initialDark);
  });

  it('renders all 9 required routes cleanly', () => {
    const routes = [
      { path: '/', heading: /Your Desktop\. Anywhere\. Under Your Control\./i },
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

  it('keeps unverified public downloads honestly in Coming Soon state', () => {
    expect(RELEASE_ARTIFACTS.every((a) => a.status === 'coming_soon')).toBe(true);
    renderAt('/downloads');
    const comingSoonLinks = screen.getAllByText(/Coming Soon — Notify Me/i);
    expect(comingSoonLinks.length).toBeGreaterThanOrEqual(3);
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
      screen.getByText(/877addb9911a360db3293e95e9963e851f646bcd53f419011c0479f9199eb936/i)
    ).toBeInTheDocument();
  });
});
