const STORAGE_KEY = 'worldcup2026_hr_v3';
const GROUP_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];
const DEFAULT_GROUPS = {
    A: ['Mexico', 'South Africa', 'South Korea', 'Czechia'],
    B: ['Canada', 'Bosnia and Herzegovina', 'Qatar', 'Switzerland'],
    C: ['Brazil', 'Morocco', 'Haiti', 'Scotland'],
    D: ['United States', 'Paraguay', 'Australia', 'Türkiye'],
    E: ['Germany', 'Curaçao', "Côte d'Ivoire", 'Ecuador'],
    F: ['Netherlands', 'Japan', 'Sweden', 'Tunisia'],
    G: ['Belgium', 'Egypt', 'Iran', 'New Zealand'],
    H: ['Spain', 'Cabo Verde', 'Saudi Arabia', 'Uruguay'],
    I: ['France', 'Senegal', 'Iraq', 'Norway'],
    J: ['Argentina', 'Algeria', 'Austria', 'Jordan'],
    K: ['Portugal', 'DR Congo', 'Uzbekistan', 'Colombia'],
    L: ['England', 'Croatia', 'Ghana', 'Panama']
};

const LEGACY_DEFAULT_GROUPS = {
    A: ['Meksiko', 'Tim A2', 'Tim A3', 'Tim A4'],
    B: ['Kanada', 'Tim B2', 'Tim B3', 'Tim B4'],
    C: ['SAD', 'Tim C2', 'Tim C3', 'Tim C4'],
    D: ['Tim D1', 'Tim D2', 'Tim D3', 'Tim D4'],
    E: ['Tim E1', 'Tim E2', 'Tim E3', 'Tim E4'],
    F: ['Tim F1', 'Tim F2', 'Tim F3', 'Tim F4'],
    G: ['Tim G1', 'Tim G2', 'Tim G3', 'Tim G4'],
    H: ['Tim H1', 'Tim H2', 'Tim H3', 'Tim H4'],
    I: ['Tim I1', 'Tim I2', 'Tim I3', 'Tim I4'],
    J: ['Tim J1', 'Tim J2', 'Tim J3', 'Tim J4'],
    K: ['Tim K1', 'Tim K2', 'Tim K3', 'Tim K4'],
    L: ['Tim L1', 'Tim L2', 'Tim L3', 'Tim L4']
};

const GROUP_MATCH_SCHEDULE = [
    { team1: 0, team2: 1, date: '11.06.2026' },
    { team1: 2, team2: 3, date: '12.06.2026' },
    { team1: 0, team2: 2, date: '17.06.2026' },
    { team1: 3, team2: 1, date: '18.06.2026' },
    { team1: 3, team2: 0, date: '24.06.2026' },
    { team1: 1, team2: 2, date: '24.06.2026' }
];

const ROUND32_ASSIGNMENTS = [
    { team1: 'A1', team2: 'third1' },
    { team1: 'B1', team2: 'third2' },
    { team1: 'C1', team2: 'third3' },
    { team1: 'D1', team2: 'third4' },
    { team1: 'E1', team2: 'third5' },
    { team1: 'F1', team2: 'third6' },
    { team1: 'G1', team2: 'third7' },
    { team1: 'H1', team2: 'third8' },
    { team1: 'I1', team2: 'A2' },
    { team1: 'J1', team2: 'B2' },
    { team1: 'K1', team2: 'C2' },
    { team1: 'L1', team2: 'D2' },
    { team1: 'E2', team2: 'F2' },
    { team1: 'G2', team2: 'H2' },
    { team1: 'I2', team2: 'J2' },
    { team1: 'K2', team2: 'L2' }
];

const editingGroups = {};
const pendingNames = {};
let scoreInputTimer = null;
let state = null;

function createGroup(groupKey, teams) {
    return {
        teams: [...teams],
        matches: GROUP_MATCH_SCHEDULE.map(match => ({
            team1: teams[match.team1],
            team2: teams[match.team2],
            score1: null,
            score2: null,
            date: match.date
        })),
        standings: []
    };
}

function createKnockoutMatch() {
    return { team1: null, team2: null, score1: null, score2: null, penaltyWinner: null };
}

function createKnockoutStage(length) {
    return Array.from({ length }, createKnockoutMatch);
}

function createInitialState() {
    const groups = {};
    GROUP_LABELS.forEach(label => {
        groups[label] = createGroup(label, DEFAULT_GROUPS[label]);
    });

    return {
        groups,
        knockout: {
            round32: createKnockoutStage(16),
            round16: createKnockoutStage(8),
            quarter: createKnockoutStage(4),
            semi: createKnockoutStage(2),
            final: createKnockoutMatch(),
            thirdPlace: createKnockoutMatch()
        }
    };
}

