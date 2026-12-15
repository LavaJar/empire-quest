// ============================================================
// Empire Quest - Trade Module
// ============================================================
// Trade proposals, acceptance, rejection, delivery, and contracts.
// ============================================================

import type {
  SimulationState,
  KingdomState,
  DiplomaticRelation,
  TradeDeal,
  PactType,
  Alert,
} from '../types';
import { resourceDefs } from '../../data/resources';

// --- Trade Types ---

export interface TradeProposal {
  id: string;
  proposerKingdomId: string;
  targetKingdomId: string;
  proposedAt: number; // tick
  expiresAt: number; // tick
  status: 'pending' | 'accepted' | 'rejected' | 'expired';
  terms: {
    proposerGives: { resourceId: string; amount: number }[];
    targetGives: { resourceId: string; amount: number }[];
  };
  deliverySchedule: {
    frequency: 'one_time' | 'daily' | 'weekly' | 'monthly';
    duration?: number; // ticks
  };
  trustImpact: number;
}

export interface TradeDelivery {
  id: string;
  dealId: string;
  fromKingdomId: string;
  toKingdomId: string;
  items: { resourceId: string; amount: number }[];
  sentAt: number; // tick
  deliveredAt?: number; // tick
  inTransit: boolean;
  progress: number; // 0-100
  intercepted: boolean;
}

// --- Trade State ---

let tradeProposals: TradeProposal[] = [];
let tradeDeliveries: TradeDelivery[] = [];
let activeDeals: TradeDeal[] = [];

export function getTradeProposals(): TradeProposal[] {
  return tradeProposals.filter(p => p.status === 'pending');
}

export function getActiveDeals(): TradeDeal[] {
  return activeDeals.filter(d => d.active);
}

export function getPendingDeliveries(): TradeDelivery[] {
  return tradeDeliveries.filter(d => d.inTransit);
}

// --- Trade Proposal ---

/**
 * Create a trade proposal between two kingdoms.
 */
export function proposeTrade(
  state: SimulationState,
  proposerKingdomId: string,
  targetKingdomId: string,
  proposerGives: { resourceId: string; amount: number }[],
  targetGives: { resourceId: string; amount: number }[],
  deliverySchedule: {
    frequency: 'one_time' | 'daily' | 'weekly' | 'monthly';
    duration?: number;
  } = { frequency: 'one_time' }
): { success: boolean; reason?: string; proposalId?: string } {
  const proposer = state.kingdoms[proposerKingdomId];
  const target = state.kingdoms[targetKingdomId];

  if (!proposer || !target) {
    return { success: false, reason: 'Kingdom not found' };
  }

  // Check if proposer has the resources
  for (const item of proposerGives) {
    if ((proposer.resources[item.resourceId] || 0) < item.amount) {
      return {
        success: false,
        reason: `Insufficient ${item.resourceId}: need ${item.amount}, have ${Math.round(proposer.resources[item.resourceId] || 0)}`,
      };
    }
  }

  // Check if target has the resources
  for (const item of targetGives) {
    if ((target.resources[item.resourceId] || 0) < item.amount) {
      return {
        success: false,
        reason: `Target insufficient ${item.resourceId}: need ${item.amount}, have ${Math.round(target.resources[item.resourceId] || 0)}`,
      };
    }
  }

  const proposalId = `trade_${proposerKingdomId}_${targetKingdomId}_${state.tick}`;
  const expiresAt = state.tick + 720; // 30 days to respond

  const proposal: TradeProposal = {
    id: proposalId,
    proposerKingdomId,
    targetKingdomId,
    proposedAt: state.tick,
    expiresAt,
    status: 'pending',
    terms: { proposerGives, targetGives },
    deliverySchedule,
    trustImpact: calculateTrustImpact(proposerGives, targetGives),
  };

  tradeProposals.push(proposal);

  // Create alert for the target kingdom
  state.alerts.push({
    id: `trade_proposal_${proposalId}`,
    kingdomId: targetKingdomId,
    type: 'trade_proposal',
    title: `Trade Proposal from ${proposer.def.name}`,
    description: `${proposer.def.name} proposes exchanging ${proposerGives.map(i => `${i.amount} ${i.resourceId}`).join(', ')} for ${targetGives.map(i => `${i.amount} ${i.resourceId}`).join(', ')}.`,
    priority: 'important',
    tick: state.tick,
    read: false,
    category: 'economic',
  });

  return { success: true, proposalId };
}

/**
 * Accept a trade proposal.
 */
