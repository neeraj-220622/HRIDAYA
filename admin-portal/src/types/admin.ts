export type UserRole =
  | 'DONOR'
  | 'INSTITUTION_REPRESENTATIVE'
  | 'RESTAURANT_REPRESENTATIVE'
  | 'COMMUNITY_REPRESENTATIVE'
  | 'ADMIN'
  | 'VERIFICATION_OFFICER';

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface SystemHealth {
  success: boolean;
  message: string;
  database: string;
  timestamp: string;
}

export type InstitutionVerificationStatus =
  | 'NOT_SUBMITTED'
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'INSPECTION_SCHEDULED'
  | 'INSPECTION_COMPLETED'
  | 'CORRECTIONS_REQUIRED'
  | 'REINSPECTION_REQUESTED'
  | 'APPROVED'
  | 'REJECTED';

export type RestaurantApplicationStatus =
  | 'SUBMITTED'
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'CORRECTIONS_REQUIRED'
  | 'APPROVED'
  | 'REJECTED';

export type InspectionStatus =
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'REINSPECTION_REQUESTED'
  | 'CANCELLED';

export interface PrivateDocumentRef {
  id: string;
  category: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt?: string;
  fileAvailable?: boolean;
}

export interface VerificationHistoryEntry {
  id: string;
  action: string;
  actorName: string;
  actorRole: UserRole;
  remarks?: string;
  timestamp: string;
}

export type InspectionRating = 'SATISFACTORY' | 'NEEDS_IMPROVEMENT' | 'UNSATISFACTORY';

export interface InspectionChecklistItem {
  label: string;
  status: InspectionRating;
  note?: string;
}

export interface InspectionFindingEntry {
  itemId: string;
  sectionKey: string;
  scope?: string;
  label: string;
  registeredValue?: string;
  observedValue?: string;
  result: string;
  remarks?: string;
  evidenceIds?: string[];
}

export interface InspectionEvidenceRef {
  evidenceId: string;
  category: string;
  description?: string;
  originalName: string;
  uploadedAt?: string;
  secureEndpoint: string;
}

export interface InspectionSummaryCounts {
  verified: number;
  notVerified: number;
  needsClarification: number;
  notApplicable: number;
  total: number;
}

export interface InspectionReportSummary {
  id: string;
  reportCode?: string;
  visitNumber?: number;
  checklistVersion?: string;
  officerName: string;
  officerEmail?: string;
  officerPhone?: string;
  startedAt?: string;
  visitDate?: string;
  submittedAt: string;
  overallOutcome?: string;
  adminReviewStatus?: string;
  overallSummary?: string;
  summaryCounts?: InspectionSummaryCounts;
  issuesIdentified?: string[];
  clarificationRequirements?: string[];
  institutionSnapshot?: {
    name?: string;
    institutionType?: string;
    registrationNumber?: string;
    description?: string;
    residentCapacity?: number;
    addressText?: string;
    representativeName?: string;
    representativeDesignation?: string;
  };
  checklistFindings?: InspectionFindingEntry[];
  evidenceReferences?: InspectionEvidenceRef[];
  verifiedCapacity?: number;
  infrastructureStatus?: InspectionRating;
  hygieneStatus?: InspectionRating;
  residentCareStatus?: InspectionRating;
  documentsVerified?: boolean;
  findings?: string;
  officerNotes?: string;
  checklistItems?: InspectionChecklistItem[];
  reportDocumentId?: string;
  reportDocumentName?: string;
  recommendation?: 'RECOMMEND_APPROVAL' | 'RECOMMEND_REINSPECTION' | 'RECOMMEND_REJECTION';
}

export interface RescheduleRequestSummary {
  requestedByRole?: 'INSTITUTION_REPRESENTATIVE' | 'VERIFICATION_OFFICER';
  requestedDate?: string;
  requestedDateIso?: string;
  requestedTime?: string;
  reason: string;
  requestedAt: string;
  status: 'PENDING' | 'RESOLVED';
  resolvedAt?: string;
  resolvedNote?: string;
}

export interface InstitutionApplication {
  id: string;
  name: string;
  institutionType: 'ORPHANAGE' | 'OLD_AGE_HOME';
  registrationNumber?: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  residentCapacity?: number;
  address: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  area?: string;
  representativeName?: string;
  verificationStatus: InstitutionVerificationStatus;
  isActive: boolean;
  submittedAt: string;
  documents: PrivateDocumentRef[];
  assignmentId?: string;
  assignmentStatus?:
    | 'PENDING'
    | 'ASSIGNED'
    | 'SCHEDULED'
    | 'IN_PROGRESS'
    | 'RESCHEDULE_REQUESTED'
    | 'REINSPECTION_REQUESTED'
    | 'COMPLETED'
    | 'CANCELLED';
  assignedAt?: string;
  assignedOfficerId?: string;
  assignedOfficerName?: string;
  scheduledVisitAt?: string;
  scheduledVisitIso?: string;
  rescheduleRequest?: RescheduleRequestSummary;
  inspectionReport?: InspectionReportSummary;
  verificationHistory: VerificationHistoryEntry[];
}

