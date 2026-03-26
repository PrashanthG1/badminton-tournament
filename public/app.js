/* ── Player identification ──
   The player's phone number (digits only) IS their profile key.
   Same phone on any device → same profile, no duplicates.
*/
const PLAYER_KEY = 'badminton_player_phone';

function normalizePhone(raw) {
  return raw.replace(/\D/g, ''); // keep digits only
}

let MY_PHONE = localStorage.getItem(PLAYER_KEY) || null;

/* ── Tab switching ── */
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(s => s.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
    if (btn.dataset.tab === 'players') loadPlayers();
  });
});

/* ── Default avatar ── */
const DEFAULT_AVATAR = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'%3E%3Ccircle cx='40' cy='40' r='40' fill='%23dcfce7'/%3E%3Ccircle cx='40' cy='30' r='16' fill='%2316a34a'/%3E%3Cellipse cx='40' cy='72' rx='24' ry='16' fill='%2316a34a'/%3E%3C/svg%3E";

/* ── Fill form from a player object ── */
function fillForm(data) {
  if (data.photo) document.getElementById('avatarPreview').src = data.photo;
  document.getElementById('name').value     = data.name     || '';
  document.getElementById('phone').value    = data.phone    || '';
  document.getElementById('location').value = data.location || '';
  document.getElementById('bio').value      = data.bio      || '';
}

/* ── Load my profile from server ── */
async function loadMyProfile() {
  if (!MY_PHONE) {
    // New visitor — show the "already registered?" panel
    document.getElementById('recoverPanel').hidden = false;
    return;
  }
  try {
    const res  = await fetch(`/api/players/${MY_PHONE}`);
    const data = await res.json();
    if (data) fillForm(data);
  } catch {
    // server unreachable; silently ignore
  }
}

/* ── "Load existing profile" on new device ── */
document.getElementById('recoverBtn').addEventListener('click', async () => {
  const raw   = document.getElementById('recoverPhone').value.trim();
  const phone = normalizePhone(raw);
  const status = document.getElementById('recoverStatus');

  if (phone.length < 7) {
    status.textContent = 'Please enter a valid phone number.';
    status.className = 'recover-status err';
    return;
  }

  status.textContent = 'Looking up…';
  status.className = 'recover-status';

  try {
    const res = await fetch(`/api/players/find/${phone}`);
    if (!res.ok) {
      status.textContent = 'No profile found. Fill in your details below.';
      status.className = 'recover-status err';
      return;
    }
    const data = await res.json();
    MY_PHONE = phone;
    localStorage.setItem(PLAYER_KEY, phone);
    fillForm(data);
    document.getElementById('recoverPanel').hidden = true;
    status.textContent = '';
  } catch {
    status.textContent = 'Could not connect. Try again.';
    status.className = 'recover-status err';
  }
});

/* ── Photo upload ── */
const photoInput    = document.getElementById('photoInput');
const avatarPreview = document.getElementById('avatarPreview');
const uploadStatus  = document.getElementById('uploadStatus');

photoInput.addEventListener('change', async () => {
  const file = photoInput.files[0];
  if (!file) return;

  if (!MY_PHONE) {
    uploadStatus.textContent = 'Save your name & phone first, then upload a photo.';
    uploadStatus.className = 'upload-status err';
    return;
  }

  // Instant local preview
  const reader = new FileReader();
  reader.onload = e => { avatarPreview.src = e.target.result; };
  reader.readAsDataURL(file);

  uploadStatus.textContent = 'Uploading…';
  uploadStatus.className = 'upload-status';

  const fd = new FormData();
  fd.append('photo', file);

  try {
    const res = await fetch(`/api/players/${MY_PHONE}/photo`, { method: 'POST', body: fd });
    if (!res.ok) throw new Error((await res.json()).error || 'Upload failed');
    const data = await res.json();
    avatarPreview.src = data.photo + '?t=' + Date.now();
    uploadStatus.textContent = 'Photo saved ✓';
    uploadStatus.className = 'upload-status ok';
  } catch (e) {
    uploadStatus.textContent = e.message;
    uploadStatus.className = 'upload-status err';
  }
});

