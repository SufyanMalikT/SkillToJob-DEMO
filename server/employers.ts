import type { Response } from 'express';
import { Router } from 'express';
import { requireAuth, requireRole, type AuthenticatedRequest } from './auth.ts';
import {
  store,
  type AssessmentDifficulty,
  type AvailabilityStatus,
  type CandidateProfileRecord,
  type CandidateSkillRecord,
  type SkillEvidenceRecord,
  type SkillRecord,
  type UserRecord,
} from './store.ts';

function serializeSkillMeta(
  skillId: string,
): Pick<SkillRecord, 'id' | 'name' | 'category' | 'description'> {
  const skill = store.skills.get(skillId);
  if (skill) {
    return {
      id: skill.id,
      name: skill.name,
      category: skill.category,
      description: skill.description,
    };
  }
  return {
    id: skillId,
    name: 'Unknown Skill',
    category: 'Uncategorized',
    description: '',
  };
}

export function buildEmployerCandidatePassport(
  user: UserRecord,
  profile: CandidateProfileRecord,
) {
  // 1. Gather all self-reported skills
  const candidateSkillBySkillId = new Map<string, CandidateSkillRecord>();
  const allCandidateSkills: CandidateSkillRecord[] = [];
  for (const cs of store.candidateSkills.values()) {
    if (cs.candidateProfileId === profile.id) {
      allCandidateSkills.push(cs);
      candidateSkillBySkillId.set(cs.skillId, cs);
    }
  }

  // 2. Gather verified assessment evidence for this candidate
  const candidateEvidence: SkillEvidenceRecord[] = [];
  const evidenceBySkillId = new Map<string, SkillEvidenceRecord[]>();
  for (const ev of store.skillEvidence.values()) {
    if (ev.candidate_id === user.id) {
      candidateEvidence.push(ev);
      const list = evidenceBySkillId.get(ev.skill_id) ?? [];
      list.push(ev);
      evidenceBySkillId.set(ev.skill_id, list);
    }
  }

  // 3. Construct verified skills with supporting assessment evidence
  const verifiedSkillIds = new Set<string>();
  const verifiedSkills = Array.from(evidenceBySkillId.entries())
    .map(([skillId, items]) => {
      verifiedSkillIds.add(skillId);
      const sorted = [...items].sort(
        (a, b) =>
          b.verified_at.localeCompare(a.verified_at) ||
          b.submitted_at.localeCompare(a.submitted_at) ||
          b.created_at.localeCompare(a.created_at),
      );

      const matchingSelfReported = candidateSkillBySkillId.get(skillId);
      const bestPercentage = sorted.reduce(
        (max, item) => (item.final_percentage > max ? item.final_percentage : max),
        0,
      );

      return {
        skill: serializeSkillMeta(skillId),
        verification_status: 'VERIFIED' as const,
        self_reported: matchingSelfReported
          ? {
              candidate_skill_id: matchingSelfReported.id,
              proficiency_level: matchingSelfReported.proficiency_level,
              years_of_experience: matchingSelfReported.years_of_experience,
            }
          : null,
        evidence_count: sorted.length,
        latest_verified_at: sorted[0].verified_at,
        best_percentage: bestPercentage,
        evidence: sorted.map((ev) => ({
          id: ev.id,
          skill_id: ev.skill_id,
          assessment_id: ev.assessment_id,
          assessment_title: ev.assessment_title,
          assessment_difficulty: ev.assessment_difficulty,
          verification_source: ev.verification_source,
          final_score: ev.final_score,
          total_max_points: ev.total_max_points,
          final_percentage: ev.final_percentage,
          passing_score: ev.passing_score,
          submitted_at: ev.submitted_at,
          verified_at: ev.verified_at,
        })),
      };
    })
    .sort(
      (a, b) =>
        b.latest_verified_at.localeCompare(a.latest_verified_at) ||
        a.skill.name.localeCompare(b.skill.name),
    );

  // 4. Construct self-reported skills without verified evidence
  const selfReportedSkills = allCandidateSkills
    .filter((cs) => !verifiedSkillIds.has(cs.skillId))
    .map((cs) => ({
      id: cs.id,
      skill: serializeSkillMeta(cs.skillId),
      verification_status: 'SELF_REPORTED' as const,
      proficiency_level: cs.proficiency_level,
      years_of_experience: cs.years_of_experience,
      created_at: cs.created_at,
      updated_at: cs.updated_at,
    }))
    .sort((a, b) => a.skill.name.localeCompare(b.skill.name));

  // 5. Distinct passed assessments count
  const passedAssessmentIds = new Set<string>();
  for (const ev of candidateEvidence) {
    passedAssessmentIds.add(ev.assessment_id);
  }

  // 6. Sanitized education, experience, and certification records
  const educations = Array.from(store.educations.values())
    .filter((e) => e.candidateProfileId === profile.id)
    .sort((a, b) => b.start_date.localeCompare(a.start_date))
    .map((e) => ({
      id: e.id,
      institution: e.institution,
      degree: e.degree,
      field_of_study: e.field_of_study,
      start_date: e.start_date,
      end_date: e.end_date,
      is_ongoing: e.is_ongoing,
      description: e.description,
    }));

  const experiences = Array.from(store.experiences.values())
    .filter((e) => e.candidateProfileId === profile.id)
    .sort((a, b) => b.start_date.localeCompare(a.start_date))
    .map((e) => ({
      id: e.id,
      company: e.company,
      position: e.position,
      employment_type: e.employment_type,
      start_date: e.start_date,
      end_date: e.end_date,
      is_current: e.is_current,
      description: e.description,
    }));

  const certifications = Array.from(store.certifications.values())
    .filter((c) => c.candidateProfileId === profile.id)
    .sort((a, b) => b.issue_date.localeCompare(a.issue_date))
    .map((c) => ({
      id: c.id,
      name: c.name,
      issuing_organization: c.issuing_organization,
      issue_date: c.issue_date,
      expiration_date: c.expiration_date,
      credential_url: c.credential_url,
    }));

  return {
    profile: {
      id: profile.id,
      candidate_id: user.id,
      first_name: user.first_name,
      last_name: user.last_name,
      headline: profile.headline,
      bio: profile.bio,
      location: profile.location,
      visibility: profile.visibility,
      availability_status: profile.availability_status,
      years_of_experience: profile.years_of_experience,
      github_url: profile.github_url,
      linkedin_url: profile.linkedin_url,
      portfolio_url: profile.portfolio_url,
    },
    summary: {
      total_skills: verifiedSkills.length + selfReportedSkills.length,
      verified_skills_count: verifiedSkills.length,
      self_reported_only_count: selfReportedSkills.length,
      total_evidence_count: candidateEvidence.length,
      passed_assessments_count: passedAssessmentIds.size,
    },
    verified_skills: verifiedSkills,
    self_reported_skills: selfReportedSkills,
    educations,
    experiences,
    certifications,
  };
}

