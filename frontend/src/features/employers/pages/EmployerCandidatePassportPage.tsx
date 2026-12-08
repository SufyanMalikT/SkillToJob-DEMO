import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { AuthApiError } from '../../auth/authApi';
import { getEmployerCandidatePassport } from '../employersApi';
import type { EmployerCandidatePassport } from '../types';
import { EmployerPassportHeader } from '../components/EmployerPassportHeader';
import { EmployerPassportSummaryComponent } from '../components/EmployerPassportSummaryComponent';
import { EmployerVerifiedSkillsSection } from '../components/EmployerVerifiedSkillsSection';
import { EmployerSelfReportedSkillsSection } from '../components/EmployerSelfReportedSkillsSection';
import { EmployerEducationSection } from '../components/EmployerEducationSection';
import { EmployerExperienceSection } from '../components/EmployerExperienceSection';
import { EmployerCertificationsSection } from '../components/EmployerCertificationsSection';

export function EmployerCandidatePassportPage() {
  const { candidateId } = useParams<{ candidateId: string }>();
  const [passport, setPassport] = useState<EmployerCandidatePassport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isNotFound, setIsNotFound] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;

    const loadPassport = async () => {
      if (!candidateId) {
        setError('Missing candidate identifier.');
        setLoading(false);
        return;
      }

      try {
        const data = await getEmployerCandidatePassport(candidateId);
        if (!active) return;
        setPassport(data);
        setError(null);
        setIsNotFound(false);
      } catch (err) {
        if (!active) return;
        if (err instanceof AuthApiError) {
          if (err.status === 404) {
            setIsNotFound(true);
            setError('Candidate profile not found, private, or inactive.');
          } else {
            setError(err.message);
          }
        } else {
          setError('Unable to load candidate Skill Passport right now.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadPassport();

    return () => {
      active = false;
    };
  }, [candidateId, reloadTick]);

  if (loading) {
    return (
      <div className="space-y-6" role="status" aria-label="Loading candidate skill passport">
        <p className="text-sm font-medium text-ink-secondary">Loading candidate skill passport...</p>
        <Card className="space-y-4 p-6">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-2/3" />
        </Card>
        <Card className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-5">
          {[0, 1, 2, 3, 4].map((slot) => (
            <div key={slot} className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-7 w-12" />
            </div>
          ))}
        </Card>
      </div>
    );
  }

  if (isNotFound) {
    return (
      <Card className="p-8 text-center" role="alert">
        <h2 className="text-lg font-semibold text-ink-primary">Candidate Profile Unavailable</h2>
        <p className="mt-2 text-sm text-ink-secondary">
          The requested candidate passport does not exist, is private, or has been deactivated.
        </p>
        <div className="mt-5">
          <Link
            to="/employer/dashboard"
            className="inline-flex items-center rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
          >
            ← Return to Talent Discovery
          </Link>
        </div>
      </Card>
    );
  }

  if (error || !passport) {
    return (
      <Card className="border-status-danger/40 bg-status-danger/10 p-6" role="alert">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-rose-200">
              {error ?? 'Candidate passport could not be loaded.'}
            </p>
            <p className="text-xs text-rose-200/80">
              Verify your connection or employer permissions and try again.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setLoading(true);
                setError(null);
                setReloadTick((prev) => prev + 1);
              }}
            >
              Retry
            </Button>
            <Link
              to="/employer/dashboard"
              className="inline-flex items-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-3 py-1.5 text-xs font-semibold text-ink-primary transition hover:border-line-strong hover:bg-surface-hover"
            >
              Back to Search
            </Link>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-8">
      <EmployerPassportHeader profile={passport.profile} />
      <EmployerPassportSummaryComponent summary={passport.summary} />
      <EmployerVerifiedSkillsSection items={passport.verified_skills} />
      <EmployerSelfReportedSkillsSection items={passport.self_reported_skills} />
      <EmployerEducationSection items={passport.educations} />
      <EmployerExperienceSection items={passport.experiences} />
      <EmployerCertificationsSection items={passport.certifications} />
    </div>
  );
}
