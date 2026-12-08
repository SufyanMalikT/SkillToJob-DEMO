import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { CandidateCard } from '../components/CandidateCard';
import type { EmployerCandidate } from '../types';

function makeCandidate(overrides: Partial<EmployerCandidate> = {}): EmployerCandidate {
  return {
    id: 'cand-1',
    profile_id: 'prof-1',
    first_name: 'Ada',
    last_name: 'Lovelace',
    headline: 'Distributed Systems Engineer',
    location: 'London, UK',
    availability_status: 'OPEN_TO_OPPORTUNITIES',
    years_of_experience: 6,
    verified_skills_count: 1,
    total_evidence_count: 1,
    verified_skills: [
      {
        id: 'skill-api',
        name: 'REST API Design',
        category: 'Backend Architecture',
        evidence_count: 1,
        best_percentage: 94,
        latest_verified_at: '2026-12-08T10:00:00Z',
      },
    ],
    github_url: '',
    linkedin_url: '',
    portfolio_url: '',
    is_shortlisted: false,
    ...overrides,
  };
}

function renderCard(candidate: EmployerCandidate) {
  return render(
    <MemoryRouter>
      <CandidateCard candidate={candidate} />
    </MemoryRouter>,
  );
}

describe('CandidateCard External URL Sanitization', () => {
  it('renders clickable links for valid https and http external URLs', () => {
    renderCard(
      makeCandidate({
        github_url: 'https://github.com/adalovelace',
        linkedin_url: 'https://www.linkedin.com/in/adalovelace',
        portfolio_url: 'http://adalovelace.example.com/work',
      }),
    );

    const githubLink = screen.getByRole('link', { name: 'GitHub' });
    expect(githubLink).toHaveAttribute('href', 'https://github.com/adalovelace');
    expect(githubLink).toHaveAttribute('target', '_blank');
    expect(githubLink).toHaveAttribute('rel', 'noopener noreferrer');

    const linkedinLink = screen.getByRole('link', { name: 'LinkedIn' });
    expect(linkedinLink).toHaveAttribute('href', 'https://www.linkedin.com/in/adalovelace');
    expect(linkedinLink).toHaveAttribute('target', '_blank');
    expect(linkedinLink).toHaveAttribute('rel', 'noopener noreferrer');

    const portfolioLink = screen.getByRole('link', { name: 'Portfolio' });
    expect(portfolioLink).toHaveAttribute('href', 'http://adalovelace.example.com/work');
    expect(portfolioLink).toHaveAttribute('target', '_blank');
    expect(portfolioLink).toHaveAttribute('rel', 'noopener noreferrer');

    expect(screen.queryByText('No external links provided')).not.toBeInTheDocument();
  });

  it('blocks unsafe schemes such as javascript:, data:, and vbscript:', () => {
    renderCard(
      makeCandidate({
        github_url: 'javascript:alert(1)',
        linkedin_url: 'JaVaScRiPt:void(0)',
        portfolio_url: 'data:text/html,<script>alert(1)</script>',
      }),
    );

    expect(screen.queryByRole('link', { name: 'GitHub' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'LinkedIn' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Portfolio' })).not.toBeInTheDocument();
    expect(screen.getByText('No external links provided')).toBeInTheDocument();
  });

  it('omits invalid or whitespace-only URLs while preserving valid HTTPS URLs on the same card', () => {
    renderCard(
      makeCandidate({
        github_url: 'not-a-valid-url',
        linkedin_url: '   ',
        portfolio_url: '  https://portfolio.example.dev/ada  ',
      }),
    );

    expect(screen.queryByRole('link', { name: 'GitHub' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'LinkedIn' })).not.toBeInTheDocument();

    const portfolioLink = screen.getByRole('link', { name: 'Portfolio' });
    expect(portfolioLink).toHaveAttribute('href', 'https://portfolio.example.dev/ada');
    expect(screen.queryByText('No external links provided')).not.toBeInTheDocument();
  });

  it('shows fallback text when all external URLs are empty', () => {
    renderCard(makeCandidate());

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('No external links provided')).toBeInTheDocument();
  });

  it('uses a semantic article container and hides decorative emojis from assistive technology', () => {
    const { container } = renderCard(makeCandidate());

    const article = screen.getByRole('article', { name: 'Ada Lovelace' });
    expect(article).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View Skill Passport' })).toBeInTheDocument();

    const hiddenDecorations = Array.from(container.querySelectorAll('[aria-hidden="true"]')).map(
      (el) => el.textContent,
    );
    expect(hiddenDecorations).toEqual(expect.arrayContaining(['📍', '💼', '🛡️']));
  });
});