export function acceptTrade(
  state: SimulationState,
  proposalId: string
): { success: boolean; reason?: string; dealId?: string } {
  const proposal = tradeProposals.find(p => p.id === proposalId);
  if (!proposal) {
    return { success: false, reason: 'Proposal not found' };
  }

  if (proposal.status !== 'pending') {
    return { success: false, reason: 'Proposal is no longer pending' };
  }

  if (state.tick > proposal.expiresAt) {
    proposal.status = 'expired';
    return { success: false, reason: 'Proposal has expired' };
  }

  const proposer = state.kingdoms[proposal.proposerKingdomId];
  const target = state.kingdoms[proposal.targetKingdomId];

  if (!proposer || !target) {
    return { success: false, reason: 'Kingdom not found' };
  }

  // Transfer resources
  for (const item of proposal.terms.proposerGives) {
    proposer.resources[item.resourceId] = (proposer.resources[item.resourceId] || 0) - item.amount;
    target.resources[item.resourceId] = (target.resources[item.resourceId] || 0) + item.amount;
  }

  for (const item of proposal.terms.targetGives) {
    target.resources[item.resourceId] = (target.resources[item.resourceId] || 0) - item.amount;
    proposer.resources[item.resourceId] = (proposer.resources[item.resourceId] || 0) + item.amount;
  }

  // Update diplomatic relations
  const relKey = getRelKey(proposal.proposerKingdomId, proposal.targetKingdomId);
  const rel = state.diplomaticRelations[relKey];
  if (rel) {
    rel.trust = Math.min(100, rel.trust + proposal.trustImpact);
    rel.lastInteraction = state.tick;
  }

  // Create deal if recurring
  if (proposal.deliverySchedule.frequency !== 'one_time') {
    const deal: TradeDeal = {
      id: `deal_${proposalId}`,
      kingdomA: proposal.proposerKingdomId,
      kingdomB: proposal.targetKingdomId,
      type: 'trade_agreement',
      terms: {
        proposerGives: JSON.stringify(proposal.terms.proposerGives),
        targetGives: JSON.stringify(proposal.terms.targetGives),
        frequency: proposal.deliverySchedule.frequency,
      },
      startedAt: state.tick,
      expiresAt: proposal.deliverySchedule.duration
        ? state.tick + proposal.deliverySchedule.duration
        : undefined,
      active: true,
      trustImpact: proposal.trustImpact / 100,
    };

    activeDeals.push(deal);
    if (rel) {
      rel.pacts.push(deal);
    }
  }

  proposal.status = 'accepted';

  // Create alert
  state.alerts.push({
    id: `trade_accepted_${proposalId}`,
    kingdomId: proposal.targetKingdomId,
    type: 'trade_accepted',
    title: `Trade Accepted with ${proposer.def.name}`,
    description: `Trade agreement completed successfully.`,
    priority: 'routine',
    tick: state.tick,
    read: false,
    category: 'economic',
  });

  return { success: true, dealId: proposal.deliverySchedule.frequency !== 'one_time' ? `deal_${proposalId}` : undefined };
}

/**
 * Reject a trade proposal.
 */
export function rejectTrade(
  state: SimulationState,
  proposalId: string,
  reason?: string
): { success: boolean } {
  const proposal = tradeProposals.find(p => p.id === proposalId);
  if (!proposal) {
    return { success: false };
  }

  proposal.status = 'rejected';

  // Slight trust penalty for rejection
  const relKey = getRelKey(proposal.proposerKingdomId, proposal.targetKingdomId);
  const rel = state.diplomaticRelations[relKey];
  if (rel) {
    rel.trust = Math.max(0, rel.trust - 2);
    rel.lastInteraction = state.tick;
  }

  return { success: true };
}

// --- Trade Delivery ---

/**
 * Send a trade delivery (for multi-step trades).
 */
export function sendTradeDelivery(
  state: SimulationState,
  fromKingdomId: string,
  toKingdomId: string,
  items: { resourceId: string; amount: number }[],
  dealId?: string
): { success: boolean; reason?: string; deliveryId?: string } {
  const fromKingdom = state.kingdoms[fromKingdomId];
  const toKingdom = state.kingdoms[toKingdomId];

  if (!fromKingdom || !toKingdom) {
    return { success: false, reason: 'Kingdom not found' };
  }

  // Check if sender has the resources
  for (const item of items) {
    if ((fromKingdom.resources[item.resourceId] || 0) < item.amount) {
      return {
        success: false,
        reason: `Insufficient ${item.resourceId}: need ${item.amount}, have ${Math.round(fromKingdom.resources[item.resourceId] || 0)}`,
      };
    }
  }

  // Deduct resources from sender
  for (const item of items) {
    fromKingdom.resources[item.resourceId] = (fromKingdom.resources[item.resourceId] || 0) - item.amount;
  }

  const deliveryId = `delivery_${fromKingdomId}_${toKingdomId}_${state.tick}`;

  // Calculate delivery time based on distance
  const fromFeature = Object.values(state.mapFeatures).find(
    f => f.kingdomId === fromKingdomId && (f.type === 'city' || f.type === 'port')
  );
  const toFeature = Object.values(state.mapFeatures).find(
    f => f.kingdomId === toKingdomId && (f.type === 'city' || f.type === 'port')
  );

  let deliveryTicks = 240; // default 10 days
  if (fromFeature && toFeature) {
    const dist = Math.hypot(
      fromFeature.position.x - toFeature.position.x,
      fromFeature.position.y - toFeature.position.y
    );
    deliveryTicks = Math.max(120, Math.min(720, dist * 0.5)); // 5-30 days based on distance
  }

  const delivery: TradeDelivery = {
    id: deliveryId,
    dealId: dealId || '',
    fromKingdomId,
    toKingdomId,
    items: [...items],
    sentAt: state.tick,
    inTransit: true,
    progress: 0,
    intercepted: false,
  };

  tradeDeliveries.push(delivery);

  return { success: true, deliveryId };
}

