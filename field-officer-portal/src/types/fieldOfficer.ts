export type InstitutionType = 'ORPHANAGE' | 'OLD_AGE_HOME';

export type AssignmentStatus =
  | 'PENDING'
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'RESCHEDULE_REQUESTED'
  | 'CANCELLED';

export type VisitPurpose = 'INITIAL_VERIFICATION' | 'REINSPECTION' | 'CLARIFICATION';

export type ChecklistResult =
  | 'VERIFIED'
  | 'NOT_VERIFIED'
  | 'NEEDS_CLARIFICATION'
  | 'NOT_APPLICABLE';

export type EvidenceCategory =
  | 'EXTERIOR'
  | 'NAME_BOARD'
  | 'FACILITIES'
  | 'ACCOMMODATION'
  | 'DINING_KITCHEN'
  | 'SANITATION'
  | 'SAFETY'
  | 'OTHER';

export interface OfficerUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  isActive?: boolean;
  createdAt?: string | null;
}

export interface OfficerProfileDocumentMeta {
  documentId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  fileAvailable: boolean;
}

export interface OfficerProfileDetail {
  id: string;
  fullName: string;
  dateOfBirth: string | null;
  phone: string;
  address: {
    houseAndStreet: string;
    city: string;
    district: string;
    state: string;
    pinCode: string;
  };
  qualification: {
    highestQualification: string;
    institutionName: string;
    passingYear: number;
  };
  experience: {
    experienceType: 'FRESHER' | 'EXPERIENCED';
    totalYears: number;
    previousOrganisation?: string;
    relevantExperienceSummary?: string;
  };
  qualificationCertificate: OfficerProfileDocumentMeta | null;
  experienceCertificate: OfficerProfileDocumentMeta | null;
  createdAt: string | null;
}

export interface OfficerProfileResponse {
  user: OfficerUser;
  assignedRegion: string | null;
  profile: OfficerProfileDetail | null;
  stats: {
    assigned: number;
    scheduled: number;
    inProgress: number;
    completedReports: number;
    compliantReports: number;
    issuesFoundReports: number;
  };
}

export interface RescheduleRequestDetail {
  requestedByRole?: 'INSTITUTION_REPRESENTATIVE' | 'VERIFICATION_OFFICER';
  requestedDate?: string;
  requestedTime?: string;
  reason: string;
  requestedAt: string;
  status?: 'PENDING' | 'RESOLVED';
  resolvedAt?: string;
  resolvedNote?: string;
}

export interface DashboardData {
  officer: OfficerUser;
  stats: {
    assigned: number;
    scheduled: number;
    inProgress: number;
    completedReports: number;
  };
  todaysSchedule: AssignmentSummary[];
  pendingRescheduleRequests?: AssignmentSummary[];
  recentAssignments: AssignmentSummary[];
  recentReports: Array<{
    id: string;
    reportCode: string;
    institutionName: string;
    overallOutcome: 'COMPLIANT' | 'ISSUES_FOUND';
    submittedAt: string;
  }>;
}

export interface AssignmentSummary {
  id: string;
  institutionId: string;
  institutionName: string;
  institutionType: InstitutionType;
  registrationNumber?: string;
  addressText: string;
  verificationStatus?: string;
  visitNumber: number;
  visitPurpose: VisitPurpose;
  scheduledDate: string;
  scheduledTimeSlot: string;
  status: AssignmentStatus;
  rescheduleRequest?: RescheduleRequestDetail;
  activeVisitId?: string | null;
}

export interface SubmittedDocumentRef {
  documentId: string;
  category: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt?: string;
  fileAvailable?: boolean;
}

export interface InstitutionDetail {
  id: string;
  name: string;
  institutionType: InstitutionType;
  registrationNumber?: string;
  description: string;
  residentCapacity?: number;
  contactEmail: string;
  contactPhone: string;
  address: {
    street?: string;
    city?: string;
    district?: string;
    state?: string;
    postalCode?: string;
    country?: string;
  };
  addressText: string;
  location: {
    area?: string;
  };
  representativeName?: string;
  representativeDesignation?: string;
  representativePhone?: string;
  submittedDocuments: SubmittedDocumentRef[];
  verificationStatus: string;
}

