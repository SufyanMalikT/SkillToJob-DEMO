import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';

export type UserRole = 'CANDIDATE' | 'EMPLOYER' | 'ADMIN';
export type ProfileVisibility = 'PUBLIC' | 'EMPLOYERS_ONLY' | 'PRIVATE';
export type AvailabilityStatus = 'OPEN_TO_OPPORTUNITIES' | 'ACTIVELY_LOOKING' | 'NOT_AVAILABLE';
export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERNSHIP' | 'FREELANCE';
export type SkillProficiency = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';
export type AssessmentDifficulty = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';
export type AssessmentStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type TaskType = 'MULTIPLE_CHOICE' | 'SHORT_ANSWER' | 'PRACTICAL_TEXT';
export type AttemptStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED';
export type SubmissionStatus = 'PENDING_EVALUATION' | 'AUTO_GRADED' | 'EVALUATED';
export type EvidenceVerificationSource = 'AUTO_GRADED' | 'ADMIN_EVALUATED';

export interface SkillEvidenceRecord {
  id: string;
  candidate_id: string;
  skill_id: string;
  assessment_id: string;
  assessment_title: string;
  assessment_difficulty: AssessmentDifficulty;
  submission_id: string;
  attempt_id: string;
  attempt_number: number;
  verification_source: EvidenceVerificationSource;
  final_score: number;
  total_max_points: number;
  final_percentage: number;
  passing_score: number;
  submitted_at: string;
  verified_at: string;
  created_at: string;
}

export interface SubmissionTaskSnapshot {
  task_id: string;
  task_title: string;
  task_type: TaskType;
  order: number;
  max_points: number;
  response_text: string;
  selected_option_id: string;
  selected_option_text: string | null;
  is_answered: boolean;
  evaluation_status: 'AUTO_SCORED' | 'PENDING_EVALUATION';
  score: number | null;
  is_correct: boolean | null;
}

export interface CriterionEvaluationScore {
  criterion_id: string;
  criterion_title: string;
  max_points: number;
  score: number;
}

export interface TaskManualEvaluation {
  task_id: string;
  task_title: string;
  task_type: TaskType;
  max_points: number;
  raw_criterion_score: number;
  task_score: number;
  capped_at_max_points: boolean;
  criterion_scores: CriterionEvaluationScore[];
}

export interface SubmissionEvaluationRecord {
  id: string;
  submission_id: string;
  attempt_id: string;
  candidate_id: string;
  reviewer_id: string;
  reviewer_name: string;
  reviewer_email: string;
  reviewed_at: string;
  overall_feedback: string;
  objective_score: number;
  total_manual_score: number;
  final_score: number;
  total_max_points: number;
  final_percentage: number;
  passing_score: number;
  passed: boolean;
  task_evaluations: TaskManualEvaluation[];
  verified_skill_ids: string[];
  unmatched_assessment_skill_ids: string[];
}

export interface SubmissionRecord {
  id: string;
  attempt_id: string;
  assessment_id: string;
  assessment_title: string;
  assessment_skill_ids: string[];
  candidate_id: string;
  attempt_number: number;
  status: SubmissionStatus;
  submitted_at: string;
  passing_score: number;
  objective_score: number;
  objective_max_points: number;
  objective_percentage: number | null;
  manual_max_points: number;
  total_max_points: number;
  requires_manual_evaluation: boolean;
  pending_manual_tasks: number;
  answered_tasks: number;
  total_tasks: number;
  passed: boolean | null;
  manual_score: number | null;
  final_score: number | null;
  final_percentage: number | null;
  reviewer_id: string | null;
  reviewed_at: string | null;
  overall_feedback: string | null;
  evaluation: SubmissionEvaluationRecord | null;
  responses_snapshot: SubmissionTaskSnapshot[];
  created_at: string;
  updated_at: string;
}

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  is_active: boolean;
  token_version: number;
  date_joined: string;
  updated_at: string;
}

