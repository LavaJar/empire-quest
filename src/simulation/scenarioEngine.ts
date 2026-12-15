// ============================================================================
// Empire Quest — Scenario Engine (Championship Vertical Slice)
// ============================================================================
// Drives the golden loop: food shortage → advisor proposals → castle
// construction → fishing treaty → convoy → weather disruption → enemy threat
// → army creation → battle → consequences → delayed report → score.
// ============================================================================

import { useState, useCallback } from 'react';
import type { SimulationState, Position, ResourceType } from '../types';
import type { Vault, Convoy } from '../types/physicalEconomy';
import { createVault, createConvoy } from '../simulation/physicalEconomy';
import { useKingChamberStore } from '../store/kingChamberStore';

// ============================================================================
// Scenario Step Types
// ============================================================================

export type ScenarioStep =
  | 'intro'
  | 'food_shortage_warning'
  | 'advisor_proposals_presented'
  | 'king_approves_castle'
  | 'castle_construction_begins'
  | 'fishing_treaty_proposal'
  | 'treaty_signed'
  | 'convoy_dispatched'
  | 'weather_disruption'
  | 'convoy_delayed'
  | 'enemy_threat_detected'
  | 'army_mobilization'
  | 'northwell_gate_breach'
  | 'battle_engaged'
  | 'castle_damaged'
  | 'post_battle_decisions'
  | 'delayed_report_received'
  | 'scenario_complete';

export interface ScenarioState {
  currentStep: ScenarioStep;
  stepCompleted: Record<string, boolean>;
  tickStarted: number;
  tickCompleted?: number;
  decisionsMade: string[];
  castleDesignChosen?: string;
  treatySigned: boolean;
  convoyId?: string;
  armyId?: string;
  battleResult?: 'victory' | 'defeat' | 'stalemate';
  castleDamage?: number;
  score: number;
  scoreBreakdown: Record<string, number>;
}

const defaultScenarioState: ScenarioState = {
  currentStep: 'intro',
  stepCompleted: {},
  tickStarted: 0,
  decisionsMade: [],
  treatySigned: false,
  score: 0,
  scoreBreakdown: {},
};

// ============================================================================
// Alert Type
// ============================================================================

export interface ScenarioAlert {
  title: string;
  message: string;
  priority: 'critical' | 'important' | 'routine';
  type: string;
}

// ============================================================================
// Scenario Step Definition
// ============================================================================

interface StepDefinition {
  step: ScenarioStep;
  alert: ScenarioAlert;
  scorePoints: number;
  scoreKey: string;
}