export const employerRouter = Router();

// Gated with authentication and employer/admin RBAC
employerRouter.use(requireAuth, requireRole('EMPLOYER', 'ADMIN'));

/**
 * GET /api/v1/employer/candidates/
 *
 * Discovers and filters candidates with passing assessment evidence.
 * Excludes inactive candidates and candidates with PRIVATE visibility.
 */
employerRouter.get('/candidates/', (req: AuthenticatedRequest, res: Response) => {
  const query = req.query;

  // 1. Keyword search (name, headline, bio, location)
  const q = typeof query.q === 'string' ? query.q.trim().toLowerCase() : '';

  // 2. Skill IDs filter
  const requestedSkills =
    typeof query.skills === 'string'
      ? query.skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  // 3. Skill match mode: 'all' | 'any'
  let skillMatch: 'all' | 'any' = 'all';
  if (query.skill_match !== undefined) {
    const rawMatch = String(query.skill_match).trim().toLowerCase();
    if (rawMatch !== 'all' && rawMatch !== 'any') {
      res.status(400).json({
        skill_match: ['Invalid skill_match choice. Expected "all" or "any".'],
      });
      return;
    }
    skillMatch = rawMatch;
  }

  // 4. Availability status filter
  let availabilityFilter: AvailabilityStatus | null = null;
  if (query.availability !== undefined && query.availability !== '') {
    const rawAvail = String(query.availability).trim() as AvailabilityStatus;
    const validAvailabilities = new Set<AvailabilityStatus>([
      'OPEN_TO_OPPORTUNITIES',
      'ACTIVELY_LOOKING',
      'NOT_AVAILABLE',
    ]);
    if (!validAvailabilities.has(rawAvail)) {
      res.status(400).json({
        availability: ['Invalid availability status choice.'],
      });
      return;
    }
    availabilityFilter = rawAvail;
  }

  // 5. Minimum experience filter
  let minExperience: number | null = null;
  if (query.min_experience !== undefined && query.min_experience !== '') {
    const num = Number(query.min_experience);
    if (Number.isNaN(num) || num < 0) {
      res.status(400).json({
        min_experience: ['min_experience must be a non-negative number.'],
      });
      return;
    }
    minExperience = num;
  }

  // 6. Assessment difficulty evidence filter
  let difficultyFilter: AssessmentDifficulty | null = null;
  if (query.difficulty !== undefined && query.difficulty !== '') {
    const rawDiff = String(query.difficulty).trim().toUpperCase() as AssessmentDifficulty;
    const validDifficulties = new Set<AssessmentDifficulty>([
      'BEGINNER',
      'INTERMEDIATE',
      'ADVANCED',
      'EXPERT',
    ]);
    if (!validDifficulties.has(rawDiff)) {
      res.status(400).json({
        difficulty: ['Invalid difficulty choice.'],
      });
      return;
    }
    difficultyFilter = rawDiff;
  }

  // 7. Pagination
  let page = 1;
  if (query.page !== undefined) {
    const parsedPage = Number(query.page);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      res.status(400).json({
        page: ['page must be an integer >= 1.'],
      });
      return;
    }
    page = parsedPage;
  }

  let pageSize = 10;
  if (query.page_size !== undefined) {
    const parsedPageSize = Number(query.page_size);
    if (!Number.isInteger(parsedPageSize) || parsedPageSize < 1 || parsedPageSize > 50) {
      res.status(400).json({
        page_size: ['page_size must be an integer between 1 and 50.'],
      });
      return;
    }
    pageSize = parsedPageSize;
  }

  // 8. Find and filter candidates
  interface CandidateMatch {
    id: string;
    profile_id: string;
    first_name: string;
    last_name: string;
    headline: string;
    location: string;
    availability_status: AvailabilityStatus;
    years_of_experience: number | null;
    verified_skills_count: number;
    total_evidence_count: number;
    verified_skills: Array<{
      id: string;
      name: string;
      category: string;
      evidence_count: number;
      best_percentage: number;
      latest_verified_at: string;
    }>;
    github_url: string;
    linkedin_url: string;
    portfolio_url: string;
    latest_verified_at: string;
  }

  const matchedCandidates: CandidateMatch[] = [];

  for (const profile of store.profiles.values()) {
    // Exclude candidates with PRIVATE visibility
    if (profile.visibility === 'PRIVATE') {
      continue;
    }

    const user = store.users.get(profile.userId);
    // Exclude missing or inactive users, or non-candidates
    if (!user || !user.is_active || user.role !== 'CANDIDATE') {
      continue;
    }

    // Availability filter
    if (availabilityFilter !== null && profile.availability_status !== availabilityFilter) {
      continue;
    }

    // Minimum experience filter
    if (minExperience !== null) {
      if (profile.years_of_experience === null || profile.years_of_experience < minExperience) {
        continue;
      }
    }

    // Keyword search filter (first_name, last_name, full name, headline, location, bio)
    if (q) {
      const fullName = `${user.first_name} ${user.last_name}`.toLowerCase();
      const inName =
        user.first_name.toLowerCase().includes(q) ||
        user.last_name.toLowerCase().includes(q) ||
        fullName.includes(q);
      const inHeadline = profile.headline.toLowerCase().includes(q);
      const inLocation = profile.location.toLowerCase().includes(q);
      const inBio = profile.bio.toLowerCase().includes(q);

      if (!inName && !inHeadline && !inLocation && !inBio) {
        continue;
      }
    }

    // Gather verified assessment evidence from store.skillEvidence ONLY
    const candidateEvidence: SkillEvidenceRecord[] = [];
    const evidenceBySkillId = new Map<string, SkillEvidenceRecord[]>();
    for (const ev of store.skillEvidence.values()) {
      if (ev.candidate_id === user.id) {
        candidateEvidence.push(ev);
        const list = evidenceBySkillId.get(ev.skill_id) ?? [];
        list.push(ev);
        evidenceBySkillId.set(ev.skill_id, list);
      }
    }

    // Difficulty filter: candidate must have verified evidence from an assessment of that difficulty
    if (difficultyFilter !== null) {
      const hasDifficultyEvidence = candidateEvidence.some(
        (ev) => ev.assessment_difficulty === difficultyFilter,
      );
      if (!hasDifficultyEvidence) {
        continue;
      }
    }

    // Skill filter matching: evaluate against verified evidence only
    if (requestedSkills.length > 0) {
      if (skillMatch === 'all') {
        const hasAll = requestedSkills.every((reqSkill) => evidenceBySkillId.has(reqSkill));
        if (!hasAll) {
          continue;
        }
      } else {
        const hasAny = requestedSkills.some((reqSkill) => evidenceBySkillId.has(reqSkill));
        if (!hasAny) {
          continue;
        }
      }
    }

    // Build verified skills summary for the candidate card
    const verifiedSkillsList = Array.from(evidenceBySkillId.entries())
      .map(([skillId, items]) => {
        const skillMeta = serializeSkillMeta(skillId);
        const bestPercentage = items.reduce(
          (max, item) => (item.final_percentage > max ? item.final_percentage : max),
          0,
        );
        const sortedItems = [...items].sort((a, b) =>
          b.verified_at.localeCompare(a.verified_at),
        );

        return {
          id: skillMeta.id,
          name: skillMeta.name,
          category: skillMeta.category,
          evidence_count: items.length,
          best_percentage: bestPercentage,
          latest_verified_at: sortedItems[0]?.verified_at ?? '',
        };
      })
      .sort(
        (a, b) =>
          b.latest_verified_at.localeCompare(a.latest_verified_at) ||
          a.name.localeCompare(b.name),
      );

    const latestVerified = verifiedSkillsList[0]?.latest_verified_at ?? '';

    matchedCandidates.push({
      id: user.id,
      profile_id: profile.id,
      first_name: user.first_name,
      last_name: user.last_name,
      headline: profile.headline,
      location: profile.location,
      availability_status: profile.availability_status,
      years_of_experience: profile.years_of_experience,
      verified_skills_count: verifiedSkillsList.length,
      total_evidence_count: candidateEvidence.length,
      verified_skills: verifiedSkillsList,
      github_url: profile.github_url,
      linkedin_url: profile.linkedin_url,
      portfolio_url: profile.portfolio_url,
      latest_verified_at: latestVerified,
    });
  }

  // 9. Stable sorting: most verified skills first, then most evidence, then name
  matchedCandidates.sort((a, b) => {
    if (b.verified_skills_count !== a.verified_skills_count) {
      return b.verified_skills_count - a.verified_skills_count;
    }
    if (b.total_evidence_count !== a.total_evidence_count) {
      return b.total_evidence_count - a.total_evidence_count;
    }
    return (
      b.latest_verified_at.localeCompare(a.latest_verified_at) ||
      a.first_name.localeCompare(b.first_name)
    );
  });

  // 10. Paginate
  const count = matchedCandidates.length;
  const totalPages = Math.ceil(count / pageSize) || 1;
  const offset = (page - 1) * pageSize;
  const paginated = matchedCandidates.slice(offset, offset + pageSize);

  // Strip internal sorting fields from results
  const results = paginated.map((item) => ({
    id: item.id,
    profile_id: item.profile_id,
    first_name: item.first_name,
    last_name: item.last_name,
    headline: item.headline,
    location: item.location,
    availability_status: item.availability_status,
    years_of_experience: item.years_of_experience,
    verified_skills_count: item.verified_skills_count,
    total_evidence_count: item.total_evidence_count,
    verified_skills: item.verified_skills,
    github_url: item.github_url,
    linkedin_url: item.linkedin_url,
    portfolio_url: item.portfolio_url,
  }));

  res.status(200).json({
    count,
    page,
    page_size: pageSize,
    total_pages: totalPages,
    results,
  });
});

