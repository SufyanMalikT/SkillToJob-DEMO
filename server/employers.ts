import { randomUUID } from 'node:crypto';
import type { Response } from 'express';
import { Router } from 'express';
import { requireAuth, requireRole, type AuthenticatedRequest } from './auth.ts';
import {
  expireStaleAttempts,
  findEmployerProfileByEmployerId,
  findEmployerPipeline,
  nowIso,
  reconcileAllCandidateAssessments,
  store,
  type AssessmentDifficulty,
  type AvailabilityStatus,
  type CandidateProfileRecord,
  type CandidateSkillRecord,
  type EmployerProfileRecord,
  type EmployerShortlistRecord,
  type EmployerPipelineRecord,
  type EmployerPipelineAuditRecord,
  type EmployerRecruiterNoteRecord,
  type HiringStage,
  type HiringDecision,
  type SkillEvidenceRecord,
  type SkillRecord,
  type UserRecord,
} from './store.ts';

const COMPANY_PROFILE_MAX_LENGTHS = {
  company_name: 120,
  website_url: 255,
  industry: 100,
  company_size: 60,
  location: 120,
  description: 2000,
} as const;

type EmployerDiscoverySort =
  | 'verified_skills'
  | 'evidence_count'
  | 'recent_verified'
  | 'experience'
  | 'best_score';

const VALID_DISCOVERY_SORTS = new Set<EmployerDiscoverySort>([
  'verified_skills',
  'evidence_count',
  'recent_verified',
  'experience',
  'best_score',
]);

