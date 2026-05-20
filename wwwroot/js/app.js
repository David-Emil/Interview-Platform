/* ═══════════════════════════════════════════════════════════════════
   InterviewAI  –  Main Application Script
   ═══════════════════════════════════════════════════════════════════ */

// ── State ────────────────────────────────────────────────────────────
const state = {
  candidates: [],
  sessions:   [],
  stats:      null,
  currentSession:     null,
  currentQuestionIdx: 0,
  questions:          [],
  roomId:             null,
  newSessionRoomId:   null,
  localStream:        null,
  mediaRecorder:      null,
  recordedChunks:     [],
  isRecording:        false,
  answerRecorder:     null,
  answerChunks:       [],
  isRecordingAnswer:  false,
  micOn: true, camOn: true,
  peerConnection:     null,
  peerTargetId:       null,   // connectionId of the remote candidate
  signalR:            null,
  candidateFilter:    '',
  candidateStatus:    '',
};

// ── Avatar color palette ─────────────────────────────────────────────
const AVATAR_COLORS = [
  'linear-gradient(135deg,#6c63ff,#a78bfa)',
  'linear-gradient(135deg,#3b82f6,#60a5fa)',
  'linear-gradient(135deg,#22c55e,#4ade80)',
  'linear-gradient(135deg,#f59e0b,#fbbf24)',
  'linear-gradient(135deg,#ef4444,#f87171)',
  'linear-gradient(135deg,#ec4899,#f472b6)',
  'linear-gradient(135deg,#14b8a6,#2dd4bf)',
];
function avatarColor(str) {
  let h = 0;
  for (let c of str) h = (h * 31 + c.charCodeAt(0)) & 0xffffffff;
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
}
function initials(name) {
  return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();
}

