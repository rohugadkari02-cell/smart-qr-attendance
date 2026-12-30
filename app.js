/* SmartAttend - Supabase-connected frontend
   Uses only the Supabase publishable key in the browser. Never add a secret/service_role key here. */
const SUPABASE_URL = 'https://ygrfamgrutkeryoxrlam.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_tC0OxVxrTqNRnePuAIsoSQ_e1YlyrhB';
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const $ = id => document.getElementById(id);
let current = null, scanner = null, currentRole = null;
let cachedClasses = [], cachedSubjects = [];

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today = () => new Date().toISOString().slice(0,10);
function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  setTimeout(() => $('toast').classList.remove('show'), 3000);
}
function setBusy(buttonId, busy, label) {
  const b = $(buttonId); if (!b) return;
  b.disabled = busy;
  if (label) b.textContent = busy ? 'Please wait…' : label;
}
function showRegistration(show) {
  $('registerPanel').classList.toggle('hidden', !show);
  $('loginBtn').classList.toggle('hidden', show);
  $('loginError').textContent = '';
  $('registerError').textContent = '';
  $('showRegister').classList.toggle('hidden', show);
}
function updateRegistrationFields() {
  const isStudent = $('regRole').value === 'student';
  $('regClassWrap').classList.toggle('hidden', !isStudent);
  $('regDepartmentWrap').classList.toggle('hidden', isStudent);
}
$('regRole').addEventListener('change', updateRegistrationFields);

async function getLoginEmail(role, identity) {
  if (identity.includes('@')) return identity.toLowerCase();
  if (role === 'student') {
    const {data, error} = await supabase.from('students').select('profile_id').eq('roll_no', identity).maybeSingle();
    if (error || !data) return null;
    const p = await supabase.from('profiles').select('email').eq('id', data.profile_id).maybeSingle();
    return p.data?.email || null;
  }
  if (role === 'teacher') {
    const {data, error} = await supabase.from('teachers').select('profile_id').eq('employee_id', identity).maybeSingle();
    if (error || !data) return null;
    const p = await supabase.from('profiles').select('email').eq('id', data.profile_id).maybeSingle();
    return p.data?.email || null;
  }
  return null;
}

async function resolveUserRole(user) {
  const {data: profile, error: profileError} = await supabase.from('profiles')
    .select('id,full_name,email,role').eq('id', user.id).maybeSingle();
  if (profileError) throw profileError;
  if (!profile) throw new Error('Your profile is not ready. Please contact the administrator.');

  if (profile.role === 'admin') return {role:'admin', profile};
  const teacher = await supabase.from('teachers').select('profile_id,employee_id,department')
    .eq('profile_id', user.id).maybeSingle();
  if (teacher.data) return {role:'teacher', profile, detail:teacher.data};
  const student = await supabase.from('students').select('profile_id,roll_no,department,academic_year,division,class_id')
    .eq('profile_id', user.id).maybeSingle();
  if (student.data) return {role:'student', profile, detail:student.data};

  await ensureRegistrationRequest(user);
  const [sr, tr] = await Promise.all([
    supabase.from('student_requests').select('status').eq('profile_id', user.id).order('created_at',{ascending:false}).limit(1),
    supabase.from('teacher_requests').select('status').eq('profile_id', user.id).order('created_at',{ascending:false}).limit(1)
  ]);
  const pendingStatus = sr.data?.[0]?.status || tr.data?.[0]?.status;
  if (pendingStatus === 'pending') throw new Error('Your registration is pending administrator approval.');
  if (pendingStatus === 'rejected') throw new Error('Your registration was rejected. Please contact the administrator.');
  throw new Error('Your account is not approved yet. Please contact the administrator.');
}

async function ensureRegistrationRequest(user) {
  const meta = user.user_metadata || {};
  const type = meta.registration_type;
  if (type === 'student') {
    const exists = await supabase.from('students').select('profile_id').eq('profile_id', user.id).maybeSingle();
    if (exists.data) return;
    const existing = await supabase.from('student_requests').select('id').eq('profile_id',user.id).limit(1);
    if (existing.data?.length) return;
    const className = String(meta.class_name || '').trim();
    if (!className) return;
    const cls = await supabase.from('classes').select('id,class_name,department,academic_year,division')
      .ilike('class_name', className).limit(1).maybeSingle();
    if (cls.error || !cls.data) throw new Error('The entered Class Name was not found. Please check the exact Class Name.');
    const {error} = await supabase.from('student_requests').insert({
      profile_id:user.id, roll_no:meta.registration_id, department:cls.data.department,
      academic_year:cls.data.academic_year, division:cls.data.division,
      class_id:cls.data.id, status:'pending'
    });
    if (error) throw error;
  } else if (type === 'teacher') {
    const exists = await supabase.from('teachers').select('profile_id').eq('profile_id',user.id).maybeSingle();
    if (exists.data) return;
    const existing = await supabase.from('teacher_requests').select('id').eq('profile_id',user.id).limit(1);
    if (existing.data?.length) return;
    const {error} = await supabase.from('teacher_requests').insert({
      profile_id:user.id, employee_id:meta.registration_id,
      department:meta.department, status:'pending'
    });
    if (error) throw error;
  }
}

