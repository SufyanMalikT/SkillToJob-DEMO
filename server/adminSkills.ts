import { randomUUID } from 'node:crypto';
import type { Response } from 'express';
import { Router } from 'express';
import { requireAuth, requireRole, type AuthenticatedRequest } from './auth.ts';
import { nowIso, store, type SkillRecord } from './store.ts';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const MAX_NAME_LENGTH = 100;
const MAX_CATEGORY_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 500;

export interface SkillUsageSummary {
  assessment_count: number;
  candidate_skill_count: number;
  evidence_count: number;
  submission_count: number;
  total_references: number;
  can_delete: boolean;
}

export function normalizeSkillText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function getSkillUsageSummary(skillId: string): SkillUsageSummary {
  let assessmentCount = 0;
  for (const assessment of store.assessments.values()) {
    if (assessment.skillIds.includes(skillId)) {
      assessmentCount += 1;
    }
  }

  let candidateSkillCount = 0;
  for (const cs of store.candidateSkills.values()) {
    if (cs.skillId === skillId) {
      candidateSkillCount += 1;
    }
  }

  let evidenceCount = 0;
  for (const ev of store.skillEvidence.values()) {
    if (ev.skill_id === skillId) {
      evidenceCount += 1;
    }
  }

  let submissionCount = 0;
  for (const sub of store.submissions.values()) {
    if (sub.assessment_skill_ids.includes(skillId)) {
      submissionCount += 1;
    }
  }

  const totalReferences =
    assessmentCount + candidateSkillCount + evidenceCount + submissionCount;

  return {
    assessment_count: assessmentCount,
    candidate_skill_count: candidateSkillCount,
    evidence_count: evidenceCount,
    submission_count: submissionCount,
    total_references: totalReferences,
    can_delete: totalReferences === 0,
  };
}

function serializeAdminSkill(skill: SkillRecord) {
  return {
    id: skill.id,
    name: skill.name,
    category: skill.category,
    description: skill.description,
    created_at: skill.created_at,
    updated_at: skill.updated_at ?? skill.created_at,
    usage: getSkillUsageSummary(skill.id),
  };
}

function hasDuplicateSkillName(name: string, excludeSkillId?: string): boolean {
  const normalized = normalizeSkillText(name).toLowerCase();
  for (const existing of store.skills.values()) {
    if (existing.id === excludeSkillId) {
      continue;
    }
    if (normalizeSkillText(existing.name).toLowerCase() === normalized) {
      return true;
    }
  }
  return false;
}

function parseAdminPagination(req: AuthenticatedRequest): {
  page: number;
  pageSize: number;
  error?: Record<string, string[]>;
} {
  let page = 1;
  let pageSize = DEFAULT_PAGE_SIZE;

  if (req.query.page !== undefined) {
    const rawPage = String(req.query.page).trim();
    const parsedPage = Number(rawPage);
    if (!rawPage || !Number.isInteger(parsedPage) || parsedPage < 1) {
      return {
        page: 1,
        pageSize: DEFAULT_PAGE_SIZE,
        error: { page: ['Page must be a positive integer.'] },
      };
    }
    page = parsedPage;
  }

  if (req.query.page_size !== undefined) {
    const rawSize = String(req.query.page_size).trim();
    const parsedSize = Number(rawSize);
    if (
      !rawSize ||
      !Number.isInteger(parsedSize) ||
      parsedSize < 1 ||
      parsedSize > MAX_PAGE_SIZE
    ) {
      return {
        page: 1,
        pageSize: DEFAULT_PAGE_SIZE,
        error: { page_size: [`page_size must be an integer between 1 and ${MAX_PAGE_SIZE}.`] },
      };
    }
    pageSize = parsedSize;
  }

  return { page, pageSize };
}

export const adminSkillsRouter = Router();
adminSkillsRouter.use(requireAuth, requireRole('ADMIN'));

adminSkillsRouter.get('/', (req: AuthenticatedRequest, res: Response) => {
  const { page, pageSize, error } = parseAdminPagination(req);
  if (error) {
    res.status(400).json(error);
    return;
  }

  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const category =
    typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';

  let items = Array.from(store.skills.values());
  if (search) {
    items = items.filter(
      (s) =>
        s.name.toLowerCase().includes(search) ||
        s.category.toLowerCase().includes(search) ||
        s.description.toLowerCase().includes(search),
    );
  }
  if (category) {
    items = items.filter((s) => s.category.toLowerCase() === category);
  }

  items.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

  const count = items.length;
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const start = (page - 1) * pageSize;
  const results = items.slice(start, start + pageSize).map(serializeAdminSkill);

  res.status(200).json({
    count,
    page,
    page_size: pageSize,
    total_pages: totalPages,
    next: page < totalPages ? `/api/v1/admin/skills/?page=${page + 1}&page_size=${pageSize}` : null,
    previous: page > 1 ? `/api/v1/admin/skills/?page=${page - 1}&page_size=${pageSize}` : null,
    results,
  });
});

