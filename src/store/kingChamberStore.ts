// ============================================================================
// Empire Quest — King's Chamber Store
// ============================================================================
// State management for the King's Chamber: advisors, proposals, projects,
// delegation, workload, and the ruling experience.
// ============================================================================

import { create } from 'zustand';
import type {
  Advisor, AdvisorPosition, Proposal, CastleDesign,
  DelegationLevel, ProposalStatus, AdvisorCandidate,
} from '../types/kingChamber';
import { ADVISOR_POSITION_NAMES, ADVISOR_POSITION_ICONS } from '../types/kingChamber';
import type { Position } from '../types';

// ============================================================================
// Advisor Generation
// ============================================================================

const FIRST_NAMES = [
  'Aldric', 'Brennan', 'Cedric', 'Dorian', 'Edmund', 'Felix', 'Gareth', 'Hugo',
  'Isaac', 'Julian', 'Kael', 'Liam', 'Marcus', 'Nolan', 'Orion', 'Percival',
  'Quentin', 'Rowan', 'Silas', 'Theodore', 'Ulric', 'Vance', 'Willem', 'Xavier',
  'Yorick', 'Zephyr', 'Amara', 'Brynhild', 'Celeste', 'Diana', 'Elara', 'Freya',
  'Gwendolyn', 'Helena', 'Isolde', 'Juliet', 'Katarina', 'Lilith', 'Morgana',
  'Nerissa', 'Octavia', 'Petra', 'Ravenna', 'Seraphina', 'Theodora', 'Ursula',
];

const LAST_NAMES = [
  'of Ashford', 'Blackwood', 'of Cairnholm', 'Dunmore', 'Evermore', 'of Falken',
  'Greycloak', 'of Haldor', 'Ironheart', 'of Jorvash', 'Kingsley', 'of Lysander',
  'Morvath', 'of Nightvale', 'Oakenshield', 'of Pyrestone', 'Quillworth',
  'of Ravenmere', 'Stormborn', 'of Thorne', 'Underhill', 'of Valtor',
  'Wintermere', 'of Yarrow', 'of Zephyria', 'Ashford', 'Brightwater',
  'of Coldmere', 'Duskwalker', 'of Eastwatch', 'Fairwind', 'of Grimshaw',
  'Hawklight', 'of Ironforge', 'Jasper', 'of Kestrel', 'Longstride',
  'of Moonhaven', 'Nighthollow', 'of Oakhaven', 'Proudfoot', 'of Quillwood',
  'Ravencrest', 'of Shadowmere', 'Thornwall', 'of Underkeep', 'Valerius',
];

const BACKGROUNDS = [
  'Noble birth, trained in statecraft',
  'Commoner who rose through merit',
  'Former military commander turned administrator',
  'Scholar from a prestigious university',
  'Merchant who learned the value of gold',
  'Exiled noble seeking redemption',
  'Guild master with deep connections',
  'Former spy with unmatched intelligence',
  'Engineer who built legendary fortresses',
  'Physician who served in wartime',
  'Diplomat who negotiated peace between kingdoms',
  'Farmer who understood the land deeply',
  'Monk who studied ancient texts',
  'Blacksmith who forged weapons for kings',
  'Navigator who charted unknown waters',
];

const SECRET_AGENDAS = [
  'Seeks to become Chancellor',
  'Plots to gain royal favor through grand projects',
  'Secretly loyal to a rival faction',
  'Wants to reform the tax system',
  'Dreams of founding a university',
  'Plans to expand military influence',
  'Hides a connection to a foreign power',
  'Seeks to protect the common people',
  'Wants to modernize the kingdom',
  'Plans to retire to a quiet estate',
  'Seeks revenge against a former rival',
  'Wants to prove their worth to the crown',
];

