import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { AuthApiError } from '../../auth/authApi';
import { AssessmentHistorySection } from '../components/AssessmentHistorySection';
import { PassportHeader } from '../components/PassportHeader';
import { PassportSummary } from '../components/PassportSummary';
import { SelfReportedSkillsSection } from '../components/SelfReportedSkillsSection';
import { VerifiedSkillsSection } from '../components/VerifiedSkillsSection';
import { getCandidatePassport } from '../passportApi';
import type { CandidatePassport } from '../types';

export function SkillPassportPage() {
  const [passport, setPassport] = useState<CandidatePassport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;

    const loadPassport = async () => {
      try {
        const result = await getCandidatePassport();
        if (!active) {
          return;
        }
        setPassport(result);
        setError(null);
      } catch (err) {
        if (!active) {
          return;
        }
        if (err instanceof AuthApiError) {
          setError(err.message);
        } else {
          setError('Unable to load your Skill Passport right now.');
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
  }, [reloadTick]);

  if (loading) {
    return (
      <div className="space-y-6" role="status" aria-label="Loading skill passport">
        <p className="text-sm font-medium text-ink-secondary">Loading skill passport...</p>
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
        <Card className="space-y-3 p-6">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-20 w-full" />
        </Card>
      </div>
    );
  }

  if (error || !passport) {
    return (
      <Card className="border-status-danger/40 bg-status-danger/10 p-6" role="alert">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-rose-200">
              {error ?? 'Skill Passport could not be loaded.'}
            </p>
            <p className="text-xs text-rose-200/80">
              Check your connection or sign in with a candidate account and try again.
            </p>
          </div>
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
        </div>
      </Card>
    );
  }

  const isEmptyPassport =
    passport.verified_skills.length === 0 &&
    passport.self_reported_skills.length === 0 &&
    passport.assessment_history.length === 0;

  return (
    <div className="space-y-8">
      <PassportHeader profile={passport.profile} />
      <PassportSummary summary={passport.summary} />

      {isEmptyPassport ? (
        <Card className="p-8 text-center">
          <h2 className="text-lg font-semibold text-ink-primary">Your Skill Passport is empty</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-ink-secondary">
            Add self-reported skills in your Candidate Profile or complete a published assessment to
            begin building evidence-backed credentials.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/assessments"
              className="inline-flex items-center rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-accent-bright"
            >
              Browse Assessments
            </Link>
            <Link
              to="/candidate/profile"
              className="inline-flex items-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2 text-sm font-semibold text-ink-primary transition-colors hover:border-line-strong hover:bg-surface-hover"
            >
              Edit Candidate Profile
            </Link>
          </div>
        </Card>
      ) : (
        <>
          <VerifiedSkillsSection items={passport.verified_skills} />
          <SelfReportedSkillsSection items={passport.self_reported_skills} />
          <AssessmentHistorySection items={passport.assessment_history} />
        </>
      )}
    </div>
  );
}
