// ============================================================
// Empire Quest — Event Factory
// ============================================================
// Helper functions that create EmpireEvent objects from simulation
// data. Each factory function takes the relevant simulation state
// slices and returns a fully-formed event ready for dispatch.
// ============================================================

import type {
  EmpireEvent,
  AnimationTemplate,
  CasualtyReport,
  DiplomaticConsequence,
  EventCategory,
  EventSeverity,
  ResourceChange,
  SoundProfile,
  StructuralDamage,
  TerritoryChange,
} from './types';
import type { Position, WeatherState, ResourceType } from '../types';

// --- Base Event Builder ---

function baseEvent(
  eventId: string,
  category: EventCategory,
  severity: EventSeverity,
  title: string,
  description: string,
  location: Position,
  locationName: string,
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
  kingdoms: string[],
): EmpireEvent {
  return {
    id: `evt_${eventId}_${tick}_${Date.now()}`,
    eventId,
    category,
    severity,
    tier: severityToTier(severity),
    title,
    description,
    location,
    locationName,
    tick,
    day,
    hour,
    season,
    year,
    weather,
    kingdoms,
    viewed: false,
    replayable: false,
    interrupts: severity === 'critical' || severity === 'historic',
    presentationDuration: tierDuration(severity),
    animationTemplate: 'simple_card',
    soundProfile: defaultSoundProfile(severity),
  };
}

function severityToTier(s: EventSeverity): 1 | 2 | 3 | 4 {
  switch (s) {
    case 'routine': return 1;
    case 'important': return 2;
    case 'critical': return 3;
    case 'historic': return 4;
  }
}

function tierDuration(s: EventSeverity): number {
  switch (s) {
    case 'routine': return 1500;
    case 'important': return 3000;
    case 'critical': return 6000;
    case 'historic': return 12000;
  }
}

function defaultSoundProfile(severity: EventSeverity): SoundProfile | undefined {
  if (severity === 'routine') return undefined;
  if (severity === 'important') return { sfx: ['sfx/alert_important.wav'] };
  if (severity === 'critical') return { sfx: ['sfx/alert_critical.wav'], musicTransition: 'sting' };
  return { sfx: ['sfx/alert_historic.wav'], musicTransition: 'abrupt' };
}

// --- Production Events ---

export function createProductionComplete(
  kingdomId: string,
  kingdomName: string,
  resource: ResourceType,
  amount: number,
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
  location: Position,
): EmpireEvent {
  return baseEvent(
    'production_complete', 'production', 'routine',
    `${resource} Production Complete`,
    `${kingdomName} has produced ${Math.round(amount)} units of ${resource}.`,
    location, `${kingdomName} Workshop`,
    tick, day, hour, season, year, weather, [kingdomId],
  );
}

// --- Trade Events ---

export function createTradeArrival(
  fromKingdom: string,
  toKingdom: string,
  resources: ResourceChange[],
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
  location: Position,
): EmpireEvent {
  const summary = resources.map(r => `${r.amount > 0 ? '+' : ''}${Math.round(r.amount)} ${r.resourceId}`).join(', ');
  return baseEvent(
    'trade_arrival', 'trade', 'routine',
    'Trade Shipment Arrived',
    `A shipment from ${fromKingdom} has arrived in ${toKingdom}: ${summary}.`,
    location, `${toKingdom} Port`,
    tick, day, hour, season, year, weather, [fromKingdom, toKingdom],
  );
}

export function createCaravanRaided(
  caravanKingdom: string,
  attackerKingdom: string,
  lostResources: ResourceChange[],
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
  location: Position,
): EmpireEvent {
  const summary = lostResources.map(r => `${Math.round(Math.abs(r.amount))} ${r.resourceId}`).join(', ');
  const evt = baseEvent(
    'caravan_raided', 'raided', 'important',
    'Caravan Raided!',
    `A ${caravanKingdom} caravan was ambushed by ${attackerKingdom} forces. Lost: ${summary}.`,
    location, 'Ambush Point',
    tick, day, hour, season, year, weather, [caravanKingdom, attackerKingdom],
  );
  evt.actorKingdomId = attackerKingdom;
  evt.targetKingdomId = caravanKingdom;
  evt.resourcesLost = lostResources;
  evt.animationTemplate = 'layered_report';
  evt.soundProfile = { sfx: ['sfx/raid_alert.wav'], musicState: 'economic_tension', musicTransition: 'sting' };
  return evt;
}