const HIDDEN_TRAITS = [
  'Secretly brilliant', 'Hidden cowardice', 'Undetected corruption',
  'Loyal to a fault', 'Ambitious beyond reason', 'Secret scholar',
  'Master manipulator', 'Genuine altruist', 'Fear of failure',
  'Obsessed with legacy', 'Secretly generous', 'Hides a disability',
  'Former criminal', 'Natural leader', 'Secret artist',
];

function generateAdvisorId(): string {
  return `advisor_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** Generate a realistic advisor with meaningful stats */
export function generateAdvisor(position: AdvisorPosition, kingdomId: string): Advisor {
  const name = `${pickRandom(FIRST_NAMES)} ${pickRandom(LAST_NAMES)}`;
  const age = randomInt(25, 65);

  const baseCompetence = Math.min(95, 40 + (age - 25) * 0.5 + randomInt(-10, 20));

  const expertise: Record<string, number> = {};
  const positionSkills: Record<AdvisorPosition, string[]> = {
    royal_architect: ['construction', 'engineering', 'defense', 'design', 'logistics'],
    treasurer: ['finance', 'accounting', 'trade', 'taxation', 'budgeting'],
    marshal: ['tactics', 'strategy', 'leadership', 'logistics', 'siege'],
    quartermaster: ['logistics', 'supply', 'procurement', 'transport', 'storage'],
    agricultural_minister: ['farming', 'irrigation', 'food_preservation', 'livestock', 'land_management'],
    scholar_general: ['research', 'education', 'innovation', 'administration', 'diplomacy'],
    spymaster: ['intelligence', 'infiltration', 'interrogation', 'counter_intelligence', 'diplomacy'],
    court_physician: ['medicine', 'surgery', 'herbalism', 'epidemiology', 'nutrition'],
    trade_minister: ['negotiation', 'economics', 'logistics', 'diplomacy', 'market_analysis'],
    diplomatic_envoy: ['diplomacy', 'negotiation', 'culture', 'languages', 'protocol'],
    chancellor: ['statecraft', 'law', 'administration', 'diplomacy', 'finance'],
    master_engineer: ['engineering', 'construction', 'mechanics', 'fortification', 'innovation'],
    royal_messenger: ['communication', 'navigation', 'stealth', 'endurance', 'observation'],
    court_mystic: ['divination', 'astronomy', 'history', 'philosophy', 'magic'],
  };

  for (const skill of positionSkills[position]) {
    const isPrimary = positionSkills[position].indexOf(skill) < 3;
    expertise[skill] = Math.min(10, Math.max(1, Math.round(baseCompetence / 10 + (isPrimary ? randomInt(0, 2) : randomInt(-1, 1)))));
  }

  const loyalty = randomInt(30, 95);
  const honesty = randomInt(20, 95);
  const ambition = randomInt(20, 90);
  const corruption = honesty > 70 ? randomInt(0, 20) : randomInt(10, 60);
  const minSalary = Math.round(baseCompetence * 3 + randomInt(-50, 100));

  const factions: import('../types/kingChamber').PoliticalFaction[] = [
    'reformists', 'traditionalists', 'military_first', 'trade_focused',
    'scholar_guild', 'independent', 'religious_order', 'merchant_class',
  ];

  const numHiddenTraits = randomInt(1, 3);
  const hiddenTraits: string[] = [];
  for (let i = 0; i < numHiddenTraits; i++) {
    const trait = pickRandom(HIDDEN_TRAITS);
    if (!hiddenTraits.includes(trait)) hiddenTraits.push(trait);
  }

  const secretAgenda = Math.random() < 0.3 ? pickRandom(SECRET_AGENDAS) : undefined;

  return {
    id: generateAdvisorId(),
    name,
    portrait: ADVISOR_POSITION_ICONS[position],
    age,
    position,
    background: pickRandom(BACKGROUNDS),
    nationality: kingdomId,
    expertise,
    loyalty,
    honesty,
    ambition,
    corruption,
    competence: Math.round(baseCompetence),
    workload: 0,
    salary: minSalary,
    projectHistory: [],
    faction: pickRandom(factions),
    relationships: [],
    hiddenTraits,
    secretAgenda,
    isHired: false,
    isAvailable: true,
    isImprisoned: false,
    isExiled: false,
    health: randomInt(70, 100),
    morale: randomInt(50, 90),
    minSalary,
    tickHired: 0,
  };
}

/** Generate a pool of candidate advisors for hiring */
export function generateCandidatePool(kingdomId: string, count: number = 8): AdvisorCandidate[] {
  const positions: AdvisorPosition[] = [
    'royal_architect', 'treasurer', 'marshal', 'quartermaster',
    'agricultural_minister', 'scholar_general',
  ];

  const candidates: AdvisorCandidate[] = [];
  for (let i = 0; i < count; i++) {
    const position = positions[i % positions.length];
    const advisor = generateAdvisor(position, kingdomId);
    candidates.push({
      ...advisor,
      candidateId: `candidate_${Date.now()}_${i}`,
      interviewNotes: undefined,
      referenceCheck: undefined,
    });
  }
  return candidates;
}

// ============================================================================
// Castle Design Generation
// ============================================================================

import type { ConstructionStage, ProposalRisk } from '../types/kingChamber';

function generateCastleDesign(
  id: string,
  name: string,
  style: CastleDesign['style'],
  costTier: 'cheap' | 'moderate' | 'expensive'
): CastleDesign {
  const costMultipliers = { cheap: 0.6, moderate: 1.0, expensive: 1.8 };
  const mult = costMultipliers[costTier];

  const baseCost = Math.round(15000 * mult);
  const baseDuration = Math.round(240 / mult);

  const stages: ConstructionStage[] = [
    {
      id: `${id}_foundation`,
      name: 'Foundation & Excavation',
      description: 'Dig foundations, lay stone base, and prepare the ground for walls.',
      duration: Math.round(baseDuration * 0.15),
      cost: Math.round(baseCost * 0.15),
      materials: [
        { resourceType: 'laborer_days', quantity: Math.round(200 * mult), unit: 'days' },
        { resourceType: 'stone', quantity: Math.round(500 * mult), unit: 'tons' },
      ],
      workers: [{ type: 'laborer', count: Math.round(30 * mult), duration: Math.round(baseDuration * 0.15) }],
      prerequisites: [],
    },
    {
      id: `${id}_walls`,
      name: 'Walls & Towers',
      description: 'Construct the main defensive walls and corner towers.',
      duration: Math.round(baseDuration * 0.35),
      cost: Math.round(baseCost * 0.35),
      materials: [
        { resourceType: 'stone', quantity: Math.round(2000 * mult), unit: 'tons' },
        { resourceType: 'timber', quantity: Math.round(300 * mult), unit: 'tons' },
        { resourceType: 'iron_bars', quantity: Math.round(50 * mult), unit: 'tons' },
      ],
      workers: [
        { type: 'laborer', count: Math.round(60 * mult), duration: Math.round(baseDuration * 0.35) },
        { type: 'specialist', count: Math.round(15 * mult), duration: Math.round(baseDuration * 0.35) },
      ],
      prerequisites: [`${id}_foundation`],
    },
    {
      id: `${id}_inner`,
      name: 'Inner Structures',
      description: 'Build the keep, barracks, granary, and other inner buildings.',
      duration: Math.round(baseDuration * 0.25),
      cost: Math.round(baseCost * 0.25),
      materials: [
        { resourceType: 'timber', quantity: Math.round(400 * mult), unit: 'tons' },
        { resourceType: 'stone', quantity: Math.round(800 * mult), unit: 'tons' },
      ],
      workers: [
        { type: 'laborer', count: Math.round(40 * mult), duration: Math.round(baseDuration * 0.25) },
        { type: 'artisan', count: Math.round(10 * mult), duration: Math.round(baseDuration * 0.25) },
      ],
      prerequisites: [`${id}_walls`],
    },
    {
      id: `${id}_finishing`,
      name: 'Finishing & Garrison Setup',
      description: 'Install gates, armory, garrison quarters, and finalize defenses.',
      duration: Math.round(baseDuration * 0.25),
      cost: Math.round(baseCost * 0.25),
      materials: [
        { resourceType: 'iron_bars', quantity: Math.round(100 * mult), unit: 'tons' },
        { resourceType: 'tools', quantity: Math.round(50 * mult), unit: 'units' },
      ],
      workers: [
        { type: 'laborer', count: Math.round(20 * mult), duration: Math.round(baseDuration * 0.25) },
        { type: 'specialist', count: Math.round(10 * mult), duration: Math.round(baseDuration * 0.25) },
      ],
      prerequisites: [`${id}_inner`],
    },
  ];

  const defensiveRating = Math.round((costTier === 'expensive' ? 85 : costTier === 'moderate' ? 65 : 45) + randomInt(-5, 5));
  const garrisonCapacity = Math.round(costTier === 'expensive' ? 800 : costTier === 'moderate' ? 400 : 200);
  const siegeResistance = Math.round((costTier === 'expensive' ? 80 : costTier === 'moderate' ? 60 : 35) + randomInt(-5, 5));

  return {
    id,
    name,
    description: `${name} — A ${style.replace('_', ' ')} ${costTier} fortress designed for ${costTier === 'expensive' ? 'maximum defense with extensive garrison capacity' : costTier === 'moderate' ? 'balanced defense and economy' : 'rapid construction with essential defenses'}.`,
    style,
    wallHeight: Math.round((costTier === 'expensive' ? 12 : costTier === 'moderate' ? 8 : 5) * 10) / 10,
    wallThickness: Math.round((costTier === 'expensive' ? 3 : costTier === 'moderate' ? 2 : 1.5) * 10) / 10,
    towerCount: costTier === 'expensive' ? 6 : costTier === 'moderate' ? 4 : 2,
    towerHeight: Math.round((costTier === 'expensive' ? 15 : costTier === 'moderate' ? 10 : 7) * 10) / 10,
    gateCount: costTier === 'expensive' ? 2 : 1,
    baileySize: Math.round(costTier === 'expensive' ? 2000 : costTier === 'moderate' ? 1000 : 500),
    hasKeep: costTier !== 'cheap',
    hasWell: costTier !== 'cheap',
    hasVault: costTier === 'expensive',
    hasBarracks: true,
    hasStables: costTier !== 'cheap',
    hasWorkshop: costTier !== 'cheap',
    hasGranary: costTier !== 'cheap',
    hasHospital: costTier === 'expensive',
    hasMarket: false,
    defensiveRating,
    garrisonCapacity,
    siegeResistance,
    totalCost: baseCost,
    materials: stages.flatMap(s => s.materials),
    workers: stages.flatMap(s => s.workers),
    estimatedDuration: baseDuration,
    constructionStages: stages,
    monthlyUpkeep: Math.round(baseCost * 0.01),
    garrisonUpkeep: Math.round(garrisonCapacity * 0.5),
    economicEffect: costTier === 'expensive' ? 5 : costTier === 'moderate' ? 3 : 1,
    militaryEffect: Math.round(defensiveRating / 10),
    populationEffect: costTier === 'expensive' ? 8 : costTier === 'moderate' ? 6 : 4,
    terrainSuitability: {
      lowland: costTier === 'cheap' ? 0.9 : 0.7,
      highland: costTier === 'moderate' ? 0.8 : 0.6,
      mountain: costTier === 'expensive' ? 0.7 : 0.4,
      coast: 0.5,
      forest: 0.6,
      plains: 0.8,
    },
    waterSelfSufficient: costTier !== 'cheap',
    dailyWaterNeed: Math.round(garrisonCapacity * 5), // liters
    dailyFoodNeed: Math.round(garrisonCapacity * 2), // kg
    supplyRadius: Math.round((costTier === 'expensive' ? 150 : costTier === 'moderate' ? 100 : 50)),
  };
}

/** Generate three competing castle proposals */
export function generateCastleProposals(location: string): CastleDesign[] {
  return [
    generateCastleDesign('castle_quick', 'Ironwatch Keep', 'border_fort', 'cheap'),
    generateCastleDesign('castle_balanced', 'Stonehaven Fortress', 'concentric', 'moderate'),
    generateCastleDesign('castle_premium', 'Eagle\'s Roost Citadel', 'hilltop', 'expensive'),
  ];
}

/** Generate a Proposal from a CastleDesign */
function createProposalFromDesign(
  design: CastleDesign,
  kingdomId: string,
  advisorId: string,
  advisorName: string,
  position: Position
): Proposal {
  const risks: ProposalRisk[] = [
    { type: 'material_shortage', probability: 0.2, impact: 6, description: 'Stone or timber shortage delays construction' },
    { type: 'worker_strike', probability: 0.15, impact: 4, description: 'Workers demand higher wages' },
    { type: 'weather_delay', probability: 0.3, impact: 3, description: 'Rain or snow halts construction' },
    { type: 'corruption', probability: 0.1, impact: 7, description: 'Corrupt officials inflate costs' },
    { type: 'enemy_attack', probability: 0.05, impact: 9, description: 'Enemy attacks during construction' },
  ];

  return {
    id: `proposal_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    type: 'castle',
    name: design.name,
    description: design.description,
    status: 'presented',
    advisorId,
    advisorName,
    presentedAt: Date.now(),
    location: position,
    locationName: 'Border Region',
    kingdomId,
    design,
    totalCost: design.totalCost,
    materials: design.materials,
    workers: design.workers,
    estimatedDuration: design.estimatedDuration,
    economicEffect: design.economicEffect,
    militaryEffect: design.militaryEffect,
    politicalEffect: 5,
    logisticalEffect: 3,
    risks,
    weatherRisks: ['rain', 'snow', 'flood'],
    confidenceLevel: 75,
    delegationLevel: 'guided',
    revisionCount: 0,
  };
}