async function login() {
  $('loginError').textContent = '';
  const role = $('role').value, identity = $('email').value.trim(), password = $('password').value;
  if (!identity || !password) { $('loginError').textContent = 'Enter your login ID/email and password.'; return; }
  setBusy('loginBtn', true);
  try {
    const email = await getLoginEmail(role, identity);
    if (!email && !identity.includes('@')) throw new Error('No approved account found for this ID. Use your registered email or wait for approval.');
    const {data, error} = await supabase.auth.signInWithPassword({email:email || identity,password});
    if (error) throw error;
    const resolved = await resolveUserRole(data.user);
    if (resolved.role !== role) {
      await supabase.auth.signOut();
      throw new Error(`This account is registered as ${resolved.role.toUpperCase()}, not ${role.toUpperCase()}.`);
    }
    current = {...resolved.profile, id:data.user.id, name:resolved.profile.full_name || data.user.email, role:resolved.role, detail:resolved.detail};
    currentRole = resolved.role;
    $('loginView').classList.add('hidden');
    $('dashboard').classList.remove('hidden');
    $('logoutBtn').classList.remove('hidden');
    $('userName').textContent = current.name;
    $('userRole').textContent = current.role.toUpperCase();
    $('avatar').textContent = current.name.split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase();
    await render();
  } catch (e) {
    $('loginError').textContent = e.message || 'Unable to sign in.';
  } finally { setBusy('loginBtn', false, 'Sign in →'); }
}

async function restoreSession() {
  const {data} = await supabase.auth.getSession();
  if (!data.session) return;
  try {
    const user = data.session.user;
    const resolved = await resolveUserRole(user);
    current = {...resolved.profile,id:user.id,name:resolved.profile.full_name || user.email,role:resolved.role,detail:resolved.detail};
    currentRole = resolved.role;
    $('loginView').classList.add('hidden'); $('dashboard').classList.remove('hidden');
    $('logoutBtn').classList.remove('hidden'); $('userName').textContent=current.name;
    $('userRole').textContent=current.role.toUpperCase();
    $('avatar').textContent=current.name.split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase();
    await render();
  } catch (e) {
    await supabase.auth.signOut();
    $('loginError').textContent = e.message;
  }
}

async function logout() {
  await stopScanner();
  await supabase.auth.signOut();
  current = null; currentRole = null;
  $('dashboard').classList.add('hidden'); $('loginView').classList.remove('hidden');
  $('logoutBtn').classList.add('hidden'); $('userName').textContent='Guest';
  $('userRole').textContent='Not signed in'; $('avatar').textContent='SA';
}

function nav(items) {
  $('nav').innerHTML = items.map((x,i)=>`<button class="${i===0?'active':''}" data-view="${x[0]}">${x[1]}</button>`).join('');
  $('nav').querySelectorAll('button').forEach(b=>b.onclick=()=>{
    document.querySelectorAll('.nav button').forEach(x=>x.classList.remove('active'));
    b.classList.add('active'); view(b.dataset.view);
  });
}

async function loadStats() {
  const [students, attendance, sessions] = await Promise.all([
    supabase.from('students').select('profile_id',{count:'exact',head:true}),
    supabase.from('attendance').select('id,marked_at,status'),
    supabase.from('qr_sessions').select('id,expires_at,is_active')
  ]);
  const todayRows = (attendance.data || []).filter(r => String(r.marked_at||'').slice(0,10)===today() && r.status==='Present');
  const active = (sessions.data||[]).filter(s=>s.is_active && new Date(s.expires_at)>new Date()).length;
  $('stats').innerHTML = `
    <div class="stat"><small>Registered students</small><strong>${students.count ?? '—'}</strong><div class="hint">Approved student accounts</div></div>
    <div class="stat"><small>Present today</small><strong>${todayRows.length}</strong><div class="hint">Recorded check-ins</div></div>
    <div class="stat"><small>Attendance records</small><strong>${attendance.data?.length ?? '—'}</strong><div class="hint">Saved in database</div></div>
    <div class="stat"><small>Active QR sessions</small><strong>${active}</strong><div class="hint">Currently valid sessions</div></div>`;
}

