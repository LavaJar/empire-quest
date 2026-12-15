import { ResourceDef, ResourceType } from '../src/types';

export const resourceDefs: Record<ResourceType, ResourceDef> = {
  gold: {
    id: 'gold', name: 'Gold', icon: '🪙', weight: 0.1, volume: 0.01,
    storageRequirement: 0.1, spoilageDays: 0, baseMarketValue: 1,
    militaryImportance: 5, transportCostMultiplier: 0.5, color: '#FFD700',
  },
  grain: {
    id: 'grain', name: 'Grain', icon: '🌾', weight: 1.0, volume: 0.8,
    storageRequirement: 1.0, spoilageDays: 180, baseMarketValue: 0.3,
    militaryImportance: 8, transportCostMultiplier: 1.0, color: '#DAA520',
  },
  bread: {
    id: 'bread', name: 'Bread', icon: '🍞', weight: 0.5, volume: 0.6,
    storageRequirement: 0.8, spoilageDays: 14, baseMarketValue: 0.8,
    militaryImportance: 7, transportCostMultiplier: 0.8, color: '#DEB887',
  },
  fish: {
    id: 'fish', name: 'Fresh Fish', icon: '🐟', weight: 0.8, volume: 0.5,
    storageRequirement: 0.5, spoilageDays: 3, baseMarketValue: 0.5,
    militaryImportance: 4, transportCostMultiplier: 0.9, color: '#87CEEB',
  },
  preserved_fish: {
    id: 'preserved_fish', name: 'Preserved Fish', icon: '🐠', weight: 0.6, volume: 0.4,
    storageRequirement: 0.4, spoilageDays: 90, baseMarketValue: 1.2,
    militaryImportance: 7, transportCostMultiplier: 0.7, color: '#4682B4',
  },
  meat: {
    id: 'meat', name: 'Meat', icon: '🥩', weight: 1.0, volume: 0.6,
    storageRequirement: 0.6, spoilageDays: 5, baseMarketValue: 1.0,
    militaryImportance: 5, transportCostMultiplier: 1.0, color: '#CD5C5C',
  },
  fresh_water: {
    id: 'fresh_water', name: 'Fresh Water', icon: '💧', weight: 1.0, volume: 1.0,
    storageRequirement: 1.5, spoilageDays: 7, baseMarketValue: 0.1,
    militaryImportance: 10, transportCostMultiplier: 1.5, color: '#00BFFF',
  },
  timber: {
    id: 'timber', name: 'Timber', icon: '🪵', weight: 20.0, volume: 1.5,
    storageRequirement: 2.0, spoilageDays: 365, baseMarketValue: 0.4,
    militaryImportance: 4, transportCostMultiplier: 1.5, color: '#8B4513',
  },
  stone: {
    id: 'stone', name: 'Stone', icon: '🪨', weight: 25.0, volume: 1.0,
    storageRequirement: 1.5, spoilageDays: 0, baseMarketValue: 0.3,
    militaryImportance: 3, transportCostMultiplier: 2.0, color: '#808080',
  },
  iron_ore: {
    id: 'iron_ore', name: 'Iron Ore', icon: '⛏️', weight: 15.0, volume: 0.8,
    storageRequirement: 1.0, spoilageDays: 0, baseMarketValue: 0.5,
    militaryImportance: 6, transportCostMultiplier: 1.8, color: '#696969',
  },
  iron_bars: {
    id: 'iron_bars', name: 'Iron Bars', icon: '🔩', weight: 10.0, volume: 0.5,
    storageRequirement: 0.8, spoilageDays: 0, baseMarketValue: 2.0,
    militaryImportance: 8, transportCostMultiplier: 1.5, color: '#A9A9A9',
  },
  charcoal: {
    id: 'charcoal', name: 'Charcoal', icon: '⬛', weight: 5.0, volume: 1.0,
    storageRequirement: 1.2, spoilageDays: 0, baseMarketValue: 0.6,
    militaryImportance: 3, transportCostMultiplier: 1.2, color: '#2F2F2F',
  },
  leather: {
    id: 'leather', name: 'Leather', icon: '🟫', weight: 2.0, volume: 0.5,
    storageRequirement: 0.5, spoilageDays: 365, baseMarketValue: 1.5,
    militaryImportance: 5, transportCostMultiplier: 0.8, color: '#8B6914',
  },
  cloth: {
    id: 'cloth', name: 'Cloth', icon: '🧵', weight: 0.5, volume: 0.8,
    storageRequirement: 0.6, spoilageDays: 365, baseMarketValue: 1.0,
    militaryImportance: 2, transportCostMultiplier: 0.6, color: '#F5F5DC',
  },
  medicine: {
    id: 'medicine', name: 'Medicine', icon: '💊', weight: 0.3, volume: 0.2,
    storageRequirement: 0.3, spoilageDays: 120, baseMarketValue: 3.0,
    militaryImportance: 9, transportCostMultiplier: 0.5, color: '#90EE90',
  },
  horses: {
    id: 'horses', name: 'Horses', icon: '🐴', weight: 0, volume: 0,
    storageRequirement: 0.5, spoilageDays: 0, baseMarketValue: 15.0,
    militaryImportance: 7, transportCostMultiplier: 0, color: '#D2691E',
  },
  wagons: {
    id: 'wagons', name: 'Wagons', icon: '🛒', weight: 0, volume: 0,
    storageRequirement: 1.0, spoilageDays: 0, baseMarketValue: 25.0,
    militaryImportance: 6, transportCostMultiplier: 0, color: '#A0522D',
  },
  weapons: {
    id: 'weapons', name: 'Weapons', icon: '⚔️', weight: 3.0, volume: 0.3,
    storageRequirement: 0.4, spoilageDays: 0, baseMarketValue: 5.0,
    militaryImportance: 9, transportCostMultiplier: 0.8, color: '#C0C0C0',
  },
  armor: {
    id: 'armor', name: 'Armor', icon: '🛡️', weight: 8.0, volume: 0.5,
    storageRequirement: 0.5, spoilageDays: 0, baseMarketValue: 8.0,
    militaryImportance: 9, transportCostMultiplier: 1.0, color: '#708090',
  },
  tools: {
    id: 'tools', name: 'Tools', icon: '🔧', weight: 2.0, volume: 0.3,
    storageRequirement: 0.3, spoilageDays: 0, baseMarketValue: 2.0,
    militaryImportance: 3, transportCostMultiplier: 0.7, color: '#B8860B',
  },
  siege_ammo: {
    id: 'siege_ammo', name: 'Siege Ammo', icon: '💣', weight: 5.0, volume: 0.8,
    storageRequirement: 1.0, spoilageDays: 0, baseMarketValue: 3.0,
    militaryImportance: 8, transportCostMultiplier: 1.5, color: '#4B0082',
  },
  mana: {
    id: 'mana', name: 'Mana', icon: '✨', weight: 0, volume: 0,
    storageRequirement: 0, spoilageDays: 0, baseMarketValue: 5.0,
    militaryImportance: 4, transportCostMultiplier: 0, color: '#9370DB',
  },
};

