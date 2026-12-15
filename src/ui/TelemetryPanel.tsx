// ============================================================
// Empire Quest - Telemetry Panel
// ============================================================
// In-game panel showing telemetry data, balance analysis,
// feedback submission, and export controls.
// ============================================================

import { useState, useCallback } from 'react';
import {
  telemetryEngine,
  balanceAnalyzer,
  feedbackCollector,
  dataExporter,
} from '../api';

export default function TelemetryPanel() {
  const [activeTab, setActiveTab] = useState<
    'telemetry' | 'balance' | 'feedback' | 'export'
  >('telemetry');
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackType, setFeedbackType] = useState<
    'bug' | 'suggestion' | 'balance'
  >('bug');
  const [feedbackTitle, setFeedbackTitle] = useState('');

  const session = telemetryEngine.getSession();
  const report = balanceAnalyzer.getReport();
  const entries = feedbackCollector.getEntries();
  const avgScores = feedbackCollector.getAverageScores();

  const handleSubmitFeedback = useCallback(() => {
    if (!feedbackTitle.trim() || !feedbackText.trim()) return;
    feedbackCollector.submit({
      tick: session?.snapshots[session.snapshots.length - 1]?.tick || 0,
      day: session?.snapshots[session.snapshots.length - 1]?.day || 0,
      type: feedbackType,
      category: 'general',
      severity: 'medium',
      title: feedbackTitle,
      description: feedbackText,
    });
    setFeedbackTitle('');
    setFeedbackText('');
  }, [feedbackTitle, feedbackText, feedbackType, session]);

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <span style={styles.title}>📊 Quality Lab</span>
      </div>

      <div style={styles.tabs}>
        {(['telemetry', 'balance', 'feedback', 'export'] as const).map(
          (tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                ...styles.tab,
                ...(activeTab === tab ? styles.tabActive : {}),
              }}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          )
        )}
      </div>

      <div style={styles.content}>
        {activeTab === 'telemetry' && (
          <TelemetryTab session={session} />
        )}
        {activeTab === 'balance' && (
          <BalanceTab report={report} />
        )}
        {activeTab === 'feedback' && (
          <FeedbackTab
            entries={entries}
            avgScores={avgScores}
            feedbackTitle={feedbackTitle}
            feedbackText={feedbackText}
            feedbackType={feedbackType}
            setFeedbackTitle={setFeedbackTitle}
            setFeedbackText={setFeedbackText}
            setFeedbackType={setFeedbackType}
            onSubmit={handleSubmitFeedback}
          />
        )}
        {activeTab === 'export' && <ExportTab />}
      </div>
    </div>
  );
}

// --- Tabs ---