async function render() {
  if (current.role==='student') {
    nav([['student','▦  My attendance'],['scan','⌗  Scan QR']]); $('pageTitle').textContent='Student Dashboard';
  } else if (current.role==='teacher') {
    nav([['teacher','▦  Overview'],['generate','⌗  Generate QR'],['records','▤  Attendance records']]); $('pageTitle').textContent='Teacher Dashboard';
  } else {
    nav([['admin','▦  Overview'],['requests','♙  Registration requests'],['students','♙  Students'],['records','▤  All records']]); $('pageTitle').textContent='Admin Dashboard';
  }
  await loadStats();
  view(current.role==='student'?'student':current.role==='teacher'?'teacher':'admin');
}

function recordsPanel(rows, title='Attendance records') {
  const body = rows.length ? rows.map(r=>`<tr><td>${esc(r.date)}</td><td>${esc(r.studentName)}</td><td>${esc(r.sessionTitle)}</td><td>${esc(r.time)}</td><td><span class="pill">${esc(r.status||'Present')}</span></td></tr>`).join('') : '<tr><td colspan="5" class="empty">No attendance records yet</td></tr>';
  return `<div class="panel"><h3>${title}</h3><p class="sub">Latest recorded attendance</p><div class="table-wrap"><table><thead><tr><th>Date</th><th>Student</th><th>Subject / Session</th><th>Time</th><th>Status</th></tr></thead><tbody>${body}</tbody></table></div><div class="action-row"><button class="btn btn-outline" onclick="exportCSV()">Export CSV</button></div></div>`;
}

async function getAttendanceRows(mode) {
  let q = supabase.from('attendance').select('*').order('marked_at',{ascending:false}).limit(500);
  if (mode==='student') q=q.eq('student_id',current.id);
  if (mode==='teacher') {
    const subs = await supabase.from('subjects').select('id').eq('teacher_id',current.id);
    const ids = (subs.data||[]).map(s=>s.id);
    if (!ids.length) return [];
    q=q.in('subject_id',ids);
  }
  const {data,error}=await q;
  if (error) throw error;
  const rows=data||[];
  const studentIds=[...new Set(rows.map(r=>r.student_id).filter(Boolean))];
  const subjectIds=[...new Set(rows.map(r=>r.subject_id).filter(Boolean))];
  const [students,subjects]=await Promise.all([
    studentIds.length ? supabase.from('students').select('profile_id,roll_no').in('profile_id',studentIds) : Promise.resolve({data:[]}),
    subjectIds.length ? supabase.from('subjects').select('id,subject_name').in('id',subjectIds) : Promise.resolve({data:[]})
  ]);
  const studentMap=new Map((students.data||[]).map(s=>[s.profile_id,s.roll_no]));
  const subjectMap=new Map((subjects.data||[]).map(s=>[s.id,s.subject_name]));
  return rows.map(r=>({
    date:r.marked_at?new Date(r.marked_at).toLocaleDateString():'',
    studentName:studentMap.get(r.student_id)||r.student_id,
    sessionTitle:subjectMap.get(r.subject_id)||'Attendance',
    time:r.marked_at?new Date(r.marked_at).toLocaleTimeString():'',
    status:r.status||'Present', studentId:r.student_id, subjectId:r.subject_id
  }));
}

