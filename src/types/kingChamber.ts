// ============================================================================
// Empire Quest — King's Chamber Types
// ============================================================================
// Advisor system, proposal system, delegation, workload, and project tracking
// for the King's Chamber ruler interface.
// ============================================================================

import type { Position } from '../types';

// ============================================================================
// Advisor Types
// ============================================================================

export type AdvisorPosition =
  | 'royal_architect'
  | 'treasurer'
  | 'marshal'
  | 'quartermaster'
  | 'agricultural_minister'
  | 'scholar_general'
  | 'spymaster'
  | 'court_physician'
  | 'trade_minister'
  | 'diplomatic_envoy'
  | 'chancellor'
  | 'master_engineer'
  | 'royal_messenger'
  | 'court_mystic';

export const ADVISOR_POSITION_NAMES: Record<AdvisorPosition, string> = {
  royal_architect: 'Royal Architect',
  treasurer: 'Treasurer',
  marshal: 'Marshal',
  quartermaster: 'Quartermaster General',
  agricultural_minister: 'Agricultural Minister',
  scholar_general: 'Scholar-General',
  spymaster: 'Spymaster',
  court_physician: 'Court Physician',
  trade_minister: 'Trade Minister',
  diplomatic_envoy: 'Diplomatic Envoy',
  chancellor: 'Chancellor',
  master_engineer: 'Master Engineer',
  royal_messenger: 'Royal Messenger',
  court_mystic: 'Court Mystic',
};

export const ADVISOR_POSITION_ICONS: Record<AdvisorPosition, string> = {
  royal_architect: '🏛️',
  treasurer: '💰',
  marshal: '⚔️',
  quartermaster: '📦',
  agricultural_minister: '🌾',
  scholar_general: '📚',
  spymaster: '🗡️',
  court_physician: '🏥',
  trade_minister: '⚖️',
  diplomatic_envoy: '🕊️',
  chancellor: '📜',
  master_engineer: '🔧',
  royal_messenger: '📯',
  court_mystic: '🔮',
};

export type AdvisorPersonality =
  | 'ambitious'
  | 'loyal'
  | 'corrupt'
  | 'scholarly'
  | 'military'
  | 'diplomatic'
  | 'artistic'
  | 'pragmatic'
  | 'idealistic'
  | 'cunning'
  | 'honest'
  | 'timid'
  | 'bold'
  | 'patient'
  | 'impatient';

export type PoliticalFaction =
  | 'reformists'
  | 'traditionalists'
  | 'military_first'
  | 'trade_focused'
  | 'scholar_guild'
  | 'independent'
  | 'religious_order'
  | 'merchant_class';

export interface AdvisorRelationship {
  advisorId: string;
  warmth: number; // -100 to 100
  trust: number; // 0 to 100
  rivalry: number; // 0 to 100
}

export interface AdvisorProjectRecord {
  projectId: string;
  projectName: string;
  role: 'lead' | 'support' | 'consultant';
  outcome: 'success' | 'partial' | 'failure' | 'ongoing';
  tickCompleted: number;
  notes?: string;
}

export interface Advisor {
  id: string;
  name: string;
  portrait: string; // emoji or CSS class
  age: number;
  position: AdvisorPosition;
  background: string;
  nationality: string;

  // Core stats (1-10)
  expertise: Record<string, number>; // skill name → level
  loyalty: number; // 0-100
  honesty: number; // 0-100
  ambition: number; // 0-100
  corruption: number; // 0-100
  competence: number; // 0-100

  // Work
  workload: number; // 0-100 (percentage)
  salary: number; // gold per month
  projectHistory: AdvisorProjectRecord[];

  // Politics
  faction: PoliticalFaction;
  relationships: AdvisorRelationship[];

  // Hidden traits
  hiddenTraits: string[];
  secretAgenda?: string;

  // Status
  isHired: boolean;
  isAvailable: boolean; // can be hired
  isImprisoned: boolean;
  isExiled: boolean;
  health: number; // 0-100
  morale: number; // 0-100

