/* ToolShare LW6 interactive wireframe. Sample data only, no backend.
   Edit the DATA section to change sample records. Each screen is one function in SCREENS. */

// ---------- DATA (sample records) ----------
const TODAY = '2026-10-10';
const users = [
  { name: 'Ben',   email: 'borrower@demo', pass: 'demo', role: 'Borrower' },
  { name: 'Maria', email: 'maria@demo',    pass: 'demo', role: 'Borrower' },
  { name: 'Olga',  email: 'owner@demo',    pass: 'demo', role: 'Tool Owner' },
  { name: 'Admin', email: 'admin@demo',    pass: 'demo', role: 'Administrator' }
];
const db = {
  tools: [
    { id: 1, name: 'Cordless Drill',  cat: 'Power Tools', desc: '18V drill with 2 batteries', cond: 'Good', status: 'Available' },
    { id: 2, name: 'Ladder 6ft',      cat: 'Hand Tools',  desc: 'Aluminum step ladder',       cond: 'Fair', status: 'Borrowed' },
    { id: 3, name: 'Hedge Trimmer',   cat: 'Garden',      desc: 'Electric, 50 cm blade',      cond: 'Good', status: 'Available' },
    { id: 4, name: 'Pressure Washer', cat: 'Garden',      desc: '1800 PSI',                   cond: 'Good', status: 'Borrowed' },
    { id: 5, name: 'Hammer Set',      cat: 'Hand Tools',  desc: 'Set of 3 hammers',           cond: 'Good', status: 'Requested' }
  ],
  reqs: [{ id: 1, t: 5, by: 'Maria', out: '2026-10-12', ret: '2026-10-15', status: 'Pending' }],
  loans: [
    { id: 1, t: 2, by: 'Maria', out: '2026-09-28', due: '2026-10-05', back: null, cOut: 'Fair', cIn: null },
    { id: 2, t: 4, by: 'Ben',   out: '2026-10-08', due: '2026-10-11', back: null, cOut: 'Good', cIn: null },
    { id: 3, t: 1, by: 'Maria', out: '2026-09-15', due: '2026-09-20', back: '2026-09-19', cOut: 'Good', cIn: 'Good' }
  ],
  notes: []
};
const CATS = ['Hand Tools', 'Power Tools', 'Garden'];
const CONDS = ['Good', 'Fair', 'Worn', 'Damaged'];

// ---------- STATE ----------
const st = { user: null, screen: 'login', arg: null, flash: null, err: null, draft: null,
             bell: false, labels: false, color: true, q: '', cat: 'All', avail: 'All', tab: 'Users', confirm: null };
let myTools = [];
let myToolsLoading = false;
let loginInProgress = false;
let renderInFlight = 0;
let pendingRequests = [];
let pendingRequestsLoading = false;
let browseData = [];
let browseLoading = false;
let browseLoadedFor = '';
let browseKey = '';
let browseError = null;
let browseReq = 0;
let browseTimer = null;

let myToolLoans = [];
let myToolLoansLoading = false;
let myToolLoansLoaded = false;
let myToolLoansError = null;
let myToolLoansReq = 0;
let myToolLoanHistory = [];
let myToolLoanHistoryLoading = false;
let myToolLoanHistoryLoaded = false;
let myToolLoanHistoryReq = 0;
let myBorrowerLoans = [];
let myBorrowerLoansLoading = false;
let myBorrowerLoansReq = 0;
let myBorrowerLoanHistory = [];
let myBorrowerLoanHistoryLoading = false;
let myBorrowerLoanHistoryLoaded = false;
let myBorrowerLoanHistoryReq = 0;
let selectedLoan = null;
let selectedLoanLoading = false;
let selectedLoanError = null;
let selectedLoanRequestedId = null;
let selectedLoanReq = 0;
let detailLoans = [];
let detailLoading = false;
let detailLoadedFor = null;
let detailKey = null;
let detailError = null;
let detailReq = 0;

// ---------- HELPERS ----------
const $ = id => document.getElementById(id);
const tool = id => db.tools.find(t => t.id == id);