const STEP_DEFINITIONS: Record<ScenarioStep, StepDefinition> = {
  intro: {
    step: 'intro',
    alert: {
      title: '👑 Welcome, Your Majesty',
      message: 'The kingdom awaits your guidance. Review your advisors and prepare for the challenges ahead.',
      priority: 'routine',
      type: 'scenario_intro',
    },
    scorePoints: 10,
    scoreKey: 'intro',
  },
  food_shortage_warning: {
    step: 'food_shortage_warning',
    alert: {
      title: '🚨 Food Shortage Detected!',
      message: 'Granaries are running low. Your Agricultural Minister warns of famine within 60 days. Immediate action required — consider fortifying supply lines and securing food sources.',
      priority: 'critical',
      type: 'food_shortage',
    },
    scorePoints: 5,
    scoreKey: 'food_crisis',
  },
  advisor_proposals_presented: {
    step: 'advisor_proposals_presented',
    alert: {
      title: '📜 Castle Proposals Ready',
      message: 'Your Royal Architect has prepared three castle designs for the border fortress. Review them in the King\'s Chamber and choose wisely — each design has different costs, defenses, and timelines.',
      priority: 'important',
      type: 'castle_proposals',
    },
    scorePoints: 15,
    scoreKey: 'advisor_consultation',
  },
  king_approves_castle: {
    step: 'king_approves_castle',
    alert: {
      title: '📋 Castle Design Selected',
      message: 'You have selected a castle design. The proposal has been forwarded for construction planning.',
      priority: 'important',
      type: 'castle_selected',
    },
    scorePoints: 10,
    scoreKey: 'castle_selected',
  },
  castle_construction_begins: {
    step: 'castle_construction_begins',
    alert: {
      title: '🏰 Castle Construction Begins',
      message: 'Construction has begun at the border. Materials and workers are being mobilized.',
      priority: 'important',
      type: 'castle_construction',
    },
    scorePoints: 20,
    scoreKey: 'castle_approved',
  },
  fishing_treaty_proposal: {
    step: 'fishing_treaty_proposal',
    alert: {
      title: '🐟 Fishing Alliance Treaty',
      message: 'The coastal kingdom of Ashford offers a fishing alliance. They will supply fresh fish to your borders in exchange for timber. This could help alleviate the food shortage.',
      priority: 'important',
      type: 'fishing_treaty',
    },
    scorePoints: 10,
    scoreKey: 'diplomacy_opportunity',
  },
  treaty_signed: {
    step: 'treaty_signed',
    alert: {
      title: '🤝 Treaty Signed!',
      message: 'The fishing alliance is active. Ashford will deliver fish to your border fortress. A supply convoy will be dispatched to bring the food to your capital.',
      priority: 'important',
      type: 'treaty_signed',
    },
    scorePoints: 25,
    scoreKey: 'treaty_benefit',
  },
  convoy_dispatched: {
    step: 'convoy_dispatched',
    alert: {
      title: '🚚 Supply Convoy Dispatched',
      message: 'A convoy carrying food supplies has been dispatched from the border fortress to the capital. Travel time: approximately 60 ticks.',
      priority: 'routine',
      type: 'convoy_dispatched',
    },
    scorePoints: 15,
    scoreKey: 'convoy_dispatched',
  },
  weather_disruption: {
    step: 'weather_disruption',
    alert: {
      title: '⛈️ Storm Hits Supply Route',
      message: 'A severe storm has struck the northern supply route. Your convoy is slowed significantly. Food delivery will be delayed.',
      priority: 'critical',
      type: 'weather_disruption',
    },
    scorePoints: 5,
    scoreKey: 'weather_challenge',
  },
  convoy_delayed: {
    step: 'convoy_delayed',
    alert: {
      title: '📋 Convoy Status Update',
      message: 'Your supply convoy is still delayed by weather. The food shortage worsens — consider alternative measures.',
      priority: 'important',
      type: 'convoy_delayed',
    },
    scorePoints: 0,
    scoreKey: 'convoy_delayed',
  },
  enemy_threat_detected: {
    step: 'enemy_threat_detected',
    alert: {
      title: '⚔️ Enemy Army Detected!',
      message: 'Scouts report a large enemy force massing near Northwell Gate. They appear to be preparing for an assault on your border fortress. Mobilize your army!',
      priority: 'critical',
      type: 'enemy_threat',
    },
    scorePoints: 10,
    scoreKey: 'threat_detected',
  },
  army_mobilization: {
    step: 'army_mobilization',
    alert: {
      title: '🛡️ Army Mobilized',
      message: 'Your army has been mobilized and is marching to defend Northwell Gate. The battle approaches.',
      priority: 'important',
      type: 'army_mobilized',
    },
    scorePoints: 20,
    scoreKey: 'army_mobilized',
  },
  northwell_gate_breach: {
    step: 'northwell_gate_breach',
    alert: {
      title: '💥 Battle at Northwell Gate!',
      message: 'The enemy has launched their assault on Northwell Gate! Your army is engaged in combat. The battle theater is now active.',
      priority: 'critical',
      type: 'battle_start',
    },
    scorePoints: 30,
    scoreKey: 'battle_engaged',
  },
  battle_engaged: {
    step: 'battle_engaged',
    alert: {
      title: '⚔️ Battle in Progress',
      message: 'The battle rages at Northwell Gate. Both sides are taking heavy casualties. The outcome is uncertain.',
      priority: 'critical',
      type: 'battle_progress',
    },
    scorePoints: 0,
    scoreKey: 'battle_progress',
  },
  castle_damaged: {
    step: 'castle_damaged',
    alert: {
      title: '🏚️ Castle Damaged',
      message: 'The battle has ended. The border fortress has sustained damage. Repairs are needed.',
      priority: 'critical',
      type: 'castle_damaged',
    },
    scorePoints: 20,
    scoreKey: 'battle_result',
  },
  post_battle_decisions: {
    step: 'post_battle_decisions',
    alert: {
      title: '📋 Post-Battle Decisions',
      message: 'The immediate threat has passed. Your advisors present options: repair the fortress, pursue the retreating enemy, or focus on domestic recovery.',
      priority: 'important',
      type: 'post_battle',
    },
    scorePoints: 10,
    scoreKey: 'post_battle',
  },
  delayed_report_received: {
    step: 'delayed_report_received',
    alert: {
      title: '📨 Delayed Report from Border',
      message: 'A messenger arrives with news from the border fortress, dated 30 days ago. The situation there was worse than reported — supplies ran critically low, and morale dropped significantly.',
      priority: 'important',
      type: 'delayed_report',
    },
    scorePoints: 10,
    scoreKey: 'delayed_report',
  },
  scenario_complete: {
    step: 'scenario_complete',
    alert: {
      title: '🏁 Scenario Complete',
      message: 'The Championship Vertical Slice has concluded. Review your decisions and their consequences.',
      priority: 'routine',
      type: 'scenario_complete',
    },
    scorePoints: 10,
    scoreKey: 'completion',
  },
};

