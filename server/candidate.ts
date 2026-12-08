import { randomUUID } from 'node:crypto';
import type { Response } from 'express';
import { Router } from 'express';
import { requireAuth, requireRole, type AuthenticatedRequest } from './auth.ts';
import {
  getOrCreateCandidateProfile,
  hasVerifiedSkillEvidence,
  nowIso,
  store,
  type AvailabilityStatus,
  type CandidateProfileRecord,
  type CandidateSkillRecord,
  type CertificationRecord,
  type EducationRecord,
  type EmploymentType,
  type ProfileVisibility,
  type SkillProficiency,
  type WorkExperienceRecord,
} from './store.ts';

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function serializeCandidateProfile(profile: CandidateProfileRecord) {
  const user = store.users.get(profile.userId)!;
  return {
    id: profile.id,
    first_name: user.first_name,
    last_name: user.last_name,
    email: user.email,
    headline: profile.headline,
    bio: profile.bio,
    location: profile.location,
    visibility: profile.visibility,
    years_of_experience: profile.years_of_experience,
    availability_status: profile.availability_status,
    github_url: profile.github_url,
    linkedin_url: profile.linkedin_url,
    portfolio_url: profile.portfolio_url,
    created_at: profile.created_at,
    updated_at: profile.updated_at,
  };
}

function serializeCandidateSkill(cs: CandidateSkillRecord) {
  const skill = store.skills.get(cs.skillId)!;
  return {
    id: cs.id,
    skill,
    proficiency_level: cs.proficiency_level,
    years_of_experience: cs.years_of_experience,
    is_verified: cs.is_verified,
    created_at: cs.created_at,
    updated_at: cs.updated_at,
  };
}

export const candidateRouter = Router();
candidateRouter.use(requireAuth, requireRole('CANDIDATE'));

candidateRouter.get('/profile/', (req: AuthenticatedRequest, res: Response) => {
  const profile = getOrCreateCandidateProfile(req.user!.id);
  res.status(200).json(serializeCandidateProfile(profile));
});

candidateRouter.patch('/profile/', (req: AuthenticatedRequest, res: Response) => {
  const profile = getOrCreateCandidateProfile(req.user!.id);
  const body = (req.body ?? {}) as Record<string, unknown>;
  const errors: Record<string, string[]> = {};

  const visibilities = new Set<ProfileVisibility>(['PUBLIC', 'EMPLOYERS_ONLY', 'PRIVATE']);
  const availabilities = new Set<AvailabilityStatus>([
    'OPEN_TO_OPPORTUNITIES',
    'ACTIVELY_LOOKING',
    'NOT_AVAILABLE',
  ]);

  if (body.visibility !== undefined && !visibilities.has(body.visibility as ProfileVisibility)) {
    errors.visibility = ['Invalid visibility choice.'];
  }
  if (
    body.availability_status !== undefined &&
    !availabilities.has(body.availability_status as AvailabilityStatus)
  ) {
    errors.availability_status = ['Invalid availability status choice.'];
  }
  if (body.years_of_experience !== undefined && body.years_of_experience !== null) {
    const num = Number(body.years_of_experience);
    if (!Number.isInteger(num) || num < 0 || num > 60) {
      errors.years_of_experience = ['Years of experience must be an integer between 0 and 60.'];
    }
  }
  for (const field of ['github_url', 'linkedin_url', 'portfolio_url'] as const) {
    if (typeof body[field] === 'string' && body[field].trim() !== '' && !isValidHttpUrl(body[field].trim())) {
      errors[field] = ['Enter a valid URL.'];
    }
  }

  if (Object.keys(errors).length > 0) {
    res.status(400).json(errors);
    return;
  }

  if (typeof body.headline === 'string') profile.headline = body.headline.trim();
  if (typeof body.bio === 'string') profile.bio = body.bio;
  if (typeof body.location === 'string') profile.location = body.location.trim();
  if (body.visibility !== undefined) profile.visibility = body.visibility as ProfileVisibility;
  if (body.availability_status !== undefined) {
    profile.availability_status = body.availability_status as AvailabilityStatus;
  }
  if (body.years_of_experience !== undefined) {
    profile.years_of_experience =
      body.years_of_experience === null || body.years_of_experience === ''
        ? null
        : Number(body.years_of_experience);
  }
  if (typeof body.github_url === 'string') profile.github_url = body.github_url.trim();
  if (typeof body.linkedin_url === 'string') profile.linkedin_url = body.linkedin_url.trim();
  if (typeof body.portfolio_url === 'string') profile.portfolio_url = body.portfolio_url.trim();
  profile.updated_at = nowIso();

  res.status(200).json(serializeCandidateProfile(profile));
});