// ============================================================================
// King's Chamber Store
// ============================================================================

interface KingChamberState {
  // King location
  kingLocation: import('../types/kingChamber').KingLocation;
  setKingLocation: (location: Partial<import('../types/kingChamber').KingLocation>) => void;

  // Advisors
  advisors: Record<string, Advisor>;
  candidates: AdvisorCandidate[];
  hiredAdvisorIds: string[];
  hireAdvisor: (candidateId: string, salary?: number) => boolean;
  dismissAdvisor: (advisorId: string) => void;
  promoteAdvisor: (advisorId: string, newPosition: AdvisorPosition) => void;
  imprisonAdvisor: (advisorId: string) => void;
  exileAdvisor: (advisorId: string) => void;
  generateCandidates: (count?: number) => void;

  // Proposals
  proposals: Record<string, Proposal>;
  activeProposalId: string | null;
  createProposal: (proposal: Omit<Proposal, 'id' | 'presentedAt' | 'status'>) => string;
  approveProposal: (proposalId: string, delegationLevel?: DelegationLevel) => void;
  rejectProposal: (proposalId: string) => void;
  requestRevision: (proposalId: string, notes: string) => void;
  selectProposal: (proposalId: string | null) => void;
  generateCastleProposals: (kingdomId: string, advisorId?: string, advisorName?: string) => void;

