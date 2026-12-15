import { resourceDefs } from '../../data/resources';
import { ResourceType, SimulationState } from '../types';
import { useGameStore } from '../store/gameStore';
const shown: ResourceType[] = ['gold','grain','bread','fish','timber','stone','iron_ore','fresh_water','weapons','armor','horses','wagons','medicine'];
const seasonNames = ['Spring', 'Summer', 'Autumn', 'Winter'];
const weatherIcons: Record<string,string> = { clear:'☀', partly_cloudy:'⛅', cloudy:'☁', rain:'🌧', storm:'⛈', snow:'❄', fog:'🌫', heatwave:'🔥', drought:'☀', blizzard:'🌨' };
export const dateLabel = (s: SimulationState) => `${seasonNames[s.season] ?? 'Spring'}, Day ${s.day}, Year ${s.year} · ${String(s.hour).padStart(2,'0')}:00`;
export default function ResourceBar() {
 const simulation=useGameStore(s=>s.simulation), selected=useGameStore(s=>s.ui.selectedKingdom), select=useGameStore(s=>s.selectKingdom);
 const kingdom=simulation.kingdoms[selected]; if (!kingdom) return null;
 return <header className="empire-panel z-20 flex min-h-[61px] items-center overflow-hidden border-x-0 border-t-0">
  <div className="flex shrink-0 flex-col border-r border-empire-border px-3"><span className="empire-heading text-xs text-empire-gold">Empire Quest</span><select aria-label="Select kingdom" value={selected} onChange={e=>select(e.target.value)} className="max-w-[145px] bg-transparent text-sm text-amber-100"><option value={selected}>{kingdom.def.name}</option>{Object.values(simulation.kingdoms).filter(k=>k.def.id!==selected).map(k=><option className="bg-empire-dark" key={k.def.id} value={k.def.id}>{k.def.name}</option>)}</select></div>
  <div className="flex flex-1 items-stretch overflow-x-auto">{shown.map(id=>{const def=resourceDefs[id], qty=kingdom.resources[id] ?? 0; const rate=id==='gold'?kingdom.dailyIncome-kingdom.dailyExpense:0; const accessible=id==='gold'?kingdom.accessibleWealth:undefined; return <div className="resource-chip" title={def.name} key={id}><span>{def.icon}</span><span><b className="block text-sm text-amber-100">{Math.round(qty).toLocaleString()}{accessible !== undefined && <small className="ml-1 text-empire-gold">({Math.round(accessible)} ready)</small>}</b>{rate!==0&&<small className={rate>0?'text-green-400':'text-red-400'}>{rate>0?'+':''}{rate.toFixed(0)}/d</small>}</span></div>})}</div>
  <div className="hidden shrink-0 border-l border-empire-border px-3 text-right text-sm xl:block"><div>{dateLabel(simulation)}</div><div className="text-empire-gold-light">{weatherIcons[simulation.weather.type]} {simulation.weather.type.replace(/_/g,' ')} · {simulation.weather.intensity}%</div></div>
 </header>
}