// Educations
candidateRouter.get('/educations/', (req: AuthenticatedRequest, res: Response) => {
  const profile = getOrCreateCandidateProfile(req.user!.id);
  const items = Array.from(store.educations.values())
    .filter((item) => item.candidateProfileId === profile.id)
    .sort((a, b) => b.start_date.localeCompare(a.start_date));
  res.status(200).json(items);
});

candidateRouter.post('/educations/', (req: AuthenticatedRequest, res: Response) => {
  const profile = getOrCreateCandidateProfile(req.user!.id);
  const body = (req.body ?? {}) as Record<string, unknown>;
  const errors: Record<string, string[]> = {};

  const institution = typeof body.institution === 'string' ? body.institution.trim() : '';
  const degree = typeof body.degree === 'string' ? body.degree.trim() : '';
  const fieldOfStudy = typeof body.field_of_study === 'string' ? body.field_of_study.trim() : '';
  const startDate = typeof body.start_date === 'string' ? body.start_date.trim() : '';
  const isOngoing = Boolean(body.is_ongoing);
  const rawEnd = typeof body.end_date === 'string' ? body.end_date.trim() : '';
  const endDate = rawEnd || null;
  const description = typeof body.description === 'string' ? body.description : '';

  if (!institution) errors.institution = ['Institution is required.'];
  if (!degree) errors.degree = ['Degree is required.'];
  if (!startDate) errors.start_date = ['Start date is required.'];
  if (isOngoing && endDate !== null) {
    errors.end_date = ['Ongoing education cannot have an end date.'];
  }
  if (!isOngoing && endDate === null) {
    errors.end_date = ['End date is required unless education is ongoing.'];
  }
  if (startDate && endDate && endDate < startDate) {
    errors.end_date = ['End date cannot be earlier than start date.'];
  }

  if (Object.keys(errors).length > 0) {
    res.status(400).json(errors);
    return;
  }

  const ts = nowIso();
  const record: EducationRecord = {
    id: randomUUID(),
    candidateProfileId: profile.id,
    institution,
    degree,
    field_of_study: fieldOfStudy,
    start_date: startDate,
    end_date: endDate,
    is_ongoing: isOngoing,
    description,
    created_at: ts,
    updated_at: ts,
  };
  store.educations.set(record.id, record);
  res.status(201).json(record);
});

candidateRouter.patch('/educations/:id/', (req: AuthenticatedRequest, res: Response) => {
  const profile = getOrCreateCandidateProfile(req.user!.id);
  const record = store.educations.get(String(req.params.id));
  if (!record || record.candidateProfileId !== profile.id) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const isOngoing = body.is_ongoing !== undefined ? Boolean(body.is_ongoing) : record.is_ongoing;
  const startDate =
    typeof body.start_date === 'string' ? body.start_date.trim() : record.start_date;
  const endDate =
    body.end_date !== undefined
      ? typeof body.end_date === 'string' && body.end_date.trim()
        ? body.end_date.trim()
        : null
      : record.end_date;

  const errors: Record<string, string[]> = {};
  if (isOngoing && endDate !== null) {
    errors.end_date = ['Ongoing education cannot have an end date.'];
  }
  if (!isOngoing && endDate === null) {
    errors.end_date = ['End date is required unless education is ongoing.'];
  }
  if (startDate && endDate && endDate < startDate) {
    errors.end_date = ['End date cannot be earlier than start date.'];
  }
  if (Object.keys(errors).length > 0) {
    res.status(400).json(errors);
    return;
  }

  if (typeof body.institution === 'string') record.institution = body.institution.trim();
  if (typeof body.degree === 'string') record.degree = body.degree.trim();
  if (typeof body.field_of_study === 'string') record.field_of_study = body.field_of_study.trim();
  record.start_date = startDate;
  record.end_date = endDate;
  record.is_ongoing = isOngoing;
  if (typeof body.description === 'string') record.description = body.description;
  record.updated_at = nowIso();

  res.status(200).json(record);
});