/* ── Save profile ── */
const profileForm = document.getElementById('profileForm');
const saveBtn     = document.getElementById('saveBtn');
const saveStatus  = document.getElementById('saveStatus');

profileForm.addEventListener('submit', async e => {
  e.preventDefault();

  const name  = document.getElementById('name').value.trim();
  const phone = normalizePhone(document.getElementById('phone').value.trim());

  if (!name) {
    showSaveStatus('Please enter your full name.', 'err');
    return;
  }
  if (phone.length < 7) {
    showSaveStatus('Please enter a valid phone number.', 'err');
    return;
  }

  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving…';

  // Phone becomes / stays the profile key
  MY_PHONE = phone;
  localStorage.setItem(PLAYER_KEY, phone);
  document.getElementById('recoverPanel').hidden = true;

  const payload = {
    name,
    phone,
    location: document.getElementById('location').value.trim(),
    bio:      document.getElementById('bio').value.trim()
  };

  try {
    const res = await fetch(`/api/players/${MY_PHONE}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error('Save failed');
    showSaveStatus('Profile saved ✓', 'ok');
  } catch {
    showSaveStatus('Could not save. Please try again.', 'err');
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = 'Save Profile';
  }
});

function showSaveStatus(msg, type) {
  saveStatus.textContent = msg;
  saveStatus.className = 'save-status ' + type;
  setTimeout(() => { saveStatus.textContent = ''; saveStatus.className = 'save-status'; }, 4000);
}

/* ── Players List ── */
const playerMap = {};

async function loadPlayers() {
  const grid  = document.getElementById('playersGrid');
  const count = document.getElementById('playerCount');
  grid.innerHTML = '<div class="loading">Loading players…</div>';

  try {
    const res  = await fetch('/api/players');
    const list = await res.json();

    count.textContent = list.length
      ? `${list.length} player${list.length !== 1 ? 's' : ''} registered`
      : '';

    if (!list.length) {
      grid.innerHTML = '<p class="empty">No players registered yet. Be the first!</p>';
      return;
    }

    list.forEach(p => { playerMap[p.id] = p; });
    grid.innerHTML = list.map(playerCard).join('');

    grid.querySelectorAll('.player-card').forEach(card => {
      card.addEventListener('click', () => openModal(playerMap[card.dataset.id]));
    });
  } catch {
    grid.innerHTML = '<p class="empty">Could not load players. Try refreshing.</p>';
  }
}

function playerCard(p) {
  const isMe     = p.id === MY_PHONE;
  const photo    = p.photo ? `${p.photo}?t=${new Date(p.updatedAt||0).getTime()}` : DEFAULT_AVATAR;
  const youBadge = isMe ? '<span class="you-badge">You</span>' : '';

  return `
    <div class="player-card" data-id="${esc(p.id)}">
      <img class="p-photo" src="${photo}" alt="${esc(p.name)}" onerror="this.src='${DEFAULT_AVATAR}'" />
      ${youBadge}
      <div class="p-name">${esc(p.name)}</div>
      ${p.location ? `<div class="p-location">📍 ${esc(p.location)}</div>` : ''}
    </div>`;
}

/* ── Player detail modal ── */
const modal      = document.getElementById('playerModal');
const modalClose = document.getElementById('modalClose');

function openModal(p) {
  const photo = p.photo ? `${p.photo}?t=${new Date(p.updatedAt||0).getTime()}` : DEFAULT_AVATAR;

  document.getElementById('modalPhoto').src         = photo;
  document.getElementById('modalPhoto').alt         = p.name || '';
  document.getElementById('modalName').textContent  = p.name || '';
  document.getElementById('modalCity').textContent  = p.location ? `📍 ${p.location}` : '';
  document.getElementById('modalPhone').textContent = p.phone    ? `📞 ${p.phone}`    : '';
  document.getElementById('modalBio').textContent   = p.bio      || '';

  modal.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  modal.hidden = true;
  document.body.style.overflow = '';
}

modalClose.addEventListener('click', closeModal);
modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

function esc(str) {
  return String(str || '')
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;');
}

document.getElementById('refreshBtn').addEventListener('click', loadPlayers);

/* ── Init ── */
loadMyProfile();
