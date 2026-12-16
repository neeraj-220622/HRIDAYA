import { UserRole } from '../../models/user.model';
import { FORM_REGISTRY, FormDefinition } from './chatbot.formRegistry';
import { ROLE_ALLOWED_ROUTES } from './chatbot.validator';

export type ChatActionCategory =
  | 'NAVIGATION'
  | 'OPEN_NOTIFICATIONS'
  | 'OPEN_SUPPORT'
  | 'OPEN_FORM'
  | 'FILL_FIELD'
  | 'MODIFY_FIELD'
  | 'CLEAR_FIELD'
  | 'SELECT_OPTION'
  | 'DESCRIPTION_DRAFT'
  | 'ACCEPT_DESCRIPTION'
  | 'CANCEL_OPERATION'
  | 'REVIEW_FORM'
  | 'REQUEST_SUBMIT'
  | 'CONFIRM_SUBMIT'
  | 'MANAGE_ITEMS'
  | 'OPEN_PROFILE'
  | 'SEARCH_DATA'
  | 'OPEN_RECORD';

export type ChatActionRisk = 'LOW' | 'MEDIUM' | 'HIGH';

export interface ChatActionDefinition {
  id: string;
  category: ChatActionCategory;
  roles: readonly UserRole[];
  target: string;
  requiredContext: readonly string[];
  parameters: readonly string[];
  validation: string;
  confirmation: 'NEVER' | 'ON_REPLACE' | 'ALWAYS';
  risk: ChatActionRisk;
  execution: string;
  successCondition: string;
  failureHandling: string;
}

const routeActions: ChatActionDefinition[] = Object.entries(ROLE_ALLOWED_ROUTES)
  .flatMap(([role, routes]) =>
    routes.map((route) => ({
      id: `navigate:${role.toLowerCase()}:${route}`,
      category: 'NAVIGATION' as const,
      roles: [role as UserRole],
      target: route,
      requiredContext: ['authenticated user', 'matching role'],
      parameters: [],
      validation: 'Exact role route allowlist match; never accepts external URLs.',
      confirmation: 'NEVER' as const,
      risk: 'LOW' as const,
      execution: 'React Router navigate() from AICompanion.',
      successCondition: 'Location changes to the exact registered route.',
      failureHandling:
        'Keep current route and report protected-route redirect or navigation failure.',
    }))
  );

const notificationUiActions: ChatActionDefinition[] = (
  [
    'DONOR',
    'COMMUNITY_REPRESENTATIVE',
    'INSTITUTION_REPRESENTATIVE',
    'RESTAURANT_REPRESENTATIVE',
  ] as const
).map((role) => ({
  id: `ui:${role.toLowerCase()}:open-notifications`,
  category: 'OPEN_NOTIFICATIONS',
  roles: [role],
  target: 'header:NotificationBell',
  requiredContext: ['authenticated user', 'header mounted'],
  parameters: [],
  validation: 'Triggers top navigation NotificationBell open state and refresh.',
  confirmation: 'NEVER',
  risk: 'LOW',
  execution: 'AICompanionContext trigger opens NotificationBell dropdown.',
  successCondition: 'Recent notifications drawer is opened.',
  failureHandling: 'Inform user to click the Bell icon in the top navigation bar.',
}));

