// ============================================================================
// Empire Quest — King's Chamber UI
// ============================================================================
// Full-screen ruler interface for advisors, proposals, projects, and workload.
// ============================================================================

import React, { useState, useMemo } from 'react';
import { useKingChamberStore } from '../store/kingChamberStore';
import { useGameStore } from '../store/gameStore';
import { ADVISOR_POSITION_NAMES, ADVISOR_POSITION_ICONS } from '../types/kingChamber';
import type { AdvisorPosition } from '../types/kingChamber';

// ============================================================================
// Tab Navigation
// ============================================================================

interface TabProps {
  active: boolean;
  label: string;
  icon: string;
  badge?: number;
  onClick: () => void;
}

const Tab: React.FC<TabProps> = ({ active, label, icon, badge, onClick }) => (
  <button
    onClick={onClick}
    className={`flex items-center gap-2 px-4 py-3 rounded-t-lg text-sm font-medium transition-all
      ${active
        ? 'bg-[#2a2520] text-amber-400 border-t-2 border-x border-amber-700/50'
        : 'bg-[#1a1815] text-stone-400 hover:text-stone-200 hover:bg-[#252015] border border-transparent'
      }`}
  >
    <span className="text-lg">{icon}</span>
    <span>{label}</span>
    {badge !== undefined && badge > 0 && (
      <span className="ml-1 px-2 py-0.5 text-xs rounded-full bg-red-900/80 text-red-300">
        {badge}
      </span>
    )}
  </button>
);

// ============================================================================
// Advisor Card
// ============================================================================

interface AdvisorCardProps {
  advisor: import('../types/kingChamber').Advisor;
  isSelected: boolean;
  onSelect: () => void;
}

