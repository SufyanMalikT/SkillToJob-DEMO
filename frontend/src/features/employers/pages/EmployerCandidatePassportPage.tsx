import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { AuthApiError } from '../../auth/authApi';
import { useAuth } from '../../auth/useAuth';
import {
  addCandidateToShortlist,
  getEmployerCandidatePassport,
  removeCandidateFromShortlist,
} from '../employersApi';
import type { EmployerCandidatePassport } from '../types';
import { EmployerPassportHeader } from '../components/EmployerPassportHeader';
import { EmployerPassportSummaryComponent } from '../components/EmployerPassportSummaryComponent';
import { EmployerVerifiedSkillsSection } from '../components/EmployerVerifiedSkillsSection';
import { EmployerSelfReportedSkillsSection } from '../components/EmployerSelfReportedSkillsSection';
import { EmployerEducationSection } from '../components/EmployerEducationSection';
import { EmployerExperienceSection } from '../components/EmployerExperienceSection';
import { EmployerCertificationsSection } from '../components/EmployerCertificationsSection';

export function EmployerCandidatePassportPage() {
  const { user } = useAuth();
  const { candidateId } = useParams<{ candidateId: string }>();
  const location = useLocation();
  const routeState = location.state as { fromPath?: string; fromSearch?: string } | null;
  const cameFromShortlist = routeState?.fromPath === '/employer/shortlist';
  const cameFromAdminEmployers = routeState?.fromPath === '/admin/employers';
  const baseReturnPath = cameFromShortlist
    ? '/employer/shortlist'
    : cameFromAdminEmployers
      ? '/admin/employers'
      : '/employer/talent';
  const backToReturnPath =
    typeof routeState?.fromSearch === 'string' && routeState.fromSearch.startsWith('?')
      ? `${baseReturnPath}${routeState.fromSearch}`
      : baseReturnPath;
  const backLabel = cameFromShortlist
    ? '← Back to Shortlist'
    : cameFromAdminEmployers
      ? '← Back to Employer Oversight'
      : '← Back to Talent Discovery';

  const [reloadTick, setReloadTick] = useState(0);
  const requestKey = `${candidateId ?? ''}:${reloadTick}`;
  const requestIdRef = useRef(0);

  const [settledState, setSettledState] = useState<{
    requestKey: string;
    passport: EmployerCandidatePassport | null;
    error: string | null;
    isNotFound: boolean;
  } | null>(null);
  const [prevRequestKey, setPrevRequestKey] = useState(requestKey);
  const [shortlistPending, setShortlistPending] = useState(false);
  const [shortlistError, setShortlistError] = useState<string | null>(null);
  const shortlistInFlightRef = useRef(false);
  const isMountedRef = useRef(true);

  if (requestKey !== prevRequestKey) {
    setPrevRequestKey(requestKey);
    setSettledState(null);
    setShortlistError(null);
  }

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loading = settledState?.requestKey !== requestKey;
  const passport = settledState?.requestKey === requestKey ? settledState.passport : null;
  const error = settledState?.requestKey === requestKey ? settledState.error : null;
  const isNotFound = settledState?.requestKey === requestKey ? settledState.isNotFound : false;
  const canManageShortlist = user?.role === 'EMPLOYER';

  useEffect(() => {
    let active = true;
    const requestId = ++requestIdRef.current;

    const loadPassport = async () => {
      if (!candidateId) {
        await Promise.resolve();
        if (!active || requestId !== requestIdRef.current) return;
        setSettledState({
          requestKey,
          passport: null,
          error: 'Missing candidate identifier.',
          isNotFound: false,
        });
        return;
      }

      try {
        const data = await getEmployerCandidatePassport(candidateId);
        if (!active || requestId !== requestIdRef.current) return;
        setSettledState({
          requestKey,
          passport: data,
          error: null,
          isNotFound: false,
        });
      } catch (err) {
        if (!active || requestId !== requestIdRef.current) return;
        if (err instanceof AuthApiError) {
          if (err.status === 404) {
            setSettledState({
              requestKey,
              passport: null,
              error: 'Candidate profile not found, private, or inactive.',
              isNotFound: true,
            });
          } else {
            setSettledState({
              requestKey,
              passport: null,
              error: err.message,
              isNotFound: false,
            });
          }
        } else {
          setSettledState({
            requestKey,
            passport: null,
            error: 'Unable to load candidate Skill Passport right now.',
            isNotFound: false,
          });
        }
      }
    };

    void loadPassport();

    return () => {
      active = false;
    };
  }, [candidateId, requestKey]);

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
            to={backToReturnPath}
            className="inline-flex items-center rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
          >
            {cameFromShortlist
              ? '← Return to Shortlist'
              : cameFromAdminEmployers
                ? '← Return to Employer Oversight'
                : '← Return to Talent Discovery'}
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
                setReloadTick((prev) => prev + 1);
              }}
            >
              Retry
            </Button>
            <Link
              to={backToReturnPath}
              className="inline-flex items-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-3 py-1.5 text-xs font-semibold text-ink-primary transition hover:border-line-strong hover:bg-surface-hover"
            >
              {cameFromShortlist
                ? 'Back to Shortlist'
                : cameFromAdminEmployers
                  ? 'Back to Employers'
                  : 'Back to Search'}
            </Link>
          </div>
        </div>
      </Card>
    );
  }

  const handleToggleShortlist = async () => {
    if (!passport || !canManageShortlist || shortlistInFlightRef.current) {
      return;
    }

    const targetCandidateId = passport.profile.candidate_id;
    const mutationRequestKey = requestKey;
    const targetShortlisted = !passport.is_shortlisted;

    shortlistInFlightRef.current = true;
    setShortlistPending(true);
    setShortlistError(null);

    try {
      if (targetShortlisted) {
        await addCandidateToShortlist(targetCandidateId);
      } else {
        await removeCandidateFromShortlist(targetCandidateId);
      }

      if (!isMountedRef.current) return;
      setSettledState((prev) => {
        if (!prev || prev.requestKey !== mutationRequestKey || !prev.passport) {
          return prev;
        }
        return {
          ...prev,
          passport: {
            ...prev.passport,
            is_shortlisted: targetShortlisted,
          },
        };
      });
    } catch (err) {
      if (!isMountedRef.current) return;
      const message =
        err instanceof AuthApiError
          ? err.message
          : `Unable to ${targetShortlisted ? 'add candidate to' : 'remove candidate from'} shortlist.`;
      setShortlistError(message);
    } finally {
      shortlistInFlightRef.current = false;
      if (isMountedRef.current) {
        setShortlistPending(false);
      }
    }
  };

  return (
    <div className="space-y-8">
      <EmployerPassportHeader
        profile={passport.profile}
        verifiedSkillsCount={passport.summary.verified_skills_count}
        isShortlisted={Boolean(passport.is_shortlisted)}
        canManageShortlist={canManageShortlist}
        shortlistPending={shortlistPending}
        shortlistError={shortlistError}
        onToggleShortlist={canManageShortlist ? handleToggleShortlist : undefined}
        backTo={backToReturnPath}
        backLabel={backLabel}
      />
      <EmployerPassportSummaryComponent summary={passport.summary} />
      <EmployerVerifiedSkillsSection items={passport.verified_skills} />
      <EmployerSelfReportedSkillsSection items={passport.self_reported_skills} />
      <EmployerEducationSection items={passport.educations} />
      <EmployerExperienceSection items={passport.experiences} />
      <EmployerCertificationsSection items={passport.certifications} />
    </div>
  );
}
