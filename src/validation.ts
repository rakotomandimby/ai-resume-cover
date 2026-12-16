/**
 * Single source of truth for the required form fields.
 *
 * The same descriptors are used:
 *  - on the server (`validateForm`) as a backup validation;
 *  - in the browser, where they are serialized into the page (see
 *    `getClientValidationConfigJson`) and consumed by `views/partials/scripts.ejs`.
 *
 * The order of `FIELD_DESCRIPTORS` is the order of the fields on the form, and
 * therefore the order in which missing fields are listed to the user.
 */

export type FieldKey = 'token' | 'company' | 'position' | 'job' | 'language' | 'words';

/** `text`: free text, whitespace-only counts as empty. `choice`: radio group with a closed set of values. */
export type FieldType = 'text' | 'choice';

/** Named conditions that can make a field required. */
export type FieldCondition = 'searchCompany';

export interface FieldDescriptor {
  key: FieldKey;
  /** Human-readable label shown to the user. */
  label: string;
  type: FieldType;
  /** Closed set of accepted values (choice fields). */
  allowedValues?: readonly string[];
  /** When set, the field is only required if this condition is met. */
  requiredWhen?: FieldCondition;
  /** Short explanation of the condition, used in the summary shown in the modal. */
  requiredWhenNote?: string;
}

export interface WordCountOption {
  value: string;
  label: string;
  id: string;
  isDefault?: boolean;
}

export const UNLIMITED_WORD_COUNT = 'unlimited';

export const WORD_COUNT_OPTIONS: readonly WordCountOption[] = [
  { value: '100', label: '100', id: 'words100' },
  { value: '200', label: '200', id: 'words200' },
  { value: '300', label: '300', id: 'words300', isDefault: true },
  { value: UNLIMITED_WORD_COUNT, label: 'Use the best length', id: 'wordsUnlimited' },
];

export const ALLOWED_LANGUAGES: readonly string[] = ['English', 'French'];
export const ALLOWED_WORD_COUNTS: readonly string[] = WORD_COUNT_OPTIONS.map((option) => option.value);

export const FIELD_DESCRIPTORS: readonly FieldDescriptor[] = [
  { key: 'token', label: 'Token', type: 'text' },
  {
    key: 'company',
    label: 'Company name',
    type: 'text',
    requiredWhen: 'searchCompany',
    requiredWhenNote: 'only when company information is used',
  },
  { key: 'position', label: 'Position', type: 'text' },
  { key: 'job', label: 'Job description', type: 'text' },
  { key: 'language', label: 'Language', type: 'choice', allowedValues: ALLOWED_LANGUAGES },
  { key: 'words', label: 'Number of words', type: 'choice', allowedValues: ALLOWED_WORD_COUNTS },
];

export type ValidationReason = 'missing' | 'invalid';

export interface ValidationIssue {
  key: FieldKey;
  label: string;
  reason: ValidationReason;
  message: string;
}

/** Raw (untrusted) form values. `searchCompany` is `'true'` when the checkbox is checked. */
export interface FormValidationInput {
  token?: unknown;
  company?: unknown;
  position?: unknown;
  job?: unknown;
  language?: unknown;
  words?: unknown;
  searchCompany?: unknown;
}

export function buildIssueMessage(label: string, reason: ValidationReason): string {
  return reason === 'missing' ? `${label} is required.` : `${label} has an invalid value.`;
}

function isFieldRequired(descriptor: FieldDescriptor, input: FormValidationInput): boolean {
  if (descriptor.requiredWhen === 'searchCompany') {
    return input.searchCompany === 'true';
  }
  return true;
}

function validateField(descriptor: FieldDescriptor, input: FormValidationInput): ValidationIssue | null {
  if (!isFieldRequired(descriptor, input)) {
    return null;
  }

  const raw = input[descriptor.key];
  const value = typeof raw === 'string' ? raw : '';
  const isEmpty = descriptor.type === 'text' ? value.trim() === '' : value === '';

  if (isEmpty) {
    return {
      key: descriptor.key,
      label: descriptor.label,
      reason: 'missing',
      message: buildIssueMessage(descriptor.label, 'missing'),
    };
  }

  if (descriptor.allowedValues && !descriptor.allowedValues.includes(value)) {
    return {
      key: descriptor.key,
      label: descriptor.label,
      reason: 'invalid',
      message: buildIssueMessage(descriptor.label, 'invalid'),
    };
  }

  return null;
}

/**
 * Pure validation function. Returns one issue per missing/invalid field, in form order.
 * An empty array means the input is valid.
 */
export function validateForm(input: FormValidationInput): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const descriptor of FIELD_DESCRIPTORS) {
    const issue = validateField(descriptor, input);
    if (issue) {
      issues.push(issue);
    }
  }
  return issues;
}

/** Short summary of the required fields, displayed in the validation modal. */
export function getRequiredFieldSummary(): string {
  return FIELD_DESCRIPTORS.map((descriptor) =>
    descriptor.requiredWhenNote ? `${descriptor.label} (${descriptor.requiredWhenNote})` : descriptor.label
  ).join(', ');
}

/**
 * JSON configuration consumed by the browser script.
 * The string is escaped so that it can be safely inlined in a
 * `<script type="application/json">` element.
 */
export function getClientValidationConfigJson(): string {
  const config = {
    fields: FIELD_DESCRIPTORS.map((descriptor) => ({
      key: descriptor.key,
      label: descriptor.label,
      type: descriptor.type,
      allowedValues: descriptor.allowedValues ? [...descriptor.allowedValues] : undefined,
      requiredWhen: descriptor.requiredWhen,
    })),
  };

  return JSON.stringify(config)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