// --- Process Trade ---

/**
 * Process trade deliveries and recurring deals during a tick.
 */
export function processTrade(state: SimulationState): void {
  // Process deliveries
  tradeDeliveries.forEach(delivery => {
    if (!delivery.inTransit) return;

    // Advance delivery progress
    const speed = state.weather.movementModifier;
    delivery.progress += (100 / Math.max(120, delivery.sentAt + 360 - delivery.sentAt)) * speed;

    if (delivery.progress >= 100) {
      delivery.inTransit = false;
      delivery.progress = 100;
      delivery.deliveredAt = state.tick;

      // Deliver resources to recipient
      const toKingdom = state.kingdoms[delivery.toKingdomId];
      if (toKingdom) {
        for (const item of delivery.items) {
          toKingdom.resources[item.resourceId] = (toKingdom.resources[item.resourceId] || 0) + item.amount;
        }
      }

      // Check for interception (random event)
      const rng = mulberry32(state.tick + delivery.id.charCodeAt(0));
      if (rng() < 0.05) { // 5% chance of bandit attack
        delivery.intercepted = true;

        // Partial loss
        const lossRate = 0.3 + rng() * 0.4; // 30-70% loss
        for (const item of delivery.items) {
          const lost = Math.floor(item.amount * lossRate);
          toKingdom.resources[item.resourceId] = (toKingdom.resources[item.resourceId] || 0) - lost;
        }

        state.alerts.push({
          id: `delivery_intercepted_${delivery.id}`,
          kingdomId: delivery.toKingdomId,
          type: 'delivery_intercepted',
          title: 'Trade Caravan Attacked',
          description: `A trade delivery to ${state.kingdoms[delivery.toKingdomId]?.def.name} was attacked. ${Math.round(lossRate * 100)}% of goods were lost.`,
          priority: 'important',
          tick: state.tick,
          read: false,
          category: 'economic',
        });
      }
    }
  });

  // Process recurring deals
  activeDeals.forEach(deal => {
    if (!deal.active) return;

    // Check expiration
    if (deal.expiresAt && state.tick > deal.expiresAt) {
      deal.active = false;
      return;
    }

    // Schedule next delivery based on frequency
    const frequencyTicks: Record<string, number> = {
      daily: 24,
      weekly: 168,
      monthly: 720,
    };

    const interval = frequencyTicks[deal.terms.frequency as string] || 720;
    if (state.tick - deal.startedAt >= interval) {
      // Auto-send delivery (simplified)
      const fromKingdom = state.kingdoms[deal.kingdomA];
      const toKingdom = state.kingdoms[deal.kingdomB];

      if (fromKingdom && toKingdom) {
        // Deduct and transfer (simplified auto-trade)
        deal.terms = { ...deal.terms }; // clone for mutation
      }
    }
  });

  // Expire old proposals
  tradeProposals = tradeProposals.filter(p => {
    if (p.status === 'pending' && state.tick > p.expiresAt) {
      p.status = 'expired';
      return false;
    }
    return p.status === 'pending' || p.status === 'accepted';
  });

  // Clean up old deliveries
  tradeDeliveries = tradeDeliveries.filter(d => {
    if (!d.inTransit && d.deliveredAt && state.tick - d.deliveredAt > 720) {
      return false; // Keep for 30 days after delivery
    }
    return true;
  });
}

// --- Utility ---

function calculateTrustImpact(
  proposerGives: { resourceId: string; amount: number }[],
  targetGives: { resourceId: string; amount: number }[]
): number {
  // Calculate value of each side
  let proposerValue = 0;
  let targetValue = 0;

  for (const item of proposerGives) {
    const def = resourceDefs[item.resourceId as keyof typeof resourceDefs];
    proposerValue += (def?.baseMarketValue || 1) * item.amount;
  }

  for (const item of targetGives) {
    const def = resourceDefs[item.resourceId as keyof typeof resourceDefs];
    targetValue += (def?.baseMarketValue || 1) * item.amount;
  }

  // Fair trade = positive trust, unfair = negative
  const ratio = proposerValue / Math.max(1, targetValue);
  if (ratio > 0.8 && ratio < 1.2) {
    return 5; // Fair trade
  } else if (ratio >= 1.2) {
    return 8; // Generous from proposer
  } else {
    return 2; // Slightly unfair
  }
}

function getRelKey(a: string, b: string): string {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

function mulberry32(seed: number): () => number {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}