candidateRouter.delete('/educations/:id/', (req: AuthenticatedRequest, res: Response) => {
  const profile = getOrCreateCandidateProfile(req.user!.id);
  const id = String(req.params.id);
  const record = store.educations.get(id);
  if (!record || record.candidateProfileId !== profile.id) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }
  store.educations.delete(id);
  res.status(204).send();
});

// Work Experiences
candidateRouter.get('/experiences/', (req: AuthenticatedRequest, res: Response) => {
  const profile = getOrCreateCandidateProfile(req.user!.id);
  const items = Array.from(store.experiences.values())
    .filter((item) => item.candidateProfileId === profile.id)
    .sort((a, b) => b.start_date.localeCompare(a.start_date));
  res.status(200).json(items);
});

candidateRouter.post('/experiences/', (req: AuthenticatedRequest, res: Response) => {
  const profile = getOrCreateCandidateProfile(req.user!.id);
  const body = (req.body ?? {}) as Record<string, unknown>;
  const errors: Record<string, string[]> = {};

  const company = typeof body.company === 'string' ? body.company.trim() : '';
  const position = typeof body.position === 'string' ? body.position.trim() : '';
  const employmentType = (typeof body.employment_type === 'string'
    ? body.employment_type.trim()
    : 'FULL_TIME') as EmploymentType;
  const startDate = typeof body.start_date === 'string' ? body.start_date.trim() : '';
  const isCurrent = Boolean(body.is_current);
  const rawEnd = typeof body.end_date === 'string' ? body.end_date.trim() : '';
  const endDate = rawEnd || null;
  const description = typeof body.description === 'string' ? body.description : '';

  if (!company) errors.company = ['Company is required.'];
  if (!position) errors.position = ['Position is required.'];
  if (!startDate) errors.start_date = ['Start date is required.'];
  if (isCurrent && endDate !== null) {
    errors.end_date = ['Current employment cannot have an end date.'];
  }
  if (!isCurrent && endDate === null) {
    errors.end_date = ['End date is required unless this is your current role.'];
  }
  if (startDate && endDate && endDate < startDate) {
    errors.end_date = ['End date cannot be earlier than start date.'];
  }

  if (Object.keys(errors).length > 0) {
    res.status(400).json(errors);
    return;
  }

  const ts = nowIso();
  const record: WorkExperienceRecord = {
    id: randomUUID(),
    candidateProfileId: profile.id,
    company,
    position,
    employment_type: employmentType,
    start_date: startDate,
    end_date: endDate,
    is_current: isCurrent,
    description,
    created_at: ts,
    updated_at: ts,
  };
  store.experiences.set(record.id, record);
  res.status(201).json(record);
});

candidateRouter.patch('/experiences/:id/', (req: AuthenticatedRequest, res: Response) => {
  const profile = getOrCreateCandidateProfile(req.user!.id);
  const record = store.experiences.get(String(req.params.id));
  if (!record || record.candidateProfileId !== profile.id) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const isCurrent = body.is_current !== undefined ? Boolean(body.is_current) : record.is_current;
  const startDate =
    typeof body.start_date === 'string' ? body.start_date.trim() : record.start_date;
  const endDate =
    body.end_date !== undefined
      ? typeof body.end_date === 'string' && body.end_date.trim()
        ? body.end_date.trim()
        : null
      : record.end_date;

  const errors: Record<string, string[]> = {};
  if (isCurrent && endDate !== null) {
    errors.end_date = ['Current employment cannot have an end date.'];
  }
  if (!isCurrent && endDate === null) {
    errors.end_date = ['End date is required unless this is your current role.'];
  }
  if (startDate && endDate && endDate < startDate) {
    errors.end_date = ['End date cannot be earlier than start date.'];
  }
  if (Object.keys(errors).length > 0) {
    res.status(400).json(errors);
    return;
  }

  if (typeof body.company === 'string') record.company = body.company.trim();
  if (typeof body.position === 'string') record.position = body.position.trim();
  if (typeof body.employment_type === 'string') {
    record.employment_type = body.employment_type.trim() as EmploymentType;
  }
  record.start_date = startDate;
  record.end_date = endDate;
  record.is_current = isCurrent;
  if (typeof body.description === 'string') record.description = body.description;
  record.updated_at = nowIso();

  res.status(200).json(record);
});