function TelemetryTab({ session }: { session: any }) {
  if (!session) {
    return <div style={styles.empty}>Telemetry not started. Enable in settings.</div>;
  }

  const last = session.snapshots[session.snapshots.length - 1];
  if (!last) {
    return <div style={styles.empty}>No snapshots collected yet.</div>;
  }

  return (
    <div style={styles.tabContent}>
      <div style={styles.statGrid}>
        <div style={styles.statCard}>
          <div style={styles.statLabel}>Snapshots</div>
          <div style={styles.statValue}>{session.snapshots.length.toLocaleString()}</div>
        </div>
        <div style={styles.statCard}>
          <div style={styles.statLabel}>Current Tick</div>
          <div style={styles.statValue}>{last.tick.toLocaleString()}</div>
        </div>
        <div style={styles.statCard}>
          <div style={styles.statLabel}>Day</div>
          <div style={styles.statValue}>{last.day}</div>
        </div>
        <div style={styles.statCard}>
          <div style={styles.statLabel}>Season</div>
          <div style={styles.statValue}>{last.season}</div>
        </div>
        <div style={styles.statCard}>
          <div style={styles.statLabel}>Tick Time</div>
          <div style={styles.statValue}>{last.performance.tickMs.toFixed(2)}ms</div>
        </div>
        <div style={styles.statCard}>
          <div style={styles.statLabel}>FPS</div>
          <div style={styles.statValue}>{last.performance.fps}</div>
        </div>
      </div>

      <h4 style={styles.sectionTitle}>Kingdoms</h4>
      {last.kingdoms.map((k: any) => (
        <div key={k.id} style={styles.kingdomCard}>
          <div style={styles.kingdomName}>{k.name}</div>
          <div style={styles.kingdomStats}>
            <span>Pop: {k.population.toLocaleString()}</span>
            <span>Military: {k.militaryStrength.toLocaleString()}</span>
            <span>Food: {k.foodDaysRemaining.toFixed(1)}d</span>
            <span>Water: {k.waterDaysRemaining.toFixed(1)}d</span>
            <span>Balance: {k.economyHealth.balanceScore}/100</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function BalanceTab({ report }: { report: any }) {
  const healthColor =
    report.healthScore > 70 ? '#4ade80' : report.healthScore > 40 ? '#fbbf24' : '#ef4444';

  return (
    <div style={styles.tabContent}>
      <div style={styles.healthBar}>
        <div style={styles.healthLabel}>
          System Health Score
        </div>
        <div style={styles.healthValue}>
          <span style={{ color: healthColor }}>{report.healthScore}/100</span>
        </div>
        <div style={styles.healthTrack}>
          <div
            style={{
              ...styles.healthFill,
              width: `${report.healthScore}%`,
              backgroundColor: healthColor,
            }}
          />
        </div>
      </div>

      <div style={styles.issueCounts}>
        <span style={{ color: '#ef4444' }}>
          Critical: {report.summary.critical}
        </span>
        <span style={{ color: '#fbbf24' }}>
          Warnings: {report.summary.warnings}
        </span>
        <span style={{ color: '#60a5fa' }}>
          Info: {report.summary.info}
        </span>
      </div>

      {report.issues.length > 0 && (
        <>
          <h4 style={styles.sectionTitle}>Recent Issues</h4>
          {report.issues.slice(-20).reverse().map((issue: any) => (
            <div
              key={issue.id}
              style={{
                ...styles.issueCard,
                borderLeftColor:
                  issue.severity === 'critical'
                    ? '#ef4444'
                    : issue.severity === 'warning'
                    ? '#fbbf24'
                    : '#60a5fa',
              }}
            >
              <div style={styles.issueHeader}>
                <span style={styles.issueSeverity}>{issue.severity.toUpperCase()}</span>
                <span style={styles.issueCategory}>{issue.category}</span>
                {issue.kingdomName && (
                  <span style={styles.issueKingdom}>{issue.kingdomName}</span>
                )}
              </div>
              <div style={styles.issueDesc}>{issue.description}</div>
              {issue.recommendation && (
                <div style={styles.issueRec}>💡 {issue.recommendation}</div>
              )}
            </div>
          ))}
        </>
      )}

      {report.issues.length === 0 && (
        <div style={styles.empty}>No issues detected. Systems healthy.</div>
      )}
    </div>
  );
}

function FeedbackTab({
  entries,
  avgScores,
  feedbackTitle,
  feedbackText,
  feedbackType,
  setFeedbackTitle,
  setFeedbackText,
  setFeedbackType,
  onSubmit,
}: any) {
  return (
    <div style={styles.tabContent}>
      <h4 style={styles.sectionTitle}>Submit Feedback</h4>
      <div style={styles.feedbackForm}>
        <select
          value={feedbackType}
          onChange={(e) => setFeedbackType(e.target.value)}
          style={styles.select}
        >
          <option value="bug">Bug Report</option>
          <option value="suggestion">Suggestion</option>
          <option value="balance">Balance Issue</option>
        </select>
        <input
          type="text"
          placeholder="Title..."
          value={feedbackTitle}
          onChange={(e) => setFeedbackTitle(e.target.value)}
          style={styles.input}
        />
        <textarea
          placeholder="Describe the issue or suggestion..."
          value={feedbackText}
          onChange={(e) => setFeedbackText(e.target.value)}
          style={styles.textarea}
          rows={4}
        />
        <button onClick={onSubmit} style={styles.submitBtn}>
          Submit
        </button>
      </div>

      {avgScores && (
        <div style={styles.scoresCard}>
          <h4 style={styles.sectionTitle}>Average Scores</h4>
          <div style={styles.scoreGrid}>
            {Object.entries(avgScores.categories).map(([key, value]) => (
              <div key={key} style={styles.scoreItem}>
                <div style={styles.scoreLabel}>{key}</div>
                <div style={styles.scoreValue}>{String(value)}/10</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {entries.length > 0 && (
        <>
          <h4 style={styles.sectionTitle}>Recent Feedback ({entries.length})</h4>
          {entries.slice(-10).reverse().map((entry: any) => (
            <div key={entry.id} style={styles.entryCard}>
              <div style={styles.entryHeader}>
                <span style={styles.entryType}>
                  {entry.type === 'bug' ? '🐛' : entry.type === 'suggestion' ? '💡' : '⚖️'}{' '}
                  {entry.type}
                </span>
                <span style={styles.entryTitle}>{entry.title}</span>
                {entry.resolved && <span style={styles.resolvedBadge}>✓</span>}
              </div>
              <div style={styles.entryDesc}>{entry.description}</div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function ExportTab() {
  return (
    <div style={styles.tabContent}>
      <h4 style={styles.sectionTitle}>Export Data</h4>
      <p style={styles.exportDesc}>
        Export telemetry, balance analysis, feedback, and A/B test data for offline analysis.
      </p>
      <div style={styles.exportGrid}>
        <button onClick={() => dataExporter.exportJSON()} style={styles.exportBtn}>
          📦 Full Bundle (JSON)
        </button>
        <button onClick={() => dataExporter.exportTelemetryCSV()} style={styles.exportBtn}>
          📊 Telemetry (CSV)
        </button>
        <button onClick={() => dataExporter.exportBalanceReport()} style={styles.exportBtn}>
          ⚖️ Balance Report
        </button>
        <button onClick={() => dataExporter.exportFeedback()} style={styles.exportBtn}>
          💬 Feedback
        </button>
        <button onClick={() => dataExporter.copyToClipboard()} style={styles.exportBtn}>
          📋 Copy to Clipboard
        </button>
      </div>
    </div>
  );
}

// --- Styles ---

const styles: Record<string, React.CSSProperties> = {
  container: {
    width: '100%',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: 'rgba(10, 10, 20, 0.95)',
    color: '#e0d5c0',
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    overflow: 'hidden',
  },
  header: {
    padding: '12px 16px',
    borderBottom: '1px solid rgba(201, 168, 76, 0.3)',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  title: {
    fontSize: '16px',
    fontWeight: 700,
    color: '#c9a84c',
    fontFamily: "'Cinzel', serif",
  },
  tabs: {
    display: 'flex',
    borderBottom: '1px solid rgba(201, 168, 76, 0.2)',
  },
  tab: {
    flex: 1,
    padding: '10px 8px',
    background: 'none',
    border: 'none',
    color: '#8a7e6b',
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    transition: 'all 0.2s',
  },
  tabActive: {
    color: '#c9a84c',
    borderBottom: '2px solid #c9a84c',
    backgroundColor: 'rgba(201, 168, 76, 0.1)',
  },
  content: {
    flex: 1,
    overflow: 'auto',
    padding: '12px',
  },
  tabContent: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  empty: {
    color: '#6b6358',
    textAlign: 'center',
    padding: '32px 16px',
    fontSize: '14px',
  },
  statGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: '8px',
  },
  statCard: {
    backgroundColor: 'rgba(201, 168, 76, 0.08)',
    borderRadius: '6px',
    padding: '10px',
    textAlign: 'center',
  },
  statLabel: {
    fontSize: '10px',
    color: '#8a7e6b',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    marginBottom: '4px',
  },
  statValue: {
    fontSize: '18px',
    fontWeight: 700,
    color: '#e0d5c0',
  },
  sectionTitle: {
    fontSize: '13px',
    fontWeight: 700,
    color: '#c9a84c',
    margin: '8px 0 4px',
    fontFamily: "'Cinzel', serif",
  },
  kingdomCard: {
    backgroundColor: 'rgba(201, 168, 76, 0.06)',
    borderRadius: '6px',
    padding: '10px',
  },
  kingdomName: {
    fontSize: '13px',
    fontWeight: 700,
    color: '#c9a84c',
    marginBottom: '6px',
  },
  kingdomStats: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '8px',
    fontSize: '11px',
    color: '#a09880',
  },
  healthBar: {
    backgroundColor: 'rgba(201, 168, 76, 0.1)',
    borderRadius: '8px',
    padding: '14px',
    textAlign: 'center',
  },
  healthLabel: {
    fontSize: '11px',
    color: '#8a7e6b',
    textTransform: 'uppercase',
    letterSpacing: '1px',
    marginBottom: '4px',
  },
  healthValue: {
    fontSize: '28px',
    fontWeight: 700,
    marginBottom: '8px',
  },
  healthTrack: {
    height: '6px',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: '3px',
    overflow: 'hidden',
  },
  healthFill: {
    height: '100%',
    borderRadius: '3px',
    transition: 'width 0.3s',
  },
  issueCounts: {
    display: 'flex',
    gap: '16px',
    fontSize: '12px',
    justifyContent: 'center',
  },
  issueCard: {
    borderLeft: '3px solid',
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: '0 6px 6px 0',
    padding: '10px',
  },
  issueHeader: {
    display: 'flex',
    gap: '8px',
    marginBottom: '4px',
    fontSize: '11px',
  },
  issueSeverity: {
    fontWeight: 700,
    fontSize: '10px',
  },
  issueCategory: {
    color: '#6b6358',
    textTransform: 'capitalize',
  },
  issueKingdom: {
    color: '#c9a84c',
    marginLeft: 'auto',
  },
  issueDesc: {
    fontSize: '12px',
    color: '#a09880',
    marginBottom: '4px',
  },
  issueRec: {
    fontSize: '11px',
    color: '#4ade80',
  },
  feedbackForm: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  select: {
    padding: '8px 12px',
    backgroundColor: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(201, 168, 76, 0.3)',
    borderRadius: '4px',
    color: '#e0d5c0',
    fontSize: '13px',
  },
  input: {
    padding: '8px 12px',
    backgroundColor: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(201, 168, 76, 0.3)',
    borderRadius: '4px',
    color: '#e0d5c0',
    fontSize: '13px',
  },
  textarea: {
    padding: '8px 12px',
    backgroundColor: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(201, 168, 76, 0.3)',
    borderRadius: '4px',
    color: '#e0d5c0',
    fontSize: '13px',
    resize: 'vertical',
    fontFamily: 'inherit',
  },
  submitBtn: {
    padding: '10px',
    backgroundColor: 'rgba(201, 168, 76, 0.2)',
    border: '1px solid rgba(201, 168, 76, 0.4)',
    borderRadius: '4px',
    color: '#c9a84c',
    fontSize: '13px',
    fontWeight: 700,
    cursor: 'pointer',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  scoresCard: {
    backgroundColor: 'rgba(201, 168, 76, 0.08)',
    borderRadius: '8px',
    padding: '12px',
  },
  scoreGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(5, 1fr)',
    gap: '8px',
    marginTop: '8px',
  },
  scoreItem: {
    textAlign: 'center',
  },
  scoreLabel: {
    fontSize: '10px',
    color: '#8a7e6b',
    textTransform: 'uppercase',
  },
  scoreValue: {
    fontSize: '16px',
    fontWeight: 700,
    color: '#c9a84c',
  },
  entryCard: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: '6px',
    padding: '10px',
  },
  entryHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    marginBottom: '4px',
  },
  entryType: {
    fontSize: '11px',
    color: '#8a7e6b',
  },
  entryTitle: {
    fontSize: '13px',
    fontWeight: 600,
    color: '#e0d5c0',
  },
  resolvedBadge: {
    marginLeft: 'auto',
    color: '#4ade80',
    fontWeight: 700,
  },
  entryDesc: {
    fontSize: '12px',
    color: '#a09880',
  },
  exportDesc: {
    fontSize: '12px',
    color: '#8a7e6b',
    lineHeight: '1.5',
  },
  exportGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: '8px',
  },
  exportBtn: {
    padding: '12px',
    backgroundColor: 'rgba(201, 168, 76, 0.1)',
    border: '1px solid rgba(201, 168, 76, 0.3)',
    borderRadius: '6px',
    color: '#c9a84c',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
};