// --- Weather Events ---

export function createWeatherChange(
  newType: string,
  intensity: number,
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
): EmpireEvent {
  const severity: EventSeverity = intensity > 70 ? 'important' : 'routine';
  return baseEvent(
    'weather_change', 'weather', severity,
    `${newType.replace(/_/g, ' ')} Sets In`,
    `The weather has changed to ${newType.replace(/_/g, ' ')} at ${intensity}% intensity.`,
    { x: 1000, y: 750 }, 'The Realm',
    tick, day, hour, season, year, weather, [],
  );
}

export function createStormDamage(
  kingdomId: string,
  kingdomName: string,
  damage: number,
  affectedFeatures: string[],
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
  location: Position,
): EmpireEvent {
  const evt = baseEvent(
    'storm_damage', 'storm_damage', 'important',
    'Storm Damage Reported',
    `A severe storm has caused ${Math.round(damage)}% damage to infrastructure in ${kingdomName}. Affected: ${affectedFeatures.join(', ')}.`,
    location, kingdomName,
    tick, day, hour, season, year, weather, [kingdomId],
  );
  evt.animationTemplate = 'layered_report';
  evt.soundProfile = { sfx: ['sfx/storm_damage.wav'], musicState: 'winter_crisis', musicTransition: 'smooth' };
  return evt;
}

// --- Shortage Events ---

export function createFoodShortage(
  kingdomId: string,
  kingdomName: string,
  remainingDays: number,
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
  location: Position,
): EmpireEvent {
  return baseEvent(
    'food_shortage', 'shortage', 'important',
    'Food Shortage in ' + kingdomName,
    `${kingdomName} has only ${Math.round(remainingDays)} days of food remaining. Rations must be cut or supplies sourced immediately.`,
    location, kingdomName,
    tick, day, hour, season, year, weather, [kingdomId],
  );
}

// --- Castle Fall Event (Tier 3) ---

export function createCastleFallen(
  castleId: string,
  castleName: string,
  castlePosition: Position,
  defenderKingdomId: string,
  defenderKingdomName: string,
  defenderColor: string,
  attackerKingdomId: string,
  attackerKingdomName: string,
  attackerColor: string,
  structuralDamage: StructuralDamage[],
  casualties: CasualtyReport[],
  resourcesCaptured: ResourceChange[],
  resourcesDestroyed: ResourceChange[],
  territoryChanges: TerritoryChange[],
  diplomaticConsequences: DiplomaticConsequence[],
  postEventState: string,
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
): EmpireEvent {
  const evt = baseEvent(
    'castle_fallen', 'castle_fallen', 'critical',
    `${castleName} Has Fallen`,
    `${attackerKingdomName} forces have breached and captured ${castleName}, formerly held by ${defenderKingdomName}. ${postEventState}.`,
    castlePosition, castleName,
    tick, day, hour, season, year, weather,
    [defenderKingdomId, attackerKingdomId],
  );

  evt.actorKingdomId = attackerKingdomId;
  evt.targetKingdomId = defenderKingdomId;
  evt.actorColor = attackerColor;
  evt.targetColor = defenderColor;
  evt.structuralDamage = structuralDamage;
  evt.casualties = casualties;
  evt.resourcesCaptured = resourcesCaptured;
  evt.resourcesLost = resourcesDestroyed;
  evt.territoryChanges = territoryChanges;
  evt.diplomaticConsequences = diplomaticConsequences;
  evt.postEventState = postEventState;
  evt.animationTemplate = 'castle_fall';
  evt.presentationDuration = 7000;
  evt.replayable = true;
  evt.interrupts = true;
  evt.soundProfile = {
    sfx: [
      'sfx/wall_crack.wav',
      'sfx/wall_collapse.wav',
      'sfx/siege_horn.wav',
      'sfx/banner_fall.wav',
      'sfx/victory_sting.wav',
    ],
    musicState: 'active_siege',
    musicTransition: 'abrupt',
  };

  // Camera: start close on castle, pull back to show armies
  evt.cameraTemplate = {
    start: { x: castlePosition.x, y: castlePosition.y, zoom: 2.0 },
    keyframes: [
      { time: 0, position: castlePosition, zoom: 2.0, shake: 0 },
      { time: 15, position: { x: castlePosition.x + 30, y: castlePosition.y + 20 }, zoom: 2.2, shake: 8 },
      { time: 35, position: castlePosition, zoom: 1.8, shake: 12 },
      { time: 55, position: castlePosition, zoom: 1.2, shake: 4 },
      { time: 75, position: { x: castlePosition.x, y: castlePosition.y }, zoom: 0.8, shake: 0 },
      { time: 100, position: { x: castlePosition.x, y: castlePosition.y }, zoom: 0.6, shake: 0 },
    ],
    duration: 7000,
  };

  return evt;
}

