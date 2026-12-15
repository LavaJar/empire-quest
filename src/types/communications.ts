// ============================================================
// Empire Quest - Communications Delay Types
// ============================================================
// Models message delivery between settlements with turn-based
// delays, reliability, and cost per communication method.
// ============================================================

export type CommunicationMethod = 'raven' | 'pigeon' | 'courier' | 'scrying_mirror';

export interface CommunicationMethodDef {
  id: CommunicationMethod;
  name: string;
  delayTurns: number;       // turns before delivery (raven=0, pigeon=1, courier=2, scrying_mirror=0)
  cost: number;             // influence points
  reliability: number;      // 0-1 chance of message arriving
  description: string;
}

export interface PendingMessage {
  id: string;
  from: string;             // origin settlement
  to: string;               // destination
  content: string;
  method: CommunicationMethod;
  sentTick: number;
  deliveryTick: number;     // when it arrives
  priority: 'normal' | 'urgent' | 'critical';
}

export interface DeliveredMessage extends PendingMessage {
  receivedTick: number;
}

/** State held by the communications engine. */
export interface CommunicationsState {
  pendingMessages: PendingMessage[];
  deliveredMessages: DeliveredMessage[];
  failedMessages: PendingMessage[];  // messages that were lost in transit
}