function loadMyTools() {
  if (myToolsLoading) return;
  myToolsLoading = true;
  const u = st.user;
  if (!u || u.role !== 'Tool Owner') { myToolsLoading = false; return; }
  window.toolsService.getMyTools().then(({ tools, error }) => {
    try {
      if (!st.user || st.user.role !== 'Tool Owner') { return; }
      if (error) { console.error('Failed to load my tools:', error); return; }
      const fetched = (tools || []).map(t => ({
        id: t.id, name: t.name, cat: t.category, desc: t.description,
        cond: t.condition, status: t.status
      }));
      myTools = fetched;
      fetched.forEach(t => {
        if (!db.tools.find(x => x.id === t.id)) {
          db.tools.push(t);
        }
      });
      if (!loginInProgress) render();
    } finally {
      myToolsLoading = false;
    }
  }).catch(() => {
    myToolsLoading = false;
  });
}
function loadMyToolLoans() {
  if (myToolLoansLoading) return;
  const req = ++myToolLoansReq;
  myToolLoansLoading = true;
  myToolLoansError = null;
  window.loansService.getMyToolLoans().then(({ loans, error }) => {
    if (req !== myToolLoansReq) return;
    if (error) { myToolLoansError = error.message || String(error); myToolLoans = []; }
    else {
      myToolLoans = (loans || []).map(l => ({
        id: l.id, t: l.tool_id, toolName: l.tools?.name || 'Unknown Item',
        by: l.profiles?.full_name || 'Unknown',
        out: l.borrow_date, due: l.due_date, back: l.returned_at,
        cOut: l.condition_out, cIn: l.condition_in
      }));
    }
  }).catch(e => {
    if (req !== myToolLoansReq) return;
    myToolLoansError = e?.message || String(e);
    myToolLoans = [];
  }).finally(() => {
    if (req === myToolLoansReq) {
      myToolLoansLoading = false;
      myToolLoansLoaded = true;
      if (!loginInProgress) render();
    }
  });
}
function loadMyToolLoanHistory() {
  if (myToolLoanHistoryLoading) return;
  const req = ++myToolLoanHistoryReq;
  myToolLoanHistoryLoading = true;
  window.loansService.getMyToolLoanHistory().then(({ loans, error }) => {
    if (req !== myToolLoanHistoryReq) return;
    if (error) { myToolLoanHistory = []; }
    else {
      myToolLoanHistory = (loans || []).map(l => ({
        id: l.id, t: l.tool_id, toolName: l.tools?.name || 'Unknown Item',
        by: l.profiles?.full_name || 'Unknown',
        out: l.borrow_date, due: l.due_date, back: l.returned_at,
        cOut: l.condition_out, cIn: l.condition_in
      }));
    }
  }).catch(() => {
    if (req !== myToolLoanHistoryReq) return;
    myToolLoanHistory = [];
  }).finally(() => {
    if (req === myToolLoanHistoryReq) {
      myToolLoanHistoryLoading = false;
      myToolLoanHistoryLoaded = true;
      if (!loginInProgress) render();
    }
  });
}
function loadMyBorrowerLoans() {
  if (myBorrowerLoansLoading) return;
  const req = ++myBorrowerLoansReq;
  myBorrowerLoansLoading = true;
  window.loansService.getMyActiveLoans().then(({ loans, error }) => {
    if (req !== myBorrowerLoansReq) return;
    if (error) { myBorrowerLoans = []; }
    else {
      myBorrowerLoans = (loans || []).map(l => ({
        id: l.id, t: l.tool_id, toolName: l.tools?.name || 'Unknown Item',
        by: l.profiles?.full_name || 'Unknown',
        out: l.borrow_date, due: l.due_date, back: l.returned_at,
        cOut: l.condition_out, cIn: l.condition_in
      }));
    }
  }).catch(() => {
    if (req !== myBorrowerLoansReq) return;
    myBorrowerLoans = [];
  }).finally(() => {
    if (req === myBorrowerLoansReq) {
      myBorrowerLoansLoading = false;
      if (!loginInProgress) render();
    }
  });
}
function loadMyBorrowerLoanHistory() {
  if (myBorrowerLoanHistoryLoading) return;
  const req = ++myBorrowerLoanHistoryReq;
  myBorrowerLoanHistoryLoading = true;
  window.loansService.getMyLoanHistory().then(({ loans, error }) => {
    if (req !== myBorrowerLoanHistoryReq) return;
    if (error) { myBorrowerLoanHistory = []; }
    else {
      myBorrowerLoanHistory = (loans || []).map(l => ({
        id: l.id, t: l.tool_id, toolName: l.tools?.name || 'Unknown Item',
        by: l.profiles?.full_name || 'Unknown',
        out: l.borrow_date, due: l.due_date, back: l.returned_at,
        cOut: l.condition_out, cIn: l.condition_in
      }));
    }
  }).catch(() => {
    if (req !== myBorrowerLoanHistoryReq) return;
    myBorrowerLoanHistory = [];
  }).finally(() => {
    if (req === myBorrowerLoanHistoryReq) {
      myBorrowerLoanHistoryLoading = false;
      myBorrowerLoanHistoryLoaded = true;
      if (!loginInProgress) render();
    }
  });
}
function loadSelectedLoan(id) {
  if (selectedLoanLoading) return;
  const req = ++selectedLoanReq;
  selectedLoanRequestedId = id;
  selectedLoanLoading = true;
  selectedLoanError = null;
  window.loansService.getById(id).then(({ loan, error }) => {
    if (req !== selectedLoanReq) return;
    if (error || !loan) { selectedLoanError = error?.message || 'Loan not found'; selectedLoan = null; }
    else {
      selectedLoan = {
        id: loan.id, t: loan.tool_id, toolName: loan.tools?.name || 'Unknown Item',
        by: loan.profiles?.full_name || 'Unknown',
        out: loan.borrow_date, due: loan.due_date, back: loan.returned_at,
        cOut: loan.condition_out, cIn: loan.condition_in
      };
    }
  }).catch(e => {
    if (req !== selectedLoanReq) return;
    selectedLoanError = e?.message || String(e);
    selectedLoan = null;
  }).finally(() => {
    if (req === selectedLoanReq) {
      selectedLoanLoading = false;
      if (!loginInProgress) render();
    }
  });
}
function loadPendingRequests() {
  if (pendingRequestsLoading) return;
  pendingRequestsLoading = true;
  const u = st.user;
  if (!u || u.role !== 'Tool Owner') { pendingRequestsLoading = false; return; }
  window.requestsService.getMyToolRequests().then(({ requests, error }) => {
    try {
      if (!st.user || st.user.role !== 'Tool Owner') { return; }
      if (error) { console.error('Failed to load pending requests:', error); return; }
      // Only keep 'Pending' status requests for the dashboard
      pendingRequests = (requests || [])
        .filter(r => r.status === 'Pending')
        .map(r => ({
          id: r.id, t: r.tool_id, by: r.profiles?.full_name || 'Anonymous',
          out: r.borrow_date, ret: r.return_date, status: r.status
        }));
      if (!loginInProgress) render();
    } finally {
      pendingRequestsLoading = false;
    }
  }).catch(() => {
    pendingRequestsLoading = false;
  });
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const val = (k, d = '') => esc(st.draft && st.draft[k] !== undefined ? st.draft[k] : d);
const days = d => Math.round((new Date(d) - new Date(TODAY)) / 864e5);
const isOverdue = l => !l.back && l.due < TODAY;
const tag = s => `<span class="tag t-${s.split(' ')[0]}">${s}</span>`;
const opts = (list, sel) => list.map(o => `<option ${o === sel ? 'selected' : ''}>${o}</option>`).join('');
const homeOf = r => ({ 'Borrower': 'browse', 'Tool Owner': 'dash', 'Administrator': 'records' }[r]);
const btn = (label, fn, cls = '') => `<button class="${cls}" onclick="${fn}">${label}</button>`;
const table = (heads, rows, empty) => `<div class="tw"><table><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr>${rows || `<tr><td colspan="${heads.length}">${empty}</td></tr>`}</table></div>`;

function notesFor() {
  const u = st.user, out = [];
  if (u.role === 'Borrower') {
    db.notes.filter(n => n.to === u.name).forEach(n => out.push(n.text));
    db.loans.filter(l => l.by === u.name && !l.back).forEach(l => {
      if (days(l.due) < 0) out.push(`${tool(l.t).name} is overdue. It was due ${l.due}.`);
      else if (days(l.due) <= 2) out.push(`${tool(l.t).name} is due soon (${l.due}).`);
    });
  }
  if (u.role === 'Tool Owner')
    db.loans.filter(isOverdue).forEach(l => out.push(`${tool(l.t).name} (borrowed by ${l.by}) is overdue.`));
  return out;
}

// ---------- NAVIGATION ----------
const NAV = {
  'Borrower':      [['browse', 'Browse equipment'], ['myreq', 'My requests'], ['hist', 'History']],
  'Tool Owner':    [['dash', 'Dashboard'], ['myeq', 'My equipment'], ['loans', 'Active loans'], ['hist', 'History']],
  'Administrator': [['records', 'Records'], ['report', 'Reports']]
};
const ALLOWED = { browse: ['Borrower'], detail: ['Borrower'], myreq: ['Borrower'], hist: ['Borrower', 'Tool Owner'],
  dash: ['Tool Owner'], review: ['Tool Owner'], myeq: ['Tool Owner'], eqform: ['Tool Owner'], loans: ['Tool Owner'], ret: ['Tool Owner'],
  records: ['Administrator'], adetail: ['Administrator'], report: ['Administrator'] };

function go(screen, arg = null) {
  closeModal();
  st.screen = screen; st.arg = arg; st.err = null; st.draft = null; st.bell = false;
  render();
  if (screen === 'browse') browseLoad(true);
  if (screen === 'detail') detailLoad(true);
  st.flash = null; window.scrollTo(0, 0);
}
function fail(msg, draft) { st.err = msg; st.draft = draft || null; render(); }
function done(title, text, links) { st.confirm = { title, text, links }; go('confirm'); }

// ---------- MODALS AND HELP ----------
function closeModal() { const m = document.getElementById('modal'); if (m) m.remove(); }
function ask(title, text, okLabel, fn) {
  closeModal();
  const o = document.createElement('div'); o.id = 'modal'; o.className = 'overlay'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
  o.innerHTML = `<div class="modal"><h2 style="margin-top:0">${title}</h2><p>${text}</p><div class="actions"><button class="main ok">${okLabel}</button>${fn ? '<button class="no">No, go back</button>' : ''}</div></div>`;
  o.querySelector('.ok').onclick = () => { closeModal(); if (fn) fn(); };
  if (fn) o.querySelector('.no').onclick = closeModal;
  document.body.appendChild(o); o.querySelector('.ok').focus();
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
const askApprove = id => ask('Approve this request?', 'A lending transaction will be created and the item will be marked Borrowed.', 'Yes, approve', () => decide(id, true));
const askReject = id => ask('Reject this request?', 'The borrower will be notified and the item will be Available again.', 'Yes, reject', () => decide(id, false));
const askReturn = id => ask('Confirm this return?', 'The transaction will be closed and the item marked Available.', 'Yes, confirm return', () => doReturn(id));
function askRequest() {
  const o = $('d1').value, r = $('d2').value;
  if (!o || !r || r < o) return doRequest();
  ask('Submit this request?', `You are requesting ${tool(st.arg).name} from ${o} to ${r}.`, 'Yes, submit', doRequest);
}
const HELP = {
  login: 'Enter an email and password, choose a role in "Log in as", then click Log in.',
  register: 'Fill in every field and click Create account. Cancel returns to login.',
  browse: 'Search by name or filter by category and availability. Click View details to open an item.',
  detail: 'Check the status. If the item is Available, choose dates and click Submit request.',
  myreq: 'Track your requests here. The notification button shows approvals, due dates, and overdue items.',
  hist: 'Completed loans with the item condition before and after.',
  dash: 'Pending requests wait for your decision. Overdue items are flagged. Click Review to open a request.',
  review: 'Choose the item condition before lending, then approve or reject the request.',
  myeq: 'Your equipment list. Add new items or edit existing ones.',
  eqform: 'Name and description are required. Availability is set by the system.',
  loans: 'Items currently on loan. Click Record return when an item comes back.',
  ret: 'Choose the condition on return and confirm to close the transaction.',
  records: 'Use the tabs to switch between users, equipment, and transactions. Click View for details.',
  adetail: 'Read-only details of one record.',
  report: 'Summary of lending activity: items on loan, overdue items, and completed returns.'
};
const help = () => ask('How to use this screen', HELP[st.screen] || 'Use the menu on the left to move between screens.', 'Close');

// ---------- ACTIONS ----------

const browseKeyOf = () => `${st.cat}|${st.avail}|${st.q.trim().toLowerCase()}`;
const detailKeyOf = () => String(st.arg);

function scheduleBrowse() {
  clearTimeout(browseTimer);
  browseTimer = setTimeout(() => browseLoad(true), 350);
}

async function browseLoad(force = false) {
  if (browseLoading && !force) return;
  const key = browseKeyOf();
  if (browseLoadedFor === key && !force) return;

  const req = ++browseReq;
  browseLoading = true;
  browseError = null;
  render(true);

  try {
    const { tools, error } = await window.toolsService.list({
      category: st.cat,
      status: st.avail,
      search: st.q.trim() || undefined
    });
    if (req !== browseReq) return;
    if (error) { browseError = error.message || 'Could not load equipment.'; return; }
    browseData = (tools || []).map(t => ({
      id: t.id,
      name: t.name,
      category: t.category,
      description: t.description,
      condition: t.condition,
      status: t.status,
      owner: t.profiles?.full_name || 'Unknown'
    }));
    browseLoadedFor = key;
  } catch (err) {
    if (req !== browseReq) return;
    browseError = err?.message || 'Could not load equipment.';
  } finally {
    if (req === browseReq) browseLoading = false;
  }
  if (!loginInProgress) render(true);
}

async function detailLoad(force = false) {
  if (detailLoading && !force) return;
  const key = detailKeyOf();
  if (detailLoadedFor === key && !force) return;

  const req = ++detailReq;
  detailLoading = true;
  detailError = null;
  render();

  try {
    const { tool, error: toolError } = await window.toolsService.getById(st.arg);
    if (req !== detailReq) return;
    if (toolError || !tool) {
      detailError = toolError?.message || 'Could not load this tool.';
    } else {
      const { loans, error: loansError } = await window.loansService.list({ toolId: st.arg });
      if (req !== detailReq) return;
      if (loansError) {
        detailError = loansError.message || 'Could not load loan history.';
      } else {
        detailData = {
          id: tool.id,
          name: tool.name,
          description: tool.description,
          category: tool.category,
          condition: tool.condition,
          status: tool.status,
          owner: tool.profiles?.full_name || 'Unknown'
        };
        detailLoans = (loans || []).map(l => ({
          borrower: l.profiles?.full_name || 'Unknown',
          out: l.borrow_date,
          returned: l.returned_at
        }));
        detailLoadedFor = key;
      }
    }
  } catch (err) {
    if (req !== detailReq) return;
    detailError = err?.message || 'Could not load this tool.';
  } finally {
    if (req === detailReq) detailLoading = false;
  }
  if (!loginInProgress) render();
}

async function doLogin(e) {
  if (e) e.preventDefault();

  const email = $('em').value.trim();
  const pass = $('pw').value;
  const role = $('lr').value;

  // Check if this is a re-render after failed login (draft has email but password was cleared)
  const isRetryAfterFailure = st.draft && st.draft.em && !st.draft.pw;

  let hasError = false;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    showFieldError('em', 'emailError', 'Please enter a valid email address');
    hasError = true;
  } else {
    clearFieldError('em', 'emailError');
  }
  if (!pass) {
    // Show more helpful message on retry after failed login
    const msg = isRetryAfterFailure ? 'Please re-enter your password' : 'Password is required';
    showFieldError('pw', 'passwordError', msg);
    hasError = true;
  } else {
    clearFieldError('pw', 'passwordError');
  }
  if (!role) {
    showFieldError('lr', 'roleError', 'Please select a role');
    hasError = true;
  } else {
    clearFieldError('lr', 'roleError');
  }
  if (hasError) return false;

  // Set loading state on submit button
  const submitBtn = $('submitBtn');
  if (submitBtn) submitBtn.classList.add('loading');

  loginInProgress = true;

  try {
    const { user, profile, error } = await window.authService.signIn({
      email,
      password: pass
    });

    if (error) {
      if (submitBtn) submitBtn.classList.remove('loading');
      return fail(error, { em: email, lr: role, pw: pass });
    }
    if (!user || !profile) {
      if (submitBtn) submitBtn.classList.remove('loading');
      return fail('Could not load your account profile. Please check your Supabase setup.');
    }
    if (profile.role !== role) {
      if (submitBtn) submitBtn.classList.remove('loading');
      return fail(`You registered as a ${profile.role}. Please select "${profile.role}" to sign in.`);
    }
    st.user = {
      name: profile.full_name,
      email: user.email,
      role: profile.role
    };
    if (profile.role === 'Tool Owner') loadMyTools();
    go(homeOf(profile.role));
    return false;
  } finally {
    loginInProgress = false;
    if (submitBtn) submitBtn.classList.remove('loading');
  }
}

async function logout() {
  const { error } = await window.authService.signOut()
  if (error) {
    alert('Sign out failed: ' + error)
    return
  }
  st.user = null
  st.bell = false
  clearLoanState()
  go('login')
}

function clearLoanState() {
  myToolsLoading = false
  myToolLoans = []
  myToolLoansLoading = false
  myToolLoansLoaded = false
  myToolLoansError = null
  myToolLoansReq++
  myToolLoanHistory = []
  myToolLoanHistoryLoading = false
  myToolLoanHistoryLoaded = false
  myToolLoanHistoryReq++
  myBorrowerLoans = []
  myBorrowerLoansLoading = false
  myBorrowerLoansReq++
  myBorrowerLoanHistory = []
  myBorrowerLoanHistoryLoading = false
  myBorrowerLoanHistoryLoaded = false
  myBorrowerLoanHistoryReq++
  selectedLoan = null
  selectedLoanLoading = false
  selectedLoanError = null
  selectedLoanRequestedId = null
  selectedLoanReq++
}

async function doRegister(e) {
  if (e) e.preventDefault();

  const name = $('rn').value.trim();
  const email = $('re').value.trim();
  const pass = $('rp').value;
  const role = $('rr').value;

  // Client-side validation
  // Check if this is a re-render after failed registration (draft has data but password was cleared)
  const isRetryAfterFailure = st.draft && st.draft.em && !st.draft.pw;

  let hasError = false;

  if (!name) {
    showFieldError('rn', 'nameError', 'Full name is required');
    hasError = true;
  } else {
    clearFieldError('rn', 'nameError');
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    showFieldError('re', 'regEmailError', 'Please enter a valid email address');
    hasError = true;
  } else {
    clearFieldError('re', 'regEmailError');
  }

  if (!pass || pass.length < 8) {
    // Show more helpful message on retry after failed registration
    const msg = isRetryAfterFailure ? 'Please re-enter your password (min 8 characters)' : 'Password must be at least 8 characters';
    showFieldError('rp', 'regPasswordError', msg);
    hasError = true;
  } else {
    clearFieldError('rp', 'regPasswordError');
  }

  if (!role) {
    showFieldError('rr', 'regRoleError', 'Please select a role');
    hasError = true;
  } else {
    clearFieldError('rr', 'regRoleError');
  }

  if (hasError) return false;

  // Set loading state on submit button
  const submitBtn = $('regSubmitBtn');
  if (submitBtn) submitBtn.classList.add('loading');

  try {
    // Register through Supabase
    const { user, error } = await window.authService.signUp({
      email,
      password: pass,
      fullName: name,
      role
    });

    if (error) {
      return fail(error, { name, em: email, role, pw: pass });
    }

    if (!user) {
      return fail('Registration could not be completed. Please try again.');
    }

    done(
      'Account created',
      `Your account for ${esc(name)} has been created. Please check your email if confirmation is required.`,
      [['Go to login', "go('login')"]]
    );

    return false;
  } finally {
    if (submitBtn) submitBtn.classList.remove('loading');
  }
}

// --- Password Reset Actions ---
async function doForgotPassword(e) {
  if (e) e.preventDefault();

  const email = $('fpe').value.trim();

  let hasError = false;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    showFieldError('fpe', 'fpEmailError', 'Please enter a valid email address');
    hasError = true;
  } else {
    clearFieldError('fpe', 'fpEmailError');
  }
  if (hasError) return false;

  const submitBtn = $('fpSubmitBtn');
  if (submitBtn) submitBtn.classList.add('loading');

  try {
    const { error } = await window.authService.requestPasswordReset(email);

    if (error) {
      if (submitBtn) submitBtn.classList.remove('loading');
      return fail(error, { fpe: email });
    }

    done(
      'Reset link sent',
      `If an account exists for ${esc(email)}, you will receive an email with a link to reset your password.`,
      [['Back to sign in', "go('login')"]]
    );

    return false;
  } finally {
    if (submitBtn) submitBtn.classList.remove('loading');
  }
}