  // Hiring negotiation
  minSalary: number;
  demands?: string[];
  references?: string[];

  tickHired: number;
  tickDismissed?: number;
}

// ============================================================================
// Proposal Types
// ============================================================================

export type ProposalType =
  | 'castle'
  | 'wall'
  | 'tower'
  | 'bridge'
  | 'road'
  | 'port'
  | 'warehouse'
  | 'university'
  | 'farm'
  | 'irrigation'
  | 'hospital'
  | 'market'
  | 'mine'
  | 'military_campaign'
  | 'trade_agreement'
  | 'research_program'
  | 'emergency_response'
  | 'fortification'
  | 'garrison'
  | 'supply_line';

export type ProposalStatus =
  | 'draft'
  | 'presented'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'revised'
  | 'cancelled';

export type DelegationLevel =
  | 'direct'      // King approves everything
  | 'guided'      // King sets budget/deadline/quality, advisor handles details
  | 'full';       // Advisor manages everything, reports only major events

export interface ProposalMaterial {
  resourceType: string;
  quantity: number;
  unit: string;
}

export interface ProposalWorker {
  type: 'laborer' | 'specialist' | 'engineer' | 'soldier' | 'artisan';
  count: number;
  duration: number; // ticks
}

export interface ProposalRisk {
  type: string;
  probability: number; // 0-1
  impact: number; // 0-10
  description: string;
  mitigation?: string;
}

export interface CastleDesign {
  id: string;
  name: string;
  description: string;
  style: 'keep' | 'concentric' | 'hilltop' | 'coastal' | 'border_fort' | 'hill_fort';

  // Dimensions
  wallHeight: number; // meters
  wallThickness: number; // meters
  towerCount: number;
  towerHeight: number; // meters
  gateCount: number;
  baileySize: number; // square meters

  // Features
  hasKeep: boolean;
  hasWell: boolean;
  hasVault: boolean;
  hasBarracks: boolean;
  hasStables: boolean;
  hasWorkshop: boolean;
  hasGranary: boolean;
  hasHospital: boolean;
  hasMarket: boolean;

  // Defense
  defensiveRating: number; // 0-100
  garrisonCapacity: number;
  siegeResistance: number; // 0-100

  // Construction
  totalCost: number; // gold
  materials: ProposalMaterial[];
  workers: ProposalWorker[];
  estimatedDuration: number; // ticks
  constructionStages: ConstructionStage[];

  // Maintenance
  monthlyUpkeep: number; // gold
  garrisonUpkeep: number; // gold per soldier per month

  // Effects
  economicEffect: number; // -10 to 10
  militaryEffect: number; // 0-10
  populationEffect: number; // 0-10
  terrainSuitability: Record<string, number>; // terrain type → suitability 0-1

  // Water & Supply
  waterSelfSufficient: boolean;
  dailyWaterNeed: number;
  dailyFoodNeed: number;
  supplyRadius: number; // km
}

export interface ConstructionStage {
  id: string;
  name: string;
  description: string;
  duration: number; // ticks
  cost: number; // gold
  materials: ProposalMaterial[];
  workers: ProposalWorker[];
  prerequisites: string[]; // stage IDs
}

export interface Proposal {
  id: string;
  type: ProposalType;
  name: string;
  description: string;
  status: ProposalStatus;

  // Authorship
  advisorId: string;
  advisorName: string;
  presentedAt: number; // tick

  // Location
  location: Position;
  locationName: string;
  kingdomId: string;

  // Design (for construction proposals)
  design?: CastleDesign;
  alternativeDesigns?: CastleDesign[];

  // Cost & Resources
  totalCost: number; // gold
  materials: ProposalMaterial[];
  workers: ProposalWorker[];
  estimatedDuration: number; // ticks

  // Effects
  economicEffect: number; // -10 to 10
  militaryEffect: number; // 0-10
  politicalEffect: number; // -10 to 10
  logisticalEffect: number; // -10 to 10

  // Risks
  risks: ProposalRisk[];
  weatherRisks: string[];