// ============================================================================
// Scenario Advance Logic
// ============================================================================

/**
 * Check if the scenario should advance to the next step.
 * Returns the next step or null if no advance is needed.
 */
export function checkScenarioAdvance(
  tick: number,
  scenario: ScenarioState
): ScenarioStep | null {
  const current = scenario.currentStep;

  // Intro → Food shortage warning (after 30 ticks)
  if (current === 'intro' && tick >= 30) {
    return 'food_shortage_warning';
  }

  // Food shortage → Advisor proposals (after 60 ticks)
  if (current === 'food_shortage_warning' && tick >= 60) {
    return 'advisor_proposals_presented';
  }

  // Proposals → Castle approved (when king chooses a design)
  if (current === 'advisor_proposals_presented' && scenario.castleDesignChosen) {
    return 'king_approves_castle';
  }

  // Castle approved → Construction begins (after 90 ticks)
  if (current === 'king_approves_castle' && tick >= 90) {
    return 'castle_construction_begins';
  }

  // Castle construction → Fishing treaty (after 120 ticks)
  if (current === 'castle_construction_begins' && tick >= 120) {
    return 'fishing_treaty_proposal';
  }

  // Treaty proposal → Treaty signed (when king signs)
  if (current === 'fishing_treaty_proposal' && scenario.treatySigned) {
    return 'treaty_signed';
  }

  // Treaty signed → Convoy dispatched (after 150 ticks)
  if (current === 'treaty_signed' && tick >= 150) {
    return 'convoy_dispatched';
  }

  // Convoy → Weather disruption (after 180 ticks)
  if (current === 'convoy_dispatched' && tick >= 180) {
    return 'weather_disruption';
  }

  // Weather → Convoy delayed (after 210 ticks)
  if (current === 'weather_disruption' && tick >= 210) {
    return 'convoy_delayed';
  }

  // Convoy delayed → Enemy threat (after 240 ticks)
  if (current === 'convoy_delayed' && tick >= 240) {
    return 'enemy_threat_detected';
  }

  // Enemy threat → Army mobilization (when army is created)
  if (current === 'enemy_threat_detected' && scenario.armyId) {
    return 'army_mobilization';
  }

  // Army mobilization → Battle (after 300 ticks)
  if (current === 'army_mobilization' && tick >= 300) {
    return 'northwell_gate_breach';
  }

  // Battle → Battle engaged (after 330 ticks)
  if (current === 'northwell_gate_breach' && tick >= 330) {
    return 'battle_engaged';
  }

  // Battle engaged → Castle damaged (when battle result is set)
  if (current === 'battle_engaged' && scenario.battleResult) {
    return 'castle_damaged';
  }

  // Castle damaged → Post-battle decisions (after 360 ticks)
  if (current === 'castle_damaged' && tick >= 360) {
    return 'post_battle_decisions';
  }

  // Post-battle → Delayed report (after 420 ticks)
  if (current === 'post_battle_decisions' && tick >= 420) {
    return 'delayed_report_received';
  }

  // Delayed report → Complete (after 480 ticks)
  if (current === 'delayed_report_received' && tick >= 480) {
    return 'scenario_complete';
  }

  return null;
}