async function doResetPassword(e) {
  if (e) e.preventDefault();

  const newPassword = $('np').value;
  const confirmPassword = $('cnp').value;

  let hasError = false;

  if (!newPassword || newPassword.length < 8) {
    showFieldError('np', 'newPasswordError', 'Password must be at least 8 characters');
    hasError = true;
  } else {
    clearFieldError('np', 'newPasswordError');
  }

  if (newPassword !== confirmPassword) {
    showFieldError('cnp', 'confirmPasswordError', 'Passwords do not match');
    hasError = true;
  } else {
    clearFieldError('cnp', 'confirmPasswordError');
  }

  if (hasError) return false;

  const submitBtn = $('rpSubmitBtn');
  if (submitBtn) submitBtn.classList.add('loading');

  try {
    const { error } = await window.authService.updatePassword(newPassword);

    if (error) {
      if (submitBtn) submitBtn.classList.remove('loading');
      return fail(error, { np: newPassword, cnp: confirmPassword });
    }

    done(
      'Password updated',
      'Your password has been successfully updated. You can now sign in with your new password.',
      [['Go to sign in', "go('login')"]]
    );

    return false;
  } finally {
    if (submitBtn) submitBtn.classList.remove('loading');
  }
}

// --- Auth UI helpers (EXACT from login.html) ---
function togglePassword(inputId, btn) {
  const input = $(inputId);
  const eye = btn.querySelector('.icon-eye');
  const eyeOff = btn.querySelector('.icon-eye-off');
  const isPassword = input.type === 'password';
  input.type = isPassword ? 'text' : 'password';
  btn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
  btn.setAttribute('aria-pressed', isPassword);
  if (eye) eye.style.display = isPassword ? 'none' : 'block';
  if (eyeOff) eyeOff.style.display = isPassword ? 'block' : 'none';
}
function showFieldError(inputId, errorId, message) {
  const input = $(inputId);
  const errorEl = $(errorId);
  if (input) input.classList.add('error');
  if (errorEl) {
    const span = errorEl.querySelector('span');
    if (span) span.textContent = message;
    errorEl.classList.add('visible');
  }
}
function clearFieldError(inputId, errorId) {
  const input = $(inputId);
  const errorEl = $(errorId);
  if (input) input.classList.remove('error');
  if (errorEl) errorEl.classList.remove('visible');
}
async function doRequest() {
  const o = $('d1').value, r = $('d2').value;
  if (!o || !r) return fail('Enter both a borrow date and an expected return date.', { d1: o, d2: r });
  if (r < o) return fail('The return date cannot be before the borrow date.', { d1: o, d2: r });
  if (st.submittingRequest) return;
  st.submittingRequest = true;
  let request, error;
  try {
    ({ request, error } = await window.requestsService.create({ tool_id: st.arg, borrow_date: o, return_date: r }));
  } catch (e) {
    st.submittingRequest = false;
    return fail(`Failed to submit request: Unexpected error.`);
  } finally {
    st.submittingRequest = false;
  }
  if (error) {
    return fail(`Failed to submit request: ${error.message}`);
  }
  // Use the real request's joined tool data; fall back to in-memory lookup
  const toolName = request?.tools?.name || tool(st.arg)?.name || 'this equipment';
  done('Request submitted', `Your request for ${toolName} is Pending. The tool owner will approve or reject it.`,
       [['View my requests', "go('myreq')"], ['Back to browse', "go('browse')"]]);
}
async function decide(id, ok) {
  const status = ok ? 'Approved' : 'Rejected';
  const { request, error } = await window.requestsService.updateStatus(id, status);
  if (error) {
    fail(`Failed to ${ok ? 'approve' : 'reject'} request: ${error.message}`);
    return;
  }
  const toolName = request?.tools?.name || 'this item';
  // Update local mock for UI consistency only after Supabase succeeds
  const r = db.reqs.find(x => x.id == id);
  const t = r ? tool(r.t) : null;
  if (r) {
    r.status = status;
    if (ok && t) {
      t.status = 'Borrowed';
      db.loans.push({ id: db.loans.length + 1, t: t.id, by: r.by, out: r.out, due: r.ret, back: null, cOut: $('co').value, cIn: null });
    } else if (t) {
      t.status = 'Available';
    }
  }
  done(ok ? 'Request approved' : 'Request rejected',
       ok ? `Request for ${toolName} approved. A lending transaction was created.` : `Request for ${toolName} was rejected.`,
       [['Back to dashboard', "go('dash')"], ['View active loans', "go('loans')"]]);
}
async function saveTool() {
  const d = { n: $('n').value.trim(), c: $('c').value, de: $('de').value.trim(), cn: $('cn').value };
  if (!d.n) return fail('Equipment name is required.', d);
  if (!d.de) return fail('Add a short description of the equipment.', d);

  const payload = { name: d.n, category: d.c, description: d.de, condition: d.cn };

  if (st.arg) {
    if (/^\d+$/.test(String(st.arg))) {
      return fail('This is demonstration data and cannot be edited in the database.', d);
    }
    const { error } = await window.toolsService.update(st.arg, payload);
    if (error) return fail('Save failed: ' + (error.message || String(error)), d);
    const t = tool(st.arg);
    if (t) {
      Object.assign(t, { name: d.n, cat: d.c, desc: d.de, cond: d.cn });
      const mt = myTools.find(x => x.id === st.arg);
      if (mt) Object.assign(mt, { name: d.n, cat: d.c, desc: d.de, cond: d.cn });
    }
  } else {
    const { tool: saved, error } = await window.toolsService.create(payload);
    if (error) return fail('Save failed: ' + (error.message || String(error)), d);
    if (saved) {
      const entry = { id: saved.id, name: saved.name, cat: saved.category, desc: saved.description, cond: saved.condition, status: saved.status };
      db.tools.push(entry);
      if (st.user && st.user.role === 'Tool Owner') myTools.push(entry);
    }
  }

  done('Equipment saved', `${esc(d.n)} is saved in your equipment list.`, [['Back to my equipment', "go('myeq')"], ['Add another', "go('eqform')"]]);
}
function doReturn(id) {
  const l = db.loans.find(x => x.id == id);
  l.back = TODAY; l.cIn = $('ci').value; tool(l.t).status = 'Available'; tool(l.t).cond = l.cIn;
  done('Return recorded', `The transaction for ${tool(l.t).name} is closed and the item is Available.`,
       [['Back to active loans', "go('loans')"], ['View history', "go('hist')"]]);
}