function isValidState(data) {
    if (!data || typeof data !== 'object') return false;
    if (!data.groups || typeof data.groups !== 'object') return false;
    if (!data.knockout || typeof data.knockout !== 'object') return false;

    const hasValidGroups = GROUP_LABELS.every(label => {
        const group = data.groups[label];
        return group && Array.isArray(group.teams) && group.teams.length === 4;
    });

    const knockout = data.knockout;
    const validKnockout = Array.isArray(knockout.round32) && knockout.round32.length === 16
        && Array.isArray(knockout.round16) && knockout.round16.length === 8
        && Array.isArray(knockout.quarter) && knockout.quarter.length === 4
        && Array.isArray(knockout.semi) && knockout.semi.length === 2
        && knockout.final && typeof knockout.final === 'object'
        && knockout.thirdPlace && typeof knockout.thirdPlace === 'object';

    return hasValidGroups && validKnockout;
}

function normalizeScore(value) {
    if (value === null || value === '' || value === undefined) return null;
    const number = Number(value);
    return Number.isInteger(number) && number >= 0 ? number : null;
}

function normalizeTeamName(label, name, index) {
    const trimmed = String(name || '').trim();
    if (!trimmed || trimmed === LEGACY_DEFAULT_GROUPS[label][index]) {
        return DEFAULT_GROUPS[label][index];
    }
    return trimmed;
}

function normalizeGroup(label, savedGroup) {
    const teams = Array.isArray(savedGroup?.teams) && savedGroup.teams.length === 4
        ? savedGroup.teams.map((name, index) => normalizeTeamName(label, name, index))
        : DEFAULT_GROUPS[label];

    const group = createGroup(label, teams);
    if (Array.isArray(savedGroup?.matches)) {
        savedGroup.matches.slice(0, GROUP_MATCH_SCHEDULE.length).forEach((savedMatch, index) => {
            if (!group.matches[index]) return;
            group.matches[index].score1 = normalizeScore(savedMatch.score1);
            group.matches[index].score2 = normalizeScore(savedMatch.score2);
        });
    }

    return group;
}

function normalizeKnockoutMatch(savedMatch) {
    const team1 = savedMatch?.team1 || null;
    const team2 = savedMatch?.team2 || null;
    const penaltyWinner = savedMatch?.penaltyWinner;

    return {
        team1,
        team2,
        score1: normalizeScore(savedMatch?.score1),
        score2: normalizeScore(savedMatch?.score2),
        penaltyWinner: penaltyWinner === team1 || penaltyWinner === team2 ? penaltyWinner : null
    };
}

function normalizeKnockout(savedKnockout) {
    const fallback = createInitialState().knockout;
    if (!savedKnockout || typeof savedKnockout !== 'object') return fallback;

    const normalized = {
        round32: Array.isArray(savedKnockout.round32) ? savedKnockout.round32.slice(0, 16).map(normalizeKnockoutMatch) : fallback.round32,
        round16: Array.isArray(savedKnockout.round16) ? savedKnockout.round16.slice(0, 8).map(normalizeKnockoutMatch) : fallback.round16,
        quarter: Array.isArray(savedKnockout.quarter) ? savedKnockout.quarter.slice(0, 4).map(normalizeKnockoutMatch) : fallback.quarter,
        semi: Array.isArray(savedKnockout.semi) ? savedKnockout.semi.slice(0, 2).map(normalizeKnockoutMatch) : fallback.semi,
        final: normalizeKnockoutMatch(savedKnockout.final || {}),
        thirdPlace: normalizeKnockoutMatch(savedKnockout.thirdPlace || {})
    };

    return normalized;
}

function loadState() {
    try {
        const savedJson = localStorage.getItem(STORAGE_KEY);
        if (!savedJson) {
            state = createInitialState();
            return;
        }

        const parsed = JSON.parse(savedJson);
        if (isValidState(parsed)) {
            state = { groups: {}, knockout: normalizeKnockout(parsed.knockout) };
            GROUP_LABELS.forEach(label => {
                state.groups[label] = normalizeGroup(label, parsed.groups[label] || {});
            });
            return;
        }
    } catch (error) {
        console.error('Failed to load saved state:', error);
    }

    state = createInitialState();
}

function saveState() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
        console.error('Failed to save state:', error);
    }
}

