
/* ==========================================
   SMARTATTEND - SUPABASE APPLICATION
========================================== */

const SUPABASE_URL = 'https://ygrfamgrutkeryoxrlam.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_tC0OxVxrTqNRnePuAIsoSQ_e1YlyrhB';

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

const $ = id => document.getElementById(id);

let authUser = null;
let profile = null;
let currentRole = null;
let scanner = null;
let scanProcessing = false;
let registrationClasses = [];
let visibleAttendance = [];

/* ==========================================
   COMMON FUNCTIONS
========================================== */

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;',
  '<':'&lt;',
  '>':'&gt;',
  '"':'&quot;',
  "'":'&#39;'
}[c]));

function toast(message) {
  const el = $('toast');

  if (!el) {
    console.warn(message);
    return;
  }

  el.textContent = message;
  el.classList.add('show');

  setTimeout(() => {
    el.classList.remove('show');
  }, 2800);
}

function errorText(id, message) {
  const el = $(id);
  if (el) el.textContent = message || '';
}

function setBusy(id, busy, label) {
  const b = $(id);
  if (!b) return;

  if (busy) {
    b.dataset.oldText = b.textContent;
    b.disabled = true;
    b.textContent = 'Please wait…';
  } else {
    b.disabled = false;
    b.textContent = label || b.dataset.oldText || b.textContent;
  }
}

function showRegistration(show) {
  $('registerPanel')?.classList.toggle('hidden', !show);
  $('loginBtn')?.classList.toggle('hidden', show);
  $('showRegister')?.classList.toggle('hidden', show);

  errorText('loginError', '');
  errorText('registerError', '');

  if (show) loadRegistrationClasses();
}

function toggleRegFields() {
  const student = $('regRole')?.value === 'student';

  $('studentFields')?.classList.toggle('hidden', !student);
  $('teacherFields')?.classList.toggle('hidden', student);

  if (student) loadRegistrationClasses();
}

$('regRole')?.addEventListener('change', toggleRegFields);

$('showRegister')?.addEventListener('click', () => showRegistration(true));
$('hideRegister')?.addEventListener('click', () => showRegistration(false));

/* ==========================================
   REGISTRATION CLASS DROPDOWN
========================================== */

async function loadRegistrationClasses() {
  const select = $('regClass');
  if (!select) return;

  select.innerHTML = '<option value="">Loading classes...</option>';

  const { data, error } = await supabaseClient
    .from('classes')
    .select('id,class_name,department,academic_year,division')
    .order('class_name');

  if (error) {
    select.innerHTML = '<option value="">Unable to load classes</option>';
    errorText('registerError', error.message);
    return;
  }

  registrationClasses = data || [];

  if (!registrationClasses.length) {
    select.innerHTML = '<option value="">No classes available</option>';
    return;
  }

  select.innerHTML =
    '<option value="">Select your class</option>' +
    registrationClasses.map(c => `
      <option value="${esc(c.id)}">
        ${esc(c.class_name)} — ${esc(c.department)} — ${esc(c.division)}
      </option>
    `).join('');
}

$('regClass')?.addEventListener('change', function () {
  const selected = registrationClasses.find(c => c.id === this.value);

  $('regDepartment').value = selected?.department || '';
  $('regYear').value = selected?.academic_year || '';
  $('regDivision').value = selected?.division || '';
});

/* ==========================================
   REGISTER ACCOUNT
========================================== */

async function registerAccount() {
  errorText('registerError', '');

  const type = $('regRole').value;
  const name = $('regName').value.trim();
  const email = $('regEmail').value.trim().toLowerCase();
  const password = $('regPassword').value;
  const confirm = $('regConfirm').value;

  const meta = {
    full_name: name,
    registration_type: type
  };

  if (type === 'student') {
    const selectedClass = registrationClasses.find(
      c => c.id === $('regClass').value
    );

    if (!selectedClass) {
      return errorText('registerError', 'Please select a valid class.');
    }

    Object.assign(meta, {
      roll_no: $('regId').value.trim(),
      department: selectedClass.department,
      academic_year: selectedClass.academic_year,
      division: selectedClass.division,
      class_id: selectedClass.id,
      class_name: selectedClass.class_name
    });

    if (!meta.roll_no) {
      return errorText('registerError', 'Enter your roll number.');
    }

  } else {
    Object.assign(meta, {
      employee_id: $('regEmployeeId').value.trim(),
      department: $('regTeacherDepartment').value.trim()
    });

    if (!meta.employee_id || !meta.department) {
      return errorText('registerError', 'Please complete all teacher details.');
    }
  }

  if (!name || !email || !password || !confirm) {
    return errorText('registerError', 'Please complete all required fields.');
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return errorText('registerError', 'Enter a valid email address.');
  }

  if (password.length < 6) {
    return errorText('registerError', 'Password must contain at least 6 characters.');
  }

  if (password !== confirm) {
    return errorText('registerError', 'Passwords do not match.');
  }

  setBusy('registerBtn', true);

  const { error } = await supabaseClient.auth.signUp({
    email,
    password,
    options: {
      data: meta,
      emailRedirectTo: 'https://rohugadkari02-cell.github.io/smart-qr-attendance/'
    }
  });

  setBusy('registerBtn', false, 'Register →');

  if (error) {
    return errorText('registerError', error.message);
  }

  $('regPassword').value = '';
  $('regConfirm').value = '';

  toast('Account created. Check your email to confirm, then sign in.');

  showRegistration(false);

  $('role').value = type;
  $('email').value = email;
}