adminSkillsRouter.get('/:id/', (req: AuthenticatedRequest, res: Response) => {
  const skill = store.skills.get(String(req.params.id));
  if (!skill) {
    res.status(404).json({ detail: 'Skill not found.' });
    return;
  }
  res.status(200).json(serializeAdminSkill(skill));
});

adminSkillsRouter.post('/', (req: AuthenticatedRequest, res: Response) => {
  const rawBody = req.body;
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    res.status(400).json({ detail: 'Invalid payload.' });
    return;
  }
  const body = rawBody as Record<string, unknown>;
  const errors: Record<string, string[]> = {};

  if (body.name !== undefined && typeof body.name !== 'string') {
    errors.name = ['Skill name must be a string.'];
  }
  if (body.category !== undefined && typeof body.category !== 'string') {
    errors.category = ['Category must be a string.'];
  }
  if (body.description !== undefined && typeof body.description !== 'string') {
    errors.description = ['Description must be a string.'];
  }

  const name = typeof body.name === 'string' ? normalizeSkillText(body.name) : '';
  const category = typeof body.category === 'string' ? normalizeSkillText(body.category) : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';

  if (!errors.name) {
    if (!name) {
      errors.name = ['Skill name cannot be blank.'];
    } else if (name.length > MAX_NAME_LENGTH) {
      errors.name = [`Skill name cannot exceed ${MAX_NAME_LENGTH} characters.`];
    } else if (hasDuplicateSkillName(name)) {
      errors.name = ['A canonical skill with this name already exists.'];
    }
  }

  if (!errors.category) {
    if (!category) {
      errors.category = ['Category cannot be blank.'];
    } else if (category.length > MAX_CATEGORY_LENGTH) {
      errors.category = [`Category cannot exceed ${MAX_CATEGORY_LENGTH} characters.`];
    }
  }

  if (!errors.description && description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = [`Description cannot exceed ${MAX_DESCRIPTION_LENGTH} characters.`];
  }

  if (Object.keys(errors).length > 0) {
    res.status(400).json(errors);
    return;
  }

  const ts = nowIso();
  const skill: SkillRecord = {
    id: randomUUID(),
    name,
    category,
    description,
    created_at: ts,
    updated_at: ts,
  };
  store.skills.set(skill.id, skill);
  res.status(201).json(serializeAdminSkill(skill));
});

adminSkillsRouter.patch('/:id/', (req: AuthenticatedRequest, res: Response) => {
  const skill = store.skills.get(String(req.params.id));
  if (!skill) {
    res.status(404).json({ detail: 'Skill not found.' });
    return;
  }

  const rawBody = req.body;
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    res.status(400).json({ detail: 'Invalid payload.' });
    return;
  }
  const body = rawBody as Record<string, unknown>;
  const errors: Record<string, string[]> = {};

  let nextName = skill.name;
  if (body.name !== undefined) {
    if (typeof body.name !== 'string') {
      errors.name = ['Skill name must be a string.'];
    } else {
      const cleaned = normalizeSkillText(body.name);
      if (!cleaned) {
        errors.name = ['Skill name cannot be blank.'];
      } else if (cleaned.length > MAX_NAME_LENGTH) {
        errors.name = [`Skill name cannot exceed ${MAX_NAME_LENGTH} characters.`];
      } else if (hasDuplicateSkillName(cleaned, skill.id)) {
        errors.name = ['A canonical skill with this name already exists.'];
      } else {
        nextName = cleaned;
      }
    }
  }

  let nextCategory = skill.category;
  if (body.category !== undefined) {
    if (typeof body.category !== 'string') {
      errors.category = ['Category must be a string.'];
    } else {
      const cleaned = normalizeSkillText(body.category);
      if (!cleaned) {
        errors.category = ['Category cannot be blank.'];
      } else if (cleaned.length > MAX_CATEGORY_LENGTH) {
        errors.category = [`Category cannot exceed ${MAX_CATEGORY_LENGTH} characters.`];
      } else {
        nextCategory = cleaned;
      }
    }
  }

  let nextDescription = skill.description;
  if (body.description !== undefined) {
    if (typeof body.description !== 'string') {
      errors.description = ['Description must be a string.'];
    } else {
      const cleaned = body.description.trim();
      if (cleaned.length > MAX_DESCRIPTION_LENGTH) {
        errors.description = [`Description cannot exceed ${MAX_DESCRIPTION_LENGTH} characters.`];
      } else {
        nextDescription = cleaned;
      }
    }
  }

  if (Object.keys(errors).length > 0) {
    res.status(400).json(errors);
    return;
  }

  skill.name = nextName;
  skill.category = nextCategory;
  skill.description = nextDescription;
  skill.updated_at = nowIso();

  res.status(200).json(serializeAdminSkill(skill));
});

adminSkillsRouter.delete('/:id/', (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id);
  const skill = store.skills.get(id);
  if (!skill) {
    res.status(404).json({ detail: 'Skill not found.' });
    return;
  }

  const usage = getSkillUsageSummary(id);
  if (usage.total_references > 0) {
    res.status(400).json({
      detail:
        'Cannot delete skill because it is referenced by existing assessments or candidate records.',
      references: usage,
    });
    return;
  }

  store.skills.delete(id);
  res.status(204).send();
});
