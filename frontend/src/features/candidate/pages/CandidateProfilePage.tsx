import { useEffect, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { AuthApiError } from '../../auth/authApi';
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
  }, []);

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
      <div
        role="alert"
        className="rounded-xl border border-status-danger/35 bg-status-danger/10 p-6 text-sm text-rose-200"
      >
        {error || 'Candidate profile could not be loaded.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-accent-bright uppercase">
            Candidate Record
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary">
            Candidate Profile
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage your professional overview, education, experience, self-reported skills, and
            credentials.
          </p>
        </div>
        {inRouter ? (
          <Link
            to="/candidate/passport"
            className="inline-flex items-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2 text-sm font-semibold text-ink-primary transition hover:border-line-strong"
          >
            View Skill Passport
          </Link>
        ) : (
          <a
            href="/candidate/passport"
            className="inline-flex items-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2 text-sm font-semibold text-ink-primary transition hover:border-line-strong"
          >
            View Skill Passport
          </a>
        )}
      </div>

      <ProfileOverviewSection profile={profile} onUpdated={setProfile} />
      <EducationSection items={educations} onChange={setEducations} />
      <ExperienceSection items={experiences} onChange={setExperiences} />
      <SkillsSection
        catalog={catalog}
        items={skills}
        onCatalogChange={setCatalog}
        onChange={setSkills}
      />
      <CertificationsSection items={certifications} onChange={setCertifications} />
    </div>
  );
}
