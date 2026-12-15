// ============================================================
// Empire Quest - Communications Delay Engine
// ============================================================
// Messages sent between settlements arrive after a delay based
// on method. Ravens are fast but unreliable. Couriers are slow
// but reliable. Track pending messages and deliver on correct
// tick. Messages can be lost based on reliability.
// ============================================================

import type { CommunicationMethod, CommunicationMethodDef, PendingMessage, DeliveredMessage, CommunicationsState } from '../types/communications';

// --- Communication Method Definitions ---

export const COMMUNICATION_METHODS: Record<CommunicationMethod, CommunicationMethodDef> = {
  raven: {
    id: 'raven',
    name: 'Carrier Raven',
    delayTurns: 0,
    cost: 1,
    reliability: 0.55,
    description: 'Fast but unreliable — ravens deliver instantly or not at all. Best for short, critical messages.',
  },
  pigeon: {
    id: 'pigeon',
    name: 'Carrier Pigeon',
    delayTurns: 1,
    cost: 3,
    reliability: 0.78,
    description: 'Moderate speed and reliability. A dependable choice for routine communications.',
  },
  courier: {
    id: 'courier',
    name: 'Mounted Courier',
    delayTurns: 2,
    cost: 8,
    reliability: 0.95,
    description: 'Slow but highly reliable. Couriers can carry detailed orders and are unlikely to be lost.',
  },
  scrying_mirror: {
    id: 'scrying_mirror',
    name: 'Scrying Mirror',
    delayTurns: 0,
    cost: 20,
    reliability: 0.65,
    description: 'Instant magical communication. Powerful but unstable — connections can break mid-message.',
  },
};

/** Get a communication method definition by id. */
export function getCommunicationMethod(id: CommunicationMethod): CommunicationMethodDef {
  return COMMUNICATION_METHODS[id];
}

/** List all communication methods. */
export function listCommunicationMethods(): CommunicationMethodDef[] {
  return Object.values(COMMUNICATION_METHODS);
}

// --- State Management ---

/** Create a fresh communications state. */
export function createCommunicationsState(): CommunicationsState {
  return {
    pendingMessages: [],
    deliveredMessages: [],
    failedMessages: [],
  };
}

/** Get or initialize the communications state on a simulation state. */
export function getCommunicationsState(state: Record<string, unknown> & { communicationsState?: CommunicationsState }): CommunicationsState {
  if (!state.communicationsState) {
    state.communicationsState = createCommunicationsState();
  }
  return state.communicationsState;
}

// --- Message Sending ---

let messageIdCounter = 0;

/** Send a new message between settlements. */
export function sendMessage(
  communicationsState: CommunicationsState,
  from: string,
  to: string,
  content: string,
  method: CommunicationMethod,
  currentTick: number,
  priority: PendingMessage['priority'] = 'normal',
  rng: () => number = Math.random
): PendingMessage {
  const methodDef = getCommunicationMethod(method);

  // Priority can reduce delay for urgent/critical messages
  let effectiveDelay = methodDef.delayTurns;
  if (priority === 'critical' && effectiveDelay > 0) {
    effectiveDelay = Math.max(0, effectiveDelay - 1);
  } else if (priority === 'urgent' && effectiveDelay > 1) {
    effectiveDelay = Math.max(1, effectiveDelay - 1);
  }

  const message: PendingMessage = {
    id: `msg_${++messageIdCounter}_${currentTick}`,
    from,
    to,
    content,
    method,
    sentTick: currentTick,
    deliveryTick: currentTick + effectiveDelay,
    priority,
  };

  communicationsState.pendingMessages.push(message);
  return message;
}

// --- Tick Processing ---

/** Process communications each simulation tick: deliver due messages, handle losses. */
export function processCommunications(
  communicationsState: CommunicationsState,
  currentTick: number,
  rng: () => number = Math.random
): { delivered: DeliveredMessage[]; failed: PendingMessage[] } {
  const delivered: DeliveredMessage[] = [];
  const failed: PendingMessage[] = [];

  const remaining: PendingMessage[] = [];

  for (const msg of communicationsState.pendingMessages) {
    if (currentTick >= msg.deliveryTick) {
      // Time to deliver — check reliability
      const methodDef = getCommunicationMethod(msg.method);
      const roll = rng();

      if (roll <= methodDef.reliability) {
        // Message delivered successfully
        const deliveredMsg: DeliveredMessage = {
          ...msg,
          receivedTick: currentTick,
        };
        delivered.push(deliveredMsg);
        communicationsState.deliveredMessages.push(deliveredMsg);
      } else {
        // Message lost in transit
        failed.push(msg);
        communicationsState.failedMessages.push(msg);
      }
    } else {
      // Not yet due — keep pending
      remaining.push(msg);
    }
  }

  communicationsState.pendingMessages = remaining;

  // Trim old delivered/failed messages (keep last 100 each)
  if (communicationsState.deliveredMessages.length > 100) {
    communicationsState.deliveredMessages = communicationsState.deliveredMessages.slice(-100);
  }
  if (communicationsState.failedMessages.length > 50) {
    communicationsState.failedMessages = communicationsState.failedMessages.slice(-50);
  }

  return { delivered, failed };
}

// --- Query Helpers ---

/** Get pending messages for a specific destination. */
export function getPendingMessagesFor(
  communicationsState: CommunicationsState,
  destination: string
): PendingMessage[] {
  return communicationsState.pendingMessages.filter(m => m.to === destination);
}

/** Get pending messages for a specific origin. */
export function getPendingMessagesFrom(
  communicationsState: CommunicationsState,
  origin: string
): PendingMessage[] {
  return communicationsState.pendingMessages.filter(m => m.from === origin);
}

/** Get recently delivered messages for a destination. */
export function getDeliveredMessagesFor(
  communicationsState: CommunicationsState,
  destination: string,
  lastN: number = 20
): DeliveredMessage[] {
  return communicationsState.deliveredMessages
    .filter(m => m.to === destination)
    .slice(-lastN);
}

/** Get the estimated delivery tick for a message using a given method. */
export function estimateDeliveryTick(
  currentTick: number,
  method: CommunicationMethod,
  priority: PendingMessage['priority'] = 'normal'
): number {
  const methodDef = getCommunicationMethod(method);
  let delay = methodDef.delayTurns;

  if (priority === 'critical' && delay > 0) {
    delay = Math.max(0, delay - 1);
  } else if (priority === 'urgent' && delay > 1) {
    delay = Math.max(1, delay - 1);
  }

  return currentTick + delay;
}

/** Cancel a pending message by id. Returns true if found and removed. */
export function cancelMessage(
  communicationsState: CommunicationsState,
  messageId: string
): boolean {
  const idx = communicationsState.pendingMessages.findIndex(m => m.id === messageId);
  if (idx >= 0) {
    communicationsState.pendingMessages.splice(idx, 1);
    return true;
  }
  return false;
}

/** Get the total cost to send a message using a given method. */
export function getMessageCost(method: CommunicationMethod): number {
  return getCommunicationMethod(method).cost;
}