// ---------- SCREENS ----------
const SCREENS = {
// Callback screen for Supabase email confirmation redirect
callback: () => ({ title: 'Verifying...', fr: '', body: `
<div class="auth">
  <aside class="brand-panel" aria-hidden="true">
    <header class="auth-brand">
      <a href="#" class="auth-logo" aria-label="ToolShare Home">
        <svg class="auth-logo-mark" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="currentColor" opacity="0.15"/>
          <path d="M8 12h16M8 16h12M8 20h8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="24" cy="20" r="4" stroke="currentColor" stroke-width="2.5"/>
          <path d="M24 16v4M22 18h4" stroke="var(--auth-accent)" stroke-width="2" stroke-linecap="round"/>
        </svg>
        <span class="auth-logo-text">Tool<span>Share</span></span>
      </a>
    </header>
    <main class="auth-hero">
      <h1 class="auth-tagline">Verifying your email...</h1>
      <p class="auth-desc">Please wait while we confirm your account.</p>
    </main>
    <footer class="auth-foot">
      <p>By continuing, you agree to our <a href="#">Terms of Service</a> and <a href="#">Privacy Policy</a>.</p>
    </footer>
  </aside>
  <main class="form-panel">
    <div class="auth-card" role="status" aria-live="polite">
      <div class="auth-confirm-status">
        <svg class="btn-loader" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke-opacity="0.25"/><path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor"/></svg>
      </div>
      <h2 class="auth-confirm-title">Verifying...</h2>
      <p class="auth-confirm-message">Please wait while we verify your email address.</p>
    </div>
  </main>
</div>
<script>
  // Supabase will automatically detect the session from the URL hash
  // and the auth state change listener in main.js will handle the rest
  // Just redirect to login after a moment
  setTimeout(() => {
    if (window.go) window.go('login');
  }, 2000);
</script>` }),

login: () => ({ title: 'Login', fr: 'FR-01, FR-02', body: `
<div class="auth">
  <!-- LEFT PANEL - BRAND -->
  <aside class="brand-panel" aria-hidden="true">
    <header class="auth-brand">
      <a href="#" class="auth-logo" aria-label="ToolShare Home">
        <svg class="auth-logo-mark" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="currentColor" opacity="0.15"/>
          <path d="M8 12h16M8 16h12M8 20h8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="24" cy="20" r="4" stroke="currentColor" stroke-width="2.5"/>
          <path d="M24 16v4M22 18h4" stroke="var(--auth-accent)" stroke-width="2" stroke-linecap="round"/>
        </svg>
        <span class="auth-logo-text">Tool<span>Share</span></span>
      </a>
    </header>

    <main class="auth-hero">
      <h1 class="auth-tagline">Share tools.<br>Build <span class="accent">community</span>.</h1>
      <p class="auth-desc">The simplest way to lend, borrow, and track equipment with neighbors you trust.</p>
    </main>

    <section class="auth-features" aria-label="Key features">
      <div class="auth-feature">
        <svg class="auth-feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
        <span class="auth-feature-text">Quick <span>borrowing</span></span>
      </div>
      <div class="auth-feature">
        <svg class="auth-feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
        <span class="auth-feature-text">Trusted <span>network</span></span>
      </div>
      <div class="auth-feature">
        <svg class="auth-feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>
        <span class="auth-feature-text">Smart <span>tracking</span></span>
      </div>
    </section>

    <footer class="auth-foot">
      <p>By continuing, you agree to our <a href="#">Terms of Service</a> and <a href="#">Privacy Policy</a>.</p>
    </footer>
  </aside>

  <!-- RIGHT PANEL - LOGIN FORM -->
  <main class="form-panel">
    <div class="auth-card" role="main">
      <header class="auth-card-head">
        <h2 class="auth-card-title">Welcome back</h2>
        <p class="auth-card-sub">Sign in to access your ToolShare dashboard</p>
      </header>

      <form id="loginForm" onsubmit="return doLogin(event)" novalidate>
        <div class="auth-field">
          <label for="em" class="auth-label">Email</label>
          <div class="auth-input-wrap">
            <input type="email" id="em" name="email" class="auth-input" placeholder="you@example.com" autocomplete="email" value="${val('em')}" required aria-describedby="emailError" autocapitalize="off">
            <svg class="auth-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
          </div>
          <div id="emailError" class="auth-error" role="alert" aria-live="polite"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><span>Please enter a valid email address</span></div>
        </div>
        <div class="auth-field">
          <label for="pw" class="auth-label">Password</label>
          <div class="auth-input-wrap">
            <input type="password" id="pw" name="password" class="auth-input" placeholder="••••••••" autocomplete="current-password" required aria-describedby="passwordError">
            <button type="button" class="auth-toggle" id="togglePassword" onclick="togglePassword('pw', this)" aria-label="Show password" aria-pressed="false"><svg class="icon-eye" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg><svg class="icon-eye-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:none"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><line x1="2" y1="2" x2="22" y2="22"/></svg></button>
          </div>
          <div id="passwordError" class="auth-error" role="alert" aria-live="polite"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><span>Password is required</span></div>
        </div>
        <div class="auth-field">
          <label for="lr" class="auth-label">Log in as</label>
          <div class="auth-select-wrap">
            <select id="lr" name="role" class="auth-select" required aria-describedby="roleError">${opts(['Borrower', 'Tool Owner', 'Administrator'], st.draft && st.draft.lr)}</select>
            <svg class="auth-select-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
          </div>
          <div id="roleError" class="auth-error" role="alert" aria-live="polite"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><span>Please select a role</span></div>
        </div>
        <button type="submit" class="auth-btn" id="submitBtn"><span class="btn-text">Sign in</span><svg class="btn-loader" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke-opacity="0.25"/><path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor"/></svg></button>
      </form>
      <footer class="auth-card-foot">
        <a href="#" class="auth-link" onclick="go('forgotPassword')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z"/><path d="M9 12L11 14L15 10"/></svg>Forgot password?</a>
        <a href="#" class="auth-link" onclick="go('register')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>Create an account</a>
      </footer>
    </div>
  </main>
</div>` }),

register: () => ({ title: 'Create account', fr: 'FR-01, NFR-09', body: `
<div class="auth">
  <!-- LEFT PANEL - BRAND -->
  <aside class="brand-panel" aria-hidden="true">
    <header class="auth-brand">
      <a href="#" class="auth-logo" aria-label="ToolShare Home">
        <svg class="auth-logo-mark" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="currentColor" opacity="0.15"/>
          <path d="M8 12h16M8 16h12M8 20h8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="24" cy="20" r="4" stroke="currentColor" stroke-width="2.5"/>
          <path d="M24 16v4M22 18h4" stroke="var(--auth-accent)" stroke-width="2" stroke-linecap="round"/>
        </svg>
        <span class="auth-logo-text">Tool<span>Share</span></span>
      </a>
    </header>

    <main class="auth-hero">
      <h1 class="auth-tagline">Join the <span class="accent">network</span>.</h1>
      <p class="auth-desc">Create your account to start borrowing and lending tools in your community.</p>
    </main>

    <section class="auth-features" aria-label="Key features">
      <div class="auth-feature">
        <svg class="auth-feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
        <span class="auth-feature-text">Quick <span>borrowing</span></span>
      </div>
      <div class="auth-feature">
        <svg class="auth-feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
        <span class="auth-feature-text">Trusted <span>network</span></span>
      </div>
      <div class="auth-feature">
        <svg class="auth-feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>
        <span class="auth-feature-text">Smart <span>tracking</span></span>
      </div>
    </section>

    <footer class="auth-foot">
      <p>By continuing, you agree to our <a href="#">Terms of Service</a> and <a href="#">Privacy Policy</a>.</p>
    </footer>
  </aside>

  <!-- RIGHT PANEL - REGISTER FORM -->
  <main class="form-panel">
    <div class="auth-card" role="main">
      <header class="auth-card-head">
        <h2 class="auth-card-title">Create account</h2>
        <p class="auth-card-sub">Enter your details to get started</p>
      </header>

      <form id="registerForm" onsubmit="return doRegister(event)" novalidate>
        <div class="auth-field">
          <label for="rn" class="auth-label">Full name</label>
          <div class="auth-input-wrap">
            <input type="text" id="rn" name="name" class="auth-input" placeholder="Your name" autocomplete="name" value="${val('name')}" required aria-describedby="nameError">
            <svg class="auth-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
          </div>
          <div id="nameError" class="auth-error" role="alert" aria-live="polite"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><span>Full name is required</span></div>
        </div>
        <div class="auth-field">
          <label for="re" class="auth-label">Email</label>
          <div class="auth-input-wrap">
            <input type="email" id="re" name="email" class="auth-input" placeholder="you@example.com" autocomplete="email" value="${val('em')}" required aria-describedby="regEmailError" autocapitalize="off">
            <svg class="auth-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
          </div>
          <div id="regEmailError" class="auth-error" role="alert" aria-live="polite"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><span>Please enter a valid email address</span></div>
        </div>
        <div class="auth-field">
          <label for="rp" class="auth-label">Password</label>
          <div class="auth-input-wrap">
            <input type="password" id="rp" name="password" class="auth-input" placeholder="••••••••" autocomplete="new-password" required aria-describedby="regPasswordError" minlength="8">
            <button type="button" class="auth-toggle" id="toggleRegPassword" onclick="togglePassword('rp', this)" aria-label="Show password" aria-pressed="false"><svg class="icon-eye" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg><svg class="icon-eye-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:none"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><line x1="2" y1="2" x2="22" y2="22"/></svg></button>
          </div>
          <div id="regPasswordError" class="auth-error" role="alert" aria-live="polite"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><span>Password must be at least 8 characters</span></div>
        </div>
        <div class="auth-field">
          <label for="rr" class="auth-label">Role</label>
          <div class="auth-select-wrap">
            <select id="rr" name="role" class="auth-select" required aria-describedby="regRoleError">${opts(['Borrower', 'Tool Owner'], st.draft && st.draft.role)}</select>
            <svg class="auth-select-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
          </div>
          <div id="regRoleError" class="auth-error" role="alert" aria-live="polite"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><span>Please select a role</span></div>
        </div>
        <button type="submit" class="auth-btn" id="regSubmitBtn"><span class="btn-text">Create account</span><svg class="btn-loader" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke-opacity="0.25"/><path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor"/></svg></button>
      </form>
      <footer class="auth-card-foot">
        <a href="#" class="auth-link" onclick="go('login')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>Back to sign in</a>
      </footer>
    </div>
  </main>
</div>` }),

forgotPassword: () => ({ title: 'Reset password', fr: 'FR-01, NFR-09', body: `
<div class="auth">
  <!-- LEFT PANEL - BRAND -->
  <aside class="brand-panel" aria-hidden="true">
    <header class="auth-brand">
      <a href="#" class="auth-logo" aria-label="ToolShare Home">
        <svg class="auth-logo-mark" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="currentColor" opacity="0.15"/>
          <path d="M8 12h16M8 16h12M8 20h8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="24" cy="20" r="4" stroke="currentColor" stroke-width="2.5"/>
          <path d="M24 16v4M22 18h4" stroke="var(--auth-accent)" stroke-width="2" stroke-linecap="round"/>
        </svg>
        <span class="auth-logo-text">Tool<span>Share</span></span>
      </a>
    </header>

    <main class="auth-hero">
      <h1 class="auth-tagline">Reset your <span class="accent">password</span>.</h1>
      <p class="auth-desc">Enter your email and we'll send you a link to create a new password.</p>
    </main>

    <section class="auth-features" aria-label="Key features">
      <div class="auth-feature">
        <svg class="auth-feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
        <span class="auth-feature-text">Quick <span>borrowing</span></span>
      </div>
      <div class="auth-feature">
        <svg class="auth-feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
        <span class="auth-feature-text">Trusted <span>network</span></span>
      </div>
      <div class="auth-feature">
        <svg class="auth-feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>
        <span class="auth-feature-text">Smart <span>tracking</span></span>
      </div>
    </section>

    <footer class="auth-foot">
      <p>By continuing, you agree to our <a href="#">Terms of Service</a> and <a href="#">Privacy Policy</a>.</p>
    </footer>
  </aside>

  <!-- RIGHT PANEL - FORGOT PASSWORD FORM -->
  <main class="form-panel">
    <div class="auth-card" role="main">
      <header class="auth-card-head">
        <h2 class="auth-card-title">Forgot password?</h2>
        <p class="auth-card-sub">Enter your email to receive a reset link</p>
      </header>

      <form id="forgotPasswordForm" onsubmit="return doForgotPassword(event)" novalidate>
        <div class="auth-field">
          <label for="fpe" class="auth-label">Email</label>
          <div class="auth-input-wrap">
            <input type="email" id="fpe" name="email" class="auth-input" placeholder="you@example.com" autocomplete="email" value="${val('fpe')}" required aria-describedby="fpEmailError" autocapitalize="off">
            <svg class="auth-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
          </div>
          <div id="fpEmailError" class="auth-error" role="alert" aria-live="polite"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><span>Please enter a valid email address</span></div>
        </div>
        <button type="submit" class="auth-btn" id="fpSubmitBtn"><span class="btn-text">Send reset link</span><svg class="btn-loader" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke-opacity="0.25"/><path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor"/></svg></button>
      </form>
      <footer class="auth-card-foot">
        <a href="#" class="auth-link" onclick="go('login')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>Back to sign in</a>
      </footer>
    </div>
  </main>
</div>` }),

resetPassword: () => ({ title: 'Create new password', fr: 'FR-01, NFR-09', body: `
<div class="auth">
  <!-- LEFT PANEL - BRAND -->
  <aside class="brand-panel" aria-hidden="true">
    <header class="auth-brand">
      <a href="#" class="auth-logo" aria-label="ToolShare Home">
        <svg class="auth-logo-mark" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="currentColor" opacity="0.15"/>
          <path d="M8 12h16M8 16h12M8 20h8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="24" cy="20" r="4" stroke="currentColor" stroke-width="2.5"/>
          <path d="M24 16v4M22 18h4" stroke="var(--auth-accent)" stroke-width="2" stroke-linecap="round"/>
        </svg>
        <span class="auth-logo-text">Tool<span>Share</span></span>
      </a>
    </header>

    <main class="auth-hero">
      <h1 class="auth-tagline">Create a <span class="accent">new password</span>.</h1>
      <p class="auth-desc">Your new password must be different from previous passwords.</p>
    </main>

    <section class="auth-features" aria-label="Key features">
      <div class="auth-feature">
        <svg class="auth-feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
        <span class="auth-feature-text">Quick <span>borrowing</span></span>
      </div>
      <div class="auth-feature">
        <svg class="auth-feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
        <span class="auth-feature-text">Trusted <span>network</span></span>
      </div>
      <div class="auth-feature">
        <svg class="auth-feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>
        <span class="auth-feature-text">Smart <span>tracking</span></span>
      </div>
    </section>

    <footer class="auth-foot">
      <p>By continuing, you agree to our <a href="#">Terms of Service</a> and <a href="#">Privacy Policy</a>.</p>
    </footer>
  </aside>

  <!-- RIGHT PANEL - RESET PASSWORD FORM -->
  <main class="form-panel">
    <div class="auth-card" role="main">
      <header class="auth-card-head">
        <h2 class="auth-card-title">Set new password</h2>
        <p class="auth-card-sub">Enter your new password below</p>
      </header>

      <form id="resetPasswordForm" onsubmit="return doResetPassword(event)" novalidate>
        <div class="auth-field">
          <label for="np" class="auth-label">New password</label>
          <div class="auth-input-wrap">
            <input type="password" id="np" name="newPassword" class="auth-input" placeholder="••••••••" autocomplete="new-password" required aria-describedby="newPasswordError" minlength="8">
            <button type="button" class="auth-toggle" id="toggleNewPassword" onclick="togglePassword('np', this)" aria-label="Show password" aria-pressed="false"><svg class="icon-eye" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg><svg class="icon-eye-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:none"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><line x1="2" y1="2" x2="22" y2="22"/></svg></button>
          </div>
          <div id="newPasswordError" class="auth-error" role="alert" aria-live="polite"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><span>Password must be at least 8 characters</span></div>
        </div>
        <div class="auth-field">
          <label for="cnp" class="auth-label">Confirm new password</label>
          <div class="auth-input-wrap">
            <input type="password" id="cnp" name="confirmPassword" class="auth-input" placeholder="••••••••" autocomplete="new-password" required aria-describedby="confirmPasswordError" minlength="8">
            <button type="button" class="auth-toggle" id="toggleConfirmPassword" onclick="togglePassword('cnp', this)" aria-label="Show password" aria-pressed="false"><svg class="icon-eye" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg><svg class="icon-eye-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:none"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><line x1="2" y1="2" x2="22" y2="22"/></svg></button>
          </div>
          <div id="confirmPasswordError" class="auth-error" role="alert" aria-live="polite"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><span>Passwords do not match</span></div>
        </div>
        <button type="submit" class="auth-btn" id="rpSubmitBtn"><span class="btn-text">Update password</span><svg class="btn-loader" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke-opacity="0.25"/><path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor"/></svg></button>
      </form>
      <footer class="auth-card-foot">
        <a href="#" class="auth-link" onclick="go('login')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>Back to sign in</a>
      </footer>
    </div>
  </main>
</div>` }),

confirm: () => {
  const isAccountCreated = st.confirm.title === 'Account created';
  const title = st.confirm.title;
  const text = st.confirm.text;
  const links = st.confirm.links;

  if (isAccountCreated && !st.user) {
    // Premium split layout for account created confirmation
    const linkHtml = links.map(([l, f], i) => `<a href="#" class="auth-btn ${i === 0 ? '' : 'secondary'}" onclick="${f}">${l}</a>`).join('');
    return { title, fr: '', body: `
<div class="auth">
  <!-- LEFT PANEL - BRAND -->
  <aside class="brand-panel" aria-hidden="true">
    <header class="auth-brand">
      <a href="#" class="auth-logo" aria-label="ToolShare Home">
        <svg class="auth-logo-mark" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="currentColor" opacity="0.15"/>
          <path d="M8 12h16M8 16h12M8 20h8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="24" cy="20" r="4" stroke="currentColor" stroke-width="2.5"/>
          <path d="M24 16v4M22 18h4" stroke="var(--auth-accent)" stroke-width="2" stroke-linecap="round"/>
        </svg>
        <span class="auth-logo-text">Tool<span>Share</span></span>
      </a>
    </header>

    <main class="auth-hero">
      <h1 class="auth-tagline">Welcome to<br><span class="accent">ToolShare</span>.</h1>
      <p class="auth-desc">You're all set. Start borrowing and lending tools with your neighbors today.</p>
    </main>

    <section class="auth-features" aria-label="Key features">
      <div class="auth-feature">
        <svg class="auth-feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
        <span class="auth-feature-text">Quick <span>borrowing</span></span>
      </div>
      <div class="auth-feature">
        <svg class="auth-feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
        <span class="auth-feature-text">Trusted <span>network</span></span>
      </div>
      <div class="auth-feature">
        <svg class="auth-feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>
        <span class="auth-feature-text">Smart <span>tracking</span></span>
      </div>
    </section>

    <footer class="auth-foot">
      <p>By continuing, you agree to our <a href="#">Terms of Service</a> and <a href="#">Privacy Policy</a>.</p>
    </footer>
  </aside>

  <!-- RIGHT PANEL - CONFIRMATION CARD -->
  <main class="form-panel">
    <div class="auth-card auth-confirm-card" role="status" aria-live="polite">
      <div class="auth-confirm-status">
        <span class="status-pill success">Registration complete</span>
      </div>
      <h2 class="auth-confirm-title">Account created</h2>
      <p class="auth-confirm-message">${text}</p>
      <div class="auth-confirm-actions">${linkHtml}</div>
    </div>
  </main>
</div>` };
  }

  // Generic confirm screen (for other confirmations)
  return { title, fr: '', body: `<div class="ok">${title}</div><p>${text}</p>
  <div class="actions">${links.map(([l, f], i) => btn(l, f, i ? '' : 'main')).join('')}</div>` };
},

denied: () => ({ title: 'Access denied', fr: 'FR-02, NFR-04', body: `<div class="err">Your role cannot open this screen.</div>${btn('Go to my home screen', `go('${homeOf(st.user.role)}')`)}` }),

browse: () => {
  const L = browseData;
  return { title: 'Browse equipment', fr: 'FR-06, FR-07, FR-08', body: `
  <div class="box cols"><div><label class="f">Search by name</label><input type="text" id="q" value="${esc(st.q)}" oninput="st.q=this.value;scheduleBrowse()"></div>
  <div><label class="f">Category</label><select onchange="st.cat=this.value;browseLoad(true)">${opts(['All', ...CATS], st.cat)}</select></div>
  <div><label class="f">Availability</label><select onchange="st.avail=this.value;browseLoad(true)">${opts(['All', 'Available'], st.avail)}</select></div></div>
  <div class="grid">${browseLoading ? '<div class="empty">Loading equipment...</div>' : L.map(t => `<div class="card"><div class="ph">${esc(t.name.charAt(0))}</div><b>${esc(t.name)}</b><span>${esc(t.category)}</span>${tag(t.status)}${btn('View details', `go('detail','${t.id}')`)}</div>`).join('')}</div>
  ${browseError ? `<div class="err">${esc(browseError)} ${btn('Retry', "browseLoad(true)")}</div>` : ''}
  ${browseLoading || browseError ? '' : L.length ? '' : '<div class="empty">No equipment matches your search. Change the search or filters.</div>'}` };
},
detail: () => {
  const t = detailData;
  const past = t ? (detailLoans || []) : [];
  return { title: t ? t.name : 'Tool details', fr: 'FR-08, FR-09, FR-16', body: `
  ${btn('Back to browse', "go('browse')")}
  ${detailLoading || !t ? `<div class="box">Loading equipment details...</div>` : `
  <div class="box cols"><div class="ph big">${esc(t.name.charAt(0))}</div><div style="flex:2"><p>${esc(t.description)}</p><p>Category: ${esc(t.category)}<br>Condition: ${esc(t.condition)}<br>Owner: ${esc(t.owner || 'Unknown')}</p>${tag(t.status)}</div></div>
  ${t.status === 'Available' ? `<div class="box"><h2 style="margin-top:0">Request to borrow</h2>${st.err ? `<div class="err">Error: ${esc(st.err)}</div>` : ''}
    <div class="cols"><div><label class="f">Borrow date</label><input type="date" id="d1" value="${val('d1')}"></div><div><label class="f">Expected return date</label><input type="date" id="d2" value="${val('d2')}"></div></div>
    <div class="actions"><button class="main" onclick="doRequest()">Submit request</button>${btn('Cancel', "go('browse')")}</div></div>`
   : `<div class="box">This item cannot be requested right now because it is ${esc(t.status)}.</div>`}
  <details open><summary>Past loans of this item</summary>${table(['Borrower', 'Out', 'Returned'], past.map(l => `<tr><td>${esc(l.borrower)}</td><td>${esc(l.out)}</td><td>${esc(l.returned || 'Not yet returned')}</td></tr>`).join(''), 'No completed loans yet.')}</details>` }
  ${detailError ? `<div class="err">${esc(detailError)} ${btn('Retry', "detailLoad(true)")}</div>` : ''}` };
},

myreq: () => ({ title: 'My requests', fr: 'FR-09, FR-22', body: `
  <h2>Requests</h2>${table(['Item', 'Dates', 'Status'], db.reqs.filter(r => r.by === st.user.name).map(r => `<tr><td>${tool(r.t).name}</td><td>${r.out} to ${r.ret}</td><td>${tag(r.status)}</td></tr>`).join(''), 'You have no requests yet. Browse equipment to make one.')}
  <details open><summary>Items I am borrowing</summary>${table(['Item', 'Due', 'State'], db.loans.filter(l => l.by === st.user.name && !l.back).map(l => `<tr><td>${tool(l.t).name}</td><td>${l.due}</td><td>${tag(isOverdue(l) ? 'Overdue' : 'On loan')}</td></tr>`).join(''), 'Nothing borrowed right now.')}</details>
  <div class="actions">${btn('Back to browse', "go('browse')")}</div>` }),

hist: () => {
  const isBorrower = st.user.role === 'Borrower';
  if (!myBorrowerLoanHistoryLoading && !myBorrowerLoanHistoryLoaded && isBorrower) loadMyBorrowerLoanHistory();
  if (!myToolLoanHistoryLoading && !myToolLoanHistoryLoaded && !isBorrower) loadMyToolLoanHistory();
  const L = (isBorrower ? myBorrowerLoanHistory : myToolLoanHistory).filter(l => l.back);
  return { title: 'Transaction history', fr: 'FR-16, FR-19', body: table(['Item', 'Borrower', 'Out', 'Returned', 'Condition out / in'],
    L.map(l => `<tr><td>${esc(l.toolName)}</td><td>${esc(l.by)}</td><td>${esc(l.out)}</td><td>${esc(l.back)}</td><td>${esc(l.cOut)} / ${esc(l.cIn)}</td></tr>`).join(''), 'No completed transactions yet.') };
},

dash: () => {
  const P = pendingRequests;
  const activeLoans = myToolLoans.filter(l => !l.back);
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')
  ].join('-');
  const O = myToolLoans.filter(l => !l.back && l.due < today);
  const completedReturns = myToolLoanHistory.filter(l => l.back).length;
  const pendingRows = P.map(r => `<tr><td>${tool(r.t)?.name || 'Unknown Item'}</td><td>${esc(r.by)}</td><td>${r.out} to ${r.ret}</td><td>${btn('Review', `go('review',"${r.id}")`)}</td></tr>`).join('');
  return { title: 'Tool owner dashboard', fr: 'FR-10, FR-11, FR-15', body: `
  ${myToolLoansLoading ? '<div class="box">Loading your tool loans...</div>' :
    (myToolLoansError ? `<div class="err">${esc(myToolLoansError)}</div>` :
    `<div class="stats-grid">
    <div class="glass-stat">
      <div class="stat-label">Pending Requests</div>
      <div class="stat-value">${P.length}</div>
      <div class="stat-change ${P.length > 0 ? 'positive' : ''}">${P.length > 0 ? 'Awaiting review' : 'All caught up'}</div>
    </div>
    <div class="glass-stat accent-ok">
      <div class="stat-label">Items on Loan</div>
      <div class="stat-value">${activeLoans.length}</div>
      <div class="stat-change positive">${activeLoans.length > 0 ? 'Currently borrowed' : 'All available'}</div>
    </div>
    <div class="glass-stat accent-wr">
      <div class="stat-label">Overdue Items</div>
      <div class="stat-value">${O.length}</div>
      <div class="stat-change ${O.length > 0 ? 'negative' : 'positive'}">${O.length > 0 ? 'Need attention' : 'None overdue'}</div>
    </div>
    <div class="glass-stat accent-bd">
      <div class="stat-label">Completed Returns</div>
      <div class="stat-value">${completedReturns}</div>
      <div class="stat-change positive">All time</div>
    </div>
  </div>`)}

  <section class="glass-section">
    <div class="glass-section-header">
      <div>
        <h2 class="glass-section-title">Pending Requests</h2>
        <p class="glass-section-subtitle">${P.length} request${P.length !== 1 ? 's' : ''} awaiting your decision</p>
      </div>
    </div>
    <div class="glass-table">
      <table>
        <thead><tr><th>Item</th><th>Borrower</th><th>Dates</th><th>Action</th></tr></thead>
        <tbody>${pendingRows || `<tr><td colspan="4" style="text-align:center;padding:32px;color:var(--mute);">No pending requests.</td></tr>`}</tbody>
      </table>
    </div>
  </section>

  ${!myToolLoansLoading && !myToolLoansError && O.length ? `
  <section class="glass-section">
    <div class="glass-alert warning">
      <span class="alert-icon">!</span>
      <div class="alert-content">
        <div class="alert-title">${O.length} Item${O.length !== 1 ? 's' : ''} Overdue</div>
        <div class="alert-text">${O.map(l => `${esc(l.toolName)} (due ${l.due}, borrowed by ${esc(l.by)})`).join('; ')}</div>
      </div>
      <div class="alert-actions">${btn('View Active Loans', "go('loans')", 'main')}</div>
    </div>
  </section>` : ''}`
};
},