/* ==========================================
   LOGIN
========================================== */

async function login() {
  errorText('loginError', '');

  const role = $('role').value;
  const email = $('email').value.trim().toLowerCase();
  const password = $('password').value;

  if (!email || !password) {
    return errorText('loginError', 'Enter your email and password.');
  }

  setBusy('loginBtn', true);

  const { data, error } = await supabaseClient.auth.signInWithPassword({
    email,
    password
  });

  setBusy('loginBtn', false, 'Sign in →');

  if (error) {
    return errorText('loginError', error.message);
  }

  authUser = data.user;

  const result = await initialiseAccount(role);

  if (!result) {
    await supabaseClient.auth.signOut();
    authUser = null;
  }
}

/* ==========================================
   INITIALISE ACCOUNT
========================================== */

async function initialiseAccount(selectedRole) {
  const { data: p, error } = await supabaseClient
    .from('profiles')
    .select('id,full_name,email,role')
    .eq('id', authUser.id)
    .maybeSingle();

  if (error) {
    errorText('loginError', error.message);
    return false;
  }

  profile = p;

  if (!profile) {
    errorText('loginError', 'Profile not found. Contact administrator.');
    return false;
  }

  const meta = authUser.user_metadata || {};

  if (
    meta.registration_type === 'student' ||
    meta.registration_type === 'teacher'
  ) {
    const ok = await submitPendingRequest(meta);

    if (!ok) return false;
  }

  const actual = profile.role;

  if (actual === 'admin') {
    if (selectedRole !== 'admin') {
      errorText('loginError', 'Select Administrator to sign in.');
      return false;
    }

    currentRole = 'admin';

  } else if (actual === 'teacher') {
    if (selectedRole !== 'teacher') {
      errorText('loginError', 'Select Teacher to sign in.');
      return false;
    }

    const { data, error: teacherError } = await supabaseClient
      .from('teachers')
      .select('profile_id')
      .eq('profile_id', authUser.id)
      .maybeSingle();

    if (teacherError) {
      errorText('loginError', teacherError.message);
      return false;
    }

    if (!data) {
      showPending('Teacher account is awaiting administrator approval.');
      return true;
    }

    currentRole = 'teacher';

  } else if (actual === 'student') {
    if (selectedRole !== 'student') {
      errorText('loginError', 'Select Student to sign in.');
      return false;
    }

    const { data, error: studentError } = await supabaseClient
      .from('students')
      .select('profile_id,class_id,roll_no,department,academic_year,division')
      .eq('profile_id', authUser.id)
      .maybeSingle();

    if (studentError) {
      errorText('loginError', studentError.message);
      return false;
    }

    if (!data) {
      showPending('Student account is awaiting administrator approval.');
      return true;
    }

    authUser.studentRecord = data;
    currentRole = 'student';

  } else {
    errorText('loginError', 'This account does not have an approved role.');
    return false;
  }

  openDashboard();
  return true;
}

/* ==========================================
   PENDING REQUEST
========================================== */