// --- Army Defeated (Tier 3) ---

export function createArmyDefeated(
  armyName: string,
  armyKingdomId: string,
  armyKingdomName: string,
  armyColor: string,
  victorKingdomId: string,
  victorKingdomName: string,
  victorColor: string,
  casualties: CasualtyReport[],
  position: Position,
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
): EmpireEvent {
  const evt = baseEvent(
    'army_defeated', 'army_defeated', 'critical',
    `${armyName} Defeated`,
    `${armyName} of ${armyKingdomName} has been routed by ${victorKingdomName} forces.`,
    position, 'Battlefield',
    tick, day, hour, season, year, weather,
    [armyKingdomId, victorKingdomId],
  );

  evt.actorKingdomId = victorKingdomId;
  evt.targetKingdomId = armyKingdomId;
  evt.actorColor = victorColor;
  evt.targetColor = armyColor;
  evt.casualties = casualties;
  evt.animationTemplate = 'army_defeat';
  evt.presentationDuration = 5000;
  evt.replayable = true;
  evt.soundProfile = {
    sfx: ['sfx/retreat_horn.wav', 'sfx/defeat_sting.wav'],
    musicState: 'imminent_defeat',
    musicTransition: 'sting',
  };

  return evt;
}

// --- Alliance Betrayal (Tier 3) ---

export function createAllianceBetrayed(
  betrayerKingdomId: string,
  betrayerKingdomName: string,
  betrayerColor: string,
  betrayedKingdomId: string,
  betrayedKingdomName: string,
  betrayedColor: string,
  diplomaticConsequences: DiplomaticConsequence[],
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
): EmpireEvent {
  const evt = baseEvent(
    'alliance_betrayed', 'alliance_betrayed', 'critical',
    'Alliance Betrayed!',
    `${betrayerKingdomName} has broken their alliance with ${betrayedKingdomName} and turned hostile.`,
    { x: 1000, y: 750 }, 'Diplomatic Court',
    tick, day, hour, season, year, weather,
    [betrayerKingdomId, betrayedKingdomId],
  );

  evt.actorKingdomId = betrayerKingdomId;
  evt.targetKingdomId = betrayedKingdomId;
  evt.actorColor = betrayerColor;
  evt.targetColor = betrayedColor;
  evt.diplomaticConsequences = diplomaticConsequences;
  evt.animationTemplate = 'betrayal';
  evt.presentationDuration = 5000;
  evt.replayable = true;
  evt.soundProfile = {
    sfx: ['sfx/betrayal.wav'],
    musicState: 'betrayal',
    musicTransition: 'abrupt',
  };

  return evt;
}

// --- Plague (Tier 3) ---

export function createPlagueOutbreak(
  kingdomId: string,
  kingdomName: string,
  populationLost: number,
  location: Position,
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
): EmpireEvent {
  return baseEvent(
    'plague', 'plague', 'critical',
    'Plague Outbreak in ' + kingdomName,
    `A devastating plague has struck ${kingdomName}, claiming ${populationLost} lives. Quarantine measures are urgently needed.`,
    location, kingdomName,
    tick, day, hour, season, year, weather, [kingdomId],
  );
}

// --- Bridge Destroyed (Tier 2/3) ---

export function createBridgeDestroyed(
  bridgeId: string,
  bridgeName: string,
  kingdomId: string,
  kingdomName: string,
  position: Position,
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
  cause: string,
): EmpireEvent {
  const severity: EventSeverity = cause === 'siege' ? 'critical' : 'important';
  const evt = baseEvent(
    'bridge_destroyed', 'bridge_destroyed', severity,
    `${bridgeName} Destroyed`,
    `${bridgeName} in ${kingdomName} has been destroyed by ${cause}. Trade routes are disrupted.`,
    position, bridgeName,
    tick, day, hour, season, year, weather, [kingdomId],
  );
  evt.animationTemplate = 'bridge_collapse';
  return evt;
}