review: () => {
  const r = pendingRequests.find(x => x.id == st.arg);
  if (!r) return { title: 'Request not found', body: `<p>Request not found or already processed.</p>${btn('Back', "go('dash')")}` };
  const t = tool(r.t);
  return { title: 'Review request', fr: 'FR-10, FR-11, FR-12, FR-13, FR-17', body: `
  <div class="box"><b>${t?.name || 'Unknown Item'}</b>${t?.cat ? ` (${t.cat})` : ''}<br>Borrower: ${esc(r.by)}<br>Borrow date: ${r.out}<br>Expected return: ${r.ret}
  <label class="f">Condition before lending</label><select id="co">${opts(CONDS, t?.cond || 'Good')}</select>
  <div class="actions">${btn('Approve', `askApprove("${r.id}")`, 'main')}${btn('Reject', `askReject("${r.id}")`)}${btn('Cancel', "go('dash')")}</div></div>` };
},

myeq: () => ({ title: 'My equipment', fr: 'FR-03, FR-04, FR-05', body: `
  ${btn('Add equipment', "go('eqform')", 'main')}
  ${table(['Name', 'Category', 'Condition', 'Status', 'Action'], myTools.map(t => `<tr><td>${esc(t.name)}</td><td>${t.cat}</td><td>${t.cond}</td><td>${tag(t.status)}</td><td>${btn('Edit', `go('eqform','${t.id}')`)}</td></tr>`).join(''), 'No equipment yet.')}` }),