function getBaseStandings(teams) {
    return teams.reduce((acc, team) => {
        acc[team] = {
            team,
            played: 0,
            wins: 0,
            draws: 0,
            losses: 0,
            goalsFor: 0,
            goalsAgainst: 0,
            goalDiff: 0,
            points: 0
        };
        return acc;
    }, {});
}

function calculateStandings(label) {
    const group = state.groups[label];
    const standings = getBaseStandings(group.teams);

    group.matches.forEach(match => {
        if (match.score1 === null || match.score2 === null) return;
        if (!(match.team1 && match.team2)) return;

        const score1 = normalizeScore(match.score1);
        const score2 = normalizeScore(match.score2);
        if (score1 === null || score2 === null) return;

        standings[match.team1].played += 1;
        standings[match.team2].played += 1;
        standings[match.team1].goalsFor += score1;
        standings[match.team1].goalsAgainst += score2;
        standings[match.team2].goalsFor += score2;
        standings[match.team2].goalsAgainst += score1;

        if (score1 > score2) {
            standings[match.team1].wins += 1;
            standings[match.team1].points += 3;
            standings[match.team2].losses += 1;
        } else if (score2 > score1) {
            standings[match.team2].wins += 1;
            standings[match.team2].points += 3;
            standings[match.team1].losses += 1;
        } else {
            standings[match.team1].draws += 1;
            standings[match.team2].draws += 1;
            standings[match.team1].points += 1;
            standings[match.team2].points += 1;
        }
    });

    Object.values(standings).forEach(row => {
        row.goalDiff = row.goalsFor - row.goalsAgainst;
    });

    state.groups[label].standings = Object.values(standings).sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.goalDiff !== a.goalDiff) return b.goalDiff - a.goalDiff;
        if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
        return a.team.localeCompare(b.team, 'hr');
    });

    state.groups[label].standings.forEach((row, index, rows) => {
        row.tiebreakerTbd = rows.some((other, otherIndex) => {
            return otherIndex !== index
                && other.points === row.points
                && other.goalDiff === row.goalDiff
                && other.goalsFor === row.goalsFor;
        });
    });
}

function getAllThirdPlaces() {
    const thirdPlaces = [];

    GROUP_LABELS.forEach(label => {
        calculateStandings(label);
        const standings = state.groups[label].standings;
        const third = standings[2];
        if (third) {
            thirdPlaces.push({
                group: label,
                team: third.team,
                played: third.played,
                points: third.points,
                goalDiff: third.goalDiff,
                goalsFor: third.goalsFor,
                fairPlay: 0,
                fifaRanking: 0
            });
        }
    });

    return thirdPlaces.sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.goalDiff !== a.goalDiff) return b.goalDiff - a.goalDiff;
        if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
        if (b.fairPlay !== a.fairPlay) return b.fairPlay - a.fairPlay;
        if (a.fifaRanking !== b.fifaRanking) return a.fifaRanking - b.fifaRanking;
        return a.team.localeCompare(b.team, 'hr');
    });
}

function getBestThirdPlaces() {
    return getAllThirdPlaces()
        .filter(team => team.played === 3)
        .slice(0, 8);
}

function getQualifiedGroups() {
    const qualified = {};
    let allReady = true;

    GROUP_LABELS.forEach(label => {
        calculateStandings(label);
        const standings = state.groups[label].standings;
        if (standings.length >= 2 && standings[0].played === 3) {
            qualified[label] = {
                first: standings[0].team,
                second: standings[1].team,
                third: standings[2]?.played === 3 ? standings[2].team : null
            };
        } else {
            allReady = false;
        }
    });

    return { qualified, allReady };
}

function setMatchTeams(match, team1, team2) {
    const changed = match.team1 !== team1 || match.team2 !== team2;
    if (changed) {
        match.score1 = null;
        match.score2 = null;
        match.penaltyWinner = null;
    }
    match.team1 = team1;
    match.team2 = team2;
    if (match.penaltyWinner !== team1 && match.penaltyWinner !== team2) {
        match.penaltyWinner = null;
    }
}

function clearKnockoutStage(stage) {
    const matches = state.knockout[stage];
    if (Array.isArray(matches)) {
        matches.forEach(match => setMatchTeams(match, null, null));
    }
}

