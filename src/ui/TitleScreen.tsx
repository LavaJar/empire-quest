import { useEffect, useState } from 'react';
import { useGameStore } from '../store/gameStore';
import AudioSettings from './AudioSettings';

/** The entry point to a campaign. The scene is deliberately CSS-rendered so it is
 * atmospheric without allocating the gameplay map canvas before a game begins. */
export default function TitleScreen() {
  const setGameState = useGameStore(s => s.setGameState);
  const loadGame = useGameStore(s => s.loadGame);
  const [hasSave, setHasSave] = useState(false);
  const [showAudio, setShowAudio] = useState(false);

  useEffect(() => {
    try {
      setHasSave(Boolean(localStorage.getItem('empire-quest:save:autosave')));
    } catch {
      setHasSave(false);
    }
  }, []);

  const continueGame = () => {
    if (loadGame()) setGameState('playing');
    else setHasSave(false);
  };

  return (
    <main className="title-screen" aria-label="Empire Quest title screen">
      <div className="title-map" aria-hidden="true">
        <div className="title-map__sea" />
        <div className="title-map__land title-map__land--one" />
        <div className="title-map__land title-map__land--two" />
        <div className="title-map__roads" />
        <div className="title-map__markers"><i /><i /><i /><i /><i /></div>
      </div>
      <div className="title-stars" aria-hidden="true" />
      <div className="title-vignette" aria-hidden="true" />

      <section className="title-content screen-enter">
        <div className="title-crest" aria-hidden="true"><span>♜</span></div>
        <p className="title-kicker">The Chronicle Awaits</p>
        <h1 className="title-logo">Empire <span>Quest</span></h1>
        <div className="title-rule"><span>✦</span></div>
        <p className="title-tagline">A Fantasy Kingdom Strategy Game</p>

        <nav className="title-actions" aria-label="Main menu">
          <button className="title-button title-button--primary" onClick={() => setGameState('selecting')}>
            <span>New Game</span><small>Forge a new dynasty</small>
          </button>
          <button className="title-button" disabled={!hasSave} onClick={continueGame} title={hasSave ? 'Resume your autosaved campaign' : 'No autosaved campaign found'}>
            <span>Continue</span><small>{hasSave ? 'Resume your campaign' : 'No saved campaign'}</small>
          </button>
          <button className="title-button" onClick={() => setShowAudio(true)}>
            <span>Settings</span><small>Sound &amp; atmosphere</small>
          </button>
        </nav>
        <p className="title-footer">Choose wisely. Every decree leaves its mark.</p>
      </section>

      {showAudio && <AudioSettings onClose={() => setShowAudio(false)} />}
    </main>
  );
}