const AdvisorCard: React.FC<AdvisorCardProps> = ({ advisor, isSelected, onSelect }) => {
  const statBar = (value: number, max: number = 100, color: string = 'bg-emerald-600') => (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-stone-800 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${color} transition-all`}
          style={{ width: `${Math.min(100, (value / max) * 100)}%` }}
        />
      </div>
      <span className="text-xs text-stone-500 w-8 text-right">{value}</span>
    </div>
  );

  return (
    <div
      onClick={onSelect}
      className={`p-4 rounded-lg border cursor-pointer transition-all
        ${isSelected
          ? 'bg-[#2a2520] border-amber-700/60 shadow-lg shadow-amber-900/20'
          : 'bg-[#1a1815] border-stone-800/50 hover:border-stone-700'
        }`}
    >
      <div className="flex items-start gap-3">
        <div className="text-3xl">{advisor.portrait}</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-stone-200 truncate">{advisor.name}</h3>
            <span className="text-xs px-2 py-0.5 rounded-full bg-stone-800 text-stone-400">
              {ADVISOR_POSITION_NAMES[advisor.position as AdvisorPosition]}
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-1">{advisor.background}</p>

          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-stone-500">Competence</span>
              {statBar(advisor.competence, 100, advisor.competence > 70 ? 'bg-emerald-600' : advisor.competence > 40 ? 'bg-amber-600' : 'bg-red-600')}
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-stone-500">Loyalty</span>
              {statBar(advisor.loyalty, 100, advisor.loyalty > 70 ? 'bg-emerald-600' : advisor.loyalty > 40 ? 'bg-amber-600' : 'bg-red-600')}
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-stone-500">Honesty</span>
              {statBar(advisor.honesty, 100, advisor.honesty > 70 ? 'bg-emerald-600' : advisor.honesty > 40 ? 'bg-amber-600' : 'bg-red-600')}
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-stone-500">Morale</span>
              {statBar(advisor.morale, 100, advisor.morale > 70 ? 'bg-emerald-600' : advisor.morale > 40 ? 'bg-amber-600' : 'bg-red-600')}
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2 text-xs">
            <span className="text-stone-500">Salary:</span>
            <span className="text-amber-400">{advisor.salary} gold/mo</span>
            <span className="text-stone-600">|</span>
            <span className="text-stone-500">Workload:</span>
            <span className={`text-xs ${advisor.workload > 80 ? 'text-red-400' : 'text-stone-300'}`}>
              {advisor.workload}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Proposal Card
// ============================================================================

interface ProposalCardProps {
  proposal: import('../types/kingChamber').Proposal;
  isSelected: boolean;
  onSelect: () => void;
}

const ProposalCard: React.FC<ProposalCardProps> = ({ proposal, isSelected, onSelect }) => {
  const statusColors: Record<string, string> = {
    presented: 'bg-amber-900/60 text-amber-300 border-amber-700/50',
    approved: 'bg-emerald-900/60 text-emerald-300 border-emerald-700/50',
    rejected: 'bg-red-900/60 text-red-300 border-red-700/50',
    under_review: 'bg-blue-900/60 text-blue-300 border-blue-700/50',
    revised: 'bg-purple-900/60 text-purple-300 border-purple-700/50',
  };

  const statusColor = statusColors[proposal.status] || 'bg-stone-800 text-stone-300 border-stone-700';

  return (
    <div
      onClick={onSelect}
      className={`p-4 rounded-lg border cursor-pointer transition-all
        ${isSelected
          ? 'bg-[#2a2520] border-amber-700/60 shadow-lg shadow-amber-900/20'
          : 'bg-[#1a1815] border-stone-800/50 hover:border-stone-700'
        }`}
    >
      <div className="flex items-start justify-between mb-2">
        <h3 className="text-sm font-semibold text-stone-200">{proposal.name}</h3>
        <span className={`text-xs px-2 py-0.5 rounded-full border ${statusColor}`}>
          {proposal.status.replace('_', ' ')}
        </span>
      </div>

      <p className="text-xs text-stone-400 mb-3 line-clamp-2">{proposal.description}</p>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="bg-stone-900/50 p-2 rounded">
          <span className="text-stone-500">Cost</span>
          <div className="text-amber-400 font-medium">{proposal.totalCost.toLocaleString()} gold</div>
        </div>
        <div className="bg-stone-900/50 p-2 rounded">
          <span className="text-stone-500">Duration</span>
          <div className="text-stone-300 font-medium">{proposal.estimatedDuration} ticks</div>
        </div>
        <div className="bg-stone-900/50 p-2 rounded">
          <span className="text-stone-500">Military</span>
          <div className="text-red-400 font-medium">+{proposal.militaryEffect}</div>
        </div>
        <div className="bg-stone-900/50 p-2 rounded">
          <span className="text-stone-500">Economic</span>
          <div className={`font-medium ${proposal.economicEffect >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
            {proposal.economicEffect >= 0 ? '+' : ''}{proposal.economicEffect}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2 text-xs text-stone-500">
        <span>Proposed by {proposal.advisorName}</span>
        <span className="text-stone-600">|</span>
        <span>Confidence: {proposal.confidenceLevel}%</span>
      </div>
    </div>
  );
};

// ============================================================================
// Council Tab — Advisor Overview
// ============================================================================

const CouncilTab: React.FC = () => {
  const {
    advisors, hiredAdvisorIds, selectedAdvisorId, setSelectedAdvisor,
    setShowKingChamber,
  } = useKingChamberStore();

  const hiredAdvisors = useMemo(
    () => hiredAdvisorIds.map(id => advisors[id]).filter(Boolean),
    [hiredAdvisorIds, advisors]
  );

  const selectedAdvisor = selectedAdvisorId ? advisors[selectedAdvisorId] : null;

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-semibold text-stone-200">Royal Council</h2>
          <p className="text-xs text-stone-500">{hiredAdvisors.length} advisors in service</p>
        </div>
        <button
          onClick={() => setShowKingChamber(false)}
          className="px-3 py-1.5 text-xs rounded bg-stone-800 text-stone-400 hover:text-stone-200"
        >
          ← Back to Game
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {hiredAdvisors.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="text-6xl mb-4">👑</div>
            <h3 className="text-lg font-semibold text-stone-300 mb-2">No Advisors Hired</h3>
            <p className="text-sm text-stone-500 max-w-md">
              Your council is empty. Visit the Candidates tab to hire advisors who will help you govern your kingdom.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {hiredAdvisors.map(advisor => (
              <AdvisorCard
                key={advisor.id}
                advisor={advisor}
                isSelected={selectedAdvisorId === advisor.id}
                onSelect={() => setSelectedAdvisor(selectedAdvisorId === advisor.id ? null : advisor.id)}
              />
            ))}
          </div>
        )}

        {selectedAdvisor && (
          <div className="mt-6 p-6 bg-[#1a1815] border border-stone-800 rounded-lg">
            <h3 className="text-base font-semibold text-amber-400 mb-4">
              {selectedAdvisor.portrait} {selectedAdvisor.name} — Detailed View
            </h3>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
              <div>
                <span className="text-stone-500">Age:</span>
                <span className="ml-2 text-stone-300">{selectedAdvisor.age}</span>
              </div>
              <div>
                <span className="text-stone-500">Nationality:</span>
                <span className="ml-2 text-stone-300">{selectedAdvisor.nationality}</span>
              </div>
              <div>
                <span className="text-stone-500">Faction:</span>
                <span className="ml-2 text-stone-300 capitalize">{selectedAdvisor.faction.replace('_', ' ')}</span>
              </div>
              <div>
                <span className="text-stone-500">Health:</span>
                <span className="ml-2 text-stone-300">{selectedAdvisor.health}%</span>
              </div>
              <div>
                <span className="text-stone-500">Ambition:</span>
                <span className={`ml-2 ${selectedAdvisor.ambition > 70 ? 'text-red-400' : 'text-stone-300'}`}>
                  {selectedAdvisor.ambition}
                </span>
              </div>
              <div>
                <span className="text-stone-500">Corruption:</span>
                <span className={`ml-2 ${selectedAdvisor.corruption > 40 ? 'text-red-400' : 'text-stone-300'}`}>
                  {selectedAdvisor.corruption}
                </span>
              </div>
            </div>

            {selectedAdvisor.secretAgenda && (
              <div className="mt-4 p-3 bg-red-900/20 border border-red-800/30 rounded text-xs text-red-300">
                <strong>⚠ Secret Agenda:</strong> {selectedAdvisor.secretAgenda}
              </div>
            )}

            <div className="mt-4">
              <h4 className="text-sm font-medium text-stone-400 mb-2">Expertise</h4>
              <div className="flex flex-wrap gap-2">
                {Object.entries(selectedAdvisor.expertise).map(([skill, level]) => (
                  <span
                    key={skill}
                    className="px-2 py-1 text-xs rounded bg-stone-800 text-stone-300"
                  >
                    {skill.replace('_', ' ')}: {level}/10
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <h4 className="text-sm font-medium text-stone-400 mb-2">Background</h4>
              <p className="text-xs text-stone-500">{selectedAdvisor.background}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// Proposals Tab
// ============================================================================

const ProposalsTab: React.FC = () => {
  const {
    proposals, activeProposalId, selectProposal, approveProposal, rejectProposal,
    generateCastleProposals,
  } = useKingChamberStore();

  const { ui } = useGameStore();

  const proposalList = useMemo(
    () => Object.values(proposals).sort((a, b) => {
      const order: Record<string, number> = { presented: 0, under_review: 1, revised: 2, approved: 3, rejected: 4 };
      return (order[a.status] ?? 5) - (order[b.status] ?? 5);
    }),
    [proposals]
  );

  const selectedProposal = activeProposalId ? proposals[activeProposalId] : null;

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-semibold text-stone-200">Proposals</h2>
          <p className="text-xs text-stone-500">{proposalList.filter(p => p.status === 'presented').length} awaiting decision</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => generateCastleProposals(ui.selectedKingdom || 'capital')}
            className="px-3 py-1.5 text-xs rounded bg-amber-900/40 text-amber-300 hover:bg-amber-900/60 border border-amber-800/50"
          >
            🏰 Request Castle Proposals
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {proposalList.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="text-6xl mb-4">📜</div>
            <h3 className="text-lg font-semibold text-stone-300 mb-2">No Proposals</h3>
            <p className="text-sm text-stone-500 max-w-md">
              Request castle proposals from your Royal Architect, or wait for advisors to present proposals.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {proposalList.map(proposal => (
              <ProposalCard
                key={proposal.id}
                proposal={proposal}
                isSelected={activeProposalId === proposal.id}
                onSelect={() => selectProposal(proposal.id)}
              />
            ))}
          </div>
        )}

        {selectedProposal && (
          <div className="mt-6 p-6 bg-[#1a1815] border border-stone-800 rounded-lg">
            <h3 className="text-base font-semibold text-amber-400 mb-4">
              {selectedProposal.name} — Details
            </h3>

            <p className="text-sm text-stone-400 mb-4">{selectedProposal.description}</p>

            {selectedProposal.design && (
              <div className="mb-4">
                <h4 className="text-sm font-medium text-stone-300 mb-2">Castle Design</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div className="bg-stone-900/50 p-3 rounded">
                    <span className="text-stone-500">Style</span>
                    <div className="text-stone-300 capitalize">{selectedProposal.design.style.replace('_', ' ')}</div>
                  </div>
                  <div className="bg-stone-900/50 p-3 rounded">
                    <span className="text-stone-500">Wall Height</span>
                    <div className="text-stone-300">{selectedProposal.design.wallHeight}m</div>
                  </div>
                  <div className="bg-stone-900/50 p-3 rounded">
                    <span className="text-stone-500">Towers</span>
                    <div className="text-stone-300">{selectedProposal.design.towerCount}</div>
                  </div>
                  <div className="bg-stone-900/50 p-3 rounded">
                    <span className="text-stone-500">Garrison</span>
                    <div className="text-stone-300">{selectedProposal.design.garrisonCapacity}</div>
                  </div>
                  <div className="bg-stone-900/50 p-3 rounded">
                    <span className="text-stone-500">Defense</span>
                    <div className="text-red-400">{selectedProposal.design.defensiveRating}</div>
                  </div>
                  <div className="bg-stone-900/50 p-3 rounded">
                    <span className="text-stone-500">Siege Resist</span>
                    <div className="text-red-400">{selectedProposal.design.siegeResistance}</div>
                  </div>
                  <div className="bg-stone-900/50 p-3 rounded">
                    <span className="text-stone-500">Upkeep</span>
                    <div className="text-amber-400">{selectedProposal.design.monthlyUpkeep}/mo</div>
                  </div>
                  <div className="bg-stone-900/50 p-3 rounded">
                    <span className="text-stone-500">Water</span>
                    <div className="text-stone-300">{selectedProposal.design.waterSelfSufficient ? 'Self-sufficient' : 'Needs supply'}</div>
                  </div>
                </div>
              </div>
            )}

            {selectedProposal.status === 'presented' && (
              <div className="flex gap-3 mt-4">
                <button
                  onClick={() => approveProposal(selectedProposal.id, 'guided')}
                  className="px-4 py-2 text-sm rounded bg-emerald-900/60 text-emerald-300 hover:bg-emerald-900/80 border border-emerald-700/50"
                >
                  ✓ Approve (Guided)
                </button>
                <button
                  onClick={() => approveProposal(selectedProposal.id, 'direct')}
                  className="px-4 py-2 text-sm rounded bg-amber-900/60 text-amber-300 hover:bg-amber-900/80 border border-amber-700/50"
                >
                  👁 Approve (Direct)
                </button>
                <button
                  onClick={() => approveProposal(selectedProposal.id, 'full')}
                  className="px-4 py-2 text-sm rounded bg-blue-900/60 text-blue-300 hover:bg-blue-900/80 border border-blue-700/50"
                >
                  🤝 Approve (Full Delegation)
                </button>
                <button
                  onClick={() => rejectProposal(selectedProposal.id)}
                  className="px-4 py-2 text-sm rounded bg-red-900/60 text-red-300 hover:bg-red-900/80 border border-red-700/50"
                >
                  ✗ Reject
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// Candidates Tab — Hire Advisors
// ============================================================================

const CandidatesTab: React.FC = () => {
  const {
    candidates, hireAdvisor, generateCandidates,
  } = useKingChamberStore();

  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [offerSalary, setOfferSalary] = useState<number>(0);

  const selectedCandidate = selectedCandidateId ? candidates.find(c => c.candidateId === selectedCandidateId) : null;

  const handleHire = () => {
    if (!selectedCandidate) return;
    const success = hireAdvisor(selectedCandidate.candidateId, offerSalary);
    if (success) {
      setSelectedCandidateId(null);
      setOfferSalary(0);
    }
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-semibold text-stone-200">Candidate Pool</h2>
          <p className="text-xs text-stone-500">{candidates.length} candidates available</p>
        </div>
        <button
          onClick={() => generateCandidates(8)}
          className="px-3 py-1.5 text-xs rounded bg-stone-800 text-stone-400 hover:text-stone-200"
        >
          🔄 Refresh Pool
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {candidates.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="text-6xl mb-4">👥</div>
            <h3 className="text-lg font-semibold text-stone-300 mb-2">No Candidates</h3>
            <p className="text-sm text-stone-500 max-w-md">
              Refresh the candidate pool to find advisors to hire.
            </p>
            <button
              onClick={() => generateCandidates(8)}
              className="mt-4 px-4 py-2 text-sm rounded bg-amber-900/40 text-amber-300 hover:bg-amber-900/60 border border-amber-800/50"
            >
              Generate Candidates
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {candidates.filter(c => c.isAvailable).map(candidate => (
              <AdvisorCard
                key={candidate.candidateId}
                advisor={candidate}
                isSelected={selectedCandidateId === candidate.candidateId}
                onSelect={() => {
                  setSelectedCandidateId(candidate.candidateId);
                  setOfferSalary(candidate.minSalary);
                }}
              />
            ))}
          </div>
        )}

        {selectedCandidate && (
          <div className="mt-6 p-6 bg-[#1a1815] border border-amber-800/40 rounded-lg">
            <h3 className="text-base font-semibold text-amber-400 mb-4">
              Hire {selectedCandidate.name}
            </h3>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-stone-500 mb-1">Monthly Salary (gold)</label>
                <input
                  type="number"
                  value={offerSalary}
                  onChange={e => setOfferSalary(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-stone-900 border border-stone-700 rounded text-stone-200 text-sm"
                  min={Math.round(selectedCandidate.minSalary * 0.5)}
                />
                <p className="text-xs text-stone-600 mt-1">
                  Minimum accepted: {Math.round(selectedCandidate.minSalary * 0.7)} | Expected: {selectedCandidate.minSalary}
                </p>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={handleHire}
                  disabled={offerSalary < Math.round(selectedCandidate.minSalary * 0.7)}
                  className={`px-4 py-2 text-sm rounded border
                    ${offerSalary >= Math.round(selectedCandidate.minSalary * 0.7)
                      ? 'bg-emerald-900/60 text-emerald-300 border-emerald-700/50 hover:bg-emerald-900/80'
                      : 'bg-stone-800 text-stone-600 border-stone-700 cursor-not-allowed'
                    }`}
                >
                  ✓ Hire
                </button>
                <button
                  onClick={() => setSelectedCandidateId(null)}
                  className="px-4 py-2 text-sm rounded bg-stone-800 text-stone-400 hover:text-stone-200"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// Workload Tab
// ============================================================================

const WorkloadTab: React.FC = () => {
  const { workload } = useKingChamberStore();

  const loadPercent = Math.min(100, Math.round((workload.totalLoad / workload.capacity) * 100));
  const loadColor = loadPercent > 80 ? 'bg-red-600' : loadPercent > 50 ? 'bg-amber-600' : 'bg-emerald-600';

  return (
    <div className="h-full flex flex-col">
      <h2 className="text-lg font-semibold text-stone-200 mb-4">Royal Workload</h2>

      <div className="space-y-6">
        <div className="p-6 bg-[#1a1815] border border-stone-800 rounded-lg">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-stone-400">Current Load</span>
            <span className={`text-sm font-medium ${loadPercent > 80 ? 'text-red-400' : 'text-stone-300'}`}>
              {workload.totalLoad} / {workload.capacity} ({loadPercent}%)
            </span>
          </div>
          <div className="h-3 bg-stone-900 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${loadColor} transition-all`}
              style={{ width: `${loadPercent}%` }}
            />
          </div>
          {workload.isOverloaded && (
            <div className="mt-3 p-3 bg-red-900/20 border border-red-800/30 rounded text-xs text-red-300">
              ⚠ Overloaded! Decisions are being delayed and errors are increasing.
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <div className="p-4 bg-[#1a1815] border border-stone-800 rounded-lg">
            <div className="text-2xl font-bold text-amber-400">{workload.pendingDecisions}</div>
            <div className="text-xs text-stone-500 mt-1">Pending Decisions</div>
          </div>
          <div className="p-4 bg-[#1a1815] border border-stone-800 rounded-lg">
            <div className="text-2xl font-bold text-red-400">{workload.unreadReports}</div>
            <div className="text-xs text-stone-500 mt-1">Unread Reports</div>
          </div>
          <div className="p-4 bg-[#1a1815] border border-stone-800 rounded-lg">
            <div className="text-2xl font-bold text-blue-400">{workload.activeDirectProjects}</div>
            <div className="text-xs text-stone-500 mt-1">Direct Projects</div>
          </div>
          <div className="p-4 bg-[#1a1815] border border-stone-800 rounded-lg">
            <div className="text-2xl font-bold text-purple-400">{workload.militaryCampaigns}</div>
            <div className="text-xs text-stone-500 mt-1">Military Campaigns</div>
          </div>
          <div className="p-4 bg-[#1a1815] border border-stone-800 rounded-lg">
            <div className="text-2xl font-bold text-emerald-400">{workload.diplomaticNegotiations}</div>
            <div className="text-xs text-stone-500 mt-1">Diplomatic Talks</div>
          </div>
          <div className="p-4 bg-[#1a1815] border border-stone-800 rounded-lg">
            <div className="text-2xl font-bold text-stone-400">{workload.capacity}</div>
            <div className="text-xs text-stone-500 mt-1">Total Capacity</div>
          </div>
        </div>

        {workload.consequences.length > 0 && (
          <div className="p-4 bg-red-900/20 border border-red-800/30 rounded-lg">
            <h4 className="text-sm font-medium text-red-400 mb-2">Active Consequences</h4>
            <ul className="space-y-1">
              {workload.consequences.map((consequence, i) => (
                <li key={i} className="text-xs text-red-300">• {consequence}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// Projects Tab (placeholder for now)
// ============================================================================

const ProjectsTab: React.FC = () => (
  <div className="h-full flex flex-col">
    <h2 className="text-lg font-semibold text-stone-200 mb-4">Active Projects</h2>
    <div className="flex flex-col items-center justify-center flex-1 text-center">
      <div className="text-6xl mb-4">🏗️</div>
      <h3 className="text-lg font-semibold text-stone-300 mb-2">No Active Projects</h3>
      <p className="text-sm text-stone-500 max-w-md">
        Approve a proposal to start a construction project. Projects will appear here as they progress.
      </p>
    </div>
  </div>
);

// ============================================================================
// Main King's Chamber
// ============================================================================

export const KingsChamber: React.FC = () => {
  const {
    showKingChamber, setShowKingChamber,
    kingChamberTab, setKingChamberTab,
  } = useKingChamberStore();

  const { workload } = useKingChamberStore();

  if (!showKingChamber) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#0f0d0a] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-3 bg-[#1a1815] border-b border-stone-800">
        <div className="flex items-center gap-3">
          <span className="text-2xl">👑</span>
          <div>
            <h1 className="text-lg font-bold text-amber-400">King's Chamber</h1>
            <p className="text-xs text-stone-500">{workload.pendingDecisions} decisions pending</p>
          </div>
        </div>
        <button
          onClick={() => setShowKingChamber(false)}
          className="px-4 py-2 text-sm rounded bg-stone-800 text-stone-400 hover:text-stone-200 border border-stone-700"
        >
          ✕ Close
        </button>
      </div>

      {/* Tab Bar */}
      <div className="flex gap-1 px-6 pt-3 bg-[#151310]">
        <Tab
          active={kingChamberTab === 'council'}
          label="Council"
          icon="👥"
          onClick={() => setKingChamberTab('council')}
        />
        <Tab
          active={kingChamberTab === 'proposals'}
          label="Proposals"
          icon="📜"
          badge={workload.pendingDecisions}
          onClick={() => setKingChamberTab('proposals')}
        />
        <Tab
          active={kingChamberTab === 'projects'}
          label="Projects"
          icon="🏗️"
          onClick={() => setKingChamberTab('projects')}
        />
        <Tab
          active={kingChamberTab === 'candidates'}
          label="Candidates"
          icon="👤"
          onClick={() => setKingChamberTab('candidates')}
        />
        <Tab
          active={kingChamberTab === 'workload'}
          label="Workload"
          icon="📊"
          onClick={() => setKingChamberTab('workload')}
        />
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden p-6">
        {kingChamberTab === 'council' && <CouncilTab />}
        {kingChamberTab === 'proposals' && <ProposalsTab />}
        {kingChamberTab === 'projects' && <ProjectsTab />}
        {kingChamberTab === 'candidates' && <CandidatesTab />}
        {kingChamberTab === 'workload' && <WorkloadTab />}
      </div>
    </div>
  );
};

export default KingsChamber;