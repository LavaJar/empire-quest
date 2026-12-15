// Battle Metrics Overlay - Live Tactical HUD
import { BattleMetrics } from './BattleTypes';

interface BattleMetricsOverlayProps {
  metrics: BattleMetrics;
  visibleRepresentatives: number;
}

function formatPercent(value: number): string {
  return `${Math.round(value)}%`;
}

function formatNumber(value: number): string {
  return value.toLocaleString();
}

function getHealthColor(value: number): string {
  if (value > 70) return '#4ade80'; // green
  if (value > 40) return '#fbbf24'; // yellow
  return '#ef4444'; // red
}

function getPhaseIcon(phase: string): string {
  const icons: Record<string, string> = {
    assembling: '⚔️',
    siege_prep: '🔧',
    siege_fire: '🔥',
    advance: '🏃',
    engagement: '⚔️',
    breach: '💥',
    melee: '🗡️',
    victory: '🏆',
    defeat: '💀',
  };
  return icons[phase] || '⚔️';
}

function getWeatherIcon(weather: string): string {
  const icons: Record<string, string> = {
    clear: '☀️',
    cloudy: '☁️',
    rain: '🌧️',
    snow: '❄️',
    fog: '🌫️',
    wind: '💨',
  };
  return icons[weather] || '☀️';
}

function getTimeString(hour: number): string {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const displayH = h > 12 ? h - 12 : h === 0 ? 12 : h;
  return `${displayH}:${m.toString().padStart(2, '0')} ${ampm}`;
}

