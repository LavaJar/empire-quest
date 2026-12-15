// BattleTheater React Component
// Wraps the Three.js BattleTheater engine with React lifecycle management

import { useEffect, useRef, useState, useCallback } from 'react';
import BattleTheater from './BattleTheater';
import { BattleScene, CameraView, BattleMetrics } from './BattleTypes';
import BattleMetricsOverlay from './BattleMetricsOverlay';

interface BattleTheaterProps {
  scene: BattleScene;
  onExit: () => void;
  onPhaseChange?: (phase: string) => void;
}

export default function BattleTheaterComponent({ scene, onExit, onPhaseChange }: BattleTheaterProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const theaterRef = useRef<BattleTheater | null>(null);
  const [metrics, setMetrics] = useState<BattleMetrics | null>(null);
  const [showMetrics, setShowMetrics] = useState(true);
  const [cameraView, setCameraView] = useState<CameraView>({ type: 'strategic' });
  const [battlePhase, setBattlePhase] = useState(scene.phase);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;

    const theater = new BattleTheater(containerRef.current);
    theaterRef.current = theater;

    // Load the battle scene
    theater.loadScene(scene).then(() => {
      theater.start();
      setMetrics(theater.getMetrics());
    });

    // Poll metrics
    const interval = setInterval(() => {
      if (theaterRef.current && !isPaused) {
        setMetrics(theaterRef.current.getMetrics());
      }
    }, 500);

    return () => {
      clearInterval(interval);
      theater.stop();
      theater.dispose();
      theaterRef.current = null;
    };
  }, [scene.id]);

  const handleCameraChange = useCallback((view: CameraView) => {
    setCameraView(view);
    theaterRef.current?.setCameraView(view);
  }, []);

  const handleTogglePause = useCallback(() => {
    setIsPaused(prev => !prev);
  }, []);

  const handleToggleMetrics = useCallback(() => {
    setShowMetrics(prev => !prev);
  }, []);

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'Escape':
          onExit();
          break;
        case ' ':
          e.preventDefault();
          handleTogglePause();
          break;
        case 'm':
          handleToggleMetrics();
          break;
        case '1':
          handleCameraChange({ type: 'strategic' });
          break;
        case '2':
          handleCameraChange({ type: 'tactical' });
          break;
        case '3':
          handleCameraChange({ type: 'formation' });
          break;
        case '4':
          handleCameraChange({ type: 'siege' });
          break;
        case '5':
          handleCameraChange({ type: 'wall' });
          break;
        case '6':
          handleCameraChange({ type: 'breach' });
          break;
        case '7':
          handleCameraChange({ type: 'victory' });
          break;
        case 'f':
          handleCameraChange({ type: 'free' });
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onExit, handleTogglePause, handleToggleMetrics, handleCameraChange]);

  return (
    <div className="battle-theater-container" ref={containerRef}>
      {/* Camera Controls */}
      <div className="battle-camera-controls">
        <button
          className={`battle-control-btn ${cameraView.type === 'strategic' ? 'active' : ''}`}
          onClick={() => handleCameraChange({ type: 'strategic' })}
          title="Strategic View (1)"
        >
          🏰 Strategic
        </button>
        <button
          className={`battle-control-btn ${cameraView.type === 'tactical' ? 'active' : ''}`}
          onClick={() => handleCameraChange({ type: 'tactical' })}
          title="Tactical View (2)"
        >
          ⚔️ Tactical
        </button>
        <button
          className={`battle-control-btn ${cameraView.type === 'formation' ? 'active' : ''}`}
          onClick={() => handleCameraChange({ type: 'formation' })}
          title="Formation View (3)"
        >
          🛡️ Formation
        </button>
        <button
          className={`battle-control-btn ${cameraView.type === 'siege' ? 'active' : ''}`}
          onClick={() => handleCameraChange({ type: 'siege' })}
          title="Siege View (4)"
        >
          🔥 Siege
        </button>
        <button
          className={`battle-control-btn ${cameraView.type === 'wall' ? 'active' : ''}`}
          onClick={() => handleCameraChange({ type: 'wall' })}
          title="Wall View (5)"
        >
          🏛️ Wall
        </button>
        <button
          className={`battle-control-btn ${cameraView.type === 'breach' ? 'active' : ''}`}
          onClick={() => handleCameraChange({ type: 'breach' })}
          title="Breach View (6)"
        >
          💥 Breach
        </button>
        <button
          className={`battle-control-btn ${cameraView.type === 'victory' ? 'active' : ''}`}
          onClick={() => handleCameraChange({ type: 'victory' })}
          title="Victory View (7)"
        >
          🏆 Overview
        </button>
      </div>

      {/* Battle Controls */}
      <div className="battle-controls">
        <button className="battle-control-btn" onClick={handleTogglePause}>
          {isPaused ? '▶️ Resume' : '⏸️ Pause'}
        </button>
        <button className="battle-control-btn" onClick={handleToggleMetrics}>
          {showMetrics ? '📊 Hide Stats' : '📊 Show Stats'}
        </button>
        <button className="battle-control-btn battle-exit-btn" onClick={onExit}>
          ← Return to Map
        </button>
      </div>

      {/* Battle Info Bar */}
      <div className="battle-info-bar">
        <div className="battle-title">
          <h2>{scene.name}</h2>
          <span className="battle-phase">{battlePhase.replace('_', ' ').toUpperCase()}</span>
        </div>
        <div className="battle-factions">
          <div className="faction-attacker">
            <span className="faction-label">⚔️ Attackers</span>
            <span className="faction-count">{metrics?.attackerStrength.toLocaleString() || '0'} troops</span>
          </div>
          <div className="faction-defender">
            <span className="faction-label">🛡️ Defenders</span>
            <span className="faction-count">{metrics?.defenderStrength.toLocaleString() || '0'} troops</span>
          </div>
        </div>
      </div>

      {/* Metrics Overlay */}
      {showMetrics && metrics && (
        <BattleMetricsOverlay
          metrics={metrics}
          visibleRepresentatives={metrics.visibleRepresentatives}
        />
      )}

      {/* Scale Indicator */}
      <div className="battle-scale-indicator">
        <div className="scale-text">
          <span className="scale-label">Visual Scale</span>
          <span className="scale-value">
            {metrics?.visibleRepresentatives.toLocaleString() || '0'} models
          </span>
          <span className="scale-note">
            representing {((metrics?.attackerStrength || 0) + (metrics?.defenderStrength || 0)).toLocaleString()} troops
          </span>
        </div>
      </div>

      {/* Keyboard Help */}
      <div className="battle-help">
        <span className="help-text">
          Keys: 1-7 Camera | Space Pause | M Stats | Esc Exit
        </span>
      </div>
    </div>
  );
}