/**
 * Execute the action for a scenario step.
 */
export function executeScenarioStep(
  state: SimulationState,
  scenario: ScenarioState,
  step: ScenarioStep,
  kingdomId: string
): { state: SimulationState; scenario: ScenarioState; alert: ScenarioAlert } {
  const def = STEP_DEFINITIONS[step];
  let newState = { ...state };
  let newScenario: ScenarioState = {
    ...scenario,
    currentStep: step,
    stepCompleted: { ...scenario.stepCompleted, [step]: true },
    score: scenario.score + def.scorePoints,
    scoreBreakdown: { ...scenario.scoreBreakdown, [def.scoreKey]: def.scorePoints },
  };

  // Step-specific actions
  switch (step) {
    case 'food_shortage_warning': {
      // Reduce grain reserves to create urgency
      const kingdom = state.kingdoms[kingdomId];
      if (kingdom) {
        const newResources = { ...kingdom.resources };
        newResources.grain = Math.max(100, (newResources.grain || 1000) * 0.3);
        newState = {
          ...newState,
          kingdoms: {
            ...newState.kingdoms,
            [kingdomId]: { ...kingdom, resources: newResources },
          },
        };
      }
      break;
    }

    case 'advisor_proposals_presented': {
      // Trigger castle proposals in the King's Chamber
      const store = useKingChamberStore.getState();
      store.generateCastleProposals(kingdomId, '', 'Royal Architect');
      break;
    }

    case 'treaty_signed': {
      // Create a vault at the border to receive fish
      const borderVault: Vault = {
        id: `vault_border_${Date.now()}`,
        name: 'Border Fortress Granary',
        kingdomId,
        locationId: 'border_fortress',
        position: { x: 2000, y: 1600 },
        type: 'castle_vault',
        owner: kingdomId,
        wealth: { fish: 500, grain: 200 } as Record<ResourceType, number>,
        capacity: { fish: 2000, grain: 5000 } as Record<ResourceType, number>,
        security: {
          wallStrength: 50, doorStrength: 40, lockQuality: 30,
          guards: 20, guardLoyalty: 70, guardMorale: 60,
          commanderId: null, hasSecretEntrance: false,
          fireProtection: false, floodProtection: false,
        },
        lastInspectedAt: 0,
        lastVerifiedAmount: {} as Record<ResourceType, number>,
        underSiege: false,
        siegeDamage: 0,
        theftRisk: 20,
        corruptionRisk: 15,
        accessLevel: 'governor',
      };
      newState = {
        ...newState,
        vaults: { ...newState.vaults, [borderVault.id]: borderVault },
      };
      break;
    }

    case 'convoy_dispatched': {
      // Create a convoy from border to capital
      const vaults = Object.values(newState.vaults).filter(v => v.kingdomId === kingdomId);
      if (vaults.length >= 2) {
        try {
          const convoy = createConvoy({
            kingdomId,
            origin: vaults[0].id,
            destination: vaults[1].id,
            cargo: { grain: 500 } as Partial<Record<ResourceType, number>>,
            state: newState,
          });
          newState = {
            ...newState,
            convoys: { ...newState.convoys, [convoy.id]: convoy },
          };
          newScenario = { ...newScenario, convoyId: convoy.id };
        } catch (e) {
          // Convoy creation failed, continue without it
        }
      }
      break;
    }

    case 'weather_disruption': {
      // Slow down the convoy by updating its status
      if (newScenario.convoyId && newState.convoys[newScenario.convoyId]) {
        const convoy = newState.convoys[newScenario.convoyId];
        newState = {
          ...newState,
          convoys: {
            ...newState.convoys,
            [newScenario.convoyId]: {
              ...convoy,
              status: 'delayed' as const,
              speed: Math.max(1, convoy.speed * 0.3),
            },
          },
        };
      }
      break;
    }

    case 'castle_damaged': {
      const damage = scenario.battleResult === 'victory' ? 20 : scenario.battleResult === 'stalemate' ? 40 : 60;
      newScenario = { ...newScenario, castleDamage: damage };
      break;
    }

    case 'scenario_complete': {
      newScenario = { ...newScenario, tickCompleted: state.tick };
      break;
    }
  }

  return { state: newState, scenario: newScenario, alert: def.alert };
}

