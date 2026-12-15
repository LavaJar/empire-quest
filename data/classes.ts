import { ClassDef, ClassEffect, ResourceType } from '../src/types';

const classes: ClassDef[] = [
  // --- Agriculture ---
  {
    id: 'farmer', name: 'Farmer', category: 'agriculture', description: 'Grows grain on farmland. Essential for feeding the kingdom.',
    icon: '🌾', trainingDays: 5, trainingCost: 10, wages: 0.5,
    foodConsumption: 0.5, waterConsumption: 1.0,
    effects: [{ type: 'production', target: 'grain', value: 2, perPerson: true }],
    synergyTags: ['agriculture', 'food'], vulnerabilityTags: ['drought', 'flood'],
    terrainBonuses: { farmland: 0.3, grassland: 0.1 },
    isMilitary: false, isSupport: false,
  },
  {
    id: 'shepherd', name: 'Shepherd', category: 'agriculture', description: 'Herds livestock for meat, leather, and wool.',
    icon: '🐑', trainingDays: 3, trainingCost: 5, wages: 0.3,
    foodConsumption: 0.4, waterConsumption: 0.8,
    effects: [
      { type: 'production', target: 'meat', value: 0.5, perPerson: true },
      { type: 'production', target: 'leather', value: 0.3, perPerson: true },
    ],
    synergyTags: ['agriculture', 'pastoral'], vulnerabilityTags: ['drought', 'wolf_packs'],
    terrainBonuses: { grassland: 0.2 },
    isMilitary: false, isSupport: false,
  },
  // --- Fishing ---
  {
    id: 'fisher', name: 'Fisher', category: 'fishing_water', description: 'Catches fresh fish and produces preserved rations.',
    icon: '🎣', trainingDays: 5, trainingCost: 8, wages: 0.4,
    foodConsumption: 0.4, waterConsumption: 0.6,
    effects: [
      { type: 'production', target: 'fish', value: 1.5, perPerson: true },
      { type: 'production', target: 'preserved_fish', value: 0.5, perPerson: true },
    ],
    synergyTags: ['fishing', 'coastal'], vulnerabilityTags: ['storm', 'overfishing'],
    terrainBonuses: { coastal: 0.4, lake: 0.2 },
    isMilitary: false, isSupport: false,
  },
  // --- Food Production ---
  {
    id: 'miller', name: 'Miller', category: 'food_production', description: 'Grinds grain into flour for baking.',
    icon: '⚙️', trainingDays: 7, trainingCost: 15, wages: 0.6,
    foodConsumption: 0.5, waterConsumption: 0.5,
    effects: [{ type: 'production', target: 'bread', value: 1, perPerson: true }],
    synergyTags: ['food_production', 'grain'], vulnerabilityTags: ['mill_damage'],
    buildingsRequired: ['mill'], toolsRequired: ['tools'],
    isMilitary: false, isSupport: false,
  },
  {
    id: 'baker', name: 'Baker', category: 'food_production', description: 'Bakes bread from flour. Essential for army rations.',
    icon: '🍞', trainingDays: 7, trainingCost: 15, wages: 0.6,
    foodConsumption: 0.5, waterConsumption: 0.5,
    effects: [{ type: 'production', target: 'bread', value: 1.5, perPerson: true }],
    synergyTags: ['food_production', 'army_support'], vulnerabilityTags: ['fire'],
    buildingsRequired: ['bakery'],
    isMilitary: false, isSupport: false,
  },
  {
    id: 'cook', name: 'Cook', category: 'food_production', description: 'Prepares meals for army camps. Reduces hunger-related attrition.',
    icon: '🍳', trainingDays: 5, trainingCost: 10, wages: 0.5,
    foodConsumption: 0.5, waterConsumption: 0.5,
    effects: [
      { type: 'logistics', target: 'army_food_efficiency', value: 0.2, perPerson: true },
      { type: 'morale', target: 'army', value: 2, perPerson: true },
    ],
    synergyTags: ['army_support', 'food'], vulnerabilityTags: [],
    isMilitary: false, isSupport: true,
  },
  // --- Mining ---
  {
    id: 'miner', name: 'Miner', category: 'mining', description: 'Extracts iron ore and stone from mines and quarries.',
    icon: '⛏️', trainingDays: 10, trainingCost: 20, wages: 0.8,
    foodConsumption: 0.6, waterConsumption: 0.8,
    effects: [
      { type: 'production', target: 'iron_ore', value: 1.5, perPerson: true },
      { type: 'production', target: 'stone', value: 0.5, perPerson: true },
    ],
    synergyTags: ['mining', 'mountain'], vulnerabilityTags: ['collapse', 'flood'],
    terrainBonuses: { mountain: 0.3 },
    buildingsRequired: ['mine'],
    isMilitary: false, isSupport: false,
  },
  // --- Forestry ---
  {
    id: 'lumber_worker', name: 'Lumber Worker', category: 'forestry', description: 'Harvests timber and produces charcoal.',
    icon: '🪓', trainingDays: 7, trainingCost: 12, wages: 0.5,
    foodConsumption: 0.5, waterConsumption: 0.6,
    effects: [
      { type: 'production', target: 'timber', value: 2, perPerson: true },
      { type: 'production', target: 'charcoal', value: 0.5, perPerson: true },
    ],
    synergyTags: ['forestry', 'wood'], vulnerabilityTags: ['deforestation'],
    terrainBonuses: { forest: 0.3, dense_forest: 0.4 },
    buildingsRequired: ['lumber_mill'], toolsRequired: ['tools'],
    isMilitary: false, isSupport: false,
  },
  // --- Crafting ---
  {
    id: 'blacksmith', name: 'Blacksmith', category: 'crafting', description: 'Forges iron bars into weapons, tools, and wagon parts.',
    icon: '🔨', trainingDays: 15, trainingCost: 30, wages: 1.0,
    foodConsumption: 0.6, waterConsumption: 0.5,
    effects: [
      { type: 'production', target: 'iron_bars', value: 1, perPerson: true },
      { type: 'production', target: 'weapons', value: 0.5, perPerson: true },
      { type: 'production', target: 'tools', value: 0.3, perPerson: true },
    ],
    synergyTags: ['crafting', 'military_support'], vulnerabilityTags: ['iron_shortage'],
    buildingsRequired: ['blacksmith'], toolsRequired: ['iron_bars', 'charcoal'],
    isMilitary: false, isSupport: false,
  },
  {
    id: 'armorer', name: 'Armorer', category: 'crafting', description: 'Crafts and repairs armor for soldiers.',
    icon: '🛡️', trainingDays: 15, trainingCost: 30, wages: 1.0,
    foodConsumption: 0.6, waterConsumption: 0.5,
    effects: [
      { type: 'production', target: 'armor', value: 0.5, perPerson: true },
      { type: 'repair', target: 'armor', value: 3, perPerson: true },
    ],
    synergyTags: ['crafting', 'military_support'], vulnerabilityTags: ['iron_shortage'],
    buildingsRequired: ['armory'], toolsRequired: ['iron_bars'],
    isMilitary: false, isSupport: false,
  },
  {
    id: 'carpenter', name: 'Carpenter', category: 'construction', description: 'Builds structures, wagons, and siege equipment.',
    icon: '🪚', trainingDays: 12, trainingCost: 25, wages: 0.8,
    foodConsumption: 0.5, waterConsumption: 0.5,
    effects: [
      { type: 'production', target: 'wagons', value: 0.2, perPerson: true },
      { type: 'repair', target: 'wooden_structures', value: 5, perPerson: true },
    ],
    synergyTags: ['construction', 'siege_support'], vulnerabilityTags: ['timber_shortage'],
    toolsRequired: ['tools', 'timber'],
    isMilitary: false, isSupport: false,
  },
  {
    id: 'mason', name: 'Mason', category: 'construction', description: 'Builds and repairs stone structures, walls, and bridges.',
    icon: '🧱', trainingDays: 14, trainingCost: 28, wages: 0.9,
    foodConsumption: 0.6, waterConsumption: 0.5,
    effects: [
      { type: 'repair', target: 'stone_structures', value: 4, perPerson: true },
      { type: 'repair', target: 'bridge', value: 3, perPerson: true },
    ],
    synergyTags: ['construction', 'siege_defense'], vulnerabilityTags: ['stone_shortage'],
    toolsRequired: ['tools', 'stone'],
    isMilitary: false, isSupport: false,
  },
  // --- Transportation ---
  {
    id: 'wagon_driver', name: 'Wagon Driver', category: 'transportation', description: 'Drives supply wagons. Essential for army logistics.',
    icon: '🛒', trainingDays: 5, trainingCost: 8, wages: 0.4,
    foodConsumption: 0.5, waterConsumption: 0.8,
    effects: [
      { type: 'logistics', target: 'supply_capacity', value: 50, perPerson: true },
      { type: 'travel', target: 'army_supply', value: 0.15, perPerson: true },
    ],
    synergyTags: ['logistics', 'army_support'], vulnerabilityTags: ['road_damage'],
    isMilitary: false, isSupport: true,
  },
  {
    id: 'stable_master', name: 'Stable Master', category: 'transportation', description: 'Maintains horses for cavalry and transport.',
    icon: '🐴', trainingDays: 8, trainingCost: 15, wages: 0.6,
    foodConsumption: 0.5, waterConsumption: 0.6,
    effects: [
      { type: 'production', target: 'horses', value: 0.3, perPerson: true },
      { type: 'logistics', target: 'horse_maintenance', value: 0.2, perPerson: true },
    ],
    synergyTags: ['transportation', 'cavalry_support'], vulnerabilityTags: ['disease'],
    buildingsRequired: ['stable'],
    isMilitary: false, isSupport: false,
  },
  // --- Commerce ---
  {
    id: 'merchant', name: 'Merchant', category: 'commerce', description: 'Trades goods between kingdoms. Generates gold from surplus resources.',
    icon: '💰', trainingDays: 10, trainingCost: 20, wages: 0.8,
    foodConsumption: 0.5, waterConsumption: 0.5,
    effects: [
      { type: 'market', target: 'trade_volume', value: 0.2, perPerson: true },
      { type: 'production', target: 'gold', value: 1.5, perPerson: true },
    ],
    synergyTags: ['commerce', 'trade'], vulnerabilityTags: ['banditry', 'embargo'],
    buildingsRequired: ['market'],
    isMilitary: false, isSupport: false,
  },
  // --- Medicine ---
  {
    id: 'medic', name: 'Medic', category: 'medicine', description: 'Treats wounded soldiers. Reduces casualties and disease.',
    icon: '⚕️', trainingDays: 12, trainingCost: 25, wages: 0.8,
    foodConsumption: 0.5, waterConsumption: 0.5,
    effects: [
      { type: 'health', target: 'army_casualties', value: -0.3, perPerson: true },
      { type: 'health', target: 'disease_resistance', value: 0.2, perPerson: true },
    ],
    synergyTags: ['medicine', 'army_support'], vulnerabilityTags: ['medicine_shortage'],
    isMilitary: false, isSupport: true,
  },
  {
    id: 'nurse', name: 'Nurse', category: 'medicine', description: 'Provides basic medical care and supports medics.',
    icon: '🏥', trainingDays: 7, trainingCost: 12, wages: 0.5,
    foodConsumption: 0.4, waterConsumption: 0.5,
    effects: [
      { type: 'health', target: 'army_recovery', value: 0.15, perPerson: true },
      { type: 'health', target: 'morale', value: 1, perPerson: true },
    ],
    synergyTags: ['medicine', 'army_support'], vulnerabilityTags: [],
    isMilitary: false, isSupport: true,
  },
  // --- Communications ---
  {
    id: 'scout', name: 'Scout', category: 'communications', description: 'Gathers intelligence and scouts terrain ahead of armies.',
    icon: '👁️', trainingDays: 10, trainingCost: 18, wages: 0.6,
    foodConsumption: 0.4, waterConsumption: 0.6,
    effects: [
      { type: 'travel', target: 'intelligence_quality', value: 0.3, perPerson: true },
      { type: 'travel', target: 'movement_speed', value: 0.1, perPerson: true },
    ],
    synergyTags: ['intelligence', 'army_support'], vulnerabilityTags: ['ambush'],
    terrainBonuses: { forest: 0.2, mountain: 0.15, grassland: 0.1 },
    isMilitary: false, isSupport: true,
  },
  {
    id: 'messenger', name: 'Messenger', category: 'communications', description: 'Delivers messages between armies and the capital.',
    icon: '📨', trainingDays: 3, trainingCost: 5, wages: 0.3,
    foodConsumption: 0.4, waterConsumption: 0.6,
    effects: [
      { type: 'travel', target: 'message_speed', value: 0.15, perPerson: true },
    ],
    synergyTags: ['communications', 'army_support'], vulnerabilityTags: ['interception'],
    isMilitary: false, isSupport: true,
  },
  {
    id: 'mystic_communicator', name: 'Mystic Communicator', category: 'mystic', description: 'Uses magical scrying for near-instant communication.',
    icon: '🔮', trainingDays: 30, trainingCost: 100, wages: 2.0,
    foodConsumption: 0.5, waterConsumption: 0.5,
    effects: [
      { type: 'magical', target: 'scrying_range', value: 100, perPerson: true },
      { type: 'magical', target: 'mana_consumption', value: 0.5, perPerson: true },
    ],
    synergyTags: ['mystic', 'communications'], vulnerabilityTags: ['mana_shortage', 'magic_interference'],
    isMilitary: false, isSupport: true,
  },
  // --- Military ---
  {
    id: 'infantry', name: 'Infantry Soldier', category: 'infantry', description: 'The backbone of any army. Versatile in all terrains.',
    icon: '⚔️', trainingDays: 20, trainingCost: 30, wages: 1.0,
    foodConsumption: 0.8, waterConsumption: 1.0,
    effects: [
      { type: 'military', target: 'attack', value: 10, perPerson: true },
      { type: 'military', target: 'defense', value: 12, perPerson: true },
    ],
    synergyTags: ['military', 'infantry'], vulnerabilityTags: ['cavalry_charge'],
    combatStats: { attack: 10, defense: 12, hp: 100, range: 1 },
    isMilitary: true, isSupport: false,
  },
  {
    id: 'archer', name: 'Archer', category: 'ranged', description: 'Ranged combat specialist. Effective before melee engagement.',
    icon: '🏹', trainingDays: 25, trainingCost: 40, wages: 1.2,
    foodConsumption: 0.7, waterConsumption: 0.9,
    effects: [
      { type: 'military', target: 'attack', value: 15, perPerson: true },
      { type: 'military', target: 'defense', value: 6, perPerson: true },
    ],
    synergyTags: ['military', 'ranged'], vulnerabilityTags: ['close_combat', 'rain'],
    combatStats: { attack: 15, defense: 6, hp: 80, range: 5 },
    isMilitary: true, isSupport: false,
  },
  {
    id: 'cavalry', name: 'Cavalry Soldier', category: 'cavalry', description: 'Fast mounted warriors. Excels at pursuit and flanking.',
    icon: '🐎', trainingDays: 30, trainingCost: 80, wages: 2.0,
    foodConsumption: 1.0, waterConsumption: 1.2,
    effects: [
      { type: 'military', target: 'attack', value: 20, perPerson: true },
      { type: 'military', target: 'defense', value: 10, perPerson: true },
      { type: 'travel', target: 'movement_speed', value: 0.3, perPerson: true },
    ],
    synergyTags: ['military', 'cavalry'], vulnerabilityTags: ['rough_terrain', 'horses'],
    combatStats: { attack: 20, defense: 10, hp: 120, range: 1 },
    terrainBonuses: { grassland: 0.2, desert: 0.15 },
    isMilitary: true, isSupport: false,
  },
  {
    id: 'siege_engineer', name: 'Siege Engineer', category: 'siege', description: 'Operates and maintains siege equipment. Essential for castle assaults.',
    icon: '🏗️', trainingDays: 25, trainingCost: 50, wages: 1.5,
    foodConsumption: 0.7, waterConsumption: 0.8,
    effects: [
      { type: 'siege', target: 'siege_damage', value: 5, perPerson: true },
      { type: 'repair', target: 'siege_equipment', value: 3, perPerson: true },
    ],
    synergyTags: ['siege', 'military_support'], vulnerabilityTags: ['counter_battery'],
    isMilitary: false, isSupport: true,
  },
  {
    id: 'quartermaster', name: 'Quartermaster', category: 'government', description: 'Manages army supplies and logistics. Critical for long campaigns.',
    icon: '📋', trainingDays: 15, trainingCost: 25, wages: 1.0,
    foodConsumption: 0.6, waterConsumption: 0.7,
    effects: [
      { type: 'logistics', target: 'supply_efficiency', value: 0.25, perPerson: true },
      { type: 'logistics', target: 'morale', value: 3, perPerson: true },
    ],
    synergyTags: ['logistics', 'army_support'], vulnerabilityTags: [],
    isMilitary: false, isSupport: true,
  },
  // --- Government ---
  {
    id: 'diplomat', name: 'Diplomat', category: 'government', description: 'Negotiates treaties and maintains alliances between kingdoms.',
    icon: '🤝', trainingDays: 20, trainingCost: 35, wages: 1.2,
    foodConsumption: 0.5, waterConsumption: 0.5,
    effects: [
      { type: 'diplomatic', target: 'trust_gain', value: 0.3, perPerson: true },
      { type: 'diplomatic', target: 'trade_benefit', value: 0.15, perPerson: true },
    ],
    synergyTags: ['government', 'diplomacy'], vulnerabilityTags: ['assassination'],
    isMilitary: false, isSupport: false,
  },
  {
    id: 'spy', name: 'Spy', category: 'espionage', description: 'Gathers secret intelligence and can sabotage enemy operations.',
    icon: '🗡️', trainingDays: 25, trainingCost: 50, wages: 1.5,
    foodConsumption: 0.4, waterConsumption: 0.5,
    effects: [
      { type: 'travel', target: 'intelligence_quality', value: 0.5, perPerson: true },
      { type: 'magical', target: 'sabotage', value: 0.2, perPerson: true },
    ],
    synergyTags: ['espionage', 'intelligence'], vulnerabilityTags: ['capture', 'counter_intelligence'],
    isMilitary: false, isSupport: false,
  },
  {
    id: 'water_carrier', name: 'Water Carrier', category: 'transportation', description: 'Transports fresh water to armies and settlements.',
    icon: '💧', trainingDays: 2, trainingCost: 3, wages: 0.3,
    foodConsumption: 0.4, waterConsumption: 0.5,
    effects: [
      { type: 'logistics', target: 'water_supply', value: 10, perPerson: true },
    ],
    synergyTags: ['logistics', 'army_support'], vulnerabilityTags: ['heat'],
    isMilitary: false, isSupport: true,
  },
];

export const classMap: Record<string, ClassDef> = Object.fromEntries(
  classes.map(c => [c.id, c])
);

export default classes;