// --- Victory (Tier 4) ---

export function createVictory(
  winnerKingdomId: string,
  winnerKingdomName: string,
  winnerColor: string,
  condition: string,
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
): EmpireEvent {
  const evt = baseEvent(
    'victory', 'victory', 'historic',
    `${winnerKingdomName} Achieves Victory!`,
    `${winnerKingdomName} has conquered the realm through ${condition}. The age of ${winnerKingdomName} begins.`,
    { x: 1000, y: 750 }, 'The Realm',
    tick, day, hour, season, year, weather, [winnerKingdomId],
  );
  evt.actorKingdomId = winnerKingdomId;
  evt.actorColor = winnerColor;
  evt.animationTemplate = 'victory_ceremony';
  evt.presentationDuration = 15000;
  evt.replayable = true;
  evt.soundProfile = {
    sfx: ['sfx/victory_fanfare.wav'],
    musicState: 'victory',
    musicTransition: 'abrupt',
  };
  return evt;
}

// --- Capital Fallen (Tier 4) ---

export function createCapitalFallen(
  capitalName: string,
  kingdomId: string,
  kingdomName: string,
  kingdomColor: string,
  attackerKingdomId: string,
  attackerKingdomName: string,
  attackerColor: string,
  position: Position,
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
): EmpireEvent {
  const evt = baseEvent(
    'capital_fallen', 'capital_fallen', 'historic',
    `${capitalName} Has Fallen`,
    `The capital of ${kingdomName}, ${capitalName}, has been captured by ${attackerKingdomName}. The dynasty may end.`,
    position, capitalName,
    tick, day, hour, season, year, weather,
    [kingdomId, attackerKingdomId],
  );
  evt.actorKingdomId = attackerKingdomId;
  evt.targetKingdomId = kingdomId;
  evt.actorColor = attackerColor;
  evt.targetColor = kingdomColor;
  evt.animationTemplate = 'capital_fall';
  evt.presentationDuration = 12000;
  evt.replayable = true;
  evt.soundProfile = {
    sfx: ['sfx/capital_fall.wav', 'sfx/dynasty_end.wav'],
    musicState: 'imminent_defeat',
    musicTransition: 'abrupt',
  };
  return evt;
}

// --- Battle Victory (Tier 2/3) ---

export function createBattleVictory(
  victorKingdomId: string,
  victorKingdomName: string,
  victorColor: string,
  loserKingdomId: string,
  loserKingdomName: string,
  loserColor: string,
  victorArmyName: string,
  loserArmyName: string,
  victorCasualties: number,
  loserCasualties: number,
  position: Position,
  locationName: string,
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
  decisive: boolean,
  supplyFactor: string,
): EmpireEvent {
  const severity: EventSeverity = decisive ? 'critical' : 'important';
  const evt = baseEvent(
    'battle_victory', 'army_defeated', severity,
    `${decisive ? 'Decisive' : 'Tactical'} Victory at ${locationName}`,
    `${victorArmyName} of ${victorKingdomName} defeated ${loserArmyName} of ${loserKingdomName}. ${victorCasualties} vs ${loserCasualties} casualties. ${supplyFactor}`,
    position, locationName,
    tick, day, hour, season, year, weather,
    [victorKingdomId, loserKingdomId],
  );

  evt.actorKingdomId = victorKingdomId;
  evt.targetKingdomId = loserKingdomId;
  evt.actorColor = victorColor;
  evt.targetColor = loserColor;
  evt.casualties = [
    { kingdomId: victorKingdomId, militaryLost: Math.floor(victorCasualties * 0.7), militaryWounded: Math.floor(victorCasualties * 0.3), civiliansLost: 0, prisoners: 0, escaped: 0, moraleChange: 10 },
    { kingdomId: loserKingdomId, militaryLost: Math.floor(loserCasualties * 0.8), militaryWounded: Math.floor(loserCasualties * 0.2), civiliansLost: 0, prisoners: 0, escaped: 0, moraleChange: -15 },
  ];
  evt.animationTemplate = 'layered_report';
  evt.replayable = true;
  evt.soundProfile = {
    sfx: decisive ? ['sfx/victory_sting.wav'] : ['sfx/battle_end.wav'],
    musicState: 'post_battle',
    musicTransition: 'sting',
  };

  return evt;
}