/**
 * GET /api/v1/employer/candidates/:id/passport/
 *
 * Returns a sanitized, read-only Skill Passport for an authorized employer.
 * Supports candidate lookup by either user UUID or profile UUID.
 * Returns 404 for nonexistent candidates, inactive candidates, or PRIVATE profiles.
 */
employerRouter.get(
  '/candidates/:id/passport/',
  (req: AuthenticatedRequest, res: Response) => {
    const rawId = String(req.params.id).trim();

    // 1. Try matching by user.id first
    let user = store.users.get(rawId);
    let profile: CandidateProfileRecord | undefined;

    if (user) {
      if (user.role !== 'CANDIDATE' || !user.is_active) {
        res.status(404).json({ detail: 'Candidate not found.' });
        return;
      }
      for (const p of store.profiles.values()) {
        if (p.userId === user.id) {
          profile = p;
          break;
        }
      }
    } else {
      // 2. Try matching by profile.id
      profile = store.profiles.get(rawId);
      if (profile) {
        user = store.users.get(profile.userId);
        if (!user || user.role !== 'CANDIDATE' || !user.is_active) {
          res.status(404).json({ detail: 'Candidate not found.' });
          return;
        }
      }
    }

    if (!user || !profile) {
      res.status(404).json({ detail: 'Candidate not found.' });
      return;
    }

    // 3. Strict privacy check: PRIVATE profiles return 404
    if (profile.visibility === 'PRIVATE') {
      res.status(404).json({ detail: 'Candidate not found.' });
      return;
    }

    // 4. Return sanitized passport
    res.status(200).json(buildEmployerCandidatePassport(user, profile));
  },
);
