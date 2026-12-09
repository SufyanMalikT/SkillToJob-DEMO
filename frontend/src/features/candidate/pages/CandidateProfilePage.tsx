import { useEffect, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { buttonClassNames } from '../../../components/ui/buttonStyles';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { ErrorAlert } from '../../../components/ui/StateFeedback';
import { AuthApiError } from '../../auth/authApi';
import { visibilityLabels } from '../../passport/formatters';
import {
  getCandidateProfile,
  listCandidateSkills,
  listCertifications,
  listEducations,
  listExperiences,
  listSkillCatalog,
} from '../candidateApi';
import { CertificationsSection } from '../components/CertificationsSection';
import { EducationSection } from '../components/EducationSection';
import { ExperienceSection } from '../components/ExperienceSection';
import { ProfileOverviewSection } from '../components/ProfileOverviewSection';
import { SkillsSection } from '../components/SkillsSection';
import type {
  CandidateProfile,
  CandidateSkill,
  Certification,
  Education,
  SkillCatalogItem,
  WorkExperience,
} from '../types';

export function CandidateProfilePage() {
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [educations, setEducations] = useState<Education[]>([]);
  const [experiences, setExperiences] = useState<WorkExperience[]>([]);
  const [skills, setSkills] = useState<CandidateSkill[]>([]);
  const [catalog, setCatalog] = useState<SkillCatalogItem[]>([]);
  const [certifications, setCertifications] = useState<Certification[]>([]);
  const inRouter = useInRouterContext();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let isMounted = true;

    const loadAll = async () => {
      try {
        const [prof, edu, exp, candSkills, skillCat, certs] = await Promise.all([
          getCandidateProfile(),
          listEducations(),
          listExperiences(),
          listCandidateSkills(),
          listSkillCatalog(),
          listCertifications(),
        ]);

        if (!isMounted) {
          return;
        }
        setProfile(prof);
        setEducations(edu);
        setExperiences(exp);
        setSkills(candSkills);
        setCatalog(skillCat);
        setCertifications(certs);
        setError(null);
      } catch (err) {
        if (isMounted) {
          setError(err instanceof AuthApiError ? err.message : 'Unable to load candidate profile.');
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void loadAll();

    return () => {
      isMounted = false;
    };
  }, [reloadTick]);

  if (isLoading) {
    return (
      <div className="space-y-6" role="status" aria-label="Loading candidate profile">
        <p className="text-sm font-medium text-ink-secondary">Loading candidate profile...</p>
        <Card className="space-y-4 p-6">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-72" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        </Card>
        <Card className="space-y-3 p-6">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-14 w-full" />
        </Card>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <ErrorAlert
        message={error || 'Candidate profile could not be loaded.'}
        detail="Check your connection or try reloading your candidate profile."
        onRetry={() => {
          setIsLoading(true);
          setError(null);
          setReloadTick((prev) => prev + 1);
        }}
      />
    );
  }

  const sectionLinks = [
    { href: '#overview', label: 'Overview' },
    { href: '#skills', label: `Skills (${skills.length})` },
    { href: '#education', label: `Education (${educations.length})` },
    { href: '#experience', label: `Experience (${experiences.length})` },
    { href: '#certifications', label: `Certifications (${certifications.length})` },
  ];

  const completenessChecks = [
    Boolean(profile.headline.trim()),
    Boolean(profile.bio.trim()),
    Boolean(profile.location.trim()),
    skills.length > 0,
    educations.length > 0 || experiences.length > 0,
  ];
  const completedCount = completenessChecks.filter(Boolean).length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold tracking-wide text-accent-primary uppercase">
            Candidate Record
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
            Candidate Profile
          </h1>
          <p className="text-sm text-ink-secondary">
            Manage your professional overview, privacy visibility, education, experience,
            self-reported skills, and credentials.
          </p>
        </div>
        {inRouter ? (
          <Link
            to="/candidate/passport"
            className={buttonClassNames({ variant: 'secondary', size: 'md' })}
          >
            View Skill Passport
          </Link>
        ) : (
          <a
            href="/candidate/passport"
            className={buttonClassNames({ variant: 'secondary', size: 'md' })}
          >
            View Skill Passport
          </a>
        )}
      </header>

      <Card className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
        <nav aria-label="Profile sections" className="flex flex-wrap items-center gap-2">
          {sectionLinks.map((section) => (
            <a
              key={section.href}
              href={section.href}
              className="rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary"
            >
              {section.label}
            </a>
          ))}
        </nav>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <Badge variant={profile.visibility === 'PRIVATE' ? 'neutral' : 'accent'}>
            Visibility: {visibilityLabels[profile.visibility]}
          </Badge>
          <span className="font-mono text-ink-muted tabular-nums">
            {completedCount}/5 profile checks
          </span>
        </div>
      </Card>

      <ProfileOverviewSection profile={profile} onUpdated={setProfile} />
      <SkillsSection catalog={catalog} items={skills} onChange={setSkills} />
      <EducationSection items={educations} onChange={setEducations} />
      <ExperienceSection items={experiences} onChange={setExperiences} />
      <CertificationsSection items={certifications} onChange={setCertifications} />
    </div>
  );
}
