export interface SynergyRule {
  id: string;
  name: string;
  tags: string[];
  effect: {
    type: string;
    target: string;
    value: number;
    condition?: string;
  };
  description: string;
}

export const synergyRules: SynergyRule[] = [
  {
    id: 'synergy_army_cooks',
    name: 'Well-Fed Army',
    tags: ['food', 'army_support'],
    effect: { type: 'logistics', target: 'food_efficiency', value: 0.2 },
    description: 'Cooks reduce army food consumption by 20% per 10 cooks per 100 soldiers.',
  },
  {
    id: 'synergy_army_medics',
    name: 'Field Hospital',
    tags: ['medicine', 'army_support'],
    effect: { type: 'health', target: 'casualty_reduction', value: 0.3 },
    description: 'Medics and nurses reduce army casualties by up to 30%.',
  },
  {
    id: 'synergy_army_blacksmiths',
    name: 'Mobile Repair',
    tags: ['crafting', 'army_support'],
    effect: { type: 'repair', target: 'equipment_maintenance', value: 0.25 },
    description: 'Blacksmiths maintain army equipment condition, reducing degradation.',
  },
  {
    id: 'synergy_cavalry_stables',
    name: 'Mounted Logistics',
    tags: ['cavalry_support', 'transportation'],
    effect: { type: 'logistics', target: 'cavalry_morale', value: 0.15 },
    description: 'Stable masters keep cavalry horses healthy and combat-ready.',
  },
  {
    id: 'synergy_scouts_movement',
    name: 'Scouted Route',
    tags: ['intelligence', 'army_support'],
    effect: { type: 'travel', target: 'movement_speed', value: 0.15 },
    description: 'Scouts find better routes, improving army movement speed.',
  },
  {
    id: 'synergy_quartermaster_supplies',
    name: 'Efficient Quartermaster',
    tags: ['logistics', 'army_support'],
    effect: { type: 'logistics', target: 'supply_efficiency', value: 0.25 },
    description: 'Quartermasters optimize supply distribution, reducing waste.',
  },
  {
    id: 'synergy_merchant_gold',
    name: 'Trade Networks',
    tags: ['commerce', 'trade'],
    effect: { type: 'market', target: 'gold_income', value: 0.2 },
    description: 'Merchants generate additional gold through trade routes.',
  },
  {
    id: 'synergy_farmer_miller_baker',
    name: 'Bread Chain',
    tags: ['agriculture', 'food_production'],
    effect: { type: 'production', target: 'bread_output', value: 0.3 },
    description: 'Farmers + Millers + Bakers create an efficient bread production chain.',
  },
  {
    id: 'synergy_miner_blacksmith',
    name: 'Iron Chain',
    tags: ['mining', 'crafting'],
    effect: { type: 'production', target: 'weapon_output', value: 0.25 },
    description: 'Miners + Blacksmiths create an efficient weapon production chain.',
  },
  {
    id: 'synergy_siege_engineers',
    name: 'Siege Mastery',
    tags: ['siege', 'military_support'],
    effect: { type: 'siege', target: 'siege_effectiveness', value: 0.35 },
    description: 'Siege engineers dramatically improve castle assault effectiveness.',
  },
  {
    id: 'synergy_wagon_drivers',
    name: 'Supply Train',
    tags: ['logistics', 'army_support'],
    effect: { type: 'logistics', target: 'supply_capacity', value: 0.3 },
    description: 'Wagon drivers extend army supply range significantly.',
  },
  {
    id: 'synergy_fisher_preserved',
    name: 'Preserved Rations',
    tags: ['fishing', 'army_support'],
    effect: { type: 'production', target: 'preserved_fish', value: 0.4 },
    description: 'Fishers produce preserved fish for long-term army rations.',
  },
  {
    id: 'synergy_diplomat_trade',
    name: 'Diplomatic Trade',
    tags: ['diplomacy', 'trade'],
    effect: { type: 'diplomatic', target: 'trade_benefit', value: 0.2 },
    description: 'Diplomats negotiate better trade terms.',
  },
  {
    id: 'synergy_spy_intel',
    name: 'Shadow Network',
    tags: ['espionage', 'intelligence'],
    effect: { type: 'travel', target: 'intelligence_quality', value: 0.4 },
    description: 'Spies provide high-quality intelligence on enemy movements.',
  },
  {
    id: 'synergy_mystic_communication',
    name: 'Arcane Communication',
    tags: ['mystic', 'communications'],
    effect: { type: 'magical', target: 'message_speed', value: 0.9 },
    description: 'Mystic communicators enable near-instant long-distance messages.',
  },
];

export const synergyMap: Record<string, SynergyRule> = Object.fromEntries(
  synergyRules.map(s => [s.id, s])
);

export default synergyRules;