  // Confidence
  confidenceLevel: number; // 0-100

  // Delegation
  delegationLevel: DelegationLevel;
  budgetCap?: number; // for guided delegation
  deadline?: number; // tick
  qualityTarget?: number; // 0-100

  // Revision history
  revisionCount: number;
  revisionNotes?: string;

  // Approval
  approvedBy?: string; // advisorId of approving advisor (if delegated)
  approvedAt?: number; // tick
  rejectedReason?: string;

  // Links to active project
  linkedProjectId?: string;
}

// ============================================================================
// Project Types (active construction)
// ============================================================================

export type ProjectStatus =
  | 'planning'
  | 'under_construction'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'abandoned';

export interface ProjectReport {
  id: string;
  projectId: string;
  advisorId: string;
  tick: number;
  tickSent: number;
  tickReceived?: number; // when king receives it
  type: 'progress' | 'delay' | 'cost_overrun' | 'incident' | 'completion' | 'failure' | 'request';
  title: string;
  message: string;
  severity: 'routine' | 'important' | 'critical';
  data?: Record<string, unknown>;
  read: boolean;
}

export interface ProjectIssue {
  id: string;
  projectId: string;
  type: 'material_shortage' | 'worker_shortage' | 'strike' | 'corruption' | 'theft' |
         'sabotage' | 'weather_delay' | 'design_defect' | 'cost_overrun' |
         'political_resistance' | 'enemy_attack' | 'advisor_death' | 'advisor_betrayal';
  tick: number;
  description: string;
  severity: 'minor' | 'moderate' | 'major' | 'critical';
  resolved: boolean;
  resolutionNotes?: string;
}

export interface ActiveProject {
  id: string;
  proposalId: string;
  type: ProposalType;
  name: string;
  status: ProjectStatus;

  // Location
  location: Position;
  kingdomId: string;

  // Design
  design?: CastleDesign;

  // Progress
  currentStage: number; // index into construction stages
  progress: number; // 0-100
  completionTick?: number;

  // Resources
  budgetAllocated: number;
  budgetSpent: number;
  materialsRequired: ProposalMaterial[];
  materialsDelivered: ProposalMaterial[];
  workersAssigned: ProposalWorker[];
  workersActive: number;

  // Management
  leadAdvisorId: string;
  delegationLevel: DelegationLevel;

  // Timeline
  startedAt: number; // tick
  plannedCompletion: number; // tick
  actualCompletion?: number; // tick

  // Issues
  issues: ProjectIssue[];
  reports: ProjectReport[];

  // Cost tracking
  originalCost: number;
  currentCost: number;
  costOverrun: number; // percentage

  // Quality
  qualityTarget: number; // 0-100
  estimatedFinalQuality: number; // 0-100
}

// ============================================================================
// Workload Types
// ============================================================================

export interface WorkloadItem {
  id: string;
  type: 'pending_decision' | 'unread_report' | 'active_project' | 'military_campaign' |
        'diplomatic_negotiation' | 'travel' | 'illness' | 'ceremonial_obligation' | 'court_dispute';
  title: string;
  urgency: number; // 0-100
  tickCreated: number;
  tickResolved?: number;
  resolved: boolean;
}

export interface WorkloadState {
  items: WorkloadItem[];
  totalLoad: number; // 0-100
  capacity: number; // 0-100 (can be increased by better administration)
  pendingDecisions: number;
  unreadReports: number;
  activeDirectProjects: number;
  militaryCampaigns: number;
  diplomaticNegotiations: number;
  isOverloaded: boolean;
  consequences: string[]; // active negative effects
}

// ============================================================================
// King's Chamber State
// ============================================================================