function formActions(form: FormDefinition): ChatActionDefinition[] {
  const base = {
    roles: form.allowedRoles,
    target: `${form.route} (${form.formId})`,
    requiredContext: ['authenticated matching role', 'registered form definition'],
    parameters: ['field', 'value'],
    validation:
      'Registered field type, requiredness, bounds and enum/dynamic options; application validation remains authoritative.',
    execution: 'Validated patch sent through AICompanionContext to the mounted React form adapter.',
    successCondition: 'The form adapter applies the patch and synchronizes its controlled state.',
    failureHandling: 'Reject unknown/invalid fields and explain the missing form or invalid value.',
  };

  const actions: ChatActionDefinition[] = [
    {
      ...base,
      id: `open-form:${form.formId}`,
      category: 'OPEN_FORM',
      requiredContext: [...base.requiredContext, 'approved form route'],
      parameters: [],
      validation: 'Exact registered form route and role access.',
      confirmation: 'NEVER',
      risk: 'LOW',
      execution: 'React Router navigation; donor route action opens the existing modal.',
      successCondition: 'Form adapter registers after the actual form component mounts and is visible.',
      failureHandling: 'Wait for the form mount; report if a role guard redirects or the form never registers.',
    },
    {
      ...base,
      id: `fill-field:${form.formId}`,
      category: 'FILL_FIELD',
      confirmation: 'ON_REPLACE',
      risk: 'MEDIUM',
      requiredContext: [...base.requiredContext, 'active mounted form'],
      successCondition: 'Controlled form state reflects the accepted value.',
    },
    {
      ...base,
      id: `modify-field:${form.formId}`,
      category: 'MODIFY_FIELD',
      confirmation: 'ON_REPLACE',
      risk: 'MEDIUM',
      requiredContext: [...base.requiredContext, 'active mounted form', 'unambiguous field reference'],
      successCondition: 'Controlled form state reflects the replacement value.',
    },
    {
      ...base,
      id: `clear-field:${form.formId}`,
      category: 'CLEAR_FIELD',
      confirmation: 'ALWAYS',
      risk: 'MEDIUM',
      requiredContext: [...base.requiredContext, 'active mounted form'],
      validation: 'Only optional fields may be cleared; confirmation is required before destructive clearing.',
      successCondition: 'The form adapter synchronizes an empty value.',
    },
    {
      ...base,
      id: `select-option:${form.formId}`,
      category: 'SELECT_OPTION',
      confirmation: 'ON_REPLACE',
      risk: 'MEDIUM',
      validation: 'Value must match a registered static or dynamic option after normalization.',
    },
    {
      ...base,
      id: `description-draft:${form.formId}`,
      category: 'DESCRIPTION_DRAFT',
      parameters: ['description intent', 'registered description field'],
      confirmation: 'NEVER',
      risk: 'LOW',
      validation: 'Use only source description and supplied facts; keep draft separate pending user approval.',
      successCondition: 'A draft is shown separately and the form remains unchanged.',
    },
    {
      ...base,
      id: `accept-description:${form.formId}`,
      category: 'ACCEPT_DESCRIPTION',
      parameters: ['draft id'],
      confirmation: 'ALWAYS',
      risk: 'MEDIUM',
      validation: 'Only the currently shown description draft may be accepted.',
      successCondition: 'User accepts and the active form adapter receives the description patch.',
    },
    {
      ...base,
      id: `review-form:${form.formId}`,
      category: 'REVIEW_FORM',
      parameters: [],
      confirmation: 'NEVER',
      risk: 'LOW',
      validation: 'Read current registered values and run live form validation.',
      successCondition: 'A review summary reflects synchronized form context; no submission occurs.',
    },
    {
      ...base,
      id: `request-submit:${form.formId}`,
      category: 'REQUEST_SUBMIT',
      parameters: [],
      confirmation: 'ALWAYS',
      risk: 'HIGH',
      requiredContext: [...base.requiredContext, 'active mounted form', 'all required fields valid'],
      validation: 'Run live frontend + schema validation, display final review summary, and require explicit user confirmation.',
      execution: 'Shows final review summary and explicit Confirm & Submit prompt without submitting.',
      successCondition: 'User sees full review summary and explicit confirmation control.',
    },
    {
      ...base,
      id: `confirm-submit:${form.formId}`,
      category: 'CONFIRM_SUBMIT',
      parameters: ['reviewFingerprint'],
      confirmation: 'ALWAYS',
      risk: 'HIGH',
      requiredContext: [...base.requiredContext, 'active mounted form', 'explicit post-review confirmation'],
      validation: 'Executes existing React form submit handler preserving idempotency keys, auth, and backend validation.',
      execution: 'Invokes registered React form adapter submit() handler and awaits backend confirmation.',
      successCondition: 'Backend API responds 2xx and form records the transaction.',
    },
    {
      ...base,
      id: `cancel:${form.formId}`,
      category: 'CANCEL_OPERATION',
      parameters: [],
      confirmation: 'NEVER',
      risk: 'LOW',
      validation: 'Cancel only the assistant autofill or submission confirmation session; never discard user work.',
      successCondition: 'Pending assistant patch / confirmation is cleared.',
      failureHandling: 'Preserve visible form values and explain that only assistant action was cancelled.',
    },
  ];

  if (form.supportsMultiItem) {
    actions.push({
      ...base,
      id: `manage-items:${form.formId}`,
      category: 'MANAGE_ITEMS',
      parameters: ['operation', 'itemIndex'],
      confirmation: 'ON_REPLACE',
      risk: 'MEDIUM',
      requiredContext: [...base.requiredContext, 'active mounted form'],
      validation: 'Add or remove item rows within form limits (1..20 items; locked fulfilled rows protected).',
      execution: 'Calls mounted NeedForm addItem / removeItem adapter handler.',
      successCondition: 'Visible requested-items list reflects the added or removed row.',
    });
  }

  return actions;
}

export const CHAT_ACTION_REGISTRY: readonly ChatActionDefinition[] = [
  ...routeActions,
  ...notificationUiActions,
  ...FORM_REGISTRY.flatMap(formActions),
];

export function getRegisteredChatActions(role: UserRole): ChatActionDefinition[] {
  return CHAT_ACTION_REGISTRY.filter((action) => action.roles.includes(role));
}

export function getRegisteredChatForm(formId: string, role: UserRole): FormDefinition | null {
  return (
    FORM_REGISTRY.find(
      (form) => form.formId === formId && form.allowedRoles.includes(role)
    ) ?? null
  );
}