async function submitPendingRequest(meta) {

  if (meta.registration_type === 'student') {

    const { data: existing, error: checkErr } = await supabaseClient
      .from('student_requests')
      .select('id,status')
      .eq('profile_id', authUser.id)
      .limit(1);

    if (checkErr) {
      errorText('loginError', checkErr.message);
      return false;
    }

    if (existing?.length) return true;

    const { data: classData, error: classError } = await supabaseClient
      .from('classes')
      .select('id,department,academic_year,division')
      .eq('id', meta.class_id)
      .maybeSingle();

    if (classError || !classData) {
      errorText('loginError', 'Selected class not found. Contact Admin.');
      return false;
    }

    const payload = {
      profile_id: authUser.id,
      roll_no: meta.roll_no,
      department: classData.department,
      academic_year: classData.academic_year,
      division: classData.division,
      class_id: classData.id,
      status: 'pending'
    };

    const { error: insertErr } = await supabaseClient
      .from('student_requests')
      .insert(payload);

    if (insertErr) {
      errorText('loginError', insertErr.message);
      return false;
    }

  } else if (meta.registration_type === 'teacher') {

    const { data: existing, error: checkErr } = await supabaseClient
      .from('teacher_requests')
      .select('id,status')
      .eq('profile_id', authUser.id)
      .limit(1);

    if (checkErr) {
      errorText('loginError', checkErr.message);
      return false;
    }

    if (existing?.length) return true;

    const { error: insertErr } = await supabaseClient
      .from('teacher_requests')
      .insert({
        profile_id: authUser.id,
        employee_id: meta.employee_id,
        department: meta.department,
        status: 'pending'
      });

    if (insertErr) {
      errorText('loginError', insertErr.message);
      return false;
    }
  }

  return true;
}

/* ==========================================
   PENDING SCREEN
========================================== */

function showPending(message) {
  $('loginView').classList.add('hidden');
  $('dashboard').classList.remove('hidden');
  $('logoutBtn').classList.remove('hidden');

  $('pageTitle').textContent = 'Approval Pending';
  $('userName').textContent = profile?.full_name || 'Account';
  $('userRole').textContent = 'PENDING';

  $('avatar').textContent = (profile?.full_name || 'SA')
    .split(' ')
    .map(x => x[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  $('stats').innerHTML = '';

  $('content').innerHTML = `
    <div class="panel">
      <h3>Registration submitted</h3>
      <p class="sub">${esc(message)}</p>
      <div class="notice">
        Your account will become active after administrator approval.
        Sign in again after approval.
      </div>
    </div>`;
}

/* ==========================================
   DASHBOARD
========================================== */

function openDashboard() {
  $('loginView').classList.add('hidden');
  $('dashboard').classList.remove('hidden');
  $('logoutBtn').classList.remove('hidden');

  $('userName').textContent = profile.full_name || authUser.email;
  $('userRole').textContent = currentRole.toUpperCase();

  $('avatar').textContent = (profile.full_name || 'SA')
    .split(' ')
    .map(x => x[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  render();
}

async function logout() {
  await stopScanner();
  await supabaseClient.auth.signOut();

  authUser = null;
  profile = null;
  currentRole = null;

  $('dashboard').classList.add('hidden');
  $('loginView').classList.remove('hidden');
  $('logoutBtn').classList.add('hidden');

  $('userName').textContent = 'Guest';
  $('userRole').textContent = 'Not signed in';
  $('pageTitle').textContent = 'Welcome';
  $('password').value = '';
}

$('loginBtn').onclick = login;
$('registerBtn').onclick = registerAccount;
$('logoutBtn').onclick = logout;

$('password').addEventListener('keydown', e => {
  if (e.key === 'Enter') login();
});

/* ==========================================
   NAVIGATION
========================================== */

function nav(items) {
  $('nav').innerHTML = items.map((x, i) => `
    <button class="${i === 0 ? 'active' : ''}" data-view="${x[0]}">
      ${x[1]}
    </button>
  `).join('');

  $('nav').querySelectorAll('button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('.nav button').forEach(x =>
        x.classList.remove('active')
      );

      b.classList.add('active');
      view(b.dataset.view);
    };
  });
}

async function render() {
  if (currentRole === 'student') {
    nav([
      ['student', '▦  My attendance'],
      ['scan', '⌗  Scan QR']
    ]);

    $('pageTitle').textContent = 'Student Dashboard';

  } else if (currentRole === 'teacher') {
    nav([
      ['teacher', '▦  Overview'],
      ['generate', '⌗  Generate QR'],
      ['records', '▤  Attendance records']
    ]);

    $('pageTitle').textContent = 'Teacher Dashboard';

  } else {
    nav([
      ['admin', '▦  Overview'],
      ['assignments', '♙  Teacher Assignments'],
      ['requests', '♙  Registration requests'],
      ['records', '▤  All records']
    ]);

    $('pageTitle').textContent = 'Admin Dashboard';
  }

  await loadStats();

  await view(
    currentRole === 'student'
      ? 'student'
      : currentRole === 'teacher'
      ? 'teacher'
      : 'admin'
  );
}

async function loadStats() {
  const [students, attendance, sessions] = await Promise.all([
    supabaseClient.from('students')
      .select('profile_id', { count: 'exact', head: true }),

    supabaseClient.from('attendance')
      .select('id', { count: 'exact', head: true }),

    supabaseClient.from('qr_sessions')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true)
  ]);

  $('stats').innerHTML = `
    <div class="stat">
      <small>Registered students</small>
      <strong>${students.count ?? '—'}</strong>
      <div class="hint">Approved accounts</div>
    </div>

    <div class="stat">
      <small>Attendance records</small>
      <strong>${attendance.count ?? '—'}</strong>
      <div class="hint">Database records</div>
    </div>

    <div class="stat">
      <small>Active QR sessions</small>
      <strong>${sessions.count ?? '—'}</strong>
      <div class="hint">Currently active</div>
    </div>

    <div class="stat">
      <small>Workspace</small>
      <strong>Live</strong>
      <div class="hint">Supabase connected</div>
    </div>`;
}