eqform: () => {
  const t = st.arg ? tool(st.arg) : { name: '', cat: CATS[0], desc: '', cond: 'Good' };
  return { title: st.arg ? 'Edit equipment' : 'Add equipment', fr: 'FR-03, FR-04, NFR-09', body: `
  <div class="box"><label class="f">Name</label><input type="text" id="n" value="${val('n', t.name)}">
  <label class="f">Category</label><select id="c">${opts(CATS, st.draft ? st.draft.c : t.cat)}</select>
  <label class="f">Description</label><textarea id="de" rows="3">${val('de', t.desc)}</textarea>
  <label class="f">Condition</label><select id="cn">${opts(CONDS, st.draft ? st.draft.cn : t.cond)}</select>
  <p class="hint">Availability is set by the system: ${st.arg ? t.status : 'Available'}.</p>
  <div class="actions">${btn('Save equipment', 'saveTool()', 'main')}${btn('Cancel', "go('myeq')")}</div></div>` };
},

loans: () => {
  if (!myToolLoansLoading && !myToolLoansLoaded && !myToolLoansError) loadMyToolLoans();
  const L = myToolLoans;
  return { title: 'Active loans', fr: 'FR-13, FR-14, FR-15', body:
    (myToolLoansLoading ? '<div class="box">Loading active loans...</div>' :
    (myToolLoansError ? `<div class="err">${esc(myToolLoansError)}</div>` :
    table(['Item', 'Borrower', 'Borrowed', 'Due', 'State', 'Action'],
      L.filter(l => !l.back).map(l => `<tr><td>${esc(l.toolName)}</td><td>${esc(l.by)}</td><td>${esc(l.out)}</td><td>${esc(l.due)}</td><td>${tag(isOverdue(l) ? 'Overdue' : 'On loan')}</td><td>${btn('Record return', `go('ret','${l.id}')`)}</td></tr>`).join(''), 'No items are on loan.'))) };
},