function assignRound32() {
    const { qualified, allReady } = getQualifiedGroups();
    const bestThirds = getBestThirdPlaces();
    const round32 = state.knockout.round32;

    if (!allReady || bestThirds.length < 8) {
        clearKnockoutStage('round32');
        return;
    }

    round32.forEach((match, index) => {
        const assignment = ROUND32_ASSIGNMENTS[index];
        let resolvedTeam1 = null;
        let resolvedTeam2 = null;

        if (assignment.team1.startsWith('third')) {
            const thirdIndex = Number(assignment.team1.replace('third', '')) - 1;
            resolvedTeam1 = bestThirds[thirdIndex]?.team || null;
        } else if (assignment.team1.endsWith('1')) {
            const group = assignment.team1[0];
            resolvedTeam1 = qualified[group]?.first || null;
        } else if (assignment.team1.endsWith('2')) {
            const group = assignment.team1[0];
            resolvedTeam1 = qualified[group]?.second || null;
        }

        if (assignment.team2.startsWith('third')) {
            const thirdIndex = Number(assignment.team2.replace('third', '')) - 1;
            resolvedTeam2 = bestThirds[thirdIndex]?.team || null;
        } else if (assignment.team2.endsWith('1')) {
            const group = assignment.team2[0];
            resolvedTeam2 = qualified[group]?.first || null;
        } else if (assignment.team2.endsWith('2')) {
            const group = assignment.team2[0];
            resolvedTeam2 = qualified[group]?.second || null;
        }

        setMatchTeams(match, resolvedTeam1, resolvedTeam2);
    });
}

function resolveWinner(match) {
    if (!match.team1 || !match.team2 || match.score1 === null || match.score2 === null) return null;
    if (match.penaltyWinner === match.team1 || match.penaltyWinner === match.team2) return match.penaltyWinner;
    const score1 = normalizeScore(match.score1);
    const score2 = normalizeScore(match.score2);
    if (score1 === null || score2 === null) return null;
    if (score1 > score2) return match.team1;
    if (score2 > score1) return match.team2;
    return null;
}

function isDrawnKnockoutMatch(match) {
    if (!match.team1 || !match.team2 || match.score1 === null || match.score2 === null) return false;
    const score1 = normalizeScore(match.score1);
    const score2 = normalizeScore(match.score2);
    return score1 !== null && score2 !== null && score1 === score2;
}

function getLoser(match) {
    const winner = resolveWinner(match);
    if (!winner) return null;
    return winner === match.team1 ? match.team2 : match.team1;
}

function propagateStage(sourceStage, targetStage) {
    const sourceMatches = state.knockout[sourceStage];
    const targetMatches = state.knockout[targetStage];

    targetMatches.forEach((targetMatch, index) => {
        const sourceMatchA = sourceMatches[index * 2];
        const sourceMatchB = sourceMatches[index * 2 + 1];
        const winnerA = resolveWinner(sourceMatchA);
        const winnerB = resolveWinner(sourceMatchB);
        setMatchTeams(targetMatch, winnerA, winnerB);
    });
}

function propagateSemifinals() {
    const [semiA, semiB] = state.knockout.semi;
    const final = state.knockout.final;
    const thirdPlace = state.knockout.thirdPlace;

    const winnerA = resolveWinner(semiA);
    const loserA = getLoser(semiA);
    const winnerB = resolveWinner(semiB);
    const loserB = getLoser(semiB);

    setMatchTeams(final, winnerA, winnerB);
    setMatchTeams(thirdPlace, loserA, loserB);
}

function updateKnockoutBrackets() {
    assignRound32();
    propagateStage('round32', 'round16');
    propagateStage('round16', 'quarter');
    propagateStage('quarter', 'semi');
    propagateSemifinals();
}