export interface AssignmentDetailResponse {
  assignment: {
    id: string;
    institutionId: string;
    visitNumber: number;
    visitPurpose: VisitPurpose;
    scheduledDate: string;
    scheduledTimeSlot: string;
    instructions: string;
    status: AssignmentStatus;
    startedAt?: string;
    completedAt?: string;
    rescheduleRequest?: RescheduleRequestDetail;
  };
  institution: InstitutionDetail;
  visitId: string | null;
  visitStatus: 'IN_PROGRESS' | 'SUBMITTED' | null;
  reportId: string | null;
}

export interface ChecklistItemDefinition {
  itemId: string;
  questionNumber: number;
  sectionKey: string;
  sectionTitle: string;
  scope: 'COMMON' | 'INSTITUTION_SPECIFIC';
  label: string;
  inputType: 'YES_NO' | 'NUMBER';
  required: boolean;
  registeredFieldKey?: string;
  helperText?: string;
}

export interface ChecklistResponseItem {
  itemId: string;
  sectionKey: string;
  scope: 'COMMON' | 'INSTITUTION_SPECIFIC';
  label: string;
  registeredValue?: string;
  observedValue?: string;
  result: ChecklistResult;
  remarks?: string;
  evidenceIds: string[];
}

export interface EvidenceItem {
  id: string;
  category: EvidenceCategory;
  description: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface VisitWorkspace {
  visit: {
    id: string;
    assignmentId: string;
    institutionId: string;
    visitNumber: number;
    institutionType: InstitutionType;
    checklistVersion: string;
    checklistResponses: ChecklistResponseItem[];
    overallObservations: string;
    issuesIdentified: string[];
    clarificationRequirements: string[];
    status: 'IN_PROGRESS' | 'SUBMITTED';
    startedAt: string;
    submittedAt?: string;
  };
  checklistDefinitions: ChecklistItemDefinition[];
  institution: InstitutionDetail;
  evidence: EvidenceItem[];
  reportId: string | null;
}

export interface InspectionHistoryItem {
  id: string;
  reportCode: string;
  visitId: string;
  assignmentId: string;
  institutionId: string;
  institutionName: string;
  institutionType: InstitutionType;
  visitNumber: number;
  overallOutcome: 'COMPLIANT' | 'ISSUES_FOUND';
  adminReviewStatus: 'PENDING_ADMIN_REVIEW' | 'REVIEWED' | 'REINSPECTION_REQUESTED';
  summaryCounts: {
    verified: number;
    notVerified: number;
    needsClarification: number;
    notApplicable: number;
    total: number;
  };
  startedAt: string;
  submittedAt: string;
}

export interface InspectionReportDetail {
  id: string;
  reportCode: string;
  visitNumber: number;
  institutionSnapshot: {
    name: string;
    institutionType: InstitutionType;
    registrationNumber?: string;
    description: string;
    residentCapacity?: number;
    contactEmail: string;
    contactPhone: string;
    addressText: string;
    representativeName?: string;
    representativeDesignation?: string;
    submittedDocuments: Array<{
      documentId: string;
      category: string;
      originalFileName: string;
    }>;
  };
  officerSnapshot: {
    name: string;
    email: string;
    phone: string;
  };
  checklistVersion: string;
  commonFindings: ChecklistResponseItem[];
  categoryFindings: ChecklistResponseItem[];
  summaryCounts: {
    verified: number;
    notVerified: number;
    needsClarification: number;
    notApplicable: number;
    total: number;
  };
  issuesIdentified: string[];
  clarificationRequirements: string[];
  overallSummary: string;
  evidenceReferences: Array<{
    evidenceId: string;
    category: EvidenceCategory;
    description: string;
    originalName: string;
    uploadedAt: string;
  }>;
  overallOutcome: 'COMPLIANT' | 'ISSUES_FOUND';
  adminReviewStatus: 'PENDING_ADMIN_REVIEW' | 'REVIEWED' | 'REINSPECTION_REQUESTED';
  startedAt: string;
  submittedAt: string;
}