ret: () => {
  if (String(selectedLoanRequestedId) !== String(st.arg)) {
    selectedLoan = null;
    selectedLoanError = null;
    loadSelectedLoan(st.arg);
    return { title: 'Record return', fr: 'FR-14, FR-18, FR-19', body: '<div class="box">Loading loan...</div>' };
  }
  if (selectedLoanLoading) return { title: 'Record return', fr: 'FR-14, FR-18, FR-19', body: '<div class="box">Loading loan...</div>' };
  if (selectedLoanError) return { title: 'Record return', fr: 'FR-14, FR-18, FR-19', body: `<div class="err">${esc(selectedLoanError)}</div>` };
  if (!selectedLoan) {
    loadSelectedLoan(st.arg);
    return { title: 'Record return', fr: 'FR-14, FR-18, FR-19', body: '<div class="box">Loading loan...</div>' };
  }
  const l = selectedLoan;
  return { title: 'Record return', fr: 'FR-14, FR-18, FR-19', body: `
  <div class="box"><b>${esc(l.toolName)}</b><br>Borrower: ${esc(l.by)}<br>Due: ${esc(l.due)}<br>Condition before lending: ${esc(l.cOut)}
  <label class="f">Condition on return</label><select id="ci">${opts(CONDS, l.cOut)}</select>
  <div class="actions">${btn('Confirm return', `askReturn('${l.id}')`, 'main')}${btn('Cancel', "go('loans')")}</div></div>` };
},

records: async () => {
  const T = {
    Users: window.loansService.listProfiles().then(r => table(
      ['Name', 'Role', 'Action'],
      (r.profiles || []).map(u => `<tr><td>${esc(u.full_name || 'Unnamed')}</td><td>${esc(u.role || 'Borrower')}</td><td>${btn('View', `go('adetail',['Users','${u.id}'])`)}</td></tr>`).join(''),
      'No users found.'
    )).catch(e => `<div class="error">Failed to load users: ${esc(e.message)}</div>`),
    Equipment: window.toolsService.list({ category: 'All' }).then(r => table(
      ['Name', 'Category', 'Status', 'Action'],
      (r.tools || []).map(t => `<tr><td>${esc(t.name)}</td><td>${esc(t.category)}</td><td>${tag(t.status || 'Available')}</td><td>${btn('View', `go('adetail',['Equipment','${t.id}'])`)}</td></tr>`).join(''),
      'No tools found.'
    )).catch(e => `<div class="error">Failed to load equipment: ${esc(e.message)}</div>`),
    Transactions: window.loansService.list({ status: 'All' }).then(r => table(
      ['Item', 'Borrower', 'Due', 'State', 'Action'],
      (r.loans || []).map(l => {
        const item = l.tools?.name || 'Unknown Item';
        const borrower = l.profiles?.full_name || 'Unknown';
        const due = l.due_date || '';
        const is_returned = !!l.returned_at;
        const state = is_returned ? 'Closed' : new Date(l.due_date) < new Date() ? 'Overdue' : 'On loan';
        return `<tr><td>${esc(item)}</td><td>${esc(borrower)}</td><td>${esc(due)}</td><td>${tag(state)}</td><td>${btn('View', `go('adetail',['Transactions','${l.id}'])`)}</td></tr>`;
      }).join(''),
      'No loan records.'
    )).catch(e => `<div class="error">Failed to load transactions: ${esc(e.message)}</div>`)
  };

  const keys = Object.keys(T);
  const bodies = await Promise.all(Object.values(T));
  const activeIndex = keys.indexOf(st.tab);
  const activeBody = activeIndex >= 0 ? bodies[activeIndex] : bodies[0];
  const body = `<nav>${keys.map(k => btn(k, `st.tab='${k}';render()`, st.tab === k ? 'here' : '')).join('')}</nav>${activeBody}`;

  return { title: 'Administration records', fr: 'FR-20, NFR-04', body };
},

adetail: async () => {
  const [kind, id] = st.arg;
  let rows;
  try {
    if (kind === 'Users') {
      const r = await window.loansService.listProfiles();
      if (r.error) throw r.error;
      const u = (r.profiles || []).find(x => x.id === id);
      if (!u) throw new Error('User not found');
      rows = [
        ['Name', u.full_name || 'Unnamed'],
        ['Role', u.role || 'Borrower']
      ];
    } else if (kind === 'Equipment') {
      const r = await window.toolsService.getById(id);
      if (r.error) throw r.error;
      const t = r.tool;
      if (!t) throw new Error('Equipment not found');
      rows = [
        ['Name', t.name],
        ['Category', t.category],
        ['Condition', t.condition],
        ['Status', t.status]
      ];
    } else if (kind === 'Transactions') {
      const r = await window.loansService.getById(id);
      if (r.error) throw r.error;
      const l = r.loan;
      if (!l) throw new Error('Transaction not found');
      const is_returned = !!l.returned_at;
      rows = [
        ['Item', l.tools?.name || 'Unknown Item'],
        ['Borrower', l.profiles?.full_name || 'Unknown'],
        ['Borrowed', l.borrow_date || '-'],
        ['Due', l.due_date || '-'],
        ['Returned', is_returned ? 'Yes' : 'Not yet'],
        ['Condition out', l.condition_out || '-'],
        ['Condition in', is_returned ? (l.condition_in || '-') : '-']
      ];
    } else {
      rows = [['Kind', kind], ['ID', id]];
    }
  } catch (e) {
    rows = [['Error', e.message || 'Failed to load details']];
  }
  return { title: ({ Users: "User", Equipment: "Equipment", Transactions: "Transaction" }[kind]) + " details", fr: 'FR-20', body: `${btn('Back to records', "go('records')")}<div class="box">${rows.map(([a, b]) => `<p><b>${a}:</b> ${esc(b)}</p>`).join('')}</div>` };
},