function renderGroups() {
    const container = document.getElementById('groupsContainer');
    container.innerHTML = '';

    GROUP_LABELS.forEach((label, index) => {
        calculateStandings(label);
        const group = state.groups[label];
        const isEditing = editingGroups[label];
        const displayedTeams = isEditing ? pendingNames[label] : group.teams;

        const card = document.createElement('div');
        card.className = 'card';
        card.style.animationDelay = `${index * 0.05}s`;

        card.innerHTML = `
            <div class="card-header">
                <h3 class="card-title">
                    <span class="badge">${label}</span>
                    Grupa ${label}
                </h3>
                <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
                    ${isEditing ? `
                        <button class="btn btn-secondary" data-action="save-edit" data-group="${label}">Spremi</button>
                        <button class="edit-teams-btn" data-action="cancel-edit" data-group="${label}">Odustani</button>
                    ` : `
                        <button class="edit-teams-btn" data-action="toggle-edit" data-group="${label}">✎ Uredi momčadi</button>
                    `}
                </div>
            </div>
            ${isEditing ? `
                <div class="team-edit-panel">
                    <div style="font-size: 12px; font-weight: 600; color: #60a5fa; margin-bottom: 12px; text-transform: uppercase;">Unesite nazive momčadi</div>
                    <div class="grid grid-2" style="gap: 8px;">
                        ${displayedTeams.map((team, idx) => `
                            <input
                                type="text"
                                class="team-input"
                                data-action="team-name"
                                data-group="${label}"
                                data-team-idx="${idx}"
                                value="${escapeHtml(team)}"
                                placeholder="Momčad ${idx + 1}"
                            />
                        `).join('')}
                    </div>
                </div>
            ` : ''}
            <div class="table-wrapper">
                <table>
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>Momčad</th>
                            <th class="center">U</th>
                            <th class="center">P</th>
                            <th class="center">N</th>
                            <th class="center">I</th>
                            <th class="center">DG</th>
                            <th class="center">PG</th>
                            <th class="center">GR</th>
                            <th class="center">Bod</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${group.standings.map((row, rowIndex) => `
                            <tr class="${rowIndex < 2 ? 'qualified' : ''}">
                                <td class="rank ${rowIndex < 2 ? 'qualified' : ''}">${rowIndex + 1}</td>
                                <td class="bold">
                                    ${escapeHtml(row.team)}
                                    ${row.tiebreakerTbd ? '<span class="tiebreaker-note">⚠️ Tiebreaker TBD</span>' : ''}
                                </td>
                                <td class="center text-slate">${row.played}</td>
                                <td class="center text-green">${row.wins}</td>
                                <td class="center text-yellow">${row.draws}</td>
                                <td class="center text-red">${row.losses}</td>
                                <td class="center">${row.goalsFor}</td>
                                <td class="center">${row.goalsAgainst}</td>
                                <td class="center ${row.goalDiff >= 0 ? 'text-green' : 'text-red'}">${row.goalDiff >= 0 ? '+' : ''}${row.goalDiff}</td>
                                <td class="center bold" style="font-size: 18px;">${row.points}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
            <div style="margin-top: 20px;">
                <h4 style="font-size: 12px; font-weight: 600; color: #94a3b8; text-transform: uppercase; margin-bottom: 12px;">Utakmice</h4>
                ${group.matches.map((match, matchIdx) => `
                    <div class="match">
                        <div class="match-row">
                            <div class="team-name team-right">${escapeHtml(match.team1)}</div>
                            <div class="scores">
                                <input
                                    type="number"
                                    min="0"
                                    max="99"
                                    class="score-input"
                                    data-group="${label}"
                                    data-match="${matchIdx}"
                                    data-team="1"
                                    value="${match.score1 !== null ? match.score1 : ''}"
                                    aria-label="Rezultat za ${escapeHtml(match.team1)} protiv ${escapeHtml(match.team2)}"
                                    placeholder="-"
                                />
                                <span style="color: #64748b; font-weight: 700;">:</span>
                                <input
                                    type="number"
                                    min="0"
                                    max="99"
                                    class="score-input"
                                    data-group="${label}"
                                    data-match="${matchIdx}"
                                    data-team="2"
                                    value="${match.score2 !== null ? match.score2 : ''}"
                                    aria-label="Rezultat za ${escapeHtml(match.team2)} protiv ${escapeHtml(match.team1)}"
                                    placeholder="-"
                                />
                            </div>
                            <div class="team-name team-left">${escapeHtml(match.team2)}</div>
                        </div>
                        <div class="match-date">${match.date}</div>
                    </div>
                `).join('')}
            </div>
        `;

        container.appendChild(card);
    });
}

function renderKnockoutMatch(match, stage, index) {
    const hasTeams = Boolean(match.team1 && match.team2);
    const winner = resolveWinner(match);
    const matchClass = winner ? 'match knockout-match winner' : 'match knockout-match';
    const showPenalties = hasTeams && isDrawnKnockoutMatch(match);

    return `
        <div class="${matchClass}">
            <div class="team-row ${winner === match.team1 ? 'winner' : ''}">
                <span class="team-name ${!match.team1 ? 'tbd' : ''}">
                    ${escapeHtml(match.team1 || 'TBD')}
                    ${match.penaltyWinner === match.team1 ? '<span class="penalty-badge">P</span>' : ''}
                </span>
                <input
                    type="number"
                    min="0"
                    max="99"
                    class="score-input knockout-score-input"
                    data-stage="${stage}"
                    data-index="${index}"
                    data-team="1"
                    value="${match.score1 !== null ? match.score1 : ''}"
                    ${!hasTeams ? 'disabled' : ''}
                    aria-label="Rezultat za ${escapeHtml(match.team1 || 'TBD')} protiv ${escapeHtml(match.team2 || 'TBD')}"
                    placeholder="-"
                />
            </div>
            <div class="divider"></div>
            <div class="team-row ${winner === match.team2 ? 'winner' : ''}">
                <span class="team-name ${!match.team2 ? 'tbd' : ''}">
                    ${escapeHtml(match.team2 || 'TBD')}
                    ${match.penaltyWinner === match.team2 ? '<span class="penalty-badge">P</span>' : ''}
                </span>
                <input
                    type="number"
                    min="0"
                    max="99"
                    class="score-input knockout-score-input"
                    data-stage="${stage}"
                    data-index="${index}"
                    data-team="2"
                    value="${match.score2 !== null ? match.score2 : ''}"
                    ${!hasTeams ? 'disabled' : ''}
                    aria-label="Rezultat za ${escapeHtml(match.team2 || 'TBD')} protiv ${escapeHtml(match.team1 || 'TBD')}"
                    placeholder="-"
                />
            </div>
            ${showPenalties ? `
                <label class="penalty-row">
                    <span>Penali</span>
                    <select
                        class="penalty-select"
                        data-stage="${stage}"
                        data-index="${index}"
                        aria-label="Pobjednik nakon penala za ${escapeHtml(match.team1)} protiv ${escapeHtml(match.team2)}"
                    >
                        <option value="">Odaberite pobjednika</option>
                        <option value="${escapeHtml(match.team1)}" ${match.penaltyWinner === match.team1 ? 'selected' : ''}>${escapeHtml(match.team1)}</option>
                        <option value="${escapeHtml(match.team2)}" ${match.penaltyWinner === match.team2 ? 'selected' : ''}>${escapeHtml(match.team2)}</option>
                    </select>
                </label>
            ` : ''}
        </div>
    `;
}

function renderKnockout() {
    document.getElementById('round32Container').innerHTML = state.knockout.round32.map((match, idx) => renderKnockoutMatch(match, 'round32', idx)).join('');
    document.getElementById('round16Container').innerHTML = state.knockout.round16.map((match, idx) => renderKnockoutMatch(match, 'round16', idx)).join('');
    document.getElementById('quarterContainer').innerHTML = state.knockout.quarter.map((match, idx) => renderKnockoutMatch(match, 'quarter', idx)).join('');
    document.getElementById('semiContainer').innerHTML = state.knockout.semi.map((match, idx) => renderKnockoutMatch(match, 'semi', idx)).join('');
    document.getElementById('finalContainer').innerHTML = renderKnockoutMatch(state.knockout.final, 'final', 0);
    document.getElementById('thirdPlaceContainer').innerHTML = renderKnockoutMatch(state.knockout.thirdPlace, 'thirdPlace', 0);
}

function renderBestThirdPlaces() {
    const container = document.getElementById('bestThirdPlaceContainer');
    const thirdPlaces = getAllThirdPlaces();

    container.innerHTML = `
        <section class="card">
            <div class="card-header">
                <h2 class="card-title">
                    <span class="badge">3</span>
                    Najbolje treceplasirane momcadi
                </h2>
            </div>
            <div class="table-wrapper">
                <table>
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>Grupa</th>
                            <th>Momcad</th>
                            <th class="center">U</th>
                            <th class="center">Bod</th>
                            <th class="center">GR</th>
                            <th class="center">DG</th>
                            <th class="center">Fair play</th>
                            <th class="center">FIFA ranking</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${thirdPlaces.map((row, index) => {
                            const qualified = index < 8 && row.played === 3;
                            const pending = row.played < 3;
                            return `
                                <tr class="${pending ? 'pending' : qualified ? 'qualified' : 'eliminated'}">
                                    <td class="rank ${qualified ? 'qualified' : ''}">${index + 1}</td>
                                    <td>${row.group}</td>
                                    <td class="bold">${escapeHtml(row.team)}</td>
                                    <td class="center text-slate">${row.played}</td>
                                    <td class="center bold">${row.points}</td>
                                    <td class="center ${row.goalDiff >= 0 ? 'text-green' : 'text-red'}">${row.goalDiff >= 0 ? '+' : ''}${row.goalDiff}</td>
                                    <td class="center">${row.goalsFor}</td>
                                    <td class="center">${row.fairPlay}</td>
                                    <td class="center">${row.fifaRanking}</td>
                                    <td>${pending ? 'Ceka rezultate' : qualified ? 'Prolazi' : 'Ispada'}</td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        </section>
    `;
}

function renderTournamentResults() {
    const container = document.getElementById('tournamentResultsContainer');
    const final = state.knockout.final;
    const thirdPlace = state.knockout.thirdPlace;
    const champion = resolveWinner(final);
    const runnerUp = getLoser(final);
    const bronze = resolveWinner(thirdPlace);
    const fourth = getLoser(thirdPlace);

    if (!champion || !runnerUp || !bronze || !fourth) {
        container.innerHTML = '';
        return;
    }

    container.innerHTML = `
        <section class="results-card">
            <h2 class="results-title">Rezultati turnira</h2>
            <div class="results-grid">
                <div><span class="medal">🥇</span><strong>Champion:</strong> ${escapeHtml(champion)}</div>
                <div><span class="medal">🥈</span><strong>Runner-up:</strong> ${escapeHtml(runnerUp)}</div>
                <div><span class="medal">🥉</span><strong>Third place:</strong> ${escapeHtml(bronze)}</div>
                <div><span class="medal">4.</span><strong>Cetvrto mjesto:</strong> ${escapeHtml(fourth)}</div>
            </div>
        </section>
    `;
}

function escapeHtml(value) {
    const str = String(value || '');
    return str.replace(/[&<>"']/g, char => {
        return {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[char];
    });
}

function setPendingTeamName(group, index, value) {
    if (!pendingNames[group]) {
        pendingNames[group] = [...state.groups[group].teams];
    }
    pendingNames[group][index] = value;
}

function toggleGroupEdit(group) {
    if (editingGroups[group]) {
        editingGroups[group] = false;
        delete pendingNames[group];
    } else {
        editingGroups[group] = true;
        pendingNames[group] = [...state.groups[group].teams];
    }
    renderGroups();
}

function saveGroupEdit(group) {
    const oldNames = [...state.groups[group].teams];
    const names = pendingNames[group].map((name, index) => {
        const trimmed = String(name || '').trim();
        return trimmed || DEFAULT_GROUPS[group][index];
    });
    const renamedTeams = oldNames.reduce((acc, oldName, index) => {
        acc[oldName] = names[index];
        return acc;
    }, {});

    state.groups[group].teams = names;
    state.groups[group].matches.forEach(match => {
        match.team1 = renamedTeams[match.team1] || match.team1;
        match.team2 = renamedTeams[match.team2] || match.team2;
    });
    editingGroups[group] = false;
    delete pendingNames[group];
    saveState();
    updateKnockoutBrackets();
    renderGroups();
    renderBestThirdPlaces();
    renderKnockout();
    renderTournamentResults();
}

function cancelGroupEdit(group) {
    editingGroups[group] = false;
    delete pendingNames[group];
    renderGroups();
}

function handleGroupsContainerClick(event) {
    const button = event.target.closest('button');
    if (!button) return;

    const action = button.dataset.action;
    const group = button.dataset.group;

    if (!action || !group) return;

    if (action === 'toggle-edit') {
        toggleGroupEdit(group);
        return;
    }

    if (action === 'save-edit') {
        saveGroupEdit(group);
        return;
    }

    if (action === 'cancel-edit') {
        cancelGroupEdit(group);
        return;
    }
}

function handleGroupsContainerInput(event) {
    const input = event.target;
    if (!input.matches('.team-input') && !input.matches('.score-input')) return;

    if (input.matches('.team-input')) {
        const group = input.dataset.group;
        const index = Number(input.dataset.teamIdx);
        setPendingTeamName(group, index, input.value);
        return;
    }

    if (input.matches('.score-input') && input.dataset.group) {
        scheduleScoreUpdate(input);
    }
}

function handleGroupsContainerChange(event) {
    const input = event.target;
    if (!input.matches('.score-input') || !input.dataset.group) return;
    updateScore(input);
}

function handleKnockoutInput(event) {
    const input = event.target;
    if (!input.matches('.score-input') || !input.dataset.stage) return;
    scheduleScoreUpdate(input);
}

function handleKnockoutChange(event) {
    const target = event.target;
    if (target.matches('.score-input') && target.dataset.stage) {
        updateScore(target);
        return;
    }

    if (target.matches('.penalty-select') && target.dataset.stage) {
        updatePenaltyWinner(target);
    }
}

function scheduleScoreUpdate(input) {
    clearTimeout(scoreInputTimer);
    scoreInputTimer = setTimeout(() => updateScore(input), 220);
}

function updateScore(input) {
    const value = input.value === '' ? null : normalizeScore(input.value);
    if (input.value !== '' && value === null) {
        input.value = '';
        return;
    }

    if (input.dataset.group) {
        const group = input.dataset.group;
        const matchIndex = Number(input.dataset.match);
        const team = input.dataset.team;
        const match = state.groups[group].matches[matchIndex];

        if (!match) return;
        match[team === '1' ? 'score1' : 'score2'] = value;
        calculateStandings(group);
        saveState();
        updateKnockoutBrackets();
        renderGroups();
        renderBestThirdPlaces();
        renderKnockout();
        renderTournamentResults();
        return;
    }

    const stage = input.dataset.stage;
    const index = Number(input.dataset.index);
    const team = input.dataset.team;
    const target = stage === 'final' || stage === 'thirdPlace'
        ? state.knockout[stage]
        : state.knockout[stage][index];

    if (!target) return;
    target[team === '1' ? 'score1' : 'score2'] = value;
    if (!isDrawnKnockoutMatch(target)) {
        target.penaltyWinner = null;
    }
    saveState();
    updateKnockoutBrackets();
    renderKnockout();
    renderTournamentResults();
}

function updatePenaltyWinner(input) {
    const stage = input.dataset.stage;
    const index = Number(input.dataset.index);
    const target = stage === 'final' || stage === 'thirdPlace'
        ? state.knockout[stage]
        : state.knockout[stage][index];

    if (!target || !isDrawnKnockoutMatch(target)) return;
    target.penaltyWinner = input.value === target.team1 || input.value === target.team2 ? input.value : null;
    saveState();
    updateKnockoutBrackets();
    renderKnockout();
    renderTournamentResults();
}

function handleTabClick(event) {
    const button = event.currentTarget;
    const phase = button.dataset.phase;
    if (!phase) return;

    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
        btn.setAttribute('aria-selected', 'false');
    });
    button.classList.add('active');
    button.setAttribute('aria-selected', 'true');

    document.querySelectorAll('.phase-content').forEach(content => content.classList.remove('active'));
    document.getElementById(`${phase}Phase`).classList.add('active');
}

function handleReset() {
    const dialog = document.getElementById('resetDialog');
    if (dialog?.showModal) {
        dialog.showModal();
        return;
    }
    resetState();
}

function resetState() {
    localStorage.removeItem(STORAGE_KEY);
    state = createInitialState();
    Object.keys(editingGroups).forEach(key => delete editingGroups[key]);
    Object.keys(pendingNames).forEach(key => delete pendingNames[key]);
    saveState();
    init();
}

function exportState() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'worldcup2026-state.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

function handleFileImport(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
        try {
            const parsed = JSON.parse(reader.result);
            if (!isValidState(parsed)) throw new Error('Invalid format');
            state = { groups: {}, knockout: normalizeKnockout(parsed.knockout) };
            GROUP_LABELS.forEach(label => {
                state.groups[label] = normalizeGroup(label, parsed.groups[label] || {});
            });
            Object.keys(editingGroups).forEach(key => delete editingGroups[key]);
            Object.keys(pendingNames).forEach(key => delete pendingNames[key]);
            saveState();
            init();
            alert('Stanje je uspješno učitano.');
        } catch (error) {
            console.error(error);
            alert('Nevažeći JSON ili format.');
        }
    };
    reader.readAsText(file);
    event.target.value = '';
}

function attachEventListeners() {
    document.getElementById('groupsContainer').addEventListener('click', handleGroupsContainerClick);
    document.getElementById('groupsContainer').addEventListener('input', handleGroupsContainerInput);
    document.getElementById('groupsContainer').addEventListener('change', handleGroupsContainerChange);

    document.getElementById('knockoutPhase').addEventListener('input', handleKnockoutInput);
    document.getElementById('knockoutPhase').addEventListener('change', handleKnockoutChange);

    document.querySelectorAll('.tab-btn').forEach(button => {
        button.addEventListener('click', handleTabClick);
        button.setAttribute('aria-selected', button.classList.contains('active') ? 'true' : 'false');
    });

    document.getElementById('resetBtn').addEventListener('click', handleReset);
    document.getElementById('confirmResetBtn').addEventListener('click', () => {
        document.getElementById('resetDialog').close();
        resetState();
    });
    document.getElementById('exportBtn').addEventListener('click', exportState);
    document.getElementById('importBtn').addEventListener('click', () => document.getElementById('importFile').click());
    document.getElementById('importFile').addEventListener('change', handleFileImport);
}

function init() {
    loadState();
    GROUP_LABELS.forEach(label => calculateStandings(label));
    updateKnockoutBrackets();
    renderGroups();
    renderBestThirdPlaces();
    renderKnockout();
    renderTournamentResults();
}

attachEventListeners();
init();