// ============================================================================
// Scenario Score Calculator
// ============================================================================

export function calculateScenarioScore(scenario: ScenarioState): {
  total: number;
  maxTotal: number;
  percentage: number;
  breakdown: Record<string, { points: number; maxPoints: number; description: string }>;
} {
  const maxScores: Record<string, number> = {
    intro: 10,
    food_crisis: 5,
    advisor_consultation: 15,
    castle_selected: 10,
    castle_approved: 20,
    diplomacy_opportunity: 10,
    treaty_benefit: 25,
    convoy_dispatched: 15,
    weather_challenge: 5,
    convoy_delayed: 0,
    threat_detected: 10,
    army_mobilized: 20,
    battle_engaged: 30,
    battle_progress: 0,
    battle_result: 40,
    post_battle: 10,
    delayed_report: 10,
    completion: 10,
  };

  const descriptions: Record<string, string> = {
    intro: 'Scenario initiated',
    food_crisis: 'Food shortage recognized',
    advisor_consultation: 'Advisors consulted for proposals',
    castle_selected: 'Castle design selected',
    castle_approved: 'Castle construction approved',
    diplomacy_opportunity: 'Diplomatic opportunity recognized',
    treaty_benefit: 'Fishing treaty signed',
    convoy_dispatched: 'Supply convoy dispatched',
    weather_challenge: 'Weather disruption managed',
    convoy_delayed: 'Convoy delayed by weather',
    threat_detected: 'Enemy threat detected',
    army_mobilized: 'Army mobilized for defense',
    battle_engaged: 'Battle engaged at Northwell Gate',
    battle_progress: 'Battle in progress',
    battle_result: 'Battle outcome',
    post_battle: 'Post-battle decisions made',
    delayed_report: 'Delayed intelligence received',
    completion: 'Scenario completed',
  };

  const total = Object.values(scenario.scoreBreakdown).reduce((sum, val) => sum + val, 0);
  const maxTotal = Object.values(maxScores).reduce((sum, val) => sum + val, 0);
  const percentage = maxTotal > 0 ? Math.round((total / maxTotal) * 100) : 0;

  const breakdown: Record<string, { points: number; maxPoints: number; description: string }> = {};
  for (const [key, maxPoints] of Object.entries(maxScores)) {
    breakdown[key] = {
      points: scenario.scoreBreakdown[key] || 0,
      maxPoints,
      description: descriptions[key] || key,
    };
  }

  return { total, maxTotal, percentage, breakdown };
}

// ============================================================================
// Scenario Integration Hook
// ============================================================================

export function useScenarioEngine() {
  const [scenario, setScenario] = useState<ScenarioState>({ ...defaultScenarioState });

  const advanceScenario = useCallback((tick: number, kingdomId: string) => {
    const nextStep = checkScenarioAdvance(tick, scenario);
    if (nextStep) {
      // Note: This returns the result; the caller should apply state changes
      return { nextStep, def: STEP_DEFINITIONS[nextStep] };
    }
    return null;
  }, [scenario]);

  const recordDecision = useCallback((decision: string) => {
    setScenario(prev => ({
      ...prev,
      decisionsMade: [...prev.decisionsMade, decision],
    }));
  }, []);

  const setCastleDesign = useCallback((designId: string) => {
    setScenario(prev => ({ ...prev, castleDesignChosen: designId }));
  }, []);

  const setTreatySigned = useCallback(() => {
    setScenario(prev => ({ ...prev, treatySigned: true }));
  }, []);

  const setArmyId = useCallback((armyId: string) => {
    setScenario(prev => ({ ...prev, armyId }));
  }, []);

  const setBattleResult = useCallback((result: ScenarioState['battleResult']) => {
    setScenario(prev => ({ ...prev, battleResult: result }));
  }, []);

  const resetScenario = useCallback(() => {
    setScenario({ ...defaultScenarioState });
  }, []);

  return {
    scenario,
    advanceScenario,
    recordDecision,
    setCastleDesign,
    setTreatySigned,
    setArmyId,
    setBattleResult,
    resetScenario,
    calculateScore: () => calculateScenarioScore(scenario),
  };
}

export default {
  checkScenarioAdvance,
  executeScenarioStep,
  calculateScenarioScore,
  useScenarioEngine,
  STEP_DEFINITIONS,
};