async function view(v) {
  $('content').innerHTML = '<div class="panel"><p class="sub">Loading…</p></div>';
  try {
    if (v==='student') {
      const rows=await getAttendanceRows('student');
      $('content').innerHTML=`<div class="content-grid">${recordsPanel(rows,'My attendance')}<div class="panel"><h3>Quick check-in</h3><p class="sub">Scan the classroom QR code to mark attendance</p><div class="notice">Ask your teacher to display the active session QR code, then open Scan QR.</div><div class="action-row"><button class="btn btn-primary" onclick="view('scan')">Open QR Scanner →</button></div></div></div>`;
    } else if (v==='scan') {
      $('content').innerHTML=`<div class="panel"><h3>Scan attendance QR</h3><p class="sub">Allow camera access and scan the teacher's active QR code</p><div id="reader" class="scan-box"></div><div class="action-row"><button class="btn btn-primary" id="startScan">Start camera scanner</button><button class="btn btn-outline" id="stopScan">Stop scanner</button></div><div class="notice">Camera access requires HTTPS (GitHub Pages is supported). Only active SmartAttend QR sessions can be used.</div></div>`;
      $('startScan').onclick=startScanner; $('stopScan').onclick=stopScanner;
    } else if (v==='teacher') {
      const {data:subs,error}=await supabase.from('subjects').select('id,subject_name,subject_code,class_id').eq('teacher_id',current.id);
      if (error) throw error;
      cachedSubjects=subs||[];
      const {data:sessions,error:se}=await supabase.from('qr_sessions').select('id,subject_id,expires_at,is_active,created_at').eq('teacher_id',current.id).order('created_at',{ascending:false}).limit(10);
      if (se) throw se;
      const names=new Map(cachedSubjects.map(s=>[s.id,s.subject_name]));
      $('content').innerHTML=`<div class="content-grid"><div class="panel"><h3>Welcome, ${esc(current.name)}</h3><p class="sub">Create a QR attendance session for your assigned subject.</p><label>Subject</label><select id="teacherSubject">${cachedSubjects.map(s=>`<option value="${esc(s.id)}">${esc(s.subject_name)}${s.subject_code?' · '+esc(s.subject_code):''}</option>`).join('')}</select><label>Validity (minutes)</label><input id="duration" type="number" min="1" max="180" value="10"><div class="action-row"><button class="btn btn-primary" onclick="generateQR()">Generate session QR →</button></div><div class="notice">Only subjects assigned to your teacher account are available.</div></div><div class="panel"><h3>Recent QR sessions</h3><p class="sub">Sessions created by you</p>${(sessions||[]).map(s=>`<p><b>${esc(names.get(s.subject_id)||'Subject')}</b><br><small class="muted">${s.is_active && new Date(s.expires_at)>new Date()?'Active':'Expired'} · ${new Date(s.created_at).toLocaleString()}</small></p>`).join('')||'<div class="empty">No sessions created yet</div>'}</div></div>`;
      if (!cachedSubjects.length) $('content').innerHTML += '<div class="notice">No subjects are assigned to your account yet. Ask the administrator to assign a subject.</div>';
    } else if (v==='generate') {
      await view('teacher');
    } else if (v==='records') {
      const rows=await getAttendanceRows(current.role==='teacher'?'teacher':'admin');
      $('content').innerHTML=recordsPanel(rows);
    } else if (v==='admin') {
      const {count}=await supabase.from('student_requests').select('id',{count:'exact',head:true}).eq('status','pending');
      const rows=await getAttendanceRows('admin');
      $('content').innerHTML=`<div class="content-grid"><div class="panel"><h3>System overview</h3><p class="sub">Manage registrations and review attendance.</p><div class="notice">Pending registration requests: <b>${count??0}</b></div><div class="action-row"><button class="btn btn-primary" onclick="view('requests')">Review requests →</button><button class="btn btn-outline" onclick="view('records')">View all records</button></div></div>${recordsPanel(rows.slice(0,8),'Latest attendance')}</div>`;
    } else if (v==='requests') {
      const [sr,tr]=await Promise.all([
        supabase.from('student_requests').select('*').eq('status','pending').order('created_at',{ascending:false}),
        supabase.from('teacher_requests').select('*').eq('status','pending').order('created_at',{ascending:false})
      ]);
      if (sr.error) throw sr.error; if (tr.error) throw tr.error;
      const reqs=[...(sr.data||[]).map(x=>({...x,type:'student'})),...(tr.data||[]).map(x=>({...x,type:'teacher'}))];
      const ids=[...new Set(reqs.map(x=>x.profile_id))];
      const [profiles,classes]=await Promise.all([
        ids.length?supabase.from('profiles').select('id,full_name,email').in('id',ids):Promise.resolve({data:[]}),
        supabase.from('classes').select('id,class_name')
      ]);
      const pm=new Map((profiles.data||[]).map(x=>[x.id,x]));
      const cm=new Map((classes.data||[]).map(x=>[x.id,x.class_name]));
      $('content').innerHTML=`<div class="panel"><h3>Pending registration requests</h3><p class="sub">Approve or reject new Student and Teacher accounts.</p><div class="table-wrap"><table><thead><tr><th>Type</th><th>Name / Email</th><th>ID</th><th>Department / Class</th><th>Action</th></tr></thead><tbody>${reqs.length?reqs.map(r=>{const p=pm.get(r.profile_id)||{};return `<tr><td>${r.type.toUpperCase()}</td><td>${esc(p.full_name||'—')}<br><small>${esc(p.email||'')}</small></td><td>${esc(r.roll_no||r.employee_id||'')}</td><td>${esc(r.type==='student'?(cm.get(r.class_id)||r.department):r.department)}</td><td><button class="btn btn-primary" onclick="approveRequest('${r.type}','${r.id}')">Approve</button> <button class="btn btn-outline" onclick="rejectRequest('${r.type}','${r.id}')">Reject</button></td></tr>`}).join(''):'<tr><td colspan="5" class="empty">No pending requests</td></tr>'}</tbody></table></div></div>`;
    } else if (v==='students') {
      const [students,profiles,classes]=await Promise.all([
        supabase.from('students').select('profile_id,roll_no,department,academic_year,division,class_id'),
        supabase.from('profiles').select('id,full_name,email'),
        supabase.from('classes').select('id,class_name')
      ]);
      if(students.error) throw students.error;
      const pm=new Map((profiles.data||[]).map(p=>[p.id,p]));
      const cm=new Map((classes.data||[]).map(c=>[c.id,c.class_name]));
      $('content').innerHTML=`<div class="panel"><h3>Approved students</h3><p class="sub">Student accounts registered in SmartAttend.</p><div class="table-wrap"><table><thead><tr><th>Roll Number</th><th>Name</th><th>Email</th><th>Department</th><th>Class</th></tr></thead><tbody>${(students.data||[]).map(s=>{const p=pm.get(s.profile_id)||{};return `<tr><td>${esc(s.roll_no)}</td><td>${esc(p.full_name||'')}</td><td>${esc(p.email||'')}</td><td>${esc(s.department)}</td><td>${esc(cm.get(s.class_id)||'')}</td></tr>`}).join('')||'<tr><td colspan="5" class="empty">No approved students</td></tr>'}</tbody></table></div></div>`;
    }
  } catch(e) {
    $('content').innerHTML=`<div class="panel"><h3>Unable to load this section</h3><p class="error">${esc(e.message||'Database request failed')}</p><p class="sub">Check Supabase table permissions and try again.</p></div>`;
  }
}