// --- Siege Outcome (Tier 3) ---

export function createSiegeOutcome(
  attackerKingdomId: string,
  attackerKingdomName: string,
  attackerColor: string,
  defenderKingdomId: string,
  defenderKingdomName: string,
  defenderColor: string,
  attackerArmyName: string,
  targetName: string,
  position: Position,
  days: number,
  attackerCasualties: number,
  defenderCasualties: number,
  structureDamaged: boolean,
  territoryChanged: boolean,
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
): EmpireEvent {
  const evt = baseEvent(
    'siege_outcome', 'castle_fallen', 'critical',
    `${targetName} ${territoryChanged ? 'Has Fallen' : 'Siege Lifted'}`,
    `After ${days} days, the siege of ${targetName} has ended. ${attackerArmyName} suffered ${attackerCasualties} casualties. ${structureDamaged ? 'The structure was heavily damaged.' : ''} ${territoryChanged ? `${attackerKingdomName} now controls the territory.` : ''}`,
    position, targetName,
    tick, day, hour, season, year, weather,
    [attackerKingdomId, defenderKingdomId],
  );

  evt.actorKingdomId = attackerKingdomId;
  evt.targetKingdomId = defenderKingdomId;
  evt.actorColor = attackerColor;
  evt.targetColor = defenderColor;
  evt.casualties = [
    { kingdomId: attackerKingdomId, militaryLost: Math.floor(attackerCasualties * 0.6), militaryWounded: Math.floor(attackerCasualties * 0.4), civiliansLost: 0, prisoners: 0, escaped: 0, moraleChange: 5 },
    { kingdomId: defenderKingdomId, militaryLost: Math.floor(defenderCasualties * 0.7), militaryWounded: Math.floor(defenderCasualties * 0.3), civiliansLost: 0, prisoners: 0, escaped: 0, moraleChange: -20 },
  ];
  if (structureDamaged) {
    evt.structuralDamage = [{ sectionId: 'walls', sectionName: 'Outer Walls', integrityBefore: 100, integrityAfter: 40, destroyed: false }];
  }
  if (territoryChanged) {
    evt.territoryChanges = [{ featureId: targetName, featureName: targetName, previousKingdomId: defenderKingdomId, newKingdomId: attackerKingdomId }];
  }
  evt.animationTemplate = 'castle_fall';
  evt.presentationDuration = 7000;
  evt.replayable = true;
  evt.soundProfile = {
    sfx: territoryChanged ? ['sfx/wall_collapse.wav', 'sfx/victory_sting.wav'] : ['sfx/retreat_horn.wav'],
    musicState: 'post_battle',
    musicTransition: 'abrupt',
  };

  return evt;
}

// --- Supply Crisis (Tier 2) ---

export function createSupplyCrisis(
  armyName: string,
  kingdomId: string,
  kingdomName: string,
  position: Position,
  foodDays: number,
  waterDays: number,
  morale: number,
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
): EmpireEvent {
  const severity: EventSeverity = foodDays < 3 ? 'critical' : 'important';
  return baseEvent(
    'supply_crisis', 'shortage', severity,
    `${armyName} Running Out of Supplies`,
    `${armyName} has only ${Math.round(foodDays)} days of food and ${Math.round(waterDays)} days of water remaining. Morale has dropped to ${Math.round(morale)}%. Immediate resupply is critical.`,
    position, `${armyName} Camp`,
    tick, day, hour, season, year, weather, [kingdomId],
  );
}

// --- Building Complete (Tier 1/2) ---

export function createBuildingComplete(
  buildingName: string,
  buildingType: string,
  kingdomId: string,
  kingdomName: string,
  position: Position,
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
): EmpireEvent {
  return baseEvent(
    'building_complete', 'construction', 'routine',
    `${buildingName} Construction Complete`,
    `The ${buildingType} at ${buildingName} is now operational in ${kingdomName}.`,
    position, buildingName,
    tick, day, hour, season, year, weather, [kingdomId],
  );
}

