const $=id=>document.getElementById(id);
const seedUsers=[{id:'STU001',name:'Demo Student',email:'student',password:'stud123',role:'student'},{id:'TCH001',name:'Demo Teacher',email:'teacher',password:'teach123',role:'teacher'},{id:'ADM001',name:'Administrator',email:'admin',password:'admin123',role:'admin'}];
let users=JSON.parse(localStorage.getItem('sa_users')||'null')||seedUsers;
let records=JSON.parse(localStorage.getItem('sa_records')||'[]');
let sessions=JSON.parse(localStorage.getItem('sa_sessions')||'[]');
let current=null, scanner=null;
const save=()=>{localStorage.setItem('sa_users',JSON.stringify(users));localStorage.setItem('sa_records',JSON.stringify(records));localStorage.setItem('sa_sessions',JSON.stringify(sessions));};
const today=()=>new Date().toISOString().slice(0,10);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(s){$('toast').textContent=s;$('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),2600)}
function login(){let role=$('role').value,who=$('email').value.trim(),pass=$('password').value;let u=users.find(x=>x.role===role&&(x.email.toLowerCase()===who.toLowerCase()||x.id.toLowerCase()===who.toLowerCase())&&x.password===pass);if(!u){$('loginError').textContent='Incorrect login details. Try one of the demo accounts.';return}current=u;$('loginView').classList.add('hidden');$('dashboard').classList.remove('hidden');$('logoutBtn').classList.remove('hidden');$('userName').textContent=u.name;$('userRole').textContent=u.role.toUpperCase();$('avatar').textContent=u.name.split(' ').map(x=>x[0]).join('').slice(0,2);render()}
function logout(){if(scanner){scanner.stop().catch(()=>{});scanner=null}current=null;$('dashboard').classList.add('hidden');$('loginView').classList.remove('hidden');$('logoutBtn').classList.add('hidden');$('userName').textContent='Guest';$('userRole').textContent='Not signed in'}
function nav(items){$('nav').innerHTML=items.map((x,i)=>`<button class="${i===0?'active':''}" data-view="${x[0]}">${x[1]}</button>`).join('');$('nav').querySelectorAll('button').forEach(b=>b.onclick=()=>{document.querySelectorAll('.nav button').forEach(x=>x.classList.remove('active'));b.classList.add('active');view(b.dataset.view)})}
function stats(){let t=records.filter(r=>r.date===today()),present=t.filter(r=>r.status==='Present').length;let all=users.filter(u=>u.role==='student').length;return `<div class="stat"><small>Registered students</small><strong>${all}</strong><div class="hint">Student accounts</div></div><div class="stat"><small>Present today</small><strong>${present}</strong><div class="hint">Recorded check-ins</div></div><div class="stat"><small>Attendance records</small><strong>${records.length}</strong><div class="hint">All saved records</div></div><div class="stat"><small>Active QR sessions</small><strong>${sessions.filter(s=>s.date===today()&&s.active).length}</strong><div class="hint">Today's sessions</div></div>`}
function render(){if(current.role==='student'){nav([['student','▦  My attendance'],['scan','⌗  Scan QR']]);$('pageTitle').textContent='Student Dashboard'}else if(current.role==='teacher'){nav([['teacher','▦  Overview'],['generate','⌗  Generate QR'],['records','▤  Attendance records']]);$('pageTitle').textContent='Teacher Dashboard'}else{nav([['admin','▦  Overview'],['students','♙  Students'],['records','▤  All records']]);$('pageTitle').textContent='Admin Dashboard'}$('stats').innerHTML=stats();view(current.role==='student'?'student':current.role==='teacher'?'teacher':'admin')}
function tableRows(rows){if(!rows.length)return '<tr><td colspan="5" class="empty">No attendance records yet</td></tr>';return rows.map(r=>`<tr><td>${esc(r.date)}</td><td>${esc(r.studentName)}</td><td>${esc(r.sessionTitle)}</td><td>${esc(r.time)}</td><td><span class="pill">${esc(r.status)}</span></td></tr>`).join('')}
function recordsPanel(rows){return `<div class="panel"><h3>Attendance records</h3><p class="sub">Latest recorded attendance</p><div class="table-wrap"><table><thead><tr><th>Date</th><th>Student</th><th>Session</th><th>Time</th><th>Status</th></tr></thead><tbody>${tableRows(rows)}</tbody></table></div><div class="action-row"><button class="btn btn-outline" onclick="exportCSV()">Export CSV</button></div></div>`}
function view(v){$('content').innerHTML='';if(v==='student'){$('content').innerHTML=`<div class="content-grid">${recordsPanel(records.filter(r=>r.studentId===current.id).reverse())}<div class="panel"><h3>Quick check-in</h3><p class="sub">Scan the classroom QR code to mark attendance</p><div class="notice">Ask your teacher to display the active session QR code, then open Scan QR.</div><div class="action-row"><button class="btn btn-primary" onclick="view('scan')">Open QR Scanner →</button></div></div></div>`}
else if(v==='scan'){$('content').innerHTML=`<div class="panel"><h3>Scan attendance QR</h3><p class="sub">Allow camera access and scan the teacher's active QR code</p><div id="reader" class="scan-box"></div><div class="action-row"><button class="btn btn-primary" id="startScan">Start camera scanner</button><button class="btn btn-outline" id="stopScan">Stop scanner</button></div><div class="notice">Camera access requires HTTPS (GitHub Pages is supported) or localhost. Demo QR scanning uses this browser's local data only.</div></div>`;$('startScan').onclick=startScanner;$('stopScan').onclick=stopScanner}
else if(v==='teacher'){$('content').innerHTML=`<div class="content-grid"><div class="panel"><h3>Welcome, ${esc(current.name)}</h3><p class="sub">Create a QR attendance session for your class.</p><div class="field-row"><input id="sessionTitle" placeholder="Subject / Lecture (e.g. Metrology)"><input id="duration" type="number" min="1" max="180" value="10" title="Validity in minutes"></div><div class="action-row"><button class="btn btn-primary" onclick="generateQR()">Generate session QR →</button></div><div class="notice">The QR token is time-limited. Students can scan while the session is active.</div></div><div class="panel"><h3>Today's sessions</h3><p class="sub">Sessions created by you</p>${sessions.filter(s=>s.teacherId===current.id&&s.date===today()).map(s=>`<p><b>${esc(s.title)}</b><br><small class="muted">${esc(s.token)} · ${s.active?'Active':'Expired'}</small></p>`).join('')||'<div class="empty">No sessions created today</div>'}</div></div>`}
else if(v==='generate'){$('content').innerHTML=`<div class="panel"><h3>Generate QR session</h3><p class="sub">Create a new QR code for attendance</p><div class="field-row"><input id="sessionTitle" placeholder="Subject / Lecture"><input id="duration" type="number" min="1" max="180" value="10"></div><div class="action-row"><button class="btn btn-primary" onclick="generateQR()">Generate QR</button></div><div id="qrResult" class="hidden"><div class="qr-box"><div id="qrcode"></div></div><p id="qrInfo" class="sub"></p><button class="btn btn-outline" onclick="window.print()">Print QR</button></div></div>`}
else if(v==='records'){$('content').innerHTML=recordsPanel(records.slice().reverse())}
else if(v==='admin'){$('content').innerHTML=`<div class="content-grid"><div class="panel"><h3>System overview</h3><p class="sub">Manage students and review attendance.</p><div class="action-row"><button class="btn btn-primary" onclick="view('students')">Manage students →</button><button class="btn btn-outline" onclick="view('records')">View all records</button></div></div>${recordsPanel(records.slice().reverse().slice(0,8))}</div>`}
else if(v==='students'){$('content').innerHTML=`<div class="panel"><h3>Student accounts</h3><p class="sub">Add student access to this demo workspace</p><div class="field-row"><input id="newName" placeholder="Student full name"><input id="newId" placeholder="Student ID"><input id="newPass" placeholder="Password"></div><div class="action-row"><button class="btn btn-primary" onclick="addStudent()">Add student</button></div><div class="table-wrap" style="margin-top:20px"><table><thead><tr><th>ID</th><th>Name</th><th>Login</th></tr></thead><tbody>${users.filter(u=>u.role==='student').map(u=>`<tr><td>${esc(u.id)}</td><td>${esc(u.name)}</td><td>${esc(u.email)}</td></tr>`).join('')}</tbody></table></div></div>`}
}
function generateQR(){let title=$('sessionTitle')?.value.trim()||'Class Attendance';let mins=Math.max(1,Math.min(180,Number($('duration')?.value)||10));let token='SA-'+Math.random().toString(36).slice(2,10).toUpperCase();let s={token,title,teacherId:current.id,date:today(),expires:Date.now()+mins*60000,active:true};sessions.push(s);save();let result=$('qrResult');if(!result){view('generate');return generateQR()}result.classList.remove('hidden');$('qrcode').innerHTML='';new QRCode($('qrcode'),{text:JSON.stringify({app:'SmartAttend',token}),width:190,height:190,colorDark:'#14243a',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});$('qrInfo').textContent=`${title} · Valid for ${mins} minutes · Token ${token}`;toast('QR session generated');$('stats').innerHTML=stats()}
function startScanner(){if(!window.Html5Qrcode){toast('Scanner library is loading. Try again.');return}if(scanner)return;scanner=new Html5Qrcode('reader');scanner.start({facingMode:'environment'},{fps:10,qrbox:{width:230,height:230}},decoded=>{try{let data=JSON.parse(decoded);markAttendance(data.token)}catch(e){toast('This is not a SmartAttend QR code')}}).catch(e=>{scanner=null;toast('Camera unavailable. Check browser permission.')})}
function stopScanner(){if(scanner){scanner.stop().then(()=>{scanner.clear();scanner=null}).catch(()=>{scanner=null})}}
function markAttendance(token){let s=sessions.find(x=>x.token===token&&x.active&&x.expires>Date.now());if(!s){toast('QR invalid or expired');return}if(records.some(r=>r.studentId===current.id&&r.sessionToken===token)){toast('Attendance already marked');return}records.push({studentId:current.id,studentName:current.name,sessionToken:token,sessionTitle:s.title,date:today(),time:new Date().toLocaleTimeString(),status:'Present'});save();toast('Attendance marked successfully');stopScanner();$('stats').innerHTML=stats();view('student')}
function addStudent(){let name=$('newName').value.trim(),id=$('newId').value.trim(),pass=$('newPass').value.trim();if(!name||!id||!pass){toast('Fill all student details');return}if(users.some(u=>u.id.toLowerCase()===id.toLowerCase())){toast('Student ID already exists');return}users.push({id,name,email:id,password:pass,role:'student'});save();toast('Student added');view('students')}
function exportCSV(){let rows=records;let csv=['Date,Student ID,Student,Session,Time,Status',...rows.map(r=>[r.date,r.studentId,r.studentName,r.sessionTitle,r.time,r.status].map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(','))].join('\n');let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='smartattend-records.csv';a.click();URL.revokeObjectURL(a.href)}
$('loginBtn').onclick=login;$('logoutBtn').onclick=logout;$('password').addEventListener('keydown',e=>{if(e.key==='Enter')login()});$('email').addEventListener('keydown',e=>{if(e.key==='Enter')login()});


function showRegistration(show){
  $('registerPanel').classList.toggle('hidden', !show);
  $('loginBtn').classList.toggle('hidden', show);
  $('loginError').textContent = '';
  $('registerError').textContent = '';
  $('showRegister').classList.toggle('hidden', show);
}
function registerAccount(){
  const role = $('regRole').value;
  const name = $('regName').value.trim();
  const id = $('regId').value.trim();
  const email = $('regEmail').value.trim().toLowerCase();
  const password = $('regPassword').value;
  const confirm = $('regConfirm').value;
  const err = $('registerError');
  err.textContent = '';

  if (!name || !id || !email || !password || !confirm) {
    err.textContent = 'Please complete all fields.';
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    err.textContent = 'Please enter a valid email address.';
    return;
  }
  if (password.length < 6) {
    err.textContent = 'Password must contain at least 6 characters.';
    return;
  }
  if (password !== confirm) {
    err.textContent = 'Password and Confirm Password do not match.';
    return;
  }
  if (users.some(u => String(u.id).toLowerCase() === id.toLowerCase() ||
                      String(u.email).toLowerCase() === email)) {
    err.textContent = 'Duplicate Student / Employee ID or Email Address.';
    return;
  }

  users.push({ id, name, email, password, role });
  save();
  $('role').value = role;
  $('email').value = email;
  $('password').value = '';
  $('regName').value = '';
  $('regId').value = '';
  $('regEmail').value = '';
  $('regPassword').value = '';
  $('regConfirm').value = '';
  showRegistration(false);
  toast('Registration successful! Please sign in.');
}
$('showRegister').onclick = () => showRegistration(true);
$('hideRegister').onclick = () => showRegistration(false);
$('registerBtn').onclick = registerAccount;
$('regConfirm').addEventListener('keydown', e => { if (e.key === 'Enter') registerAccount(); });