function isValidHttpUrl(value: string): boolean {
  if (/\s/.test(value)) {
    return false;
  }
  try {
    const parsed = new URL(value);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function computeCompanyProfileCompleteness(profile?: EmployerProfileRecord): {
  company_profile_completed: boolean;
  company_profile_completion_percentage: number;
} {
  if (!profile) {
    return {
      company_profile_completed: false,
      company_profile_completion_percentage: 0,
    };
  }

  const trackedFields = [
    profile.company_name,
    profile.website_url,
    profile.industry,
    profile.company_size,
    profile.location,
    profile.description,
  ];
  const filledCount = trackedFields.filter((val) => val.trim().length > 0).length;
  const percentage = Math.round((filledCount / trackedFields.length) * 100);

  return {
    company_profile_completed: filledCount === trackedFields.length,
    company_profile_completion_percentage: percentage,
  };
}

function serializeEmployerProfile(employerId: string, profile?: EmployerProfileRecord) {
  const completeness = computeCompanyProfileCompleteness(profile);
  return {
    id: profile?.id ?? null,
    employer_id: employerId,
    company_name: profile?.company_name ?? '',
    website_url: profile?.website_url ?? '',
    industry: profile?.industry ?? '',
    company_size: profile?.company_size ?? '',
    location: profile?.location ?? '',
    description: profile?.description ?? '',
    created_at: profile?.created_at ?? null,
    updated_at: profile?.updated_at ?? null,
    has_profile: Boolean(profile),
    ...completeness,
  };
}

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

function findProfileByUserId(userId: string): CandidateProfileRecord | undefined {
  for (const profile of store.profiles.values()) {
    if (profile.userId === userId) {
      return profile;
    }
  }
  return undefined;
}

function resolveCandidateById(rawId: string): {
  user: UserRecord | undefined;
  profile: CandidateProfileRecord | undefined;
} {
  const userById = store.users.get(rawId);
  if (userById) {
    return {
      user: userById,
      profile: findProfileByUserId(userById.id),
    };
  }

  const profileById = store.profiles.get(rawId);
  if (profileById) {
    return {
      user: store.users.get(profileById.userId),
      profile: profileById,
    };
  }

  return { user: undefined, profile: undefined };
}

function resolveEligibleCandidate(rawId: string): {
  user: UserRecord;
  profile: CandidateProfileRecord;
} | null {
  const { user, profile } = resolveCandidateById(rawId);
  if (
    !user ||
    !profile ||
    user.role !== 'CANDIDATE' ||
    !user.is_active ||
    profile.visibility === 'PRIVATE'
  ) {
    return null;
  }
  return { user, profile };
}

function countEmployerNotesForCandidate(employerId: string, candidateId: string): number {
  let count = 0;
  for (const note of store.employerRecruiterNotes.values()) {
    if (note.employer_id === employerId && note.candidate_id === candidateId) {
      count += 1;
    }
  }
  return count;
}

function findShortlistEntry(
  employerId: string,
  candidateId: string,
): EmployerShortlistRecord | undefined {
  for (const entry of store.shortlists.values()) {
    if (entry.employer_id === employerId && entry.candidate_id === candidateId) {
      return entry;
    }
  }
  return undefined;
}

function parsePaginationParams(
  query: AuthenticatedRequest['query'],
  res: Response,
): { page: number; pageSize: number } | null {
  let page = 1;
  if (query.page !== undefined) {
    const parsedPage = Number(query.page);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      res.status(400).json({
        page: ['page must be an integer >= 1.'],
      });
      return null;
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
      return null;
    }
    pageSize = parsedPageSize;
  }

  return { page, pageSize };
}

function buildVerifiedSkillsSummary(candidateId: string) {
  reconcileAllCandidateAssessments(candidateId);
  const candidateEvidence: SkillEvidenceRecord[] = [];
  const evidenceBySkillId = new Map<string, SkillEvidenceRecord[]>();

  for (const ev of store.skillEvidence.values()) {
    if (ev.candidate_id === candidateId) {
      candidateEvidence.push(ev);
      const list = evidenceBySkillId.get(ev.skill_id) ?? [];
      list.push(ev);
      evidenceBySkillId.set(ev.skill_id, list);
    }
  }

  const verifiedSkillsList = Array.from(evidenceBySkillId.entries())
    .map(([skillId, items]) => {
      const skillMeta = serializeSkillMeta(skillId);
      const bestPercentage = items.reduce(
        (max, item) => (item.final_percentage > max ? item.final_percentage : max),
        0,
      );
      const sortedItems = [...items].sort((a, b) => b.verified_at.localeCompare(a.verified_at));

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
        b.latest_verified_at.localeCompare(a.latest_verified_at) || a.name.localeCompare(b.name),
    );

  return {
    candidateEvidence,
    evidenceBySkillId,
    verifiedSkillsList,
  };
}

function buildSanitizedCandidateSummary(
  user: UserRecord,
  profile: CandidateProfileRecord,
  verifiedSkillsList = buildVerifiedSkillsSummary(user.id).verifiedSkillsList,
  totalEvidenceCount?: number,
) {
  const resolvedEvidenceCount =
    totalEvidenceCount ??
    verifiedSkillsList.reduce((sum, skill) => sum + skill.evidence_count, 0);

  return {
    id: user.id,
    profile_id: profile.id,
    first_name: user.first_name,
    last_name: user.last_name,
    headline: profile.headline,
    location: profile.location,
    availability_status: profile.availability_status,
    years_of_experience: profile.years_of_experience,
    verified_skills_count: verifiedSkillsList.length,
    total_evidence_count: resolvedEvidenceCount,
    verified_skills: verifiedSkillsList,
    github_url: profile.github_url,
    linkedin_url: profile.linkedin_url,
    portfolio_url: profile.portfolio_url,
  };
}

export function buildEmployerCandidatePassport(
  user: UserRecord,
  profile: CandidateProfileRecord,
) {
  reconcileAllCandidateAssessments(user.id);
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
 * GET /api/v1/employer/profile/
 *
 * Returns the authenticated EMPLOYER's company profile (or empty defaults if not yet created).
 */
employerRouter.get(
  '/profile/',
  requireRole('EMPLOYER'),
  (req: AuthenticatedRequest, res: Response) => {
    const employerId = req.user!.id;
    const profile = findEmployerProfileByEmployerId(employerId);
    res.status(200).json(serializeEmployerProfile(employerId, profile));
  },
);

/**
 * PUT /api/v1/employer/profile/
 *
 * Creates or updates the authenticated EMPLOYER's company profile.
 * Never trusts client-supplied employer IDs.
 */
employerRouter.put(
  '/profile/',
  requireRole('EMPLOYER'),
  (req: AuthenticatedRequest, res: Response) => {
    const rawBody = req.body;
    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      res.status(400).json({ detail: 'Request body must be a JSON object.' });
      return;
    }

    const body = rawBody as Record<string, unknown>;
    const errors: Record<string, string[]> = {};

    const extractStringField = (
      field: keyof typeof COMPANY_PROFILE_MAX_LENGTHS,
      label: string,
      required = false,
    ): string => {
      const raw = body[field];
      if (raw === undefined || raw === null) {
        if (required) {
          errors[field] = [`${label} is required.`];
        }
        return '';
      }
      if (typeof raw !== 'string') {
        errors[field] = [`${label} must be a string.`];
        return '';
      }
      const trimmed = raw.trim();
      if (required && !trimmed) {
        errors[field] = [`${label} cannot be blank.`];
        return '';
      }
      const maxLen = COMPANY_PROFILE_MAX_LENGTHS[field];
      if (trimmed.length > maxLen) {
        errors[field] = [`${label} cannot exceed ${maxLen} characters.`];
        return '';
      }
      return trimmed;
    };

    const companyName = extractStringField('company_name', 'Company name', true);
    const websiteUrl = extractStringField('website_url', 'Website URL');
    const industry = extractStringField('industry', 'Industry');
    const companySize = extractStringField('company_size', 'Company size');
    const location = extractStringField('location', 'Location');
    const description = extractStringField('description', 'Description');

    if (!errors.website_url && websiteUrl !== '' && !isValidHttpUrl(websiteUrl)) {
      errors.website_url = ['Enter a valid URL starting with http:// or https://.'];
    }

    if (Object.keys(errors).length > 0) {
      res.status(400).json(errors);
      return;
    }

    const employerId = req.user!.id;
    const existing = findEmployerProfileByEmployerId(employerId);
    const ts = nowIso();

    if (!existing) {
      const created: EmployerProfileRecord = {
        id: randomUUID(),
        employer_id: employerId,
        company_name: companyName,
        website_url: websiteUrl,
        industry,
        company_size: companySize,
        location,
        description,
        created_at: ts,
        updated_at: ts,
      };
      store.employerProfiles.set(created.id, created);
      res.status(201).json(serializeEmployerProfile(employerId, created));
      return;
    }

    existing.company_name = companyName;
    existing.website_url = websiteUrl;
    existing.industry = industry;
    existing.company_size = companySize;
    existing.location = location;
    existing.description = description;
    existing.updated_at = ts;

    res.status(200).json(serializeEmployerProfile(employerId, existing));
  },
);

/**
 * GET /api/v1/employer/dashboard/
 *
 * Returns live server-calculated dashboard metrics for the authenticated EMPLOYER.
 */
employerRouter.get(
  '/dashboard/',
  requireRole('EMPLOYER'),
  (req: AuthenticatedRequest, res: Response) => {
    expireStaleAttempts();
    const employerId = req.user!.id;
    const companyProfile = findEmployerProfileByEmployerId(employerId);
    const completeness = computeCompanyProfileCompleteness(companyProfile);

    let shortlistCount = 0;
    for (const entry of store.shortlists.values()) {
      if (entry.employer_id !== employerId) {
        continue;
      }
      const user = store.users.get(entry.candidate_id);
      if (!user || !user.is_active || user.role !== 'CANDIDATE') {
        continue;
      }
      const profile = findProfileByUserId(user.id);
      if (!profile || profile.visibility === 'PRIVATE') {
        continue;
      }
      shortlistCount += 1;
    }

    let availableVerifiedCandidateCount = 0;
    for (const profile of store.profiles.values()) {
      if (profile.visibility === 'PRIVATE') {
        continue;
      }
      const user = store.users.get(profile.userId);
      if (!user || !user.is_active || user.role !== 'CANDIDATE') {
        continue;
      }
      const { verifiedSkillsList } = buildVerifiedSkillsSummary(user.id);
      if (verifiedSkillsList.length > 0) {
        availableVerifiedCandidateCount += 1;
      }
    }

    let pipelineCount = 0;
    let activePipelineCount = 0;
    let hiredCount = 0;
    let rejectedCount = 0;

    for (const record of store.employerPipelines.values()) {
      if (record.employer_id !== employerId) {
        continue;
      }
      const user = store.users.get(record.candidate_id);
      if (!user || !user.is_active || user.role !== 'CANDIDATE') {
        continue;
      }
      const profile = findProfileByUserId(user.id);
      if (!profile || profile.visibility === 'PRIVATE') {
        continue;
      }
      pipelineCount += 1;
      if (record.stage === 'HIRED') {
        hiredCount += 1;
      } else if (record.stage === 'REJECTED') {
        rejectedCount += 1;
      } else {
        activePipelineCount += 1;
      }
    }

    res.status(200).json({
      ...completeness,
      has_company_profile: Boolean(companyProfile),
      company_name: companyProfile?.company_name ?? '',
      shortlist_count: shortlistCount,
      available_verified_candidate_count: availableVerifiedCandidateCount,
      pipeline_count: pipelineCount,
      active_pipeline_count: activePipelineCount,
      hired_count: hiredCount,
      rejected_count: rejectedCount,
    });
  },
);

/**
 * GET /api/v1/employer/candidates/
 *
 * Discovers and filters candidates with optional verified-only filtering and sorting.
 * Excludes inactive candidates and candidates with PRIVATE visibility.
 */
employerRouter.get('/candidates/', (req: AuthenticatedRequest, res: Response) => {
  expireStaleAttempts();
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
  const rawMinExperience =
    typeof query.min_experience === 'string'
      ? query.min_experience.trim()
      : query.min_experience;
  if (rawMinExperience !== undefined && rawMinExperience !== '') {
    const num = Number(rawMinExperience);
    if (!Number.isFinite(num) || num < 0) {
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

  // 7. Verified-only filter
  let verifiedOnly = false;
  if (query.verified_only !== undefined && query.verified_only !== '') {
    const rawVerifiedOnly = String(query.verified_only).trim().toLowerCase();
    if (rawVerifiedOnly !== 'true' && rawVerifiedOnly !== 'false') {
      res.status(400).json({
        verified_only: ['Invalid verified_only value. Expected "true" or "false".'],
      });
      return;
    }
    verifiedOnly = rawVerifiedOnly === 'true';
  }

  // 8. Sort parameter
  let sortBy: EmployerDiscoverySort = 'verified_skills';
  if (query.sort !== undefined && query.sort !== '') {
    const rawSort = String(query.sort).trim().toLowerCase() as EmployerDiscoverySort;
    if (!VALID_DISCOVERY_SORTS.has(rawSort)) {
      res.status(400).json({
        sort: [
          'Invalid sort choice. Must be one of: verified_skills, evidence_count, recent_verified, experience, best_score.',
        ],
      });
      return;
    }
    sortBy = rawSort;
  }

  // 9. Pagination
  const pagination = parsePaginationParams(query, res);
  if (!pagination) {
    return;
  }
  const { page, pageSize } = pagination;

  // 10. Find and filter candidates
  const shortlistedCandidateIds = new Set<string>();
  if (req.user!.role === 'EMPLOYER') {
    for (const entry of store.shortlists.values()) {
      if (entry.employer_id === req.user!.id) {
        shortlistedCandidateIds.add(entry.candidate_id);
      }
    }
  }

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
    best_verified_percentage: number | null;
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
    const { candidateEvidence, evidenceBySkillId, verifiedSkillsList } =
      buildVerifiedSkillsSummary(user.id);

    // Verified-only filter
    if (verifiedOnly && verifiedSkillsList.length === 0) {
      continue;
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

    const latestVerified = verifiedSkillsList[0]?.latest_verified_at ?? '';
    const bestVerifiedPercentage =
      candidateEvidence.length > 0
        ? candidateEvidence.reduce(
            (max, ev) => (ev.final_percentage > max ? ev.final_percentage : max),
            0,
          )
        : null;

    matchedCandidates.push({
      ...buildSanitizedCandidateSummary(
        user,
        profile,
        verifiedSkillsList,
        candidateEvidence.length,
      ),
      latest_verified_at: latestVerified,
      best_verified_percentage: bestVerifiedPercentage,
    });
  }

  // 11. Deterministic sorting with stable tie-breakers
  const compareVerifiedTimestampDesc = (aVal: string, bVal: string): number => {
    const hasA = aVal.length > 0;
    const hasB = bVal.length > 0;
    if (hasA !== hasB) {
      return hasB ? 1 : -1;
    }
    if (!hasA && !hasB) {
      return 0;
    }
    const timeA = Date.parse(aVal);
    const timeB = Date.parse(bVal);
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeB !== timeA) {
      return timeB - timeA;
    }
    return bVal.localeCompare(aVal);
  };

  const compareTieBreakers = (a: CandidateMatch, b: CandidateMatch): number => {
    return (
      b.verified_skills_count - a.verified_skills_count ||
      b.total_evidence_count - a.total_evidence_count ||
      compareVerifiedTimestampDesc(a.latest_verified_at, b.latest_verified_at) ||
      a.first_name.localeCompare(b.first_name) ||
      a.last_name.localeCompare(b.last_name) ||
      a.id.localeCompare(b.id)
    );
  };

  matchedCandidates.sort((a, b) => {
    switch (sortBy) {
      case 'evidence_count':
        if (b.total_evidence_count !== a.total_evidence_count) {
          return b.total_evidence_count - a.total_evidence_count;
        }
        return compareTieBreakers(a, b);
      case 'recent_verified': {
        const recencyDiff = compareVerifiedTimestampDesc(
          a.latest_verified_at,
          b.latest_verified_at,
        );
        if (recencyDiff !== 0) {
          return recencyDiff;
        }
        return compareTieBreakers(a, b);
      }
      case 'experience': {
        const hasExpA = a.years_of_experience !== null;
        const hasExpB = b.years_of_experience !== null;
        if (hasExpA !== hasExpB) {
          return hasExpB ? 1 : -1;
        }
        if (
          a.years_of_experience !== null &&
          b.years_of_experience !== null &&
          b.years_of_experience !== a.years_of_experience
        ) {
          return b.years_of_experience - a.years_of_experience;
        }
        return compareTieBreakers(a, b);
      }
      case 'best_score': {
        const scoreA = a.best_verified_percentage ?? -1;
        const scoreB = b.best_verified_percentage ?? -1;
        if (scoreB !== scoreA) {
          return scoreB - scoreA;
        }
        return compareTieBreakers(a, b);
      }
      case 'verified_skills':
      default:
        return compareTieBreakers(a, b);
    }
  });

  // 12. Paginate
  const count = matchedCandidates.length;
  const totalPages = Math.ceil(count / pageSize) || 1;
  const offset = (page - 1) * pageSize;
  const paginated = matchedCandidates.slice(offset, offset + pageSize);

  // Strip internal sorting fields from results and attach employer shortlist status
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
    is_shortlisted: shortlistedCandidateIds.has(item.id),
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
 * GET /api/v1/employer/shortlist/
 *
 * Lists visible shortlisted candidates owned by the authenticated EMPLOYER.
 * Excludes missing, inactive, non-candidate, and PRIVATE candidates before pagination.
 */
employerRouter.get(
  '/shortlist/',
  requireRole('EMPLOYER'),
  (req: AuthenticatedRequest, res: Response) => {
    expireStaleAttempts();
    const pagination = parsePaginationParams(req.query, res);
    if (!pagination) {
      return;
    }
    const { page, pageSize } = pagination;
    const employerId = req.user!.id;

    // Preserve insertion index so back-to-back mutations in the same ms still sort newest-first
    const ownedEntries: Array<{ entry: EmployerShortlistRecord; order: number }> = [];
    let index = 0;
    for (const entry of store.shortlists.values()) {
      if (entry.employer_id === employerId) {
        ownedEntries.push({ entry, order: index });
      }
      index += 1;
    }

    ownedEntries.sort(
      (a, b) =>
        b.entry.created_at.localeCompare(a.entry.created_at) || b.order - a.order,
    );

    const visibleItems: Array<
      ReturnType<typeof buildSanitizedCandidateSummary> & {
        is_shortlisted: true;
        shortlisted_at: string;
      }
    > = [];

    for (const { entry } of ownedEntries) {
      const user = store.users.get(entry.candidate_id);
      if (!user || !user.is_active || user.role !== 'CANDIDATE') {
        continue;
      }
      const profile = findProfileByUserId(user.id);
      if (!profile || profile.visibility === 'PRIVATE') {
        continue;
      }

      visibleItems.push({
        ...buildSanitizedCandidateSummary(user, profile),
        is_shortlisted: true,
        shortlisted_at: entry.created_at,
      });
    }

    const count = visibleItems.length;
    const totalPages = Math.ceil(count / pageSize) || 1;
    const offset = (page - 1) * pageSize;
    const results = visibleItems.slice(offset, offset + pageSize);

    res.status(200).json({
      count,
      page,
      page_size: pageSize,
      total_pages: totalPages,
      results,
    });
  },
);

/**
 * POST /api/v1/employer/shortlist/:candidateId/
 *
 * Adds a visible active candidate to the authenticated EMPLOYER's shortlist.
 */
employerRouter.post(
  '/shortlist/:candidateId/',
  requireRole('EMPLOYER'),
  (req: AuthenticatedRequest, res: Response) => {
    const rawId = String(req.params.candidateId).trim();
    const eligible = resolveEligibleCandidate(rawId);

    if (!eligible) {
      res.status(404).json({ detail: 'Candidate not found.' });
      return;
    }
    const { user, profile } = eligible;

    const employerId = req.user!.id;
    if (findShortlistEntry(employerId, user.id)) {
      res.status(400).json({ detail: 'Candidate is already in your shortlist.' });
      return;
    }

    const record: EmployerShortlistRecord = {
      id: randomUUID(),
      employer_id: employerId,
      candidate_id: user.id,
      created_at: nowIso(),
    };
    store.shortlists.set(record.id, record);
    getOrCreatePipelineRecord(employerId, user.id);

    res.status(201).json({
      id: record.id,
      candidate_id: record.candidate_id,
      profile_id: profile.id,
      created_at: record.created_at,
    });
  },
);

const VALID_STAGES = new Set<HiringStage>([
  'SHORTLISTED',
  'SCREENING',
  'INTERVIEW',
  'OFFER',
  'HIRED',
  'REJECTED',
]);

const ALLOWED_STAGE_TRANSITIONS: Record<HiringStage, ReadonlySet<HiringStage>> = {
  SHORTLISTED: new Set<HiringStage>(['SCREENING', 'REJECTED']),
  SCREENING: new Set<HiringStage>(['INTERVIEW', 'REJECTED']),
  INTERVIEW: new Set<HiringStage>(['OFFER', 'REJECTED']),
  OFFER: new Set<HiringStage>(['HIRED', 'REJECTED']),
  HIRED: new Set<HiringStage>(),
  REJECTED: new Set<HiringStage>(),
};

function getOrCreatePipelineRecord(
  employerId: string,
  candidateId: string,
): EmployerPipelineRecord {
  let record = findEmployerPipeline(employerId, candidateId);
  if (!record) {
    const ts = nowIso();
    record = {
      id: randomUUID(),
      employer_id: employerId,
      candidate_id: candidateId,
      stage: 'SHORTLISTED',
      decision: null,
      decision_reason: null,
      decision_at: null,
      stage_updated_at: ts,
      created_at: ts,
      updated_at: ts,
    };
    store.employerPipelines.set(record.id, record);

    const audit: EmployerPipelineAuditRecord = {
      id: randomUUID(),
      pipeline_id: record.id,
      employer_id: employerId,
      candidate_id: candidateId,
      from_stage: null,
      to_stage: 'SHORTLISTED',
      decision: null,
      decision_reason: null,
      recorded_at: ts,
    };
    store.employerPipelineAudits.set(audit.id, audit);
  }
  return record;
}

/**
 * GET /api/v1/employer/pipeline/
 *
 * Lists hiring pipeline records owned by the authenticated EMPLOYER.
 * Supports filtering by stage and keyword search on candidate name/headline/location/bio.
 */
employerRouter.get(
  '/pipeline/',
  requireRole('EMPLOYER'),
  (req: AuthenticatedRequest, res: Response) => {
    expireStaleAttempts();
    const pagination = parsePaginationParams(req.query, res);
    if (!pagination) {
      return;
    }
    const { page, pageSize } = pagination;
    const employerId = req.user!.id;
    const query = req.query;

    let stageFilter: HiringStage | null = null;
    if (query.stage !== undefined && query.stage !== '') {
      const raw = String(query.stage).trim().toUpperCase() as HiringStage;
      if (VALID_STAGES.has(raw)) {
        stageFilter = raw;
      }
    }

    const q = typeof query.q === 'string' ? query.q.trim().toLowerCase() : '';

    const ownedRecords: Array<{ rec: EmployerPipelineRecord; order: number }> = [];
    let index = 0;
    for (const rec of store.employerPipelines.values()) {
      if (rec.employer_id === employerId) {
        ownedRecords.push({ rec, order: index });
      }
      index += 1;
    }

    ownedRecords.sort(
      (a, b) =>
        b.rec.stage_updated_at.localeCompare(a.rec.stage_updated_at) || b.order - a.order,
    );

    const results: Array<
      EmployerPipelineRecord & {
        candidate_summary: ReturnType<typeof buildSanitizedCandidateSummary>;
        notes_count: number;
        is_shortlisted: boolean;
      }
    > = [];

    for (const { rec } of ownedRecords) {
      const user = store.users.get(rec.candidate_id);
      if (!user || !user.is_active || user.role !== 'CANDIDATE') {
        continue;
      }
      const profile = findProfileByUserId(user.id);
      if (!profile || profile.visibility === 'PRIVATE') {
        continue;
      }

      if (stageFilter !== null && rec.stage !== stageFilter) {
        continue;
      }

      if (q) {
        const fullName = `${user.first_name} ${user.last_name}`.toLowerCase();
        const inName =
          fullName.includes(q) ||
          user.first_name.toLowerCase().includes(q) ||
          user.last_name.toLowerCase().includes(q);
        const inHeadline = profile.headline.toLowerCase().includes(q);
        const inLocation = profile.location.toLowerCase().includes(q);
        const inBio = profile.bio.toLowerCase().includes(q);
        if (!inName && !inHeadline && !inLocation && !inBio) {
          continue;
        }
      }

      results.push({
        ...rec,
        candidate_summary: buildSanitizedCandidateSummary(user, profile),
        notes_count: countEmployerNotesForCandidate(employerId, user.id),
        is_shortlisted: Boolean(findShortlistEntry(employerId, user.id)),
      });
    }

    const count = results.length;
    const totalPages = Math.ceil(count / pageSize) || 1;
    const offset = (page - 1) * pageSize;
    const paginated = results.slice(offset, offset + pageSize);

    res.status(200).json({
      count,
      page,
      page_size: pageSize,
      total_pages: totalPages,
      results: paginated,
    });
  },
);

/**
 * GET /api/v1/employer/pipeline/:candidateId/
 *
 * Returns an existing employer-owned pipeline record for an eligible candidate.
 * Never creates pipeline records.
 */
employerRouter.get(
  '/pipeline/:candidateId/',
  requireRole('EMPLOYER'),
  (req: AuthenticatedRequest, res: Response) => {
    const rawId = String(req.params.candidateId).trim();
    const eligible = resolveEligibleCandidate(rawId);
    if (!eligible) {
      res.status(404).json({ detail: 'Candidate not found.' });
      return;
    }
    const { user, profile } = eligible;

    const employerId = req.user!.id;
    const record = findEmployerPipeline(employerId, user.id);
    if (!record) {
      res.status(404).json({ detail: 'Pipeline record not found.' });
      return;
    }

    res.status(200).json({
      ...record,
      candidate_summary: buildSanitizedCandidateSummary(user, profile),
      notes_count: countEmployerNotesForCandidate(employerId, user.id),
      is_shortlisted: Boolean(findShortlistEntry(employerId, user.id)),
    });
  },
);

/**
 * PATCH /api/v1/employer/pipeline/:candidateId/stage/
 *
 * Transitions an existing employer-owned pipeline record according to ALLOWED_STAGE_TRANSITIONS.
 * Never creates pipeline records.
 */
employerRouter.patch(
  '/pipeline/:candidateId/stage/',
  requireRole('EMPLOYER'),
  (req: AuthenticatedRequest, res: Response) => {
    const rawId = String(req.params.candidateId).trim();
    const eligible = resolveEligibleCandidate(rawId);
    if (!eligible) {
      res.status(404).json({ detail: 'Candidate not found.' });
      return;
    }
    const { user, profile } = eligible;

    const employerId = req.user!.id;
    const record = findEmployerPipeline(employerId, user.id);
    if (!record) {
      res.status(404).json({ detail: 'Pipeline record not found.' });
      return;
    }

    const rawBody = req.body;
    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      res.status(400).json({ detail: 'Request body must be a JSON object.' });
      return;
    }

    const body = rawBody as Record<string, unknown>;
    const rawStage = body.stage;
    if (typeof rawStage !== 'string' || !VALID_STAGES.has(rawStage as HiringStage)) {
      res.status(400).json({ stage: ['Invalid hiring stage choice.'] });
      return;
    }
    const toStage = rawStage as HiringStage;

    // Validate decision_reason if supplied
    let reason: string | null = null;
    if (body.decision_reason !== undefined && body.decision_reason !== null) {
      if (typeof body.decision_reason !== 'string') {
        res.status(400).json({ decision_reason: ['Decision reason must be a string.'] });
        return;
      }
      const trimmedReason = body.decision_reason.trim();
      if (trimmedReason.length > 2000) {
        res.status(400).json({
          decision_reason: ['Decision reason cannot exceed 2000 characters.'],
        });
        return;
      }
      reason = trimmedReason || null;
    }

    // Validate optional explicit decision field against target stage to reject contradictions
    if (body.decision !== undefined && body.decision !== null) {
      if (body.decision !== 'HIRED' && body.decision !== 'REJECTED') {
        res.status(400).json({ decision: ['Invalid hiring decision choice.'] });
        return;
      }
      if (toStage === 'HIRED' && body.decision !== 'HIRED') {
        res.status(400).json({
          decision: ['Contradictory hiring decision: HIRED stage requires HIRED decision.'],
        });
        return;
      }
      if (toStage === 'REJECTED' && body.decision !== 'REJECTED') {
        res.status(400).json({
          decision: ['Contradictory hiring decision: REJECTED stage requires REJECTED decision.'],
        });
        return;
      }
      if (toStage !== 'HIRED' && toStage !== 'REJECTED') {
        res.status(400).json({
          decision: ['Contradictory hiring decision: decision can only be recorded for HIRED or REJECTED stages.'],
        });
        return;
      }
    }

    // Enforce terminal state immutability before same-stage or transition checks
    if (record.stage === 'HIRED' || record.stage === 'REJECTED') {
      res.status(400).json({
        detail:
          'Cannot change stage of a candidate who has reached a terminal decision (HIRED or REJECTED).',
      });
      return;
    }

    // Defensive check against contradictory stored decision
    if (record.decision !== null) {
      res.status(400).json({
        detail: 'Cannot change stage when a hiring decision has already been recorded.',
      });
      return;
    }

    // Idempotent duplicate request on non-terminal stage: return current record without new audit event
    if (toStage === record.stage) {
      res.status(200).json({
        ...record,
        candidate_summary: buildSanitizedCandidateSummary(user, profile),
        notes_count: countEmployerNotesForCandidate(employerId, user.id),
        is_shortlisted: Boolean(findShortlistEntry(employerId, user.id)),
      });
      return;
    }

    // Enforce explicit stage transition matrix
    if (!ALLOWED_STAGE_TRANSITIONS[record.stage].has(toStage)) {
      res.status(400).json({
        detail: `Invalid stage transition from ${record.stage} to ${toStage}.`,
        stage: [`Cannot transition from ${record.stage} to ${toStage}.`],
      });
      return;
    }

    const fromStage = record.stage;
    const ts = nowIso();
    const isTerminal = toStage === 'HIRED' || toStage === 'REJECTED';
    const decision: HiringDecision = isTerminal
      ? toStage === 'HIRED'
        ? 'HIRED'
        : 'REJECTED'
      : null;

    record.stage = toStage;
    record.decision = decision;
    if (isTerminal) {
      record.decision_reason = reason;
      record.decision_at = ts;
    } else if (reason !== null) {
      record.decision_reason = reason;
    }
    record.stage_updated_at = ts;
    record.updated_at = ts;

    const audit: EmployerPipelineAuditRecord = {
      id: randomUUID(),
      pipeline_id: record.id,
      employer_id: employerId,
      candidate_id: user.id,
      from_stage: fromStage,
      to_stage: toStage,
      decision: record.decision,
      decision_reason: record.decision_reason,
      recorded_at: ts,
    };
    store.employerPipelineAudits.set(audit.id, audit);

    res.status(200).json({
      ...record,
      candidate_summary: buildSanitizedCandidateSummary(user, profile),
      notes_count: countEmployerNotesForCandidate(employerId, user.id),
      is_shortlisted: Boolean(findShortlistEntry(employerId, user.id)),
    });
  },
);

/**
 * GET /api/v1/employer/pipeline/:candidateId/history/
 *
 * Returns audit history for an existing employer-owned pipeline record.
 */
employerRouter.get(
  '/pipeline/:candidateId/history/',
  requireRole('EMPLOYER'),
  (req: AuthenticatedRequest, res: Response) => {
    const rawId = String(req.params.candidateId).trim();
    const eligible = resolveEligibleCandidate(rawId);
    if (!eligible) {
      res.status(404).json({ detail: 'Candidate not found.' });
      return;
    }
    const { user } = eligible;
    const employerId = req.user!.id;
    const record = findEmployerPipeline(employerId, user.id);
    if (!record) {
      res.status(404).json({ detail: 'Pipeline record not found.' });
      return;
    }

    const auditsWithOrder: Array<{ audit: EmployerPipelineAuditRecord; order: number }> = [];
    let index = 0;
    for (const audit of store.employerPipelineAudits.values()) {
      if (
        audit.employer_id === employerId &&
        audit.candidate_id === user.id &&
        audit.pipeline_id === record.id
      ) {
        auditsWithOrder.push({ audit, order: index });
      }
      index += 1;
    }

    auditsWithOrder.sort(
      (a, b) =>
        b.audit.recorded_at.localeCompare(a.audit.recorded_at) || b.order - a.order,
    );
    const audits = auditsWithOrder.map((entry) => entry.audit);

    res.status(200).json({
      count: audits.length,
      results: audits,
    });
  },
);

/**
 * GET /api/v1/employer/pipeline/:candidateId/notes/
 *
 * Lists recruiter-private notes for an existing employer-owned pipeline record.
 */
employerRouter.get(
  '/pipeline/:candidateId/notes/',
  requireRole('EMPLOYER'),
  (req: AuthenticatedRequest, res: Response) => {
    const rawId = String(req.params.candidateId).trim();
    const eligible = resolveEligibleCandidate(rawId);
    if (!eligible) {
      res.status(404).json({ detail: 'Candidate not found.' });
      return;
    }
    const { user } = eligible;
    const employerId = req.user!.id;
    const record = findEmployerPipeline(employerId, user.id);
    if (!record) {
      res.status(404).json({ detail: 'Pipeline record not found.' });
      return;
    }

    const notesWithOrder: Array<{ note: EmployerRecruiterNoteRecord; order: number }> = [];
    let index = 0;
    for (const note of store.employerRecruiterNotes.values()) {
      if (note.employer_id === employerId && note.candidate_id === user.id) {
        notesWithOrder.push({ note, order: index });
      }
      index += 1;
    }

    notesWithOrder.sort(
      (a, b) => b.note.created_at.localeCompare(a.note.created_at) || b.order - a.order,
    );
    const notes = notesWithOrder.map((entry) => entry.note);

    res.status(200).json({
      count: notes.length,
      results: notes,
    });
  },
);

/**
 * POST /api/v1/employer/pipeline/:candidateId/notes/
 *
 * Creates a recruiter-private note for an existing employer-owned pipeline record.
 * Never creates pipeline records.
 */
employerRouter.post(
  '/pipeline/:candidateId/notes/',
  requireRole('EMPLOYER'),
  (req: AuthenticatedRequest, res: Response) => {
    const rawId = String(req.params.candidateId).trim();
    const eligible = resolveEligibleCandidate(rawId);
    if (!eligible) {
      res.status(404).json({ detail: 'Candidate not found.' });
      return;
    }
    const { user } = eligible;

    const employerId = req.user!.id;
    const record = findEmployerPipeline(employerId, user.id);
    if (!record) {
      res.status(404).json({ detail: 'Pipeline record not found.' });
      return;
    }

    const rawBody = req.body;
    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      res.status(400).json({ detail: 'Request body must be a JSON object.' });
      return;
    }

    const body = rawBody as Record<string, unknown>;
    const contentRaw = body.content;
    if (typeof contentRaw !== 'string' || !contentRaw.trim()) {
      res.status(400).json({ content: ['Note content cannot be blank.'] });
      return;
    }
    const content = contentRaw.trim();
    if (content.length > 2000) {
      res.status(400).json({ content: ['Note content cannot exceed 2000 characters.'] });
      return;
    }

    const ts = nowIso();
    const note: EmployerRecruiterNoteRecord = {
      id: randomUUID(),
      employer_id: employerId,
      candidate_id: user.id,
      content,
      created_at: ts,
      updated_at: ts,
    };
    store.employerRecruiterNotes.set(note.id, note);

    res.status(201).json(note);
  },
);

/**
 * PATCH /api/v1/employer/pipeline/:candidateId/notes/:noteId/
 *
 * Updates a recruiter-private note owned by the authenticated employer and matching the route candidate.
 */
employerRouter.patch(
  '/pipeline/:candidateId/notes/:noteId/',
  requireRole('EMPLOYER'),
  (req: AuthenticatedRequest, res: Response) => {
    const rawId = String(req.params.candidateId).trim();
    const eligible = resolveEligibleCandidate(rawId);
    if (!eligible) {
      res.status(404).json({ detail: 'Candidate not found.' });
      return;
    }
    const { user } = eligible;

    const employerId = req.user!.id;
    const record = findEmployerPipeline(employerId, user.id);
    if (!record) {
      res.status(404).json({ detail: 'Pipeline record not found.' });
      return;
    }

    const noteId = String(req.params.noteId).trim();
    const note = store.employerRecruiterNotes.get(noteId);

    if (!note || note.employer_id !== employerId || note.candidate_id !== user.id) {
      res.status(404).json({ detail: 'Note not found.' });
      return;
    }

    const rawBody = req.body;
    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      res.status(400).json({ detail: 'Request body must be a JSON object.' });
      return;
    }

    const body = rawBody as Record<string, unknown>;
    const contentRaw = body.content;
    if (typeof contentRaw !== 'string' || !contentRaw.trim()) {
      res.status(400).json({ content: ['Note content cannot be blank.'] });
      return;
    }
    const content = contentRaw.trim();
    if (content.length > 2000) {
      res.status(400).json({ content: ['Note content cannot exceed 2000 characters.'] });
      return;
    }

    note.content = content;
    note.updated_at = nowIso();

    res.status(200).json(note);
  },
);

/**
 * DELETE /api/v1/employer/pipeline/:candidateId/notes/:noteId/
 *
 * Deletes a recruiter-private note owned by the authenticated employer and matching the route candidate.
 */
employerRouter.delete(
  '/pipeline/:candidateId/notes/:noteId/',
  requireRole('EMPLOYER'),
  (req: AuthenticatedRequest, res: Response) => {
    const rawId = String(req.params.candidateId).trim();
    const eligible = resolveEligibleCandidate(rawId);
    if (!eligible) {
      res.status(404).json({ detail: 'Candidate not found.' });
      return;
    }
    const { user } = eligible;

    const employerId = req.user!.id;
    const record = findEmployerPipeline(employerId, user.id);
    if (!record) {
      res.status(404).json({ detail: 'Pipeline record not found.' });
      return;
    }

    const noteId = String(req.params.noteId).trim();
    const note = store.employerRecruiterNotes.get(noteId);

    if (!note || note.employer_id !== employerId || note.candidate_id !== user.id) {
      res.status(404).json({ detail: 'Note not found.' });
      return;
    }

    store.employerRecruiterNotes.delete(note.id);
    res.status(204).send();
  },
);

/**
 * DELETE /api/v1/employer/shortlist/:candidateId/
 *
 * Removes a candidate from the authenticated EMPLOYER's shortlist.
 * Permitted even if the candidate later became PRIVATE or inactive.
 */
employerRouter.delete(
  '/shortlist/:candidateId/',
  requireRole('EMPLOYER'),
  (req: AuthenticatedRequest, res: Response) => {
    const rawId = String(req.params.candidateId).trim();
    const { user } = resolveCandidateById(rawId);
    const canonicalCandidateId = user ? user.id : rawId;

    const entry = findShortlistEntry(req.user!.id, canonicalCandidateId);
    if (!entry) {
      res.status(404).json({ detail: 'Shortlist entry not found.' });
      return;
    }

    store.shortlists.delete(entry.id);
    res.status(204).send();
  },
);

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
    const eligible = resolveEligibleCandidate(rawId);

    if (!eligible) {
      res.status(404).json({ detail: 'Candidate not found.' });
      return;
    }
    const { user, profile } = eligible;

    // Return sanitized passport with employer-scoped shortlist indicator
    const isShortlisted =
      req.user!.role === 'EMPLOYER'
        ? Boolean(findShortlistEntry(req.user!.id, user.id))
        : false;

    res.status(200).json({
      ...buildEmployerCandidatePassport(user, profile),
      is_shortlisted: isShortlisted,
    });
  },
);