  // Workload
  workload: import('../types/kingChamber').WorkloadState;
  updateWorkload: (delta: number) => void;
  reduceWorkload: (amount: number) => void;

  // UI
  selectedAdvisorId: string | null;
  setSelectedAdvisor: (id: string | null) => void;
  showKingChamber: boolean;
  setShowKingChamber: (show: boolean) => void;
  kingChamberTab: 'council' | 'proposals' | 'projects' | 'candidates' | 'workload';
  setKingChamberTab: (tab: KingChamberState['kingChamberTab']) => void;
}

const defaultKingLocation: import('../types/kingChamber').KingLocation = {
  type: 'throne_room',
  name: 'Royal Throne Room',
  position: { x: 0, y: 0 },
  kingdomId: 'capital',
  description: 'The grand throne room of the royal capital, where the King holds court.',
};

const defaultWorkload: import('../types/kingChamber').WorkloadState = {
  items: [],
  totalLoad: 0,
  capacity: 100,
  pendingDecisions: 0,
  unreadReports: 0,
  activeDirectProjects: 0,
  militaryCampaigns: 0,
  diplomaticNegotiations: 0,
  isOverloaded: false,
  consequences: [],
};

export const useKingChamberStore = create<KingChamberState>((set, get) => ({
  // King location
  kingLocation: { ...defaultKingLocation },
  setKingLocation: (location) => set(state => ({
    kingLocation: { ...state.kingLocation, ...location },
  })),

  // Advisors
  advisors: {},
  candidates: [],
  hiredAdvisorIds: [],

  hireAdvisor: (candidateId, salary) => {
    const { candidates, advisors, hiredAdvisorIds, workload } = get();
    const candidate = candidates.find(c => c.candidateId === candidateId);
    if (!candidate || !candidate.isAvailable) return false;

    const advisor: Advisor = {
      ...candidate,
      isHired: true,
      isAvailable: false,
      salary: salary || candidate.minSalary,
      tickHired: Date.now(),
      workload: 0,
    };

    set({
      advisors: { ...advisors, [advisor.id]: advisor },
      hiredAdvisorIds: [...hiredAdvisorIds, advisor.id],
      candidates: candidates.map(c =>
        c.candidateId === candidateId ? { ...c, isAvailable: false } : c
      ),
      workload: {
        ...workload,
        capacity: Math.min(150, workload.capacity + 15),
      },
    });
    return true;
  },

  dismissAdvisor: (advisorId) => {
    const { advisors, hiredAdvisorIds, workload } = get();
    const advisor = advisors[advisorId];
    if (!advisor) return;

    set({
      advisors: {
        ...advisors,
        [advisorId]: { ...advisor, isHired: false, tickDismissed: Date.now() },
      },
      hiredAdvisorIds: hiredAdvisorIds.filter(id => id !== advisorId),
      workload: {
        ...workload,
        capacity: Math.max(50, workload.capacity - 15),
      },
    });
  },

  promoteAdvisor: (advisorId, newPosition) => {
    const { advisors } = get();
    const advisor = advisors[advisorId];
    if (!advisor) return;

    set({
      advisors: {
        ...advisors,
        [advisorId]: {
          ...advisor,
          position: newPosition,
          portrait: ADVISOR_POSITION_ICONS[newPosition],
          morale: Math.min(100, advisor.morale + 10),
        },
      },
    });
  },

  imprisonAdvisor: (advisorId) => {
    const { advisors, hiredAdvisorIds } = get();
    const advisor = advisors[advisorId];
    if (!advisor) return;

    set({
      advisors: {
        ...advisors,
        [advisorId]: { ...advisor, isImprisoned: true, isHired: false },
      },
      hiredAdvisorIds: hiredAdvisorIds.filter(id => id !== advisorId),
    });
  },

  exileAdvisor: (advisorId) => {
    const { advisors, hiredAdvisorIds } = get();
    const advisor = advisors[advisorId];
    if (!advisor) return;

    set({
      advisors: {
        ...advisors,
        [advisorId]: { ...advisor, isExiled: true, isHired: false },
      },
      hiredAdvisorIds: hiredAdvisorIds.filter(id => id !== advisorId),
    });
  },

  generateCandidates: (count = 8) => {
    const kingdomId = get().kingLocation.kingdomId;
    set({ candidates: generateCandidatePool(kingdomId, count) });
  },

  // Proposals
  proposals: {},
  activeProposalId: null,

  createProposal: (proposal) => {
    const id = `proposal_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const newProposal: Proposal = {
      ...proposal,
      id,
      presentedAt: Date.now(),
      status: 'presented',
    };
    set(state => ({
      proposals: { ...state.proposals, [id]: newProposal },
    }));
    return id;
  },

  approveProposal: (proposalId, delegationLevel = 'guided') => {
    const { proposals, advisors, hiredAdvisorIds, workload } = get();
    const proposal = proposals[proposalId];
    if (!proposal || proposal.status !== 'presented') return;

    const leadAdvisor = advisors[hiredAdvisorIds[0]];

    set(state => ({
      proposals: {
        ...state.proposals,
        [proposalId]: {
          ...proposal,
          status: 'approved',
          delegationLevel,
          approvedBy: leadAdvisor?.id || '',
          approvedAt: Date.now(),
        },
      },
      workload: {
        ...state.workload,
        activeDirectProjects: delegationLevel === 'direct'
          ? state.workload.activeDirectProjects + 1
          : state.workload.activeDirectProjects,
        pendingDecisions: state.workload.pendingDecisions - 1,
      },
    }));
  },

  rejectProposal: (proposalId) => {
    set(state => ({
      proposals: {
        ...state.proposals,
        [proposalId]: {
          ...state.proposals[proposalId],
          status: 'rejected',
        },
      },
      workload: {
        ...state.workload,
        pendingDecisions: Math.max(0, state.workload.pendingDecisions - 1),
      },
    }));
  },

  requestRevision: (proposalId, notes) => {
    set(state => ({
      proposals: {
        ...state.proposals,
        [proposalId]: {
          ...state.proposals[proposalId],
          status: 'revised',
          revisionNotes: notes,
          revisionCount: (state.proposals[proposalId].revisionCount || 0) + 1,
        },
      },
    }));
  },

  selectProposal: (proposalId) => set({ activeProposalId: proposalId }),

  generateCastleProposals: (kingdomId, advisorId, advisorName) => {
    const designs = generateCastleProposals(kingdomId);
    const leadAdvisorId = advisorId || '';
    const leadAdvisorName = advisorName || 'Royal Architect';
    const position: Position = { x: 0, y: 0 };

    const newProposals: Record<string, Proposal> = {};
    designs.forEach((design) => {
      const proposal = createProposalFromDesign(design, kingdomId, leadAdvisorId, leadAdvisorName, position);
      newProposals[proposal.id] = proposal;
    });

    set(state => ({
      proposals: { ...state.proposals, ...newProposals },
      workload: {
        ...state.workload,
        pendingDecisions: state.workload.pendingDecisions + designs.length,
      },
    }));
  },

  // Workload
  workload: { ...defaultWorkload },

  updateWorkload: (delta) => {
    set(state => {
      const newTotal = Math.max(0, Math.min(100, state.workload.totalLoad + delta));
      const isOverloaded = newTotal > state.workload.capacity;
      return {
        workload: {
          ...state.workload,
          totalLoad: newTotal,
          isOverloaded,
          consequences: isOverloaded ? ['Decisions delayed', 'Errors increase'] : [],
        },
      };
    });
  },

  reduceWorkload: (amount) => {
    set(state => ({
      workload: {
        ...state.workload,
        totalLoad: Math.max(0, state.workload.totalLoad - amount),
        isOverloaded: false,
        consequences: [],
      },
    }));
  },

  // UI
  selectedAdvisorId: null,
  setSelectedAdvisor: (id) => set({ selectedAdvisorId: id }),
  showKingChamber: false,
  setShowKingChamber: (show) => set({ showKingChamber: show }),
  kingChamberTab: 'council',
  setKingChamberTab: (tab) => set({ kingChamberTab: tab }),
}));