// ── API helpers ───────────────────────────────────────────────────────
async function api(method, path, body, isForm = false) {
  const opts = { method, headers: {} };
  if (body) {
    if (isForm) {
      opts.body = body;
    } else {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
  }
  const r = await fetch('/api' + path, opts);
  if (!r.ok) {
    const t = await r.text().catch(() => r.statusText);
    throw new Error(t || r.statusText);
  }
  const ct = r.headers.get('Content-Type') || '';
  return ct.includes('json') ? r.json() : r.text();
}

// ── Toast notifications ───────────────────────────────────────────────
function toast(title, msg = '', type = 'info') {
  const icons = { info: 'ℹ️', success: '✅', warning: '⚠️', danger: '❌' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span class="toast-icon">${icons[type]||'ℹ️'}</span>
    <div class="toast-body"><div class="toast-title">${title}</div>${msg ? `<div class="toast-msg">${msg}</div>` : ''}</div>`;
  el.onclick = () => dismissToast(el);
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => dismissToast(el), 4500);
}
function dismissToast(el) {
  el.classList.add('out');
  setTimeout(() => el.remove(), 280);
}

// ── Page routing ──────────────────────────────────────────────────────
function navigate(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const pg = document.getElementById(`page-${page}`);
  if (pg) pg.classList.add('active');
  const nav = document.querySelector(`[data-page="${page}"]`);
  if (nav) nav.classList.add('active');

  if (page === 'dashboard') loadDashboard();
  if (page === 'candidates') loadCandidates();
  if (page === 'sessions') loadSessions();
  if (page === 'schedule') loadScheduleForm();
  if (page === 'analytics') loadAnalytics();
}

document.querySelectorAll('.nav-item').forEach(el => {
  el.addEventListener('click', e => { e.preventDefault(); navigate(el.dataset.page); });
});

// ── Dashboard ─────────────────────────────────────────────────────────
async function loadDashboard() {
  const data = await api('GET', '/stats').catch(() => null);
  if (!data) return;
  state.stats = data;

  // Stat cards
  const grid = document.getElementById('statsGrid');
  grid.innerHTML = `
    ${statCard('Total Candidates', data.totalCandidates, '#6c63ff', `<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a7 7 0 0114 0v2"/><circle cx="19" cy="8" r="3"/><path d="M22 21v-1a5 5 0 00-6-4.9"/>`)}
    ${statCard('Interviews', data.totalSessions, '#3b82f6', `<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>`)}
    ${statCard('Live Now', data.liveSessions, '#22c55e', `<path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 014.69 9.5"/>`)}
    ${statCard('Avg Score', (data.avgScore || 0) + '%', '#f59e0b', `<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>`)}
  `;

  // Recent sessions
  const sessions = document.getElementById('recentSessions');
  if (!data.recentSessions?.length) {
    sessions.innerHTML = `<p class="empty-state">No interviews yet. Schedule one to get started.</p>`;
  } else {
    sessions.innerHTML = data.recentSessions.map(s => {
      const name  = s.candidateName ?? s.CandidateName ?? 'Unknown';
      const role  = s.jobRole       ?? s.JobRole ?? '';
      const st    = s.status        ?? s.Status ?? '';
      const sc    = s.overallScore  ?? s.OverallScore;
      const sid   = s.id            ?? s.Id;
      return `<div class="session-item" onclick="openSessionRoom(${sid})">
        <div class="session-avatar" style="background:${avatarColor(name)}">${initials(name)}</div>
        <div class="session-info">
          <div class="session-name">${name}</div>
          <div class="session-role">${role}</div>
        </div>
        <div class="session-meta">
          <span class="badge badge-${st.toLowerCase()}">${st}</span>
          ${sc != null ? `<span style="font-size:.78rem;color:var(--text3)">${sc}/100</span>` : ''}
        </div>
      </div>`;
    }).join('');
  }

  // Pipeline chart
  const pipeline = document.getElementById('pipelineChart');
  const maxCount = Math.max(1, ...data.statusDist.map(d => d.count));
  const colors = { Pending:'#9199b1', Invited:'#3b82f6', Interviewing:'#22c55e', Scored:'#6c63ff', Hired:'#22c55e', Rejected:'#ef4444' };
  pipeline.innerHTML = `<div class="pipeline-bars">${
    data.statusDist.map(d => `
      <div class="pipeline-row">
        <span class="pipeline-label">${d.status}</span>
        <div class="pipeline-bar-wrap">
          <div class="pipeline-bar-fill" style="width:${Math.max(10,(d.count/maxCount*100)).toFixed(0)}%;background:${colors[d.status]||'var(--accent)'};color:#fff">
            ${d.count}
          </div>
        </div>
        <span class="pipeline-count">${d.count}</span>
      </div>`).join('')
  }</div>`;
}

function statCard(label, value, color, svgPath) {
  return `<div class="stat-card">
    <div class="stat-icon" style="background:${color}22;color:${color}">
      <svg viewBox="0 0 24 24">${svgPath}</svg>
    </div>
    <div class="stat-value">${value}</div>
    <div class="stat-label">${label}</div>
    <div class="stat-glow" style="background:${color}"></div>
  </div>`;
}

// ── Candidates page ───────────────────────────────────────────────────
async function loadCandidates() {
  const params = new URLSearchParams();
  if (state.candidateStatus) params.set('status', state.candidateStatus);
  if (state.candidateFilter) params.set('search', state.candidateFilter);
  const data = await api('GET', `/candidates?${params}`).catch(() => []);
  state.candidates = data;
  renderCandidates();
}

function renderCandidates() {
  const grid = document.getElementById('candidatesTable');
  if (!state.candidates.length) {
    grid.innerHTML = `<div style="grid-column:1/-1"><p class="empty-state">No candidates found. Upload a CV to get started.</p></div>`;
    return;
  }
  grid.innerHTML = state.candidates.map(c => `
    <div class="candidate-card" onclick="showCandidateDetails(${c.id})">
      <div class="candidate-card-header">
        <div class="cand-avatar" style="background:${avatarColor(c.fullName)}">${initials(c.fullName)}</div>
        <div>
          <div class="cand-name">${c.fullName}</div>
          <div class="cand-email">${c.email}</div>
        </div>
      </div>
      <div class="candidate-card-body">
        <span class="badge badge-${c.status.toLowerCase()}">${c.status}</span>
        <span class="cand-date">${formatDate(c.uploadedAt)}</span>
      </div>
      <div class="candidate-actions">
        <button class="action-btn" onclick="event.stopPropagation();scheduleFor(${c.id})">Schedule</button>
        <button class="action-btn" onclick="event.stopPropagation();updateStatus(${c.id},'Hired')">Hire</button>
        <button class="action-btn danger" onclick="event.stopPropagation();deleteCandidate(${c.id})">Delete</button>
      </div>
    </div>`).join('');
}

function filterCandidates() {
  state.candidateFilter = document.getElementById('candidateSearch').value;
  loadCandidates();
}

document.querySelectorAll('.filter-pills').forEach(container => {
  container.addEventListener('click', e => {
    const pill = e.target.closest('.pill');
    if (!pill) return;
    container.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    state.candidateStatus = pill.dataset.status;
    loadCandidates();
  });
});

async function updateStatus(id, status) {
  await api('PUT', `/candidates/${id}/status`, { status }).catch(() => {});
  toast('Status updated', `Candidate marked as ${status}`, 'success');
  loadCandidates();
}

async function deleteCandidate(id) {
  if (!confirm('Delete this candidate and all their data?')) return;
  await api('DELETE', `/candidates/${id}`).catch(() => {});
  toast('Deleted', 'Candidate removed.', 'warning');
  loadCandidates();
}

// ── Candidate Detail Modal ────────────────────────────────────────────
async function showCandidateDetails(id) {
  const c = await api('GET', `/candidates/${id}`).catch(() => null);
  if (!c) return;
  document.getElementById('candidateModalName').textContent = c.fullName;
  const body = document.getElementById('candidateModalBody');
  body.innerHTML = `<div class="cand-modal-grid">
    <div class="info-section">
      <h3>Profile</h3>
      <div class="info-row"><span class="info-label">Email</span><span class="info-value">${c.email}</span></div>
      <div class="info-row"><span class="info-label">Phone</span><span class="info-value">${c.phone || '—'}</span></div>
      <div class="info-row"><span class="info-label">Status</span><span class="badge badge-${c.status.toLowerCase()}">${c.status}</span></div>
      <div class="info-row"><span class="info-label">Applied</span><span class="info-value">${formatDate(c.uploadedAt)}</span></div>
      <div style="margin-top:16px">
        <h3>Actions</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
          <button class="btn-primary" style="font-size:.8rem;padding:7px 12px" onclick="scheduleFor(${c.id});hideCandidateModal()">Schedule Interview</button>
          <button class="btn-secondary" style="font-size:.8rem;padding:7px 12px" onclick="updateStatus(${c.id},'Hired');hideCandidateModal()">Mark Hired</button>
          <button class="btn-ghost" style="font-size:.8rem;padding:7px 12px" onclick="updateStatus(${c.id},'Rejected');hideCandidateModal()">Reject</button>
        </div>
      </div>
    </div>
    <div class="info-section">
      <h3>Interview Sessions (${c.sessions?.length || 0})</h3>
      ${c.sessions?.length ? c.sessions.map(s => {
        const sRoomId = s.roomId || s.RoomId || '';
        const cls = s.overallScore >= 70 ? 'high' : s.overallScore >= 50 ? 'mid' : s.overallScore != null ? 'low' : '';
        const st  = s.status || s.Status || '';
        const sc  = s.overallScore ?? s.OverallScore;
        const sid = s.id ?? s.Id;
        return `<div class="session-score-row">
          <div style="cursor:pointer;flex:1" onclick="openSessionRoom(${sid});hideCandidateModal()">
            <div style="font-size:.85rem;font-weight:600">${s.jobRole || s.JobRole || ''}</div>
            <span class="badge badge-${st.toLowerCase()}" style="margin-top:4px">${st}</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            <button class="btn-ghost" style="font-size:.72rem;padding:4px 8px" onclick="showShareForRoom('${sRoomId}')">Share</button>
            <div class="session-score-val ${cls}">${sc != null ? sc+'%' : '—'}</div>
          </div>
        </div>`;
      }).join('') : '<p class="empty-state" style="padding:20px 0">No interviews scheduled yet.</p>'}
    </div>
  </div>`;
  document.getElementById('candidateModal').classList.add('open');
}
function hideCandidateModal() { document.getElementById('candidateModal').classList.remove('open'); }

// ── Sessions page ─────────────────────────────────────────────────────
async function loadSessions() {
  const data = await api('GET', '/sessions').catch(() => []);
  state.sessions = data;
  const container = document.getElementById('sessionsTable');
  if (!data.length) { container.innerHTML = `<p class="empty-state">No sessions yet. Schedule an interview first.</p>`; return; }
  container.innerHTML = data.map(s => {
    const sc  = s.overallScore ?? s.OverallScore;
    const st  = s.status       ?? s.Status ?? '';
    const rid = s.roomId       ?? s.RoomId ?? '';
    const sid = s.id           ?? s.Id;
    const cand = s.candidate   ?? s.Candidate ?? {};
    const name = cand.fullName ?? cand.FullName ?? 'Unknown';
    const role = s.jobRole     ?? s.JobRole ?? '';
    const date = s.scheduledAt ?? s.ScheduledAt;
    const cls  = sc >= 70 ? 'high' : sc >= 50 ? 'mid' : sc != null ? 'low' : 'none';
    return `<div class="session-row" onclick="openSessionRoom(${sid})">
      <div>
        <div class="session-row-name">${name}</div>
        <div class="session-row-role">${role}</div>
      </div>
      <span class="badge badge-${st.toLowerCase()}">${st}</span>
      <div class="score-ring ${cls}">${sc != null ? sc : '—'}</div>
      <span style="font-size:.78rem;color:var(--text3)">${formatDate(date)}</span>
      <div style="display:flex;gap:6px" onclick="event.stopPropagation()">
        <button class="btn-ghost" style="font-size:.75rem;padding:5px 10px" onclick="showShareForRoom('${rid}','${name}','${role}')" title="Copy candidate invite link">
          <svg viewBox="0 0 24 24" width="13" height="13" style="stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;vertical-align:middle"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
          Share
        </button>
        <button class="btn-primary" style="font-size:.78rem;padding:6px 12px"
          onclick="openInterviewRoom('${rid}')">Open Room</button>
      </div>
    </div>`;
  }).join('');
}

function showShareForRoom(roomId, candidateName, jobRole) {
  // Temporarily set state.roomId so showShareModal works
  const prev = state.roomId;
  state.roomId = roomId;
  // Populate modal with context
  const url = getCandidateUrl(roomId);
  document.getElementById('shareModalUrl').value  = url;
  document.getElementById('shareModalCode').textContent = roomId;
  document.getElementById('shareBaseUrl').textContent   = `${location.origin}/room/`;
  document.getElementById('shareModal').classList.add('open');
  // Restore prev if room modal not open
  if (!document.getElementById('roomModal').classList.contains('open')) state.roomId = prev;
}

// ── Schedule page ─────────────────────────────────────────────────────
async function loadScheduleForm() {
  const candidates = await api('GET', '/candidates').catch(() => []);
  const sel = document.getElementById('schedCandidateId');
  sel.innerHTML = `<option value="">Select a candidate…</option>` +
    candidates.map(c => `<option value="${c.id}">${c.fullName} — ${c.email}</option>`).join('');

  // Default to now + 1h
  const dt = new Date(Date.now() + 3600000);
  document.getElementById('schedDateTime').value = dt.toISOString().slice(0,16);
  document.getElementById('schedResult').style.display = 'none';
}

function scheduleFor(candidateId) {
  navigate('schedule');
  setTimeout(() => {
    document.getElementById('schedCandidateId').value = candidateId;
  }, 100);
}

async function createSession() {
  const candidateId = parseInt(document.getElementById('schedCandidateId').value);
  const jobRole = document.getElementById('schedJobRole').value.trim();
  const dt = document.getElementById('schedDateTime').value;
  if (!candidateId || !jobRole || !dt) { toast('Missing fields', 'Please fill in all fields.', 'warning'); return; }

  const btn = document.querySelector('.schedule-form .btn-primary');
  btn.disabled = true; btn.textContent = 'Generating AI Questions…';

  try {
    const result = await api('POST', '/sessions', { candidateId, jobRole, scheduledAt: new Date(dt).toISOString() });
    state.newSessionRoomId = result.roomId || result.RoomId;

    // Populate result card
    const qCount = result.questionsGenerated || result.QuestionsGenerated || 0;
    document.getElementById('schedResultText').textContent =
      `Session created for ${jobRole}. ${qCount} AI-generated questions are ready.`;

    // Populate invite link
    const url = getCandidateUrl(state.newSessionRoomId);
    document.getElementById('inviteUrl').value = url;
    document.getElementById('inviteRoomCode').textContent = state.newSessionRoomId;

    document.getElementById('schedResult').style.display = 'block';
    document.getElementById('schedResult').scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    toast('Session Created!', `${qCount} questions generated. Copy the invite link to send to the candidate.`, 'success');
  } catch (e) {
    toast('Error', e.message, 'danger');
  } finally {
    btn.disabled = false; btn.textContent = 'Generate Questions & Schedule';
  }
}

function openRoom(roomId) {
  if (!roomId && state.newSessionRoomId) roomId = state.newSessionRoomId;
  if (roomId) openInterviewRoom(roomId);
}

// ── Analytics page ────────────────────────────────────────────────────
async function loadAnalytics() {
  const data = await api('GET', '/stats').catch(() => null);
  if (!data) return;
  const container = document.getElementById('analyticsContent');

  const topScorers = (data.recentSessions || [])
    .filter(s => s.overallScore != null)
    .sort((a, b) => b.overallScore - a.overallScore)
    .slice(0, 5);

  const maxScore = Math.max(1, ...data.scoreDist.map(d => d.count));

  container.innerHTML = `<div class="analytics-grid">
    <div class="card">
      <div class="card-header"><h2>Score Distribution</h2></div>
      <div class="score-dist">
        ${data.scoreDist.length ? data.scoreDist.map(d => `
          <div class="score-bar-row">
            <span class="score-bar-label">${d.range}</span>
            <div class="score-bar-bg">
              <div class="score-bar-fill" style="width:${(d.count/maxScore*100).toFixed(0)}%"></div>
            </div>
            <span class="score-bar-cnt">${d.count}</span>
          </div>`).join('') : '<p class="empty-state">No scored sessions yet.</p>'}
      </div>
    </div>
    <div class="card">
      <div class="card-header"><h2>Top Performers</h2></div>
      <div class="top-list">
        ${topScorers.length ? topScorers.map((s, i) => `
          <div class="top-item">
            <span class="top-rank">#${i+1}</span>
            <div class="top-info">
              <div class="top-name">${s.candidateName}</div>
              <div class="top-role">${s.jobRole}</div>
            </div>
            <span class="top-score" style="color:${s.overallScore>=70?'var(--green)':s.overallScore>=50?'var(--yellow)':'var(--red)'}">${s.overallScore}</span>
          </div>`).join('') : '<p class="empty-state">No scored candidates yet.</p>'}
      </div>
    </div>
    <div class="card">
      <div class="card-header"><h2>Overview</h2></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:8px">
        ${miniStat('Total', data.totalCandidates, 'Candidates', 'var(--accent)')}
        ${miniStat('Avg Score', (data.avgScore||0)+'%', 'Across all sessions', 'var(--yellow)')}
        ${miniStat('Completed', data.completedSessions, 'Sessions', 'var(--green)')}
        ${miniStat('Live', data.liveSessions, 'Right now', 'var(--blue)')}
      </div>
    </div>
    <div class="card">
      <div class="card-header"><h2>Pipeline Status</h2></div>
      <div class="pipeline-bars" style="margin-top:8px">
        ${(data.statusDist || []).map(d => {
          const total = data.statusDist.reduce((s,x)=>s+x.count,0)||1;
          const colors = {Pending:'#9199b1',Invited:'#3b82f6',Scoring:'#f59e0b',Scored:'#6c63ff',Hired:'#22c55e',Rejected:'#ef4444'};
          return `<div class="pipeline-row">
            <span class="pipeline-label">${d.status}</span>
            <div class="pipeline-bar-wrap">
              <div class="pipeline-bar-fill" style="width:${Math.max(10,(d.count/total*100)).toFixed(0)}%;background:${colors[d.status]||'var(--accent)'};color:#fff">${d.count}</div>
            </div></div>`;
        }).join('')}
      </div>
    </div>
  </div>`;
}
function miniStat(label, val, sub, color) {
  return `<div style="padding:14px;background:var(--bg3);border:1px solid var(--border);border-radius:var(--radius-sm)">
    <div style="font-size:1.6rem;font-family:var(--font-display);font-weight:800;color:${color};letter-spacing:-.03em">${val}</div>
    <div style="font-size:.82rem;font-weight:600;margin-top:2px">${label}</div>
    <div style="font-size:.75rem;color:var(--text3);margin-top:1px">${sub}</div>
  </div>`;
}

// ── Upload CV Modal ───────────────────────────────────────────────────
function showUploadModal() { document.getElementById('uploadModal').classList.add('open'); }
function hideUploadModal() {
  document.getElementById('uploadModal').classList.remove('open');
  document.getElementById('uploadForm').reset();
  document.getElementById('dropzoneFilename').textContent = '';
}

document.getElementById('cvFileInput').addEventListener('change', e => {
  const f = e.target.files[0];
  document.getElementById('dropzoneFilename').textContent = f ? `📄 ${f.name}` : '';
});

// Drag-and-drop
const dz = document.getElementById('dropzone');
dz.addEventListener('dragover', e => { e.preventDefault(); dz.style.borderColor='var(--accent)'; });
dz.addEventListener('dragleave', () => dz.style.borderColor='');
dz.addEventListener('drop', e => {
  e.preventDefault(); dz.style.borderColor='';
  const f = e.dataTransfer.files[0];
  if (f) {
    const dt = new DataTransfer(); dt.items.add(f);
    document.getElementById('cvFileInput').files = dt.files;
    document.getElementById('dropzoneFilename').textContent = `📄 ${f.name}`;
  }
});

async function submitUpload(e) {
  e.preventDefault();
  const form = e.target;
  const btn = document.getElementById('uploadBtn');
  btn.disabled = true; btn.textContent = 'Uploading…';
  const fd = new FormData(form);
  try {
    const result = await api('POST', '/candidates/upload', fd, true);
    toast('Candidate Added!', `${result.fullName} is now in the pipeline.`, 'success');
    hideUploadModal();
    if (document.getElementById('page-candidates').classList.contains('active')) loadCandidates();
    if (document.getElementById('page-dashboard').classList.contains('active')) loadDashboard();
  } catch (err) {
    toast('Upload Failed', err.message, 'danger');
  } finally {
    btn.disabled = false; btn.textContent = 'Upload & Save';
  }
}

function closeModal(e) {
  if (!e.target.classList.contains('modal-overlay')) return;
  hideUploadModal();
  hideCandidateModal();
  hideShareModal();
}

// ── Interview Room ────────────────────────────────────────────────────
async function openSessionRoom(sessionId) {
  toast('Loading room…', '', 'info');
  const s = await api('GET', `/sessions/${sessionId}`).catch(err => {
    toast('Failed to load session', err.message, 'danger'); return null;
  });
  if (!s) return;
  openInterviewRoom(s.roomId || s.RoomId, s);
}

async function openInterviewRoom(roomId, sessionData = null) {
  if (!roomId) { toast('Invalid room ID', '', 'danger'); return; }
  if (!sessionData) {
    sessionData = await api('GET', `/sessions/room/${roomId}`).catch(() => null);
  }
  if (!sessionData) {
    toast('Room not found', `No session with room code "${roomId}". Check the room ID.`, 'danger');
    return;
  }

  // Normalize keys (handle both camelCase and PascalCase from API)
  const norm = (o) => {
    if (!o || typeof o !== 'object') return o;
    const n = {};
    for (const k of Object.keys(o)) n[k.charAt(0).toLowerCase() + k.slice(1)] = o[k];
    return n;
  };
  sessionData = norm(sessionData);
  sessionData.questions = (sessionData.questions || []).map(norm);
  sessionData.chatMessages = (sessionData.chatMessages || []).map(norm);

  state.currentSession   = sessionData;
  state.roomId           = roomId;
  state.questions        = sessionData.questions || [];
  state.currentQuestionIdx = 0;

  document.getElementById('roomModal').classList.add('open');
  document.getElementById('roomIdBadge').textContent = roomId;

  updateRoomStatus(sessionData.status);
  renderQuestion();
  renderAllQuestions();
  renderTranscripts();

  // IMPORTANT: set up media FIRST so local tracks are ready before WebRTC offer
  await setupMedia();
  await connectSignalR();

  if (sessionData.status === 'Completed') {
    document.getElementById('scoreBtn').style.display = 'none';
  } else {
    document.getElementById('scoreBtn').style.display = 'flex';
  }
}

function closeRoom() {
  document.getElementById('roomModal').classList.remove('open');
  teardownMedia();
  if (state.signalR) { state.signalR.stop(); state.signalR = null; }
}
function closeRoomModal(e) { if (e.target.classList.contains('room-overlay')) closeRoom(); }

function updateRoomStatus(status) {
  const dot  = document.getElementById('roomStatusDot');
  const text = document.getElementById('roomStatusText');
  dot.className = 'room-status-dot' + (status === 'Live' ? ' live' : '');
  text.textContent = status;
}

// ── Questions ─────────────────────────────────────────────────────────
function renderQuestion() {
  const q   = state.questions[state.currentQuestionIdx];
  const box = document.getElementById('currentQuestion');
  if (!q) { box.innerHTML = '<p class="empty-state">No questions loaded.</p>'; return; }

  const catColors = { Technical:'#3b82f6', Behavioral:'#22c55e', Situational:'#f59e0b', HR:'#6c63ff' };
  const col = catColors[q.category] || 'var(--accent)';
  box.innerHTML = `
    <span class="q-category" style="background:${col}22;color:${col}">${q.category}</span>
    <div class="q-text">Q${state.currentQuestionIdx + 1}. ${q.questionText}</div>
    ${q.score != null ? `<div class="q-answer"><strong>Score: ${q.score}/10</strong>${q.aiFeedback || ''}</div>` : ''}
    ${(q.transcribedAnswer || q.candidateAnswer) ? `<div class="q-answer"><strong>Answer (Transcript)</strong>${q.transcribedAnswer || q.candidateAnswer}</div>` : ''}
  `;

  const total = state.questions.length;
  document.getElementById('qProgress').textContent = `${state.currentQuestionIdx + 1} / ${total}`;
  document.getElementById('progressFill').style.width = `${((state.currentQuestionIdx + 1) / total) * 100}%`;
  renderAllQuestions();
}

function renderAllQuestions() {
  const list = document.getElementById('allQuestions');
  list.innerHTML = state.questions.map((q, i) => `
    <div class="question-list-item ${i === state.currentQuestionIdx ? 'current' : ''} ${q.candidateAnswer || q.transcribedAnswer ? 'answered' : ''}"
         onclick="jumpToQuestion(${i})">
      <span class="q-idx">${i+1}</span>
      <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${q.questionText}</span>
    </div>`).join('');
}

function jumpToQuestion(idx) {
  state.currentQuestionIdx = idx;
  renderQuestion();
  if (state.signalR) state.signalR.invoke('NextQuestion', state.roomId, idx).catch(() => {});
}
function nextQuestion() { if (state.currentQuestionIdx < state.questions.length - 1) { state.currentQuestionIdx++; renderQuestion(); } }
function prevQuestion() { if (state.currentQuestionIdx > 0) { state.currentQuestionIdx--; renderQuestion(); } }

function switchRoomTab(tab) {
  document.querySelectorAll('.room-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  document.querySelectorAll('.room-tab-content').forEach(c => c.classList.toggle('active', c.id === `tab-${tab}`));
}

// ── Answer Recording (speech-to-text) ─────────────────────────────────
async function recordAnswer() {
  const btn = document.getElementById('answerRecordBtn');
  if (state.isRecordingAnswer) {
    // Stop
    state.answerRecorder.stop();
    state.isRecordingAnswer = false;
    btn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2"/></svg> Record Answer`;
    btn.style.background = '';
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    state.answerChunks = [];
    state.answerRecorder = new MediaRecorder(stream);
    state.answerRecorder.ondataavailable = e => state.answerChunks.push(e.data);
    state.answerRecorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(state.answerChunks, { type: 'audio/webm' });
      await transcribeAnswer(blob);
    };
    state.answerRecorder.start();
    state.isRecordingAnswer = true;
    btn.innerHTML = `<span class="rec-dot" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--red);margin-right:4px;animation:pulse 1s infinite"></span> Stop Recording`;
    btn.style.background = 'var(--red-dim)';
    btn.style.color = 'var(--red)';
    toast('Recording…', 'Speak your answer. Click Stop when done.', 'info');
  } catch (e) {
    toast('Mic Error', 'Could not access microphone.', 'danger');
  }
}