export interface KingLocation {
  type: 'throne_room' | 'council_chamber' | 'royal_office' | 'war_room' |
        'traveling_tent' | 'castle_chamber' | 'ship_cabin';
  name: string;
  position: Position;
  kingdomId: string;
  description: string;
  // Extended fields for physical simulation
  locationId?: string;
  locationName?: string;
  locationType?: 'capital_palace' | 'field_camp' | 'traveling' | 'border_fortress';
  courtLocation?: string;
  travelStatus?: 'stationary' | 'traveling' | 'delayed';
  health?: number;
  safety?: number;
  communicationReach?: number;
  localTreasuryAccess?: boolean;
  nearbyAdvisors?: string[];
  nearbyProjects?: string[];
  nearbyThreats?: string[];
  travelOptions?: string[];
  expectedTravelTime?: number;
}

export interface KingChamberState {
  // Advisors
  advisors: Record<string, Advisor>;
  availableCandidates: Advisor[];
  vacantPositions: AdvisorPosition[];

  // Proposals
  proposals: Record<string, Proposal>;
  proposalQueue: string[]; // proposal IDs in presentation order

  // Active projects
  activeProjects: Record<string, ActiveProject>;

  // Reports
  reports: Record<string, ProjectReport>;
  unreadReports: string[];

  // Workload
  workload: WorkloadState;

  // King's location
  kingLocation: KingLocation;

  // Messages
  messages: KingMessage[];

  // Political state
  politicalPressure: number; // 0-100
  courtMorale: number; // 0-100
  treasuryAtLocation: number;
  realmEstimatedResources: Record<string, number>;
  reportingDelayTicks: number; // average delay

  // UI state
  activeTab: 'council' | 'proposals' | 'projects' | 'reports' | 'hire' | 'workload';
  selectedAdvisor: string | null;
  selectedProposal: string | null;
  selectedProject: string | null;
  showCastleViewer: boolean;
}

export interface KingMessage {
  id: string;
  fromAdvisorId: string;
  fromAdvisorName: string;
  tick: number;
  tickSent: number;
  tickReceived?: number;
  type: 'proposal' | 'report' | 'urgent' | 'routine' | 'personal';
  title: string;
  body: string;
  read: boolean;
  requiresResponse: boolean;
  responseDeadline?: number; // tick
}

// ============================================================================
// Advisor Candidate Types
// ============================================================================

export interface AdvisorCandidate extends Advisor {
  candidateId: string;
  interviewNotes?: string;
  referenceCheck?: 'pending' | 'positive' | 'negative' | 'not_done';
}

// ============================================================================
// Project Types (simplified for store)
// ============================================================================

export interface Project {
  id: string;
  proposalId: string;
  name: string;
  type: ProposalType;
  status: 'planning' | 'active' | 'paused' | 'completed' | 'failed' | 'abandoned';
  delegationLevel: DelegationLevel;
  leadAdvisorId: string | null;
  budget: number;
  spent: number;
  progress: number;
  startDate: number;
  estimatedCompletion: number;
  completedAt?: number;
  materials: ProposalMaterial[];
  workers: ProposalWorker[];
  stages: ConstructionStage[];
  completedStages: string[];
  location: Position;
  risks: ProposalRisk[];
  triggeredRisks: string[];
  costOverrun: number;
  delay: number;
  quality: number;
  reports: ProjectReport[];
}

// ============================================================================
// Royal Workload (simplified for store)
// ============================================================================

export interface RoyalWorkload {
  pendingDecisions: number;
  unreadCriticalReports: number;
  activeDirectControlProjects: number;
  activeWars: number;
  diplomaticNegotiations: number;
  courtDisputes: number;
  travel: boolean;
  illness: boolean;
  ceremonialObligations: number;
  emergencyEvents: number;
  totalWorkload: number;
  recommendedCapacity: number;
}

// ============================================================================
// Save/Load
// ============================================================================

export interface KingChamberSaveData {
  version: number;
  tick: number;
  advisors: Record<string, Advisor>;
  availableCandidates: Advisor[];
  proposals: Record<string, Proposal>;
  activeProjects: Record<string, ActiveProject>;
  reports: Record<string, ProjectReport>;
  workload: WorkloadState;
  kingLocation: KingLocation;
  messages: KingMessage[];
  politicalPressure: number;
  courtMorale: number;
}