export default function BattleMetricsOverlay({ metrics, visibleRepresentatives }: BattleMetricsOverlayProps) {
  const totalTroops = metrics.attackerStrength + metrics.defenderStrength;
  const totalCasualties = metrics.attackerCasualties + metrics.defenderCasualties;

  return (
    <div className="battle-metrics-overlay">
      {/* Left Panel - Battle Status */}
      <div className="metrics-panel metrics-left">
        <div className="panel-header">
          <span className="panel-icon">{getPhaseIcon(metrics.phase)}</span>
          <span className="panel-title">Battle Status</span>
        </div>

        <div className="metric-row">
          <span className="metric-label">Phase</span>
          <span className="metric-value phase-text">{metrics.phase.replace('_', ' ').toUpperCase()}</span>
        </div>

        <div className="metric-row">
          <span className="metric-label">Time</span>
          <span className="metric-value">{getTimeString(metrics.timeOfDay)}</span>
        </div>

        <div className="metric-row">
          <span className="metric-label">Weather</span>
          <span className="metric-value">
            {getWeatherIcon(metrics.weather.type)} {metrics.weather.type.charAt(0).toUpperCase() + metrics.weather.type.slice(1)}
          </span>
        </div>

        <div className="metric-row">
          <span className="metric-label">Season</span>
          <span className="metric-value capitalize">{metrics.weather.type}</span>
        </div>

        <div className="metric-divider" />

        <div className="metric-row">
          <span className="metric-label">Total Forces</span>
          <span className="metric-value">{formatNumber(totalTroops)} troops</span>
        </div>

        <div className="metric-row">
          <span className="metric-label">Visible Models</span>
          <span className="metric-value">{formatNumber(visibleRepresentatives)}</span>
        </div>

        <div className="metric-row">
          <span className="metric-label">Casualties</span>
          <span className="metric-value casualties">{formatNumber(totalCasualties)}</span>
        </div>
      </div>

      {/* Center Panel - Morale & Fatigue */}
      <div className="metrics-panel metrics-center">
        <div className="panel-header">
          <span className="panel-title">Morale & Fatigue</span>
        </div>

        <div className="morale-comparison">
          <div className="faction-metrics attacker-metrics">
            <span className="faction-name">⚔️ Attackers</span>

            <div className="bar-container">
              <span className="bar-label">Morale</span>
              <div className="bar-track">
                <div
                  className="bar-fill morale-bar"
                  style={{
                    width: `${metrics.attackerMorale}%`,
                    backgroundColor: getHealthColor(metrics.attackerMorale),
                  }}
                />
              </div>
              <span className="bar-value">{formatPercent(metrics.attackerMorale)}</span>
            </div>

            <div className="bar-container">
              <span className="bar-label">Fatigue</span>
              <div className="bar-track">
                <div
                  className="bar-fill fatigue-bar"
                  style={{
                    width: `${metrics.attackerFatigue}%`,
                    backgroundColor: getHealthColor(100 - metrics.attackerFatigue),
                  }}
                />
              </div>
              <span className="bar-value">{formatPercent(metrics.attackerFatigue)}</span>
            </div>

            <div className="bar-container">
              <span className="bar-label">Food</span>
              <div className="bar-track">
                <div
                  className="bar-fill food-bar"
                  style={{
                    width: `${metrics.attackerFood}%`,
                    backgroundColor: getHealthColor(metrics.attackerFood),
                  }}
                />
              </div>
              <span className="bar-value">{formatPercent(metrics.attackerFood)}</span>
            </div>

            <div className="bar-container">
              <span className="bar-label">Ammo</span>
              <div className="bar-track">
                <div
                  className="bar-fill ammo-bar"
                  style={{
                    width: `${metrics.attackerAmmo}%`,
                    backgroundColor: getHealthColor(metrics.attackerAmmo),
                  }}
                />
              </div>
              <span className="bar-value">{formatPercent(metrics.attackerAmmo)}</span>
            </div>
          </div>

          <div className="vs-divider">VS</div>

          <div className="faction-metrics defender-metrics">
            <span className="faction-name">🛡️ Defenders</span>

            <div className="bar-container">
              <span className="bar-label">Morale</span>
              <div className="bar-track">
                <div
                  className="bar-fill morale-bar"
                  style={{
                    width: `${metrics.defenderMorale}%`,
                    backgroundColor: getHealthColor(metrics.defenderMorale),
                  }}
                />
              </div>
              <span className="bar-value">{formatPercent(metrics.defenderMorale)}</span>
            </div>

            <div className="bar-container">
              <span className="bar-label">Fatigue</span>
              <div className="bar-track">
                <div
                  className="bar-fill fatigue-bar"
                  style={{
                    width: `${metrics.defenderFatigue}%`,
                    backgroundColor: getHealthColor(100 - metrics.defenderFatigue),
                  }}
                />
              </div>
              <span className="bar-value">{formatPercent(metrics.defenderFatigue)}</span>
            </div>

            <div className="bar-container">
              <span className="bar-label">Food</span>
              <div className="bar-track">
                <div
                  className="bar-fill food-bar"
                  style={{
                    width: `${metrics.defenderFood}%`,
                    backgroundColor: getHealthColor(metrics.defenderFood),
                  }}
                />
              </div>
              <span className="bar-value">{formatPercent(metrics.defenderFood)}</span>
            </div>

            <div className="bar-container">
              <span className="bar-label">Ammo</span>
              <div className="bar-track">
                <div
                  className="bar-fill ammo-bar"
                  style={{
                    width: `${metrics.defenderAmmo}%`,
                    backgroundColor: getHealthColor(metrics.defenderAmmo),
                  }}
                />
              </div>
              <span className="bar-value">{formatPercent(metrics.defenderAmmo)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Panel - Castle Status */}
      <div className="metrics-panel metrics-right">
        <div className="panel-header">
          <span className="panel-icon">🏰</span>
          <span className="panel-title">Castle Status</span>
        </div>

        <div className="bar-container">
          <span className="bar-label">Wall Integrity</span>
          <div className="bar-track">
            <div
              className="bar-fill wall-bar"
              style={{
                width: `${metrics.wallIntegrity}%`,
                backgroundColor: getHealthColor(metrics.wallIntegrity),
              }}
            />
          </div>
          <span className="bar-value">{formatPercent(metrics.wallIntegrity)}</span>
        </div>

        <div className="bar-container">
          <span className="bar-label">Gate Integrity</span>
          <div className="bar-track">
            <div
              className="bar-fill gate-bar"
              style={{
                width: `${metrics.gateIntegrity}%`,
                backgroundColor: getHealthColor(metrics.gateIntegrity),
              }}
            />
          </div>
          <span className="bar-value">{formatPercent(metrics.gateIntegrity)}</span>
        </div>

        <div className="metric-divider" />

        <div className="metric-row">
          <span className="metric-label">Reinforcements</span>
        </div>
        <div className="metric-row">
          <span className="metric-label attacker-label">⚔️ Attacker</span>
          <span className="metric-value">{formatNumber(metrics.reinforcements.attacker)}</span>
        </div>
        <div className="metric-row">
          <span className="metric-label defender-label">🛡️ Defender</span>
          <span className="metric-value">{formatNumber(metrics.reinforcements.defender)}</span>
        </div>
      </div>
    </div>
  );
}