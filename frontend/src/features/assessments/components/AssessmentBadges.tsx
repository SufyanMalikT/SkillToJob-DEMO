import { Badge } from '../../../components/ui/Badge';
import type { AssessmentDifficulty, AssessmentStatus, TaskType } from '../types';

const difficultyLabel: Record<AssessmentDifficulty, string> = {
  BEGINNER: 'Beginner',
  INTERMEDIATE: 'Intermediate',
  ADVANCED: 'Advanced',
  EXPERT: 'Expert',
};

const difficultyVariant: Record<
  AssessmentDifficulty,
  'neutral' | 'accent' | 'evidence' | 'self-reported' | 'verified'
> = {
  BEGINNER: 'verified',
  INTERMEDIATE: 'accent',
  ADVANCED: 'evidence',
  EXPERT: 'self-reported',
};

const statusLabel: Record<AssessmentStatus, string> = {
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  ARCHIVED: 'Archived',
};

const statusVariant: Record<
  AssessmentStatus,
  'neutral' | 'accent' | 'verified' | 'self-reported' | 'planned'
> = {
  DRAFT: 'self-reported',
  PUBLISHED: 'verified',
  ARCHIVED: 'planned',
};

const taskTypeLabel: Record<TaskType, string> = {
  MULTIPLE_CHOICE: 'Multiple Choice',
  SHORT_ANSWER: 'Short Answer',
  PRACTICAL_TEXT: 'Practical Task',
};

export function DifficultyBadge({ difficulty }: { difficulty: AssessmentDifficulty }) {
  return <Badge variant={difficultyVariant[difficulty]}>{difficultyLabel[difficulty]}</Badge>;
}

export function AssessmentStatusBadge({ status }: { status: AssessmentStatus }) {
  return <Badge variant={statusVariant[status]}>{statusLabel[status]}</Badge>;
}

export function TaskTypeBadge({ taskType }: { taskType: TaskType }) {
  return <Badge variant="neutral">{taskTypeLabel[taskType]}</Badge>;
}