async function transcribeAnswer(blob) {
  const q = state.questions[state.currentQuestionIdx];
  if (!q) return;
  toast('Transcribing…', 'AI is processing the audio…', 'info');
  const fd = new FormData();
  fd.append('questionId', q.id);
  fd.append('audio', blob, 'answer.webm');

  try {
    const result = await api('POST', `/sessions/${state.currentSession.id}/transcribe`, fd, true);
    q.transcribedAnswer = result.text;
    renderQuestion();
    renderTranscripts();
    toast('Transcribed!', result.text.substring(0, 80) + '…', 'success');
  } catch {
    toast('Transcription failed', 'Check your OpenAI API key.', 'danger');
  }
}

function renderTranscripts() {
  const container = document.getElementById('transcriptContent');
  const answered = state.questions.filter(q => q.transcribedAnswer || q.candidateAnswer);
  if (!answered.length) {
    container.innerHTML = '<p class="empty-state">Transcripts will appear here as answers are recorded via speech-to-text.</p>';
    return;
  }
  container.innerHTML = answered.map(q => `
    <div class="transcript-item">
      <div class="transcript-q">Q${q.orderIndex + 1}: ${q.questionText}</div>
      <div class="transcript-a">${q.transcribedAnswer || q.candidateAnswer}</div>
    </div>`).join('');
}