report: () => ({ title: 'Lending activity report', fr: 'FR-21, FR-15', body: `
  <div class="nums"><div><b>${db.loans.filter(l => !l.back).length}</b>Items currently on loan</div><div><b>${db.loans.filter(isOverdue).length}</b>Overdue items</div><div><b>${db.loans.filter(l => l.back).length}</b>Completed returns</div></div>
  <details open><summary>Items currently on loan</summary>${table(['Item', 'Borrower', 'Due', 'State'], db.loans.filter(l => !l.back).map(l => `<tr><td>${tool(l.t).name}</td><td>${l.by}</td><td>${l.due}</td><td>${tag(isOverdue(l) ? 'Overdue' : 'On loan')}</td></tr>`).join(''), 'None.')}</details>` })
};

// ---------- RENDER ----------
const STEPS = ['Find a tool', 'Request', 'Owner decision', 'On loan', 'Returned'];
const STEP_AT = { browse: 0, detail: 1, review: 2, loans: 3, ret: 4 };
const PARENT = { detail: ['browse', 'Browse equipment'], review: ['dash', 'Dashboard'], eqform: ['myeq', 'My equipment'], ret: ['loans', 'Active loans'], adetail: ['records', 'Records'] };
const stepper = s => !(s in STEP_AT) ? '' : `<div class="steps" aria-label="Borrowing process">${STEPS.map((x, i) =>
  `<div class="step ${i < STEP_AT[s] ? 'past' : i === STEP_AT[s] ? 'now' : ''}"><b>${i + 1}</b><span>${x}</span></div>`).join('')}</div>`;
const toggles = () => '';

// Handle hash-based routing for Supabase auth callback
function handleHashRoute() {
  const hash = window.location.hash;
  if (hash.startsWith('#/auth/callback') || hash.startsWith('#/callback') || hash.includes('access_token') || hash.includes('refresh_token')) {
    // This is a Supabase auth redirect - go to callback screen
    // Supabase client (detectSessionInUrl: true) will automatically handle the session
    if (st.screen !== 'callback') {
      go('callback');
    }
  }

  // Handle password recovery redirect (path-based, from resetPasswordForEmail)
  if (window.location.pathname === '/reset-password' || window.location.pathname === '/reset-password/') {
    // Supabase redirect for password reset - navigate directly to resetPassword screen
    // Bypasses callback screen and its unconditional 2-second timeout to login
    if (st.screen !== 'resetPassword') {
      go('resetPassword');
    }
  }
}

// Listen for hash changes (for Supabase auth redirects)
window.addEventListener('hashchange', handleHashRoute);

// Also check on initial load
handleHashRoute();

// Attach input event listeners to clear field errors on user input
function attachErrorClearListeners(screen) {
  if (screen === 'login') {
    // Login form fields
    const emailInput = $('em');
    const passwordInput = $('pw');
    const roleSelect = $('lr');

    if (emailInput) emailInput.addEventListener('input', () => clearFieldError('em', 'emailError'));
    if (passwordInput) passwordInput.addEventListener('input', () => clearFieldError('pw', 'passwordError'));
    if (roleSelect) roleSelect.addEventListener('change', () => clearFieldError('lr', 'roleError'));
  } else if (screen === 'register') {
    // Register form fields
    const nameInput = $('rn');
    const emailInput = $('re');
    const passwordInput = $('rp');
    const roleSelect = $('rr');

    if (nameInput) nameInput.addEventListener('input', () => clearFieldError('rn', 'nameError'));
    if (emailInput) emailInput.addEventListener('input', () => clearFieldError('re', 'regEmailError'));
    if (passwordInput) passwordInput.addEventListener('input', () => clearFieldError('rp', 'regPasswordError'));
    if (roleSelect) roleSelect.addEventListener('change', () => clearFieldError('rr', 'regRoleError'));
  } else if (screen === 'forgotPassword') {
    // Forgot Password form fields
    const emailInput = $('fpe');
    if (emailInput) emailInput.addEventListener('input', () => clearFieldError('fpe', 'fpEmailError'));
  } else if (screen === 'resetPassword') {
    // Reset Password form fields
    const newPasswordInput = $('np');
    const confirmPasswordInput = $('cnp');
    if (newPasswordInput) newPasswordInput.addEventListener('input', () => clearFieldError('np', 'newPasswordError'));
    if (confirmPasswordInput) confirmPasswordInput.addEventListener('input', () => clearFieldError('cnp', 'confirmPasswordError'));
  }
}

async function render(keepFocus) {
  const myRenderId = ++renderInFlight;
  let s = st.screen;
  if (st.user && ALLOWED[s] && !ALLOWED[s].includes(st.user.role)) s = 'denied';
  if (!st.user && !['login', 'register', 'confirm', 'callback', 'forgotPassword', 'resetPassword'].includes(s)) s = 'login';
  if (st.user && s === 'login') s = homeOf(st.user.role);
  document.body.classList.toggle('styled', !!st.color);
  let v;
  try {
    v = await SCREENS[s]();
  } catch (e) {
    v = { title: 'Error', fr: '', body: `<div class="err">Error: ${esc(e.message || 'Something went wrong')}</div>` };
  }
  if (myRenderId !== renderInFlight) return;
  const errBox = st.err && !v.body.includes('class="err"') ? `<div class="err">Error: ${st.err}</div>` : '';
  const label = st.labels && v.fr ? `<div class="label">Screen: ${v.title} | Traces to: ${v.fr}</div>` : '';
  const isAuthPremium = s === 'login' || s === 'register' || s === 'callback' || s === 'forgotPassword' || s === 'resetPassword' || (s === 'confirm' && st.confirm?.title === 'Account created');
  if (!st.user) {
    if (isAuthPremium) {
      // Premium split layout for login/register - screen body contains full .auth content
      // Inject errBox inside .auth-card after .auth-card-head for proper placement
      let body = v.body;
      if (errBox) {
        body = body.replace('</header>', '</header>' + errBox);
      }
      $('app').innerHTML = `${label}${body}`;
    } else {
      $('app').innerHTML = `<div class="auth"><div class="authside"><h2>ToolShare</h2><p>A web-based community tool and equipment lending system.</p>
        <p class="hint">Find a tool, request it, and track it until it is returned.</p>${toggles()}</div>
        <div class="authmain">${label}<h1>${v.title}</h1>${errBox}${v.body}</div></div>`;
    }
  } else {
    const n = notesFor(), p = PARENT[s];
    const nav = NAV[st.user.role].map(([k, l]) => btn(l, `go('${k}')`, 'nv' + (k === s || (p && p[0] === k) ? ' here' : ''))).join('');
    const bell = st.bell ? `<div class="box"><b>Notifications</b>${n.length ? '<ul>' + n.map(x => `<li>${x}</li>`).join('') + '</ul>' : '<p>No notifications.</p>'}${btn('Close', 'st.bell=false;render()')}</div>` : '';
    $('app').innerHTML = `<div class="shell"><aside class="side"><div class="brand">ToolShare</div><div class="who">${st.user.role}: ${esc(st.user.name)}</div>${nav}
      <div class="sidefoot">${toggles()}${btn('Log out', 'logout()')}</div></aside>
      <main class="content"><div class="topbar"><div class="crumbs">${btn('Home', `go('${homeOf(st.user.role)}')`, 'link')} / ${p ? btn(p[1], `go('${p[0]}')`, 'link') + ' / ' : ''}<b>${v.title}</b></div>
      ${btn('Help', 'help()')}${st.user.role !== 'Administrator' ? btn(`Notifications (${n.length})`, 'st.bell=!st.bell;render()') : ''}</div>
      ${bell}${label}<h1>${v.title}</h1>${stepper(s)}${errBox}${v.body}</main></div>`;
  }

  // Attach error clearing listeners for auth screens
  if (s === 'login' || s === 'register' || s === 'forgotPassword' || s === 'resetPassword') {
    attachErrorClearListeners(s);
  }

  if (keepFocus === true && $('q')) { $('q').focus(); $('q').setSelectionRange($('q').value.length, $('q').value.length); }
}
console.log("TOOLSHARE APP.JS LOADED");

window.doRegister = doRegister;
window.go = go;
window.scheduleBrowse = scheduleBrowse;
window.browseLoad = browseLoad;
window.detailLoad = detailLoad;
  window.st = st;
  window.render = render;
window.doLogin = doLogin;
window.togglePassword = togglePassword;
window.doForgotPassword = doForgotPassword;
window.doResetPassword = doResetPassword;
window.saveTool = saveTool;
window.askReturn = askReturn;
window.askApprove = askApprove;
window.askReject = askReject;
window.logout = logout;
window.doRequest = doRequest;

window.addEventListener('auth:change', (e) => {
  const { user, profile } = e.detail || {};
  const wasSignedIn = !!st.user;
  const prevId = wasSignedIn ? st.user.id : null;
  st.user = user ? {
    id: user.id,
    name: profile?.full_name || st.user?.name,
    email: user.email,
    role: profile?.role || st.user?.role
  } : null;

  const signedOut = wasSignedIn && !st.user;
  const switchedAccount = wasSignedIn && st.user && st.user.id !== prevId;

  if (signedOut || switchedAccount) {
    clearLoanState();
  }
  if (st.user && (!wasSignedIn || switchedAccount)) {
    if (st.user.role === 'Tool Owner') {
      if (!myToolsLoading) loadMyTools();
      if (!pendingRequestsLoading) loadPendingRequests();
      if (!myToolLoansLoading && !myToolLoansLoaded) loadMyToolLoans();
      if (!myToolLoanHistoryLoading && !myToolLoanHistoryLoaded) loadMyToolLoanHistory();
    } else if (st.user.role === 'Borrower') {
      if (!myBorrowerLoanHistoryLoading && !myBorrowerLoanHistoryLoaded) loadMyBorrowerLoanHistory();
    }
  }
  if (!loginInProgress && (signedOut || switchedAccount || !!st.user !== wasSignedIn)) {
    render();
  }
});

render();