// --- Trade Agreement (Tier 1/2) ---

export function createTradeAgreement(
  kingdomA: string,
  kingdomB: string,
  kingdomAId: string,
  kingdomBId: string,
  terms: string,
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
): EmpireEvent {
  return baseEvent(
    'trade_agreement', 'trade', 'routine',
    'Trade Agreement Signed',
    `${kingdomA} and ${kingdomB} have signed a trade agreement: ${terms}.`,
    { x: 1000, y: 750 }, 'Diplomatic Court',
    tick, day, hour, season, year, weather, [kingdomAId, kingdomBId],
  );
}

// --- Army Created (Tier 1) ---

export function createArmyRaised(
  armyName: string,
  kingdomId: string,
  kingdomName: string,
  totalPersonnel: number,
  position: Position,
  tick: number,
  day: number,
  hour: number,
  season: number,
  year: number,
  weather: WeatherState,
): EmpireEvent {
  return baseEvent(
    'army_raised', 'training', 'routine',
    `${armyName} Raised`,
    `${kingdomName} has raised ${armyName} with ${totalPersonnel} personnel.`,
    position, `${kingdomName} Capital`,
    tick, day, hour, season, year, weather, [kingdomId],
  );
}
// --- Physical economy events ---
export interface PhysicalEconomyEventInput { kingdomId:string; kingdomName:string; tick:number; day:number; hour:number; season:number; year:number; weather:WeatherState; location:Position; amount?:number; detail?:string; attackerKingdomId?:string; }
function economyEvent(eventId:string, title:string, description:string, severity:EventSeverity, input:PhysicalEconomyEventInput):EmpireEvent { const e=baseEvent(eventId,'trade',severity,title,description,input.location,input.kingdomName,input.tick,input.day,input.hour,input.season,input.year,input.weather,[input.kingdomId,...(input.attackerKingdomId?[input.attackerKingdomId]:[])]); e.actorKingdomId=input.attackerKingdomId; e.targetKingdomId=input.attackerKingdomId?input.kingdomId:undefined; return e; }
export const createConvoyDeparted=(i:PhysicalEconomyEventInput)=>economyEvent('convoy_departed','Convoy Departed',`${i.detail??'A convoy'} has departed carrying ${Math.round(i.amount??0)} gold.`, 'routine',i);
export const createConvoyAmbushed=(i:PhysicalEconomyEventInput)=>economyEvent('convoy_ambushed','Convoy Ambushed!',`${i.detail??'A royal convoy'} has been attacked.`, 'important',i);
export const createConvoyArrived=(i:PhysicalEconomyEventInput)=>economyEvent('convoy_arrived','Convoy Arrived',`${i.detail??'A convoy'} arrived and its cargo is being verified.`, 'routine',i);
export const createConvoyPlundered=(i:PhysicalEconomyEventInput)=>economyEvent('convoy_plundered','Convoy Plundered!',`${i.detail??'A convoy'} was lost; ${Math.round(i.amount??0)} gold is missing.`, 'critical',i);
export const createVaultBreached=(i:PhysicalEconomyEventInput)=>economyEvent('vault_breached','Vault Breached!',`${i.detail??'A vault'} was breached; ${Math.round(i.amount??0)} gold was captured.`, 'critical',i);
export const createVaultDefended=(i:PhysicalEconomyEventInput)=>economyEvent('vault_defended','Vault Defended',`${i.detail??'The vault'} held against the assault.`, 'important',i);
export const createTaxReport=(i:PhysicalEconomyEventInput)=>economyEvent('tax_report','Tax Collection Report',`${Math.round(i.amount??0)} gold has reached the treasury.`, 'routine',i);
export const createEducationMilestone=(i:PhysicalEconomyEventInput)=>economyEvent('education_milestone','Education Milestone',i.detail??'A field of learning has reached a new milestone.','important',i);
export const createRebellion=(i:PhysicalEconomyEventInput)=>economyEvent('rebellion','Popular Unrest',i.detail??'Public unrest threatens the realm.','critical',i);
export const createCorruptionExposed=(i:PhysicalEconomyEventInput)=>economyEvent('corruption_exposed','Corruption Exposed',i.detail??'Misappropriated public wealth has been uncovered.','important',i);