export interface CandidateProfileRecord {
  id: string;
  userId: string;
  headline: string;
  bio: string;
  location: string;
  visibility: ProfileVisibility;
  years_of_experience: number | null;
  availability_status: AvailabilityStatus;
  github_url: string;
  linkedin_url: string;
  portfolio_url: string;
  created_at: string;
  updated_at: string;
}

export interface EducationRecord {
  id: string;
  candidateProfileId: string;
  institution: string;
  degree: string;
  field_of_study: string;
  start_date: string;
  end_date: string | null;
  is_ongoing: boolean;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface WorkExperienceRecord {
  id: string;
  candidateProfileId: string;
  company: string;
  position: string;
  employment_type: EmploymentType;
  start_date: string;
  end_date: string | null;
  is_current: boolean;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface SkillRecord {
  id: string;
  name: string;
  category: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface CandidateSkillRecord {
  id: string;
  candidateProfileId: string;
  skillId: string;
  proficiency_level: SkillProficiency;
  years_of_experience: string | null;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface CertificationRecord {
  id: string;
  candidateProfileId: string;
  name: string;
  issuing_organization: string;
  issue_date: string;
  expiration_date: string | null;
  credential_url: string;
  created_at: string;
  updated_at: string;
}

export interface TaskOption {
  id: string;
  text: string;
}

export interface TaskConfig {
  options?: TaskOption[];
  correct_option_id?: string;
  [key: string]: unknown;
}

export interface AssessmentRecord {
  id: string;
  title: string;
  slug: string;
  description: string;
  instructions: string;
  skillIds: string[];
  difficulty: AssessmentDifficulty;
  duration_minutes: number;
  max_attempts: number;
  passing_score: number;
  status: AssessmentStatus;
  created_by: string | null;
  published_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssessmentTaskRecord {
  id: string;
  assessmentId: string;
  title: string;
  prompt: string;
  task_type: TaskType;
  order: number;
  points: number;
  config: TaskConfig;
  created_at: string;
  updated_at: string;
}

export interface EvaluationCriterionRecord {
  id: string;
  taskId: string;
  title: string;
  description: string;
  max_points: number;
  order: number;
  created_at: string;
  updated_at: string;
}

export interface AssessmentAttemptRecord {
  id: string;
  assessmentId: string;
  candidateId: string;
  attempt_number: number;
  status: AttemptStatus;
  started_at: string;
  expires_at: string;
  created_at: string;
  updated_at: string;
}

export interface AttemptResponseRecord {
  id: string;
  attemptId: string;
  taskId: string;
  response_text: string;
  selected_option_id: string;
  last_saved_at: string;
  created_at: string;
  updated_at: string;
}

export interface EmployerShortlistRecord {
  id: string;
  employer_id: string;
  candidate_id: string;
  created_at: string;
}

export const store = {
  users: new Map<string, UserRecord>(),
  profiles: new Map<string, CandidateProfileRecord>(),
  educations: new Map<string, EducationRecord>(),
  experiences: new Map<string, WorkExperienceRecord>(),
  skills: new Map<string, SkillRecord>(),
  candidateSkills: new Map<string, CandidateSkillRecord>(),
  certifications: new Map<string, CertificationRecord>(),
  assessments: new Map<string, AssessmentRecord>(),
  tasks: new Map<string, AssessmentTaskRecord>(),
  criteria: new Map<string, EvaluationCriterionRecord>(),
  attempts: new Map<string, AssessmentAttemptRecord>(),
  attemptResponses: new Map<string, AttemptResponseRecord>(),
  submissions: new Map<string, SubmissionRecord>(),
  evaluations: new Map<string, SubmissionEvaluationRecord>(),
  skillEvidence: new Map<string, SkillEvidenceRecord>(),
  shortlists: new Map<string, EmployerShortlistRecord>(),
  blacklistedRefreshTokens: new Set<string>(),
};

export function nowIso(): string {
  return new Date().toISOString();
}

export function slugify(text: string): string {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 200);
  return base || 'assessment';
}

export function getOrCreateCandidateProfile(userId: string): CandidateProfileRecord {
  for (const profile of store.profiles.values()) {
    if (profile.userId === userId) {
      return profile;
    }
  }
  const ts = nowIso();
  const profile: CandidateProfileRecord = {
    id: randomUUID(),
    userId,
    headline: '',
    bio: '',
    location: '',
    visibility: 'PUBLIC',
    years_of_experience: null,
    availability_status: 'OPEN_TO_OPPORTUNITIES',
    github_url: '',
    linkedin_url: '',
    portfolio_url: '',
    created_at: ts,
    updated_at: ts,
  };
  store.profiles.set(profile.id, profile);
  return profile;
}

export function verifyMatchingCandidateSkills(
  candidateId: string,
  skillIds: string[],
  timestamp: string,
): { verifiedSkillIds: string[]; unmatchedSkillIds: string[] } {
  let candidateProfile: CandidateProfileRecord | undefined;
  for (const profile of store.profiles.values()) {
    if (profile.userId === candidateId) {
      candidateProfile = profile;
      break;
    }
  }

  const verifiedSkillIds: string[] = [];
  const unmatchedSkillIds: string[] = [];
  const seenSkillIds = new Set<string>();

  for (const skillId of skillIds) {
    if (seenSkillIds.has(skillId)) {
      continue;
    }
    seenSkillIds.add(skillId);

    let matchedRecord: CandidateSkillRecord | undefined;
    if (candidateProfile) {
      for (const cs of store.candidateSkills.values()) {
        if (cs.candidateProfileId === candidateProfile.id && cs.skillId === skillId) {
          matchedRecord = cs;
          break;
        }
      }
    }

    if (matchedRecord) {
      if (!matchedRecord.is_verified) {
        matchedRecord.is_verified = true;
        matchedRecord.updated_at = timestamp;
      }
      verifiedSkillIds.push(skillId);
    } else {
      unmatchedSkillIds.push(skillId);
    }
  }

  return { verifiedSkillIds, unmatchedSkillIds };
}

export function hasVerifiedSkillEvidence(candidateId: string, skillId: string): boolean {
  for (const ev of store.skillEvidence.values()) {
    if (ev.candidate_id === candidateId && ev.skill_id === skillId) {
      return true;
    }
  }
  return false;
}

export function recordVerifiedSkillEvidence(
  submission: SubmissionRecord,
  assessment: AssessmentRecord | undefined,
  verificationSource: EvidenceVerificationSource,
  verifiedAt: string,
): SkillEvidenceRecord[] {
  if (submission.passed !== true) {
    return [];
  }

  const capturedSkillIds = Array.isArray(submission.assessment_skill_ids)
    ? submission.assessment_skill_ids
    : [];

  const createdRecords: SkillEvidenceRecord[] = [];
  const seenSkillIds = new Set<string>();
  const resolvedVerifiedAt =
    verificationSource === 'AUTO_GRADED'
      ? submission.submitted_at || verifiedAt
      : submission.reviewed_at || verifiedAt;
  const createdAt = nowIso();

  for (const skillId of capturedSkillIds) {
    if (seenSkillIds.has(skillId) || !store.skills.has(skillId)) {
      continue;
    }
    seenSkillIds.add(skillId);

    let alreadyRecorded = false;
    for (const existing of store.skillEvidence.values()) {
      if (existing.submission_id === submission.id && existing.skill_id === skillId) {
        alreadyRecorded = true;
        break;
      }
    }
    if (alreadyRecorded) {
      continue;
    }

    const evidence: SkillEvidenceRecord = {
      id: randomUUID(),
      candidate_id: submission.candidate_id,
      skill_id: skillId,
      assessment_id: submission.assessment_id,
      assessment_title: submission.assessment_title || assessment?.title || 'Assessment',
      assessment_difficulty: assessment?.difficulty ?? 'INTERMEDIATE',
      submission_id: submission.id,
      attempt_id: submission.attempt_id,
      attempt_number: submission.attempt_number,
      verification_source: verificationSource,
      final_score: submission.final_score ?? submission.objective_score,
      total_max_points: submission.total_max_points,
      final_percentage: submission.final_percentage ?? submission.objective_percentage ?? 0,
      passing_score: submission.passing_score,
      submitted_at: submission.submitted_at,
      verified_at: resolvedVerifiedAt,
      created_at: createdAt,
    };

    store.skillEvidence.set(evidence.id, evidence);
    createdRecords.push(evidence);
  }

  return createdRecords;
}

export function findUserByEmail(email: string): UserRecord | undefined {
  const normalized = email.trim().toLowerCase();
  for (const user of store.users.values()) {
    if (user.email === normalized) {
      return user;
    }
  }
  return undefined;
}

function seedInitialData(): void {
  if (store.users.size > 0) {
    return;
  }

  const ts = nowIso();

  // Seed Skills Catalog
  const seedSkills: Array<Omit<SkillRecord, 'created_at' | 'updated_at'>> = [
    {
      id: '11111111-1111-4111-8111-111111111101',
      name: 'TypeScript',
      category: 'Programming Languages',
      description: 'Typed JavaScript development across frontend and backend applications.',
    },
    {
      id: '11111111-1111-4111-8111-111111111102',
      name: 'React',
      category: 'Frontend Engineering',
      description: 'Component-driven UI architecture, hooks, state management, and accessibility.',
    },
    {
      id: '11111111-1111-4111-8111-111111111103',
      name: 'REST API Design',
      category: 'Backend Architecture',
      description: 'Designing consistent HTTP endpoints, validation, pagination, and auth boundaries.',
    },
    {
      id: '11111111-1111-4111-8111-111111111104',
      name: 'PostgreSQL',
      category: 'Databases',
      description: 'Relational schema design, indexing, transactions, and query optimization.',
    },
    {
      id: '11111111-1111-4111-8111-111111111105',
      name: 'Python',
      category: 'Programming Languages',
      description: 'Backend services, automation, data workflows, and API engineering.',
    },
    {
      id: '11111111-1111-4111-8111-111111111106',
      name: 'System Architecture',
      category: 'Distributed Systems',
      description: 'Reliability, idempotency, fault tolerance, and scalable service boundaries.',
    },
  ];

  for (const s of seedSkills) {
    store.skills.set(s.id, { ...s, created_at: ts, updated_at: ts });
  }

  // Seed Demo Users (Candidate, Employer, Admin)
  const demoPasswordHash = bcrypt.hashSync('Password123!', 10);

  const candidateId = '22222222-2222-4222-8222-222222222201';
  store.users.set(candidateId, {
    id: candidateId,
    email: 'candidate@skilltojob.dev',
    passwordHash: demoPasswordHash,
    first_name: 'Ada',
    last_name: 'Lovelace',
    role: 'CANDIDATE',
    is_active: true,
    token_version: 0,
    date_joined: ts,
    updated_at: ts,
  });

  const candidateProfile = getOrCreateCandidateProfile(candidateId);
  candidateProfile.headline = 'Full-Stack Software Engineer';
  candidateProfile.bio =
    'Building reliable web applications, clean API contracts, and evidence-backed engineering systems.';
  candidateProfile.location = 'London, UK';
  candidateProfile.years_of_experience = 4;
  candidateProfile.github_url = 'https://github.com/ada-lovelace';

  const candSkillId = '33333333-3333-4333-8333-333333333301';
  store.candidateSkills.set(candSkillId, {
    id: candSkillId,
    candidateProfileId: candidateProfile.id,
    skillId: seedSkills[0].id,
    proficiency_level: 'ADVANCED',
    years_of_experience: '3.5',
    is_verified: false,
    created_at: ts,
    updated_at: ts,
  });

  const employerId = '22222222-2222-4222-8222-222222222202';
  store.users.set(employerId, {
    id: employerId,
    email: 'employer@skilltojob.dev',
    passwordHash: demoPasswordHash,
    first_name: 'Grace',
    last_name: 'Hopper',
    role: 'EMPLOYER',
    is_active: true,
    token_version: 0,
    date_joined: ts,
    updated_at: ts,
  });

  const adminId = '22222222-2222-4222-8222-222222222203';
  store.users.set(adminId, {
    id: adminId,
    email: 'admin@skilltojob.dev',
    passwordHash: demoPasswordHash,
    first_name: 'Alan',
    last_name: 'Turing',
    role: 'ADMIN',
    is_active: true,
    token_version: 0,
    date_joined: ts,
    updated_at: ts,
  });

  // Seed Assessments
  const assessment1Id = '44444444-4444-4444-8444-444444444401';
  store.assessments.set(assessment1Id, {
    id: assessment1Id,
    title: 'Backend REST API Architecture & Idempotency',
    slug: 'backend-rest-api-architecture-idempotency',
    description:
      'Demonstrate practical competence in designing resilient REST endpoints, database transactions, and idempotent write operations.',
    instructions:
      'Complete all three tasks within the timed window. Provide concise reasoning for short-answer prompts and production-minded trade-offs for practical tasks.',
    skillIds: [seedSkills[2].id, seedSkills[3].id, seedSkills[5].id],
    difficulty: 'INTERMEDIATE',
    duration_minutes: 45,
    max_attempts: 3,
    passing_score: 70,
    status: 'PUBLISHED',
    created_by: adminId,
    published_at: ts,
    archived_at: null,
    created_at: ts,
    updated_at: ts,
  });

  const task1Id = '55555555-5555-4555-8555-555555555501';
  store.tasks.set(task1Id, {
    id: task1Id,
    assessmentId: assessment1Id,
    title: 'HTTP Status Code Semantics for Conflict Handling',
    prompt:
      'Which HTTP status code best represents a request that cannot be processed because an active resource state conflicts with the current operation (e.g., duplicate idempotency key with mismatched payload)?',
    task_type: 'MULTIPLE_CHOICE',
    order: 1,
    points: 20,
    config: {
      options: [
        { id: 'opt-1', text: '409 Conflict' },
        { id: 'opt-2', text: '204 No Content' },
        { id: 'opt-3', text: '302 Found' },
        { id: 'opt-4', text: '502 Bad Gateway' },
      ],
      correct_option_id: 'opt-1',
    },
    created_at: ts,
    updated_at: ts,
  });

  store.criteria.set('66666666-6666-4666-8666-666666666601', {
    id: '66666666-6666-4666-8666-666666666601',
    taskId: task1Id,
    title: 'Accurate HTTP semantics',
    description: 'Selects the standard RFC-compliant conflict status code.',
    max_points: 20,
    order: 1,
    created_at: ts,
    updated_at: ts,
  });

  const task2Id = '55555555-5555-4555-8555-555555555502';
  store.tasks.set(task2Id, {
    id: task2Id,
    assessmentId: assessment1Id,
    title: 'Optimistic vs Pessimistic Concurrency',
    prompt:
      'In 2-4 sentences, explain when you would prefer row-level pessimistic locking (SELECT FOR UPDATE) over optimistic concurrency control with a version column.',
    task_type: 'SHORT_ANSWER',
    order: 2,
    points: 30,
    config: {},
    created_at: ts,
    updated_at: ts,
  });

  store.criteria.set('66666666-6666-4666-8666-666666666602', {
    id: '66666666-6666-4666-8666-666666666602',
    taskId: task2Id,
    title: 'Contention trade-off analysis',
    description: 'Identifies high-contention vs low-contention scenarios accurately.',
    max_points: 15,
    order: 1,
    created_at: ts,
    updated_at: ts,
  });
  store.criteria.set('66666666-6666-4666-8666-666666666603', {
    id: '66666666-6666-4666-8666-666666666603',
    taskId: task2Id,
    title: 'Retry & deadlock awareness',
    description: 'Addresses retry cost or lock duration implications.',
    max_points: 15,
    order: 2,
    created_at: ts,
    updated_at: ts,
  });

  const task3Id = '55555555-5555-4555-8555-555555555503';
  store.tasks.set(task3Id, {
    id: task3Id,
    assessmentId: assessment1Id,
    title: 'Design an Idempotent Payment Capture Endpoint',
    prompt:
      'Outline the request/response contract, database schema constraints, and failure recovery strategy for a POST /v1/payments/capture endpoint that safely handles client retries under network timeouts.',
    task_type: 'PRACTICAL_TEXT',
    order: 3,
    points: 50,
    config: {},
    created_at: ts,
    updated_at: ts,
  });

  store.criteria.set('66666666-6666-4666-8666-666666666604', {
    id: '66666666-6666-4666-8666-666666666604',
    taskId: task3Id,
    title: 'Idempotency key storage & uniqueness',
    description: 'Uses unique constraints and payload hash verification.',
    max_points: 25,
    order: 1,
    created_at: ts,
    updated_at: ts,
  });
  store.criteria.set('66666666-6666-4666-8666-666666666605', {
    id: '66666666-6666-4666-8666-666666666605',
    taskId: task3Id,
    title: 'Transactional boundary & error recovery',
    description: 'Handles in-flight locks and partial failure states cleanly.',
    max_points: 25,
    order: 2,
    created_at: ts,
    updated_at: ts,
  });

  const assessment2Id = '44444444-4444-4444-8444-444444444402';
  store.assessments.set(assessment2Id, {
    id: assessment2Id,
    title: 'React & TypeScript Accessible Component Architecture',
    slug: 'react-typescript-accessible-component-architecture',
    description:
      'Evaluate state modeling, strict TypeScript ergonomics, and keyboard-accessible interactive UI design in modern React applications.',
    instructions:
      'Focus on predictable state transitions, ARIA semantics, and avoiding unnecessary re-renders.',
    skillIds: [seedSkills[0].id, seedSkills[1].id],
    difficulty: 'BEGINNER',
    duration_minutes: 30,
    max_attempts: 3,
    passing_score: 75,
    status: 'PUBLISHED',
    created_by: adminId,
    published_at: ts,
    archived_at: null,
    created_at: ts,
    updated_at: ts,
  });

  const task4Id = '55555555-5555-4555-8555-555555555504';
  store.tasks.set(task4Id, {
    id: task4Id,
    assessmentId: assessment2Id,
    title: 'Discriminated Unions for Async Request State',
    prompt:
      'Design a TypeScript discriminated union type for an async resource loader (idle, loading, success, error) and explain how exhaustive switching prevents impossible UI states.',
    task_type: 'PRACTICAL_TEXT',
    order: 1,
    points: 50,
    config: {},
    created_at: ts,
    updated_at: ts,
  });

  store.criteria.set('66666666-6666-4666-8666-666666666606', {
    id: '66666666-6666-4666-8666-666666666606',
    taskId: task4Id,
    title: 'Type safety & impossible state elimination',
    description: 'Uses a literal discriminant tag so data/error fields are properly narrowed.',
    max_points: 50,
    order: 1,
    created_at: ts,
    updated_at: ts,
  });

  const assessment3Id = '44444444-4444-4444-8444-444444444403';
  store.assessments.set(assessment3Id, {
    id: assessment3Id,
    title: 'Distributed Queue & Backpressure Engineering',
    slug: 'distributed-queue-backpressure-engineering',
    description:
      'Draft assessment covering dead-letter queues, consumer idempotency, and graceful degradation under burst load.',
    instructions: 'Internal draft awaiting final rubric calibration before publishing.',
    skillIds: [seedSkills[4].id, seedSkills[5].id],
    difficulty: 'ADVANCED',
    duration_minutes: 60,
    max_attempts: 2,
    passing_score: 80,
    status: 'DRAFT',
    created_by: adminId,
    published_at: null,
    archived_at: null,
    created_at: ts,
    updated_at: ts,
  });
}

seedInitialData();