export const productionChains: { input: ResourceType; output: ResourceType; ratio: number; requiredClass: string }[] = [
  { input: 'grain', output: 'bread', ratio: 2, requiredClass: 'baker' },
  { input: 'iron_ore', output: 'iron_bars', ratio: 3, requiredClass: 'blacksmith' },
  { input: 'fish', output: 'preserved_fish', ratio: 2, requiredClass: 'fisher' },
  { input: 'timber', output: 'charcoal', ratio: 3, requiredClass: 'lumber_worker' },
  { input: 'iron_bars', output: 'weapons', ratio: 2, requiredClass: 'blacksmith' },
  { input: 'iron_bars', output: 'armor', ratio: 3, requiredClass: 'armorer' },
  { input: 'iron_bars', output: 'tools', ratio: 2, requiredClass: 'blacksmith' },
  { input: 'timber', output: 'wagons', ratio: 5, requiredClass: 'carpenter' },
  { input: 'leather', output: 'armor', ratio: 2, requiredClass: 'armorer' },
];

export const resourceCategories: Record<string, ResourceType[]> = {
  food: ['grain', 'bread', 'fish', 'preserved_fish', 'meat'],
  materials: ['timber', 'stone', 'iron_ore', 'iron_bars', 'charcoal', 'leather', 'cloth'],
  military: ['weapons', 'armor', 'horses', 'wagons', 'siege_ammo'],
  special: ['gold', 'fresh_water', 'medicine', 'mana', 'tools'],
};