async function generateQR() {
  const subjectId=$('teacherSubject')?.value;
  const mins=Math.max(1,Math.min(180,Number($('duration')?.value)||10));
  if(!subjectId){toast('No subject is available. Ask admin to assign a subject.');return;}
  const subject=cachedSubjects.find(s=>s.id===subjectId);
  if(!subject){toast('Please select a valid subject.');return;}
  const {data,error}=await supabase.rpc('start_qr_session',{
    p_class_id:subject.class_id, p_subject_id:subject.id, p_valid_seconds:mins*60
  });
  if(error){toast(error.message);return;}
  const result=Array.isArray(data)?data[0]:data;
  if(!result?.qr_token){toast('QR session created, but no QR token was returned.');return;}
  let holder=$('qrResult');
  if(!holder){
    const panel=document.createElement('div');panel.className='panel';panel.id='qrResultPanel';
    panel.innerHTML='<h3>Generated attendance QR</h3><div id="qrResult" class="qr-result"><div class="qr-box"><div id="qrcode"></div></div><p id="qrInfo" class="sub"></p><button class="btn btn-outline" onclick="window.print()">Print QR</button></div>';
    $('content').appendChild(panel); holder=$('qrResult');
  }
  holder.classList.remove('hidden'); $('qrcode').innerHTML='';
  new QRCode($('qrcode'),{text:JSON.stringify({app:'SmartAttend',token:result.qr_token}),width:190,height:190,colorDark:'#14243a',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});
  $('qrInfo').textContent=`${subject.subject_name} · Valid for ${mins} minutes · Expires ${new Date(result.expires_at).toLocaleTimeString()}`;
  toast('QR session generated successfully');
  await loadStats();
}