candidateRouter.delete('/experiences/:id/', (req: AuthenticatedRequest, res: Response) => {
  const profile = getOrCreateCandidateProfile(req.user!.id);
  const id = String(req.params.id);
  const record = store.experiences.get(id);
  if (!record || record.candidateProfileId !== profile.id) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }
  store.experiences.delete(id);
  res.status(204).send();
});

// Candidate Skills
candidateRouter.get('/skills/', (req: AuthenticatedRequest, res: Response) => {
  const profile = getOrCreateCandidateProfile(req.user!.id);
  const items = Array.from(store.candidateSkills.values())
    .filter((item) => item.candidateProfileId === profile.id)
    .map(serializeCandidateSkill);
  res.status(200).json(items);
});

candidateRouter.post('/skills/', (req: AuthenticatedRequest, res: Response) => {
  const profile = getOrCreateCandidateProfile(req.user!.id);
  const body = (req.body ?? {}) as Record<string, unknown>;

  if ('is_verified' in body) {
    res.status(400).json({ is_verified: ['Verification status cannot be self-assigned.'] });
    return;
  }

  const skillId = typeof body.skill_id === 'string' ? body.skill_id.trim() : '';
  const skill = store.skills.get(skillId);
  if (!skill) {
    res.status(400).json({ skill_id: ['Invalid pk - object does not exist.'] });
    return;
  }

  for (const existing of store.candidateSkills.values()) {
    if (existing.candidateProfileId === profile.id && existing.skillId === skillId) {
      res.status(400).json({ skill_id: ['This skill has already been added to your profile.'] });
      return;
    }
  }

  const validProficiencies = new Set<SkillProficiency>([
    'BEGINNER',
    'INTERMEDIATE',
    'ADVANCED',
    'EXPERT',
  ]);
  const proficiency = (typeof body.proficiency_level === 'string'
    ? body.proficiency_level.trim()
    : 'INTERMEDIATE') as SkillProficiency;
  if (!validProficiencies.has(proficiency)) {
    res.status(400).json({ proficiency_level: ['Invalid proficiency level choice.'] });
    return;
  }

  let yearsStr: string | null = null;
  if (body.years_of_experience !== undefined && body.years_of_experience !== null) {
    const num = Number(body.years_of_experience);
    if (Number.isNaN(num) || num < 0 || num > 60) {
      res.status(400).json({
        years_of_experience: ['Ensure this value is between 0 and 60.'],
      });
      return;
    }
    yearsStr = num.toFixed(1);
  }

  const ts = nowIso();
  const record: CandidateSkillRecord = {
    id: randomUUID(),
    candidateProfileId: profile.id,
    skillId: skill.id,
    proficiency_level: proficiency,
    years_of_experience: yearsStr,
    is_verified: hasVerifiedSkillEvidence(req.user!.id, skill.id),
    created_at: ts,
    updated_at: ts,
  };
  store.candidateSkills.set(record.id, record);
  res.status(201).json(serializeCandidateSkill(record));
});

candidateRouter.delete('/skills/:id/', (req: AuthenticatedRequest, res: Response) => {
  const profile = getOrCreateCandidateProfile(req.user!.id);
  const id = String(req.params.id);
  const record = store.candidateSkills.get(id);
  if (!record || record.candidateProfileId !== profile.id) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }
  store.candidateSkills.delete(id);
  res.status(204).send();
});

// Certifications
candidateRouter.get('/certifications/', (req: AuthenticatedRequest, res: Response) => {
  const profile = getOrCreateCandidateProfile(req.user!.id);
  const items = Array.from(store.certifications.values())
    .filter((item) => item.candidateProfileId === profile.id)
    .sort((a, b) => b.issue_date.localeCompare(a.issue_date));
  res.status(200).json(items);
});