export interface RestaurantApplication {
  id: string;
  restaurantName: string;
  businessType: string;
  ownerName: string;
  ownerFullName: string;
  yearEstablished?: number;
  numberOfOutlets?: number;
  description: string;
  mobileNumber: string;
  city: string;
  district?: string;
  state: string;
  pinCode: string;
  fssaiNumber: string;
  fssaiCategory: string;
  fssaiCertificateDocumentId?: string;
  ownerIdentityDocumentId?: string;
  privateDocuments: PrivateDocumentRef[];
  applicationStatus: RestaurantApplicationStatus;
  submittedAt: string;
  reviewRemarks?: string;
  verificationHistory: VerificationHistoryEntry[];
}

export interface FieldOfficerProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  assignedRegion?: string;
  isActive: boolean;
  activeAssignmentsCount: number;
  completedInspectionsCount: number;
  createdAt: string;
}

export interface InspectionAssignment {
  id: string;
  institutionId: string;
  institutionName: string;
  institutionType: 'ORPHANAGE' | 'OLD_AGE_HOME';
  city: string;
  officerId: string;
  officerName: string;
  scheduledAt: string;
  status: InspectionStatus;
  report?: InspectionReportSummary;
}

export interface PlatformUserRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  authProvider?: 'LOCAL' | 'GOOGLE';
  isActive: boolean;
  createdAt?: string;
}

export interface AdminNeedRow {
  id: string;
  title: string;
  category: string;
  institutionId: string;
  institutionName: string;
  institutionType: 'ORPHANAGE' | 'OLD_AGE_HOME';
  city: string;
  area: string;
  urgency: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  unit: string;
  requiredQuantity: number;
  remainingQuantity: number;
  status: 'OPEN' | 'FULFILLED' | 'PENDING' | 'EXPIRED';
  occasionType?: string;
  createdAt?: string;
}

export interface AdminDonationRow {
  id: string;
  donorName: string;
  needTitle: string;
  institutionName: string;
  category: string;
  quantity: number;
  unit: string;
  contributionType: 'INDIVIDUAL' | 'COMMUNITY';
  communityName?: string;
  status: 'SUBMITTED' | 'ACCEPTED' | 'IN_TRANSIT' | 'RECEIVED' | 'CANCELLED';
  createdAt: string;
}

export interface AdminFoodOfferRow {
  id: string;
  restaurantName: string;
  title: string;
  servings: number;
  city: string;
  collectionWindow: string;
  safetyVerified: boolean;
  status: 'ACTIVE' | 'ALLOCATED' | 'EXPIRED' | 'REJECTED';
}

export interface AdminComplaintRow {
  id: string;
  category: string;
  raisedByName: string;
  targetName: string;
  summary: string;
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED';
  createdAt: string;
}

export interface AdminOverviewData {
  registeredUsers: number | null;
  verifiedInstitutions: number | null;
  pendingInstitutionVerifications: number | null;
  pendingRestaurantVerifications: number | null;
  activeFieldOfficers: number | null;
  pendingInspections: number | null;
  publishedNeeds: number | null;
  totalDonations: number | null;
  activeFoodOffers: number | null;
  recentActivities: Array<{
    id: string;
    title: string;
    detail: string;
    timestamp: string;
  }>;
}

export interface AdminReportsData {
  verificationBreakdown: Array<{ label: string; count: number }>;
  institutionStats: {
    total: number;
    approved: number;
    pending: number;
    rejected: number;
  };
  restaurantStats: {
    total: number;
    approved: number;
    pending: number;
    rejected: number;
  };
  donationTrend: Array<{ label: string; count: number }>;
  officerPerformance: Array<{
    officerId: string;
    officerName: string;
    assignedCount: number;
    completedCount: number;
    reinspectionCount: number;
  }>;
}

export type EndpointAvailability = 'LIVE' | 'MISSING_API' | 'UNAUTHORIZED' | 'ERROR';

export interface AdminApiResult<T> {
  status: EndpointAvailability;
  endpoint: string;
  httpStatus?: number;
  message?: string;
  data?: T;
  sourceNote?: string;
}
