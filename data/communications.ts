import { CommunicationDef, CommunicationMethod } from '../src/types';

export const communicationDefs: Record<CommunicationMethod, CommunicationDef> = {
  foot_messenger: {
    id: 'foot_messenger', name: 'Foot Messenger', icon: '🚶',
    speed: 0.5, maxDistance: 0, cost: 2, reliability: 85,
    interceptionRisk: 30, weatherSensitive: true,
  },
  crow: {
    id: 'crow', name: 'Carrier Crow', icon: '🐦‍⬛',
    speed: 2.0, maxDistance: 500, cost: 10, reliability: 70,
    interceptionRisk: 15, weatherSensitive: true,
    requiredProfession: 'messenger',
  },
  pigeon: {
    id: 'pigeon', name: 'Carrier Pigeon', icon: '🕊️',
    speed: 2.5, maxDistance: 400, cost: 25, reliability: 80,
    interceptionRisk: 10, weatherSensitive: true,
    requiredProfession: 'messenger',
  },
  pony_courier: {
    id: 'pony_courier', name: 'Pony Courier', icon: '🐴',
    speed: 1.5, maxDistance: 0, cost: 50, reliability: 90,
    interceptionRisk: 25, weatherSensitive: true,
  },
  mounted_courier: {
    id: 'mounted_courier', name: 'Mounted Courier', icon: '🏇',
    speed: 2.0, maxDistance: 0, cost: 75, reliability: 95,
    interceptionRisk: 20, weatherSensitive: true,
  },
  ship: {
    id: 'ship', name: 'Supply Ship', icon: '⛵',
    speed: 1.0, maxDistance: 0, cost: 100, reliability: 75,
    interceptionRisk: 35, weatherSensitive: true,
    requiredBuilding: 'port',
  },
  signal_tower: {
    id: 'signal_tower', name: 'Signal Tower', icon: '🗼',
    speed: 5.0, maxDistance: 100, cost: 5, reliability: 90,
    interceptionRisk: 40, weatherSensitive: true,
    requiredBuilding: 'signal_tower',
  },
  scrying_mirror: {
    id: 'scrying_mirror', name: 'Scrying Mirror', icon: '🔮',
    speed: 100.0, maxDistance: 0, cost: 200, reliability: 60,
    interceptionRisk: 5, weatherSensitive: false,
    requiredProfession: 'mystic_communicator',
    manaCost: 50,
  },
};

export default communicationDefs;