// ── AI Scoring ────────────────────────────────────────────────────────
async function scoreInterview() {
  const btn = document.getElementById('scoreBtn');
  btn.disabled = true; btn.textContent = 'Scoring…';
  try {
    const result = await api('POST', `/sessions/${state.currentSession.id}/score`);
    const score   = result.overall  ?? result.Overall;
    const summary = result.summary  ?? result.Summary ?? '';
    toast(`Score: ${score}/100`, summary.substring(0, 100), 'success');
    // Reload + normalize session
    const updated = await api('GET', `/sessions/${state.currentSession.id}`);
    const norm = (o) => { if (!o) return o; const n={}; for(const k of Object.keys(o)) n[k.charAt(0).toLowerCase()+k.slice(1)]=o[k]; return n; };
    state.questions = (updated.questions || updated.Questions || []).map(norm);
    renderQuestion();
    updateRoomStatus('Completed');
    btn.style.display = 'none';
  } catch (e) {
    toast('Scoring failed', e.message, 'danger');
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg> AI Score`;
  }
}

async function endInterview() {
  if (!confirm('End this interview session?')) return;
  if (state.signalR) await state.signalR.invoke('UpdateSessionStatus', state.roomId, 'Completed').catch(() => {});
  updateRoomStatus('Completed');
  document.getElementById('scoreBtn').style.display = 'flex';
  toast('Interview Ended', 'You can now run AI scoring.', 'info');
}

// ── Media (camera/mic/recording) ──────────────────────────────────────
async function setupMedia() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    state.localStream = stream;
    document.getElementById('localVideo').srcObject = stream;
  } catch {
    try {
      // fallback audio only
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      state.localStream = stream;
    } catch {
      toast('Camera unavailable', 'Running in audio-only mode.', 'warning');
    }
  }
}

function teardownMedia() {
  if (state.localStream) { state.localStream.getTracks().forEach(t => t.stop()); state.localStream = null; }
  if (state.mediaRecorder && state.isRecording) { state.mediaRecorder.stop(); state.isRecording = false; }
}

function toggleMic() {
  if (!state.localStream) return;
  const audio = state.localStream.getAudioTracks()[0];
  if (!audio) return;
  audio.enabled = !audio.enabled;
  state.micOn = audio.enabled;
  document.getElementById('micBtn').classList.toggle('off', !state.micOn);
}

function toggleCam() {
  if (!state.localStream) return;
  const video = state.localStream.getVideoTracks()[0];
  if (!video) return;
  video.enabled = !video.enabled;
  state.camOn = video.enabled;
  document.getElementById('camBtn').classList.toggle('off', !state.camOn);
}

function toggleRecord() {
  const btn = document.getElementById('recordBtn');
  const indicator = document.getElementById('recordingIndicator');
  if (state.isRecording) {
    state.mediaRecorder?.stop();
    state.isRecording = false;
    btn.classList.remove('recording');
    indicator.style.display = 'none';
    toast('Recording saved', 'The session has been recorded.', 'success');
  } else {
    if (!state.localStream) { toast('No stream', 'Start camera first.', 'warning'); return; }
    state.recordedChunks = [];
    try {
      state.mediaRecorder = new MediaRecorder(state.localStream);
      state.mediaRecorder.ondataavailable = e => state.recordedChunks.push(e.data);
      state.mediaRecorder.onstop = () => {
        const blob = new Blob(state.recordedChunks, { type: 'video/webm' });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a');
        a.href = url; a.download = `interview-${state.roomId}.webm`; a.click();
      };
      state.mediaRecorder.start();
      state.isRecording = true;
      btn.classList.add('recording');
      indicator.style.display = 'flex';
      toast('Recording started', 'Session is being recorded.', 'info');
    } catch { toast('Recording failed', '', 'danger'); }
  }
}

// ── SignalR ───────────────────────────────────────────────────────────
async function connectSignalR() {
  if (!state.roomId) return;
  try {
    const connection = new signalR.HubConnectionBuilder()
      .withUrl('/hubs/interview')
      .withAutomaticReconnect()
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    // ── Participant joined: if it's the candidate, initiate WebRTC offer ──
    connection.on('ParticipantJoined', async d => {
      const role = d.role || d.Role || '';
      const connId = d.connectionId || d.ConnectionId || '';
      toast('Participant joined', role, 'success');
      if (role !== 'Interviewer' && connId) {
        state.peerTargetId = connId;
        await startWebRTCOffer(connection, connId);
      }
    });

    // ── ExistingParticipants: candidate already in room when we joined ──
    connection.on('ExistingParticipants', async participants => {
      for (const p of participants) {
        const role   = p.role   || p.Role   || '';
        const connId = p.connectionId || p.ConnectionId || '';
        if (role !== 'Interviewer' && connId) {
          state.peerTargetId = connId;
          await startWebRTCOffer(connection, connId);
        }
      }
    });

    connection.on('ParticipantLeft', () => toast('Participant left', '', 'warning'));
    connection.on('QuestionChanged', idx => { state.currentQuestionIdx = idx; renderQuestion(); });
    connection.on('AnswerSubmitted', qid => { const q = state.questions.find(x => x.id===qid); if(q) renderQuestion(); });
    connection.on('SessionStatusChanged', s => updateRoomStatus(s));
    connection.on('ReceiveMessage', msg => appendChatMessage(
      msg.sender || msg.Sender, msg.content || msg.Content,
      msg.sentAt || msg.SentAt, false));

    connection.on('NewNotification', n => {
      loadNotifications();
      toast(n.title || n.Title, n.message || n.Message, n.type || n.Type || 'info');
    });

    // ── WebRTC signaling ──────────────────────────────────────────────
    connection.on('ReceiveOffer', async (from, sdp) => {
      state.peerTargetId = from;
      await createPeerConnection(connection, from);
      await state.peerConnection.setRemoteDescription({ type: 'offer', sdp });
      const answer = await state.peerConnection.createAnswer();
      await state.peerConnection.setLocalDescription(answer);
      await connection.invoke('SendAnswer', state.roomId, from, answer.sdp);
    });
    connection.on('ReceiveAnswer', async (from, sdp) => {
      if (state.peerConnection) {
        try { await state.peerConnection.setRemoteDescription({ type: 'answer', sdp }); } catch {}
      }
    });
    connection.on('ReceiveIceCandidate', async (from, candidate) => {
      if (state.peerConnection && candidate) {
        try { await state.peerConnection.addIceCandidate(JSON.parse(candidate)); } catch {}
      }
    });

    await connection.start();
    await connection.invoke('JoinRoom', state.roomId, 'Interviewer');
    await connection.invoke('JoinAdmin');
    state.signalR = connection;

    // Mark Live via SignalR + REST
    await connection.invoke('UpdateSessionStatus', state.roomId, 'Live').catch(() => {});
    await api('PUT', `/sessions/${state.currentSession.id}/status`, { status: 'Live' }).catch(() => {});
    updateRoomStatus('Live');

  } catch (e) {
    console.warn('SignalR:', e.message);
    if (state.currentSession?.id) {
      await api('PUT', `/sessions/${state.currentSession.id}/status`, { status: 'Live' }).catch(() => {});
      updateRoomStatus('Live');
    }
  }
}

async function startWebRTCOffer(connection, targetId) {
  await createPeerConnection(connection, targetId);
  try {
    const offer = await state.peerConnection.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
    await state.peerConnection.setLocalDescription(offer);
    await connection.invoke('SendOffer', state.roomId, targetId, offer.sdp);
  } catch (e) {
    console.warn('WebRTC offer failed:', e);
  }
}

async function createPeerConnection(connection, targetId) {
  // Close any existing connection first
  if (state.peerConnection) {
    state.peerConnection.close();
    state.peerConnection = null;
  }

  const pc = new RTCPeerConnection({
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  });

  // Add local tracks so the remote side can see/hear us
  if (state.localStream) {
    state.localStream.getTracks().forEach(t => pc.addTrack(t, state.localStream));
  }

  // When we receive the remote stream, show it
  pc.ontrack = e => {
    const remoteVideo = document.getElementById('remoteVideo');
    if (remoteVideo && e.streams[0]) {
      remoteVideo.srcObject = e.streams[0];
      const placeholder = document.querySelector('.video-placeholder');
      if (placeholder) placeholder.style.display = 'none';
    }
  };

  // Send ICE candidates to the specific peer
  pc.onicecandidate = e => {
    if (e.candidate && connection && targetId) {
      connection.invoke('SendIceCandidate', state.roomId, targetId, JSON.stringify(e.candidate))
        .catch(() => {});
    }
  };

  pc.oniceconnectionstatechange = () => {
    console.log('ICE state:', pc.iceConnectionState);
  };

  state.peerConnection = pc;
}

// ── Chat ──────────────────────────────────────────────────────────────
function sendChatMsg() {
  const input = document.getElementById('chatInput');
  const msg = input.value.trim();
  if (!msg) return;
  input.value = '';
  appendChatMessage('Interviewer', msg, new Date().toLocaleTimeString('en',{hour:'2-digit',minute:'2-digit'}), true);
  if (state.signalR) state.signalR.invoke('SendMessage', state.roomId, 'Interviewer', msg).catch(() => {});
}

function appendChatMessage(sender, content, time, isMe) {
  const box = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = `chat-msg ${isMe ? 'me' : ''}`;
  div.innerHTML = `
    <span class="chat-msg-sender">${sender}</span>
    <div class="chat-msg-bubble">${content}</div>
    <span class="chat-msg-time">${time}</span>`;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

// ── Notifications ─────────────────────────────────────────────────────
async function loadNotifications() {
  const data = await api('GET', '/notifications').catch(() => []);
  const unread = data.filter(n => !n.isRead).length;
  const badge = document.getElementById('notifBadge');
  badge.textContent = unread;
  badge.style.display = unread ? 'flex' : 'none';

  const list = document.getElementById('notifList');
  list.innerHTML = data.slice(0, 20).map(n => `
    <div class="notif-item ${n.isRead ? '' : 'unread'}" onclick="markRead(${n.id})">
      <span class="notif-dot ${n.type}"></span>
      <div class="notif-body">
        <div class="notif-title">${n.title}</div>
        <div class="notif-msg">${n.message}</div>
        <div class="notif-time">${formatTime(n.createdAt)}</div>
      </div>
    </div>`).join('') || '<p style="padding:20px;text-align:center;color:var(--text3);font-size:.85rem">No notifications</p>';
}

async function markRead(id) { await api('PUT', `/notifications/${id}/read`).catch(() => {}); loadNotifications(); }
async function markAllRead() { await api('PUT', '/notifications/read-all').catch(() => {}); loadNotifications(); }

document.getElementById('notifBell').addEventListener('click', e => {
  e.stopPropagation();
  document.getElementById('notifPanel').classList.toggle('open');
  loadNotifications();
});
document.addEventListener('click', e => {
  if (!e.target.closest('.notif-panel') && !e.target.closest('.notification-bell'))
    document.getElementById('notifPanel').classList.remove('open');
});

// ── Share / Invite link ───────────────────────────────────────────────
function getCandidateUrl(roomId) {
  return `${location.origin}/room/${roomId}`;
}

function showShareModal() {
  if (!state.roomId) return;
  const url = getCandidateUrl(state.roomId);
  document.getElementById('shareModalUrl').value  = url;
  document.getElementById('shareModalCode').textContent = state.roomId;
  document.getElementById('shareBaseUrl').textContent   = `${location.origin}/room/`;
  document.getElementById('shareModal').classList.add('open');
}
function hideShareModal() {
  document.getElementById('shareModal').classList.remove('open');
}

function copyShareUrl() {
  const url = document.getElementById('shareModalUrl').value;
  navigator.clipboard.writeText(url).then(() => {
    const btn = document.getElementById('shareModalCopyBtn');
    btn.classList.add('copied');
    btn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" style="stroke:currentColor;fill:none;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round"><polyline points="20 6 9 17 4 12"/></svg> Copied!`;
    setTimeout(() => {
      btn.classList.remove('copied');
      btn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" style="stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg> Copy`;
    }, 2200);
    toast('Invite link copied!', 'Paste it in email or chat to send to the candidate.', 'success');
  });
}

function copyInviteLink() {
  if (!state.newSessionRoomId) return;
  const url = getCandidateUrl(state.newSessionRoomId);
  navigator.clipboard.writeText(url).then(() => {
    const btn = document.getElementById('copyInviteBtn');
    if (btn) {
      btn.classList.add('copied');
      btn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" style="stroke:currentColor;fill:none;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round"><polyline points="20 6 9 17 4 12"/></svg> Copied!`;
      setTimeout(() => {
        btn.classList.remove('copied');
        btn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" style="stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg> Copy`;
      }, 2200);
    }
    toast('Invite link copied!', 'Send it to the candidate via email or chat.', 'success');
  });
}

// ── Helpers ───────────────────────────────────────────────────────────
function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' });
}
function formatTime(d) {
  if (!d) return '';
  const diff = Date.now() - new Date(d);
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return Math.floor(diff/60000) + 'm ago';
  if (diff < 86400000) return Math.floor(diff/3600000) + 'h ago';
  return formatDate(d);
}

// ── Init ──────────────────────────────────────────────────────────────
navigate('dashboard');
loadNotifications();
setInterval(loadNotifications, 30000);