/* ==========================================
   VIEW ROUTER
========================================== */

async function view(v) {
  await stopScanner();

  $('content').innerHTML =
    '<div class="panel"><p class="sub">Loading…</p></div>';

  if (v === 'student') return studentView();
  if (v === 'scan') return scanView();
  if (v === 'teacher') return teacherView();
  if (v === 'generate') return generateView();
  if (v === 'records') return recordsView();
  if (v === 'admin') return adminView();
  if (v === 'requests') return requestsView();
  if (v === 'assignments') return assignmentsView();
}

/* ==========================================
   STUDENT VIEW
========================================== */

async function studentView() {
  const { data, error } = await supabaseClient
    .from('attendance')
    .select('id,marked_at,status,subjects(subject_name)')
    .eq('student_id', authUser.id)
    .order('marked_at', { ascending: false })
    .limit(100);

  if (error) {
    $('content').innerHTML =
      `<div class="panel error">${esc(error.message)}</div>`;
    return;
  }

  const rows = (data || []).map(r => `
    <tr>
      <td>${esc(new Date(r.marked_at).toLocaleDateString())}</td>
      <td>${esc(r.subjects?.subject_name || 'Class session')}</td>
      <td>${esc(new Date(r.marked_at).toLocaleTimeString())}</td>
      <td><span class="pill">${esc(r.status || 'Present')}</span></td>
    </tr>
  `).join('') ||
  '<tr><td colspan="4" class="empty">No attendance records yet</td></tr>';

  $('content').innerHTML = `
    <div class="content-grid">

      <div class="panel">
        <h3>My attendance</h3>
        <p class="sub">Your latest attendance records</p>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Subject</th>
                <th>Time</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <h3>Quick check-in</h3>
        <p class="sub">Scan the active classroom QR code</p>

        <div class="notice">
          Ask your teacher to display the active SmartAttend QR code.
        </div>

        <div class="action-row">
          <button class="btn btn-primary" onclick="view('scan')">
            Open QR Scanner →
          </button>
        </div>
      </div>

    </div>`;
}

/* ==========================================
   QR SCANNER
========================================== */

async function scanView() {
  $('content').innerHTML = `
    <div class="panel">
      <h3>Scan attendance QR</h3>
      <p class="sub">Allow camera access and scan your teacher's active QR code</p>

      <div id="reader" class="scan-box"></div>

      <div class="action-row">
        <button class="btn btn-primary" id="startScan">
          Start camera scanner
        </button>

        <button class="btn btn-outline" id="stopScan">
          Stop scanner
        </button>
      </div>

      <div class="notice">
        Camera access requires HTTPS or localhost.
        Attendance is verified by Supabase.
      </div>

      <p id="scanMessage" class="error"></p>
    </div>`;

  $('startScan').onclick = startScanner;
  $('stopScan').onclick = stopScanner;
}

async function startScanner() {
  if (!window.Html5Qrcode) {
    return toast('Scanner library is loading. Try again.');
  }

  if (scanner) return;

  scanProcessing = false;
  scanner = new Html5Qrcode('reader');

  try {
    await scanner.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 230, height: 230 } },

      async decoded => {
        if (scanProcessing) return;

        scanProcessing = true;

        try {
          const data = JSON.parse(decoded);

          if (data.app !== 'SmartAttend' || !data.token) {
            throw new Error('Invalid SmartAttend QR code');
          }

          await markAttendance(data.token);

        } catch (e) {
          if (e.message === 'Invalid SmartAttend QR code') {
            errorText('scanMessage', e.message);
            toast(e.message);
          } else {
            errorText('scanMessage', 'Invalid QR code.');
            toast('Invalid QR code.');
          }

          scanProcessing = false;
        }
      }
    );

  } catch (e) {
    scanner = null;
    scanProcessing = false;
    toast('Camera unavailable. Check browser permission.');
  }
}

async function stopScanner() {
  if (scanner) {
    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }
      scanner.clear();
    } catch (e) {
      console.warn('Scanner stop:', e);
    }

    scanner = null;
  }

  scanProcessing = false;
}

