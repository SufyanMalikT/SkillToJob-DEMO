import type { Response } from 'express';
import { Router } from 'express';
import { requireAuth, requireRole, type AuthenticatedRequest } from './auth.ts';
import { getSkillsSummary } from './assessments.ts';
import {
  getOrCreateCandidateProfile,
  getSubmissionDisclosureState,
  isSubmissionResultDisclosed,
  reconcileAllCandidateAssessments,
  store,
  type CandidateSkillRecord,
  type SkillEvidenceRecord,
  type SkillRecord,
  type SubmissionRecord,
  type UserRecord,
} from './store.ts';

function serializeSkillMeta(skillId: string): Pick<SkillRecord, 'id' | 'name' | 'category' | 'description'> {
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

function serializeEvidenceItem(ev: SkillEvidenceRecord) {
  return {
    id: ev.id,
    skill_id: ev.skill_id,
    assessment_id: ev.assessment_id,
    assessment_title: ev.assessment_title,
    assessment_difficulty: ev.assessment_difficulty,
    submission_id: ev.submission_id,
    attempt_id: ev.attempt_id,
    attempt_number: ev.attempt_number,
    verification_source: ev.verification_source,
    final_score: ev.final_score,
    total_max_points: ev.total_max_points,
    final_percentage: ev.final_percentage,
    passing_score: ev.passing_score,
    submitted_at: ev.submitted_at,
    verified_at: ev.verified_at,
  };
}

export function buildCandidatePassport(user: UserRecord) {
  reconcileAllCandidateAssessments(user.id);
  const profile = getOrCreateCandidateProfile(user.id);

  const candidateSkillBySkillId = new Map<string, CandidateSkillRecord>();
  const allCandidateSkills: CandidateSkillRecord[] = [];
  for (const cs of store.candidateSkills.values()) {
    if (cs.candidateProfileId === profile.id) {
      allCandidateSkills.push(cs);
      candidateSkillBySkillId.set(cs.skillId, cs);
    }
  }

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
        evidence: sorted.map(serializeEvidenceItem),
      };
    })
    .sort(
      (a, b) =>
        b.latest_verified_at.localeCompare(a.latest_verified_at) ||
        a.skill.name.localeCompare(b.skill.name),
    );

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

  const candidateSubmissions: SubmissionRecord[] = [];
  for (const sub of store.submissions.values()) {
    if (sub.candidate_id === user.id) {
      candidateSubmissions.push(sub);
    }
  }

  const assessmentHistory = [...candidateSubmissions]
    .sort(
      (a, b) =>
        b.submitted_at.localeCompare(a.submitted_at) || b.created_at.localeCompare(a.created_at),
    )
    .map((sub) => {
      const disclosure = getSubmissionDisclosureState(sub);
      const disclosed = disclosure.resultsDisclosed;
      return {
        submission_id: sub.id,
        attempt_id: sub.attempt_id,
        assessment_id: sub.assessment_id,
        assessment_title: sub.assessment_title,
        attempt_number: sub.attempt_number,
        status: sub.status,
        results_disclosed: disclosed,
        disclosure_status: disclosure.disclosureStatus,
        retake_window_closed: disclosure.retakeWindowClosed,
        attempts_used: disclosure.attemptsUsed,
        max_attempts: disclosure.maxAttempts,
        attempts_remaining: disclosure.attemptsRemaining,
        submitted_at: sub.submitted_at,
        reviewed_at: disclosed ? sub.reviewed_at : null,
        final_score: disclosed ? sub.final_score : null,
        total_max_points: sub.total_max_points,
        final_percentage: disclosed ? sub.final_percentage : null,
        passing_score: sub.passing_score,
        passed: disclosed ? sub.passed : null,
        skills: getSkillsSummary(sub.assessment_skill_ids),
      };
    });

  return {
    profile: {
      id: profile.id,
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
      passed_assessments_count: candidateSubmissions.filter(
        (sub) => isSubmissionResultDisclosed(sub) && sub.passed === true,
      ).length,
      pending_evaluations_count: candidateSubmissions.filter(
        (sub) => sub.status === 'PENDING_EVALUATION',
      ).length,
    },
    verified_skills: verifiedSkills,
    self_reported_skills: selfReportedSkills,
    assessment_history: assessmentHistory,
  };
}

export const passportRouter = Router();

passportRouter.get(
  '/candidate/passport/',
  requireAuth,
  requireRole('CANDIDATE'),
  (req: AuthenticatedRequest, res: Response) => {
    res.status(200).json(buildCandidatePassport(req.user!));
  },
);