candidateRouter.post('/certifications/', (req: AuthenticatedRequest, res: Response) => {
  const profile = getOrCreateCandidateProfile(req.user!.id);
  const body = (req.body ?? {}) as Record<string, unknown>;
  const errors: Record<string, string[]> = {};

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const org =
    typeof body.issuing_organization === 'string' ? body.issuing_organization.trim() : '';
  const issueDate = typeof body.issue_date === 'string' ? body.issue_date.trim() : '';
  const rawExp = typeof body.expiration_date === 'string' ? body.expiration_date.trim() : '';
  const expirationDate = rawExp || null;
  const credentialUrl = typeof body.credential_url === 'string' ? body.credential_url.trim() : '';

  if (!name) errors.name = ['Certification name is required.'];
  if (!org) errors.issuing_organization = ['Issuing organization is required.'];
  if (!issueDate) errors.issue_date = ['Issue date is required.'];
  if (issueDate && expirationDate && expirationDate < issueDate) {
    errors.expiration_date = ['Expiration date cannot be earlier than issue date.'];
  }
  if (credentialUrl && !isValidHttpUrl(credentialUrl)) {
    errors.credential_url = ['Enter a valid URL.'];
  }

  if (Object.keys(errors).length > 0) {
    res.status(400).json(errors);
    return;
  }

  const ts = nowIso();
  const record: CertificationRecord = {
    id: randomUUID(),
    candidateProfileId: profile.id,
    name,
    issuing_organization: org,
    issue_date: issueDate,
    expiration_date: expirationDate,
    credential_url: credentialUrl,
    created_at: ts,
    updated_at: ts,
  };
  store.certifications.set(record.id, record);
  res.status(201).json(record);
});

candidateRouter.patch('/certifications/:id/', (req: AuthenticatedRequest, res: Response) => {
  const profile = getOrCreateCandidateProfile(req.user!.id);
  const record = store.certifications.get(String(req.params.id));
  if (!record || record.candidateProfileId !== profile.id) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const issueDate =
    typeof body.issue_date === 'string' ? body.issue_date.trim() : record.issue_date;
  const expirationDate =
    body.expiration_date !== undefined
      ? typeof body.expiration_date === 'string' && body.expiration_date.trim()
        ? body.expiration_date.trim()
        : null
      : record.expiration_date;
  const credentialUrl =
    typeof body.credential_url === 'string' ? body.credential_url.trim() : record.credential_url;

  const errors: Record<string, string[]> = {};
  if (issueDate && expirationDate && expirationDate < issueDate) {
    errors.expiration_date = ['Expiration date cannot be earlier than issue date.'];
  }
  if (credentialUrl && !isValidHttpUrl(credentialUrl)) {
    errors.credential_url = ['Enter a valid URL.'];
  }
  if (Object.keys(errors).length > 0) {
    res.status(400).json(errors);
    return;
  }

  if (typeof body.name === 'string') record.name = body.name.trim();
  if (typeof body.issuing_organization === 'string') {
    record.issuing_organization = body.issuing_organization.trim();
  }
  record.issue_date = issueDate;
  record.expiration_date = expirationDate;
  record.credential_url = credentialUrl;
  record.updated_at = nowIso();

  res.status(200).json(record);
});

candidateRouter.delete('/certifications/:id/', (req: AuthenticatedRequest, res: Response) => {
  const profile = getOrCreateCandidateProfile(req.user!.id);
  const id = String(req.params.id);
  const record = store.certifications.get(id);
  if (!record || record.candidateProfileId !== profile.id) {
    res.status(404).json({ detail: 'Not found.' });
    return;
  }
  store.certifications.delete(id);
  res.status(204).send();
});

// Shared Skill Catalog
export const skillsRouter = Router();

skillsRouter.get('/', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const category =
    typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';

  let items = Array.from(store.skills.values());
  if (search) {
    items = items.filter((s) => s.name.toLowerCase().includes(search));
  }
  if (category) {
    items = items.filter((s) => s.category.toLowerCase() === category);
  }
  items.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  res.status(200).json(items);
});

skillsRouter.post('/', requireAuth, requireRole('CANDIDATE'), (req: AuthenticatedRequest, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const category = typeof body.category === 'string' ? body.category.trim() : '';
  const description = typeof body.description === 'string' ? body.description : '';

  const errors: Record<string, string[]> = {};
  if (!name) {
    errors.name = ['Skill name cannot be blank.'];
  } else {
    for (const existing of store.skills.values()) {
      if (existing.name.toLowerCase() === name.toLowerCase()) {
        errors.name = ['A skill with this name already exists.'];
        break;
      }
    }
  }
  if (!category) {
    errors.category = ['Category cannot be blank.'];
  }

  if (Object.keys(errors).length > 0) {
    res.status(400).json(errors);
    return;
  }

  const skill = {
    id: randomUUID(),
    name,
    category,
    description,
    created_at: nowIso(),
  };
  store.skills.set(skill.id, skill);
  res.status(201).json(skill);
});