async function markAttendance(token) {
  if (!token) {
    scanProcessing = false;
    return;
  }

  const { data, error } = await supabaseClient.rpc(
    'mark_qr_attendance',
    { p_qr_token: token }
  );

  if (error) {
    errorText('scanMessage', error.message);
    toast(error.message);
    scanProcessing = false;
    return;
  }

  await stopScanner();

  toast('Attendance marked successfully');

  await loadStats();
  await studentView();
}

/* ==========================================
   TEACHER VIEW
========================================== */

async function teacherView() {
  const { data: assignments, error } = await supabaseClient
    .from('teacher_assignments')
    .select(`
      subject_id,
      subjects(
        id,
        subject_name,
        subject_code,
        class_id,
        classes(class_name,department,academic_year,division)
      )
    `)
    .eq('teacher_id', authUser.id)
    .eq('is_active', true);

  if (error) {
    $('content').innerHTML =
      `<div class="panel error">${esc(error.message)}</div>`;
    return;
  }

  const subjects = (assignments || [])
    .map(a => a.subjects)
    .filter(Boolean);

  const options = subjects.map(s => `
    <option value="${esc(s.id)}" data-class="${esc(s.class_id)}">
      ${esc(s.classes?.class_name || 'Class')}
      — ${esc(s.subject_name)}
      — ${esc(s.classes?.division || '')}
    </option>
  `).join('');

  $('content').innerHTML = `
    <div class="content-grid">

      <div class="panel">
        <h3>Welcome, ${esc(profile.full_name)}</h3>
        <p class="sub">Create a time-limited QR attendance session.</p>

        <label>Assigned Class / Subject</label>

        <select id="subjectSelect">
          ${options || '<option value="">No active subjects assigned</option>'}
        </select>

        <label>QR validity (seconds)</label>
        <input id="duration" type="number" min="30" max="300" value="60">

        <div class="action-row">
          <button class="btn btn-primary" id="makeQR" ${options ? '' : 'disabled'}>
            Generate session QR →
          </button>
        </div>

        <div id="qrResult" class="hidden">
          <div class="qr-box">
            <div id="qrcode"></div>
          </div>
          <p id="qrInfo" class="sub"></p>
          <button class="btn btn-outline" onclick="window.print()">Print QR</button>
        </div>

        <p id="teacherError" class="error"></p>
      </div>

      <div class="panel">
        <h3>How it works</h3>
        <p class="sub">
          Select your assigned subject and generate a QR code.
          Students scan it using their SmartAttend account.
        </p>
        <div class="notice">
          Only active assignments are available for QR generation.
        </div>
      </div>

    </div>`;

  $('makeQR').onclick = generateQR;
}

async function generateView() {
  await teacherView();
}

/* ==========================================
   GENERATE QR
========================================== */

async function generateQR() {
  const select = $('subjectSelect');

  const subjectId = select?.value;
  const classId = select?.selectedOptions[0]?.dataset.class;
  const seconds = Number($('duration')?.value);

  if (!subjectId || !classId) {
    return errorText('teacherError', 'No assigned class or subject available.');
  }

  if (!Number.isInteger(seconds) || seconds < 30 || seconds > 300) {
    return errorText('teacherError', 'QR validity must be between 30 and 300 seconds.');
  }

  if (!window.QRCode) {
    return errorText('teacherError', 'QR code library is not loaded.');
  }

  const b = $('makeQR');
  b.disabled = true;
  b.textContent = 'Generating…';

  try {
    const { data, error } = await supabaseClient.rpc(
      'start_qr_session',
      {
        p_class_id: classId,
        p_subject_id: subjectId,
        p_valid_seconds: seconds
      }
    );

    if (error) {
      return errorText('teacherError', error.message);
    }

    const result = Array.isArray(data) ? data[0] : data;

    if (!result?.qr_token) {
      return errorText('teacherError', 'QR token was not returned.');
    }

    $('qrResult').classList.remove('hidden');
    $('qrcode').innerHTML = '';

    new QRCode($('qrcode'), {
      text: JSON.stringify({
        app: 'SmartAttend',
        token: result.qr_token
      }),
      width: 210,
      height: 210,
      colorDark: '#14243a',
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.M
    });

    $('qrInfo').textContent =
      `Valid until ${new Date(result.expires_at).toLocaleString()}`;

    toast('QR session generated');

    await loadStats();

  } catch (e) {
    errorText('teacherError', e.message);
  } finally {
    b.disabled = false;
    b.textContent = 'Generate session QR →';
  }
}

/* ==========================================
   ATTENDANCE RECORDS
========================================== */