async function startScanner() {
  if(!window.Html5Qrcode){toast('Scanner library is loading. Try again.');return;}
  if(scanner)return;
  scanner=new Html5Qrcode('reader');
  try {
    await scanner.start({facingMode:'environment'},{fps:10,qrbox:{width:230,height:230}},async decoded=>{
      try {
        const data=JSON.parse(decoded);
        if(data.app!=='SmartAttend'||!data.token) throw new Error();
        await markAttendance(data.token);
      } catch(e) { if(typeof decoded==='string' && decoded.trim()) await markAttendance(decoded.trim()); else toast('This is not a SmartAttend QR code'); }
    });
  } catch(e) { scanner=null; toast('Camera unavailable. Check browser permission.'); }
}
async function stopScanner() {
  if(scanner){try{await scanner.stop();scanner.clear();}catch(e){}scanner=null;}
}

async function markAttendance(token) {
  const {data,error}=await supabase.rpc('mark_qr_attendance',{p_qr_token:token});
  if(error){toast(error.message);return;}
  toast('Attendance marked successfully');
  await stopScanner();
  await loadStats();
  await view('student');
}

async function approveRequest(type,id) {
  const fn=type==='student'?'approve_student_request':'approve_teacher_request';
  const {data,error}=await supabase.rpc(fn,{request_id:id});
  if(error){toast(error.message);return;}
  toast(typeof data==='string'?data:'Registration approved');
  await loadStats(); await view('requests');
}
async function rejectRequest(type,id) {
  if(!confirm('Reject this registration request?'))return;
  const {data,error}=await supabase.rpc('reject_registration',{request_type:type,request_id:id});
  if(error){toast(error.message);return;}
  toast(typeof data==='string'?data:'Registration rejected');
  await view('requests');
}

async function exportCSV() {
  try {
    const rows=await getAttendanceRows(current.role==='student'?'student':current.role==='teacher'?'teacher':'admin');
    const csv=['Date,Student ID,Student,Session,Time,Status',...rows.map(r=>[r.date,r.studentId,r.studentName,r.sessionTitle,r.time,r.status].map(x=>'"'+String(x??'').replace(/"/g,'""')+'"').join(','))].join('\n');
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='smartattend-records.csv';a.click();URL.revokeObjectURL(a.href);
  } catch(e){toast(e.message||'Could not export records');}
}

async function registerAccount() {
  const role=$('regRole').value, name=$('regName').value.trim(), id=$('regId').value.trim();
  const email=$('regEmail').value.trim().toLowerCase(), password=$('regPassword').value, confirmPassword=$('regConfirm').value;
  const className=$('regClass').value.trim(), department=$('regDepartment').value.trim(), err=$('registerError');
  err.textContent='';
  if(!name||!id||!email||!password||!confirmPassword||(role==='student'&&!className)||(role==='teacher'&&!department)){err.textContent='Please complete all required fields.';return;}
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){err.textContent='Please enter a valid email address.';return;}
  if(password.length<6){err.textContent='Password must contain at least 6 characters.';return;}
  if(password!==confirmPassword){err.textContent='Password and Confirm Password do not match.';return;}
  if(role==='student'){
    const {data,error}=await supabase.from('classes').select('id').ilike('class_name',className).limit(1).maybeSingle();
    if(error||!data){err.textContent='Class not found. Type the exact Class Name already created by Admin.';return;}
  }
  setBusy('registerBtn',true);
  try {
    const metadata={full_name:name,registration_type:role,registration_id:id};
    if(role==='student') metadata.class_name=className;
    else metadata.department=department;
    const {data,error}=await supabase.auth.signUp({
      email,password,
      options:{data:metadata,emailRedirectTo:'https://rohugadkari02-cell.github.io/smart-qr-attendance/'}
    });
    if(error)throw error;
    $('role').value=role; $('email').value=email; $('password').value='';
    ['regName','regId','regClass','regDepartment','regEmail','regPassword','regConfirm'].forEach(k=>$(k).value='');
    showRegistration(false);
    toast(data.session?'Account created. Sign in to submit your approval request.':'Registration created. Confirm your email, then sign in to submit your approval request.');
  } catch(e){err.textContent=e.message||'Registration failed.';}
  finally{setBusy('registerBtn',false,'Register →');}
}

$('loginBtn').onclick=login;
$('logoutBtn').onclick=logout;
$('password').addEventListener('keydown',e=>{if(e.key==='Enter')login();});
$('email').addEventListener('keydown',e=>{if(e.key==='Enter')login();});
$('showRegister').onclick=()=>showRegistration(true);
$('hideRegister').onclick=()=>showRegistration(false);
$('registerBtn').onclick=registerAccount;
$('regConfirm').addEventListener('keydown',e=>{if(e.key==='Enter')registerAccount();});
updateRegistrationFields();
restoreSession();