async function recordsView() {
  const { data, error } = await supabaseClient
    .from('attendance')
    .select(`
      id,
      student_id,
      marked_at,
      status,
      subjects(subject_name),
      classes(class_name)
    `)
    .order('marked_at', { ascending: false })
    .limit(250);

  if (error) {
    $('content').innerHTML =
      `<div class="panel error">${esc(error.message)}</div>`;
    return;
  }

  visibleAttendance = data || [];

  const rows = visibleAttendance.map(r => `
    <tr>
      <td>${esc(new Date(r.marked_at).toLocaleDateString())}</td>
      <td>${esc(r.student_id)}</td>
      <td>${esc(r.classes?.class_name || '—')}</td>
      <td>${esc(r.subjects?.subject_name || '—')}</td>
      <td>${esc(new Date(r.marked_at).toLocaleTimeString())}</td>
      <td><span class="pill">${esc(r.status || 'Present')}</span></td>
    </tr>
  `).join('') ||
  '<tr><td colspan="6" class="empty">No attendance records found</td></tr>';

  $('content').innerHTML = `
    <div class="panel">
      <h3>Attendance records</h3>
      <p class="sub">Latest records visible to your account</p>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Student ID</th>
              <th>Class</th>
              <th>Subject</th>
              <th>Time</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>

      <div class="action-row">
        <button class="btn btn-outline" onclick="exportVisibleCSV()">
          Export CSV
        </button>
      </div>
    </div>`;
}

function exportVisibleCSV() {
  const rows = visibleAttendance;

  const csv = [
    'Date,Student ID,Class,Subject,Time,Status',

    ...rows.map(r => [
      new Date(r.marked_at).toLocaleDateString(),
      r.student_id,
      r.classes?.class_name || '',
      r.subjects?.subject_name || '',
      new Date(r.marked_at).toLocaleTimeString(),
      r.status || 'Present'
    ].map(x => '"' + String(x).replace(/"/g, '""') + '"').join(','))
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = 'smartattend-records.csv';
  a.click();

  URL.revokeObjectURL(url);
}

/* ==========================================
   ADMIN DASHBOARD
========================================== */

async function adminView() {
  const [students, teachers] = await Promise.all([
    supabaseClient.from('student_requests')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pending'),

    supabaseClient.from('teacher_requests')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pending')
  ]);

  $('content').innerHTML = `
    <div class="content-grid">

      <div class="panel">
        <h3>Administration</h3>
        <p class="sub">Review new account registrations and manage access.</p>

        <div class="stat">
          <small>Pending student requests</small>
          <strong>${students.count ?? 0}</strong>
        </div>

        <div class="stat" style="margin-top:10px">
          <small>Pending teacher requests</small>
          <strong>${teachers.count ?? 0}</strong>
        </div>

        <div class="action-row">
          <button class="btn btn-primary" onclick="view('requests')">
            Review requests →
          </button>

          <button class="btn btn-outline" onclick="view('assignments')">
            Teacher Assignments →
          </button>

          <button class="btn btn-outline" onclick="view('records')">
            View attendance
          </button>
        </div>
      </div>

      <div class="panel">
        <h3>Security</h3>
        <p class="sub">
          Administrator access is controlled by the Supabase profile role.
        </p>

        <div class="notice">
          Only approved accounts are allowed into Student and Teacher dashboards.
          Public Administrator registration is disabled.
        </div>
      </div>

    </div>`;
}

/* ==========================================
   TEACHER ASSIGNMENTS
========================================== */

async function assignmentsView() {
  const [teachersResult, subjectsResult, assignmentsResult] =
    await Promise.all([

      supabaseClient.from('teachers')
        .select('profile_id,employee_id,department,profiles(full_name,email)'),

      supabaseClient.from('subjects')
        .select('id,subject_name,subject_code,class_id,classes(class_name,department,academic_year,division)'),

      supabaseClient.from('teacher_assignments')
        .select('id,teacher_id,subject_id,is_active,created_at')
        .order('created_at', { ascending: false })
    ]);

  const error =
    teachersResult.error ||
    subjectsResult.error ||
    assignmentsResult.error;

  if (error) {
    $('content').innerHTML =
      `<div class="panel error">${esc(error.message)}</div>`;
    return;
  }

  const teachers = teachersResult.data || [];
  const subjects = subjectsResult.data || [];
  const assignments = assignmentsResult.data || [];

  const teacherOptions = teachers.map(t => `
    <option value="${esc(t.profile_id)}">
      ${esc(t.profiles?.full_name || 'Teacher')}
      — ${esc(t.employee_id)}
    </option>
  `).join('');

  const subjectOptions = subjects.map(s => `
    <option value="${esc(s.id)}">
      ${esc(s.subject_name)}
      — ${esc(s.classes?.class_name || 'Class not set')}
      — ${esc(s.classes?.department || '')}
      — ${esc(s.classes?.division || '')}
    </option>
  `).join('');

  const rows = assignments.map(a => {
    const teacher = teachers.find(t => t.profile_id === a.teacher_id);
    const subject = subjects.find(s => s.id === a.subject_id);
    const cls = subject?.classes;

    return `
      <tr>
        <td>
          ${esc(teacher?.profiles?.full_name || 'Unknown')}
          <br><small>${esc(teacher?.employee_id || '')}</small>
        </td>

        <td>${esc(subject?.subject_name || 'Unknown')}</td>

        <td>
          ${esc(cls?.department || '—')}
          <br>${esc(cls?.class_name || '—')}
        </td>

        <td>
          ${esc(cls?.academic_year || '—')}
          / ${esc(cls?.division || '—')}
        </td>

        <td>
          <span class="pill">${a.is_active ? 'Active' : 'Inactive'}</span>
        </td>

        <td>
          <button class="btn btn-outline"
            onclick="toggleTeacherAssignment('${a.id}',${!a.is_active})">
            ${a.is_active ? 'Deactivate' : 'Activate'}
          </button>

          <button class="btn btn-outline"
            onclick="deleteTeacherAssignment('${a.id}')">
            Delete
          </button>
        </td>
      </tr>`;
  }).join('') ||
  '<tr><td colspan="6" class="empty">No teacher assignments found</td></tr>';

  $('content').innerHTML = `
    <div class="panel">
      <h3>Teacher Subject Assignment</h3>
      <p class="sub">
        Assign multiple subjects to approved teachers across classes and departments.
      </p>

      <label>Select Teacher</label>
      <select id="assignTeacher">
        <option value="">Select approved teacher</option>
        ${teacherOptions}
      </select>

      <label>Select Subject / Class</label>
      <select id="assignSubject">
        <option value="">Select subject</option>
        ${subjectOptions}
      </select>

      <div class="notice">
        Department, Class, Academic Year and Division are automatically
        taken from the selected subject.
      </div>

      <div class="action-row">
        <button class="btn btn-primary" id="assignBtn"
          onclick="saveTeacherAssignment()"
          ${teachers.length && subjects.length ? '' : 'disabled'}>
          Assign Subject →
        </button>
      </div>

      <p id="assignmentError" class="error"></p>
    </div>

    <div class="panel" style="margin-top:16px">
      <h3>Current Teacher Assignments</h3>
      <p class="sub">Manage existing teacher-subject assignments.</p>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Teacher</th>
              <th>Subject</th>
              <th>Department / Class</th>
              <th>Year / Division</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;
}

async function saveTeacherAssignment() {
  errorText('assignmentError', '');

  const teacherId = $('assignTeacher')?.value;
  const subjectId = $('assignSubject')?.value;
  const button = $('assignBtn');

  if (!teacherId || !subjectId) {
    return errorText('assignmentError', 'Please select both teacher and subject.');
  }

  button.disabled = true;
  button.textContent = 'Assigning…';

  try {
    const { error } = await supabaseClient
      .from('teacher_assignments')
      .insert({
        teacher_id: teacherId,
        subject_id: subjectId,
        assigned_by: authUser.id,
        is_active: true
      });

    if (error) {
      if (error.code === '23505') {
        return errorText('assignmentError', 'This subject is already assigned to this teacher.');
      }

      return errorText('assignmentError', error.message);
    }

    toast('Subject assigned successfully');
    await assignmentsView();

  } finally {
    if ($('assignBtn')) {
      $('assignBtn').disabled = false;
      $('assignBtn').textContent = 'Assign Subject →';
    }
  }
}

async function toggleTeacherAssignment(id, active) {
  const { error } = await supabaseClient
    .from('teacher_assignments')
    .update({ is_active: active })
    .eq('id', id);

  if (error) return toast(error.message);

  toast(active ? 'Assignment activated' : 'Assignment deactivated');

  await assignmentsView();
}

async function deleteTeacherAssignment(id) {
  if (!confirm('Delete this teacher assignment?')) return;

  const { error } = await supabaseClient
    .from('teacher_assignments')
    .delete()
    .eq('id', id);

  if (error) return toast(error.message);

  toast('Assignment deleted');

  await assignmentsView();
}

/* ==========================================
   REGISTRATION REQUESTS
========================================== */

async function requestsView() {
  const [sr, tr] = await Promise.all([

    supabaseClient.from('student_requests')
      .select('id,profile_id,roll_no,department,academic_year,division,status,classes(class_name),profiles(full_name,email)')
      .eq('status', 'pending')
      .order('created_at'),

    supabaseClient.from('teacher_requests')
      .select('id,profile_id,employee_id,department,status,profiles(full_name,email)')
      .eq('status', 'pending')
      .order('created_at')
  ]);

  if (sr.error || tr.error) {
    $('content').innerHTML =
      `<div class="panel error">${esc(sr.error?.message || tr.error?.message)}</div>`;
    return;
  }

  const studentRows = (sr.data || []).map(r => `
    <tr>
      <td>
        ${esc(r.profiles?.full_name || '—')}
        <br><small>${esc(r.profiles?.email || '')}</small>
      </td>

      <td>${esc(r.roll_no)}</td>

      <td>
        ${esc(r.department)}
        / ${esc(r.academic_year)}
        / ${esc(r.division)}
      </td>

      <td>${esc(r.classes?.class_name || '—')}</td>

      <td>
        <button class="btn btn-primary"
          onclick="approveRequest('student','${r.id}')">
          Approve
        </button>

        <button class="btn btn-outline"
          onclick="rejectRequest('student','${r.id}')">
          Reject
        </button>
      </td>
    </tr>
  `).join('') ||
  '<tr><td colspan="5" class="empty">No pending student requests</td></tr>';

  const teacherRows = (tr.data || []).map(r => `
    <tr>
      <td>
        ${esc(r.profiles?.full_name || '—')}
        <br><small>${esc(r.profiles?.email || '')}</small>
      </td>

      <td>${esc(r.employee_id)}</td>
      <td>${esc(r.department)}</td>

      <td>
        <button class="btn btn-primary"
          onclick="approveRequest('teacher','${r.id}')">
          Approve
        </button>

        <button class="btn btn-outline"
          onclick="rejectRequest('teacher','${r.id}')">
          Reject
        </button>
      </td>
    </tr>
  `).join('') ||
  '<tr><td colspan="4" class="empty">No pending teacher requests</td></tr>';

  $('content').innerHTML = `
    <div class="panel">
      <h3>Student registration requests</h3>
      <p class="sub">Approve students after checking their details.</p>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Student</th>
              <th>Roll No.</th>
              <th>Department / Year / Division</th>
              <th>Class</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>${studentRows}</tbody>
        </table>
      </div>
    </div>

    <div class="panel" style="margin-top:16px">
      <h3>Teacher registration requests</h3>
      <p class="sub">Approve teachers after verification.</p>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Teacher</th>
              <th>Employee ID</th>
              <th>Department</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>${teacherRows}</tbody>
        </table>
      </div>
    </div>`;
}

async function approveRequest(type, id) {
  const fn = type === 'student'
    ? 'approve_student_request'
    : 'approve_teacher_request';

  const { error } = await supabaseClient.rpc(fn, {
    request_id: id
  });

  if (error) return toast(error.message);

  toast(`${type} approved successfully`);

  await requestsView();
  await loadStats();
}

async function rejectRequest(type, id) {
  if (!confirm(`Reject this ${type} registration request?`)) return;

  const { error } = await supabaseClient.rpc(
    'reject_registration',
    {
      request_type: type,
      request_id: id
    }
  );

  if (error) return toast(error.message);

  toast('Request rejected');

  await requestsView();
}

/* ==========================================
   RESTORE SESSION
========================================== */

(async () => {
  toggleRegFields();

  const { data } = await supabaseClient.auth.getSession();

  if (!data.session) return;

  authUser = data.session.user;

  const { data: p, error } = await supabaseClient
    .from('profiles')
    .select('id,full_name,email,role')
    .eq('id', authUser.id)
    .maybeSingle();

  if (error || !p) {
    await supabaseClient.auth.signOut();
    return;
  }

  profile = p;

  if (p.role === 'admin') {
    currentRole = 'admin';
    openDashboard();
    return;
  }

  if (p.role === 'teacher') {
    const { data: t } = await supabaseClient
      .from('teachers')
      .select('profile_id')
      .eq('profile_id', authUser.id)
      .maybeSingle();

    if (t) {
      currentRole = 'teacher';
      openDashboard();
    } else {
      showPending('Teacher registration is awaiting administrator approval.');
    }

    return;
  }

  if (p.role === 'student') {
    const { data: s } = await supabaseClient
      .from('students')
      .select('profile_id,class_id,roll_no,department,academic_year,division')
      .eq('profile_id', authUser.id)
      .maybeSingle();

    if (s) {
      authUser.studentRecord = s;
      currentRole = 'student';
      openDashboard();
    } else {
      showPending('Student registration is awaiting administrator approval.');
    }
  }
})();
