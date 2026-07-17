const CATS = {
  docencia:    { label:'Docencia',      color:'#7F77DD' },
  consultorias:{ label:'Consultorías',  color:'#D85A30' },
  deporte:     { label:'Deporte',       color:'#639922' },
  ocio:        { label:'Ocio',          color:'#EF9F27' },
  familia:     { label:'Familia',       color:'#D4537E' },
};
const DAYS_ES = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
const MONTHS_ES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const DOW_LETTERS = ['L','M','M','J','V','S','D']; // lunes..domingo

let sb = null;
let selectedCat = 'docencia';
let selectedTipo = 'plan';
let selectedDuration = 60;
let selectedGoalCat = 'docencia';
let selectedGoalTipo = 'repetible';

let state = { blocks: [], habitos: [], habito_logs: [], metas: [], laboral: null };

function todayStr(d = new Date()){ return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function nowHHMM(){ const d = new Date(); return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'); }
function isoDaysAgo(n){ const d = new Date(); d.setDate(d.getDate()-n); return todayStr(d); }
function mondayOfWeek(d = new Date()){
  const dow = d.getDay() === 0 ? 7 : d.getDay(); // 1=lunes..7=domingo
  const monday = new Date(d);
  monday.setDate(d.getDate() - (dow - 1));
  return todayStr(monday);
}
function isoWeekday(dateStr){
  const d = new Date(dateStr+'T00:00:00');
  return d.getDay() === 0 ? 7 : d.getDay(); // 1=lunes..7=domingo
}
function escapeHtml(s){ const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

// ---------- Password gate ----------
async function sha256Hex(text){
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(x => x.toString(16).padStart(2,'0')).join('');
}
document.getElementById('pw-btn').addEventListener('click', tryUnlock);
document.getElementById('pw-input').addEventListener('keydown', e => { if(e.key==='Enter') tryUnlock(); });
async function tryUnlock(){
  const val = document.getElementById('pw-input').value;
  const hash = await sha256Hex(val);
  if(hash === window.APP_CONFIG.PASSWORD_HASH){
    sessionStorage.setItem('bitacora-unlocked','1');
    document.getElementById('gate').classList.add('hidden');
    document.getElementById('main').classList.remove('hidden');
    document.getElementById('tabbar').classList.remove('hidden');
    boot();
  } else {
    document.getElementById('pw-err').textContent = 'Contraseña incorrecta';
  }
}
if(sessionStorage.getItem('bitacora-unlocked') === '1'){
  document.getElementById('gate').classList.add('hidden');
  document.getElementById('main').classList.remove('hidden');
  document.getElementById('tabbar').classList.remove('hidden');
  boot();
}

// ---------- Supabase ----------
function initSupabase(){
  const cfg = window.APP_CONFIG;
  sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
    global: { headers: { 'x-access-token': cfg.ACCESS_TOKEN } }
  });
}

async function loadState(){
  const since = isoDaysAgo(7);
  const weekStart = mondayOfWeek();
  const [blocksRes, habitosRes, logsRes, metasRes, laboralRes] = await Promise.all([
    sb.from('blocks').select('*').gte('fecha', since).order('hora_inicio'),
    sb.from('habitos').select('*').eq('activo', true),
    sb.from('habito_logs').select('*').gte('fecha', since),
    sb.from('metas').select('*').eq('semana_inicio', weekStart).order('created_at'),
    sb.from('laboral_log').select('*').eq('fecha', todayStr()).maybeSingle(),
  ]);
  state.blocks = blocksRes.data || [];
  state.habitos = habitosRes.data || [];
  state.habito_logs = logsRes.data || [];
  state.metas = metasRes.data || [];
  state.laboral = laboralRes.data || null;
}

// ---------- Category pickers ----------
function renderCatPicker(container, selected, onPick){
  container.innerHTML = '';
  Object.entries(CATS).forEach(([key,cat])=>{
    const el = document.createElement('button');
    el.className = 'cat-chip' + (key===selected ? ' active':'');
    el.style.color = key===selected ? cat.color : '';
    el.innerHTML = `<span class="dot" style="background:${cat.color}"></span>${cat.label}`;
    el.addEventListener('click', ()=> onPick(key));
    container.appendChild(el);
  });
}

// ---------- Header / track ----------
function renderHeader(){
  const d = new Date();
  document.getElementById('today-label').textContent = `${DAYS_ES[d.getDay()]}, ${d.getDate()} de ${MONTHS_ES[d.getMonth()]}`;
}
function renderTrack(){
  const track = document.getElementById('track');
  track.innerHTML = '';
  const today = todayStr();
  const todays = state.blocks.filter(b => b.fecha === today);
  let realMin = 0;
  todays.forEach(b=>{
    const [h,m] = b.hora_inicio.split(':').map(Number);
    const startHour = h + m/60;
    const leftPct = (startHour/24)*100;
    const widthPct = (b.duracion_min/60/24)*100;
    const div = document.createElement('div');
    div.className = b.tipo === 'plan' ? 'plan' : 'real';
    div.style.left = leftPct+'%';
    div.style.width = Math.max(widthPct,0.6)+'%';
    if(b.tipo === 'real'){ div.style.background = CATS[b.categoria].color; realMin += b.duracion_min; }
    else { div.style.borderColor = CATS[b.categoria].color; }
    track.appendChild(div);
  });
  const now = new Date();
  const nowLine = document.createElement('div');
  nowLine.className = 'now';
  nowLine.style.left = (((now.getHours()+now.getMinutes()/60)/24)*100)+'%';
  track.appendChild(nowLine);
  const h = Math.floor(realMin/60), m = realMin%60;
  document.getElementById('track-total').textContent = `${h}h ${m}m reales hoy`;
}

// ---------- Laboral ----------
function renderLaboral(){
  const input = document.getElementById('laboral-salida');
  input.value = state.laboral ? state.laboral.hora_salida.slice(0,5) : '18:15';
  input.onchange = async ()=>{
    await sb.from('laboral_log').upsert({ fecha: todayStr(), hora_salida: input.value });
    await loadState();
  };
}

// ---------- Habits ----------
function renderHabitsToday(){
  const wrap = document.getElementById('habits-today');
  const dow = isoWeekday(todayStr());
  const todaysHabits = state.habitos.filter(h => h.dias_semana.includes(dow));
  if(todaysHabits.length === 0){ wrap.innerHTML = '<div class="empty">Sin hábitos programados hoy</div>'; return; }
  wrap.innerHTML = '';
  todaysHabits.forEach(h=>{
    const log = state.habito_logs.find(l => l.habito_id === h.id && l.fecha === todayStr());
    const chip = document.createElement('button');
    chip.className = 'habit-chip' + (log ? ' done' : '');
    chip.textContent = (log ? '✓ ' : '') + h.nombre;
    chip.addEventListener('click', async ()=>{
      if(log){ await sb.from('habito_logs').delete().eq('id', log.id); }
      else{ await sb.from('habito_logs').insert({ habito_id: h.id, fecha: todayStr(), cumplido: true }); }
      await loadState(); renderAll();
    });
    wrap.appendChild(chip);
  });
}

// ---------- Entries (hoy) ----------
function renderEntries(){
  const list = document.getElementById('entries-list');
  const today = todayStr();
  const todays = state.blocks.filter(b => b.fecha === today).sort((a,b)=> a.hora_inicio < b.hora_inicio ? 1 : -1);
  if(todays.length === 0){ list.innerHTML = '<div class="empty">Aún no registras nada hoy.</div>'; return; }
  list.innerHTML = '';
  todays.forEach(b=>{
    const cat = CATS[b.categoria];
    const div = document.createElement('div');
    div.className = 'entry';
    div.innerHTML = `
      <span class="dot" style="background:${cat.color}"></span>
      <div class="info">
        <div class="title">${escapeHtml(b.actividad)}</div>
        <div class="meta">${cat.label} · ${b.tipo} · ${b.hora_inicio.slice(0,5)} · ${b.duracion_min} min</div>
      </div>
      <button class="del" data-id="${b.id}">✕</button>`;
    list.appendChild(div);
  });
  list.querySelectorAll('.del').forEach(btn=>{
    btn.addEventListener('click', async ()=>{
      await sb.from('blocks').delete().eq('id', btn.dataset.id);
      await loadState(); renderAll();
    });
  });
}

// ---------- Goals ----------
function formatDateShort(iso){ const [y,m,d] = iso.split('-'); return `${d} ${MONTHS_ES[parseInt(m,10)-1].slice(0,3)}`; }
function renderGoals(){
  const list = document.getElementById('goals-list');
  if(state.metas.length === 0){ list.innerHTML = '<div class="empty">Sin metas esta semana todavía.</div>'; return; }
  list.innerHTML = '';
  const sorted = [...state.metas].sort((a,b)=> (a.cumplida - b.cumplida));
  sorted.forEach(g=>{
    const cat = CATS[g.categoria];
    const pct = Math.min(100, Math.round((g.avance/g.objetivo)*100));
    const div = document.createElement('div');
    div.className = 'goal' + (g.cumplida ? ' done':'');
    const actions = g.tipo === 'unica'
      ? `<button data-act="toggle" data-id="${g.id}"><i class="ti ti-check"></i>✓</button><button data-act="del" data-id="${g.id}">✕</button>`
      : `<button data-act="minus" data-id="${g.id}">−</button><button data-act="plus" data-id="${g.id}">+</button><button data-act="del" data-id="${g.id}">✕</button>`;
    div.innerHTML = `
      <div class="goal-top">
        <div><div class="goal-title">${escapeHtml(g.titulo)}</div><div class="goal-cat" style="color:${cat.color}">${cat.label} · ${g.tipo === 'unica' ? 'entrega única' : 'repetible'}</div></div>
        <div class="goal-actions">${actions}</div>
      </div>
      <div class="goal-bar-fill" style="width:${pct}%;background:${cat.color};height:6px;border-radius:4px;"></div>
      <div class="goal-bottom" style="margin-top:8px;">
        <span class="goal-progress-txt">${g.tipo === 'unica' ? (g.cumplida ? 'cumplida' : 'pendiente') : g.avance+' / '+g.objetivo}</span>
        <span class="goal-progress-txt">${g.cumplida ? '✓' : pct+'%'}</span>
      </div>`;
    list.appendChild(div);
  });
  list.querySelectorAll('button[data-act]').forEach(btn=>{
    btn.addEventListener('click', async ()=>{
      const g = state.metas.find(x=>x.id===btn.dataset.id);
      if(!g) return;
      if(btn.dataset.act==='plus'){ const av = Math.min(g.objetivo, g.avance+1); await sb.from('metas').update({avance:av, cumplida: av>=g.objetivo}).eq('id', g.id); }
      if(btn.dataset.act==='minus'){ const av = Math.max(0, g.avance-1); await sb.from('metas').update({avance:av, cumplida: av>=g.objetivo}).eq('id', g.id); }
      if(btn.dataset.act==='toggle'){ await sb.from('metas').update({cumplida: !g.cumplida, avance: !g.cumplida ? g.objetivo : 0}).eq('id', g.id); }
      if(btn.dataset.act==='del'){ await sb.from('metas').delete().eq('id', g.id); }
      await loadState(); renderAll();
    });
  });
}

// ---------- Summary ----------
function renderSummary(){
  const box = document.getElementById('summary-bars');
  const since = isoDaysAgo(6);
  const planTotals = {}, realTotals = {};
  Object.keys(CATS).forEach(k=>{ planTotals[k]=0; realTotals[k]=0; });
  state.blocks.forEach(b=>{
    if(b.fecha >= since){
      if(b.tipo==='plan') planTotals[b.categoria]+=b.duracion_min;
      else realTotals[b.categoria]+=b.duracion_min;
    }
  });
  const max = Math.max(1, ...Object.values(planTotals), ...Object.values(realTotals));
  box.innerHTML = '';
  Object.entries(CATS).forEach(([key,cat])=>{
    const pmin = planTotals[key], rmin = realTotals[key];
    const row = document.createElement('div');
    row.className = 'sum-row';
    row.innerHTML = `
      <div class="sum-label">${cat.label}</div>
      <div class="sum-bar-bg">
        <div class="sum-bar-plan" style="width:${(pmin/max)*100}%"></div>
        <div class="sum-bar-fill" style="width:${(rmin/max)*100}%;background:${cat.color}"></div>
      </div>
      <div class="sum-val">${Math.floor(rmin/60)}h/${Math.floor(pmin/60)}h</div>`;
    box.appendChild(row);
  });

  // habit grid
  const grid = document.getElementById('habit-grid');
  grid.innerHTML = '<div></div>' + DOW_LETTERS.map(l=>`<div class="hd">${l}</div>`).join('');
  const monday = mondayOfWeek();
  const weekDates = [...Array(7)].map((_,i)=>{ const d = new Date(monday+'T00:00:00'); d.setDate(d.getDate()+i); return todayStr(d); });
  state.habitos.forEach(h=>{
    grid.innerHTML += `<div class="hn">${escapeHtml(h.nombre)}</div>`;
    weekDates.forEach(dateStr=>{
      const dow = isoWeekday(dateStr);
      const scheduled = h.dias_semana.includes(dow);
      const done = state.habito_logs.some(l => l.habito_id===h.id && l.fecha===dateStr);
      grid.innerHTML += `<div class="hc">${done ? '✓' : (scheduled ? '·' : '')}</div>`;
    });
  });

  // streak
  let streak = 0;
  for(let i=0;i<60;i++){
    const ds = isoDaysAgo(i);
    if(state.blocks.some(b=>b.fecha===ds && b.tipo==='real')) streak++; else break;
  }
  document.getElementById('streak-days').textContent = streak;
  document.getElementById('goals-done').textContent = state.metas.filter(g=>g.cumplida).length + ' / ' + state.metas.length;
}

function renderAll(){ renderTrack(); renderLaboral(); renderHabitsToday(); renderEntries(); renderGoals(); renderSummary(); }

// ---------- Tabs ----------
document.querySelectorAll('.tab').forEach(tab=>{
  tab.addEventListener('click', ()=>{
    document.querySelectorAll('.tab').forEach(t=>t.classList.remove('active'));
    tab.classList.add('active');
    document.querySelectorAll('.tab-content').forEach(c=>c.classList.add('hidden'));
    document.getElementById('tab-'+tab.dataset.tab).classList.remove('hidden');
  });
});

// ---------- Entry form wiring ----------
document.getElementById('duration-picker').addEventListener('click', e=>{
  const btn = e.target.closest('.pill'); if(!btn) return;
  document.querySelectorAll('#duration-picker .pill').forEach(p=>p.classList.remove('active'));
  btn.classList.add('active'); selectedDuration = parseInt(btn.dataset.min,10);
});
document.getElementById('tipo-picker').addEventListener('click', e=>{
  const btn = e.target.closest('.tipo-btn'); if(!btn) return;
  document.querySelectorAll('#tipo-picker .tipo-btn').forEach(p=>p.classList.remove('active'));
  btn.classList.add('active'); selectedTipo = btn.dataset.tipo;
});
document.getElementById('save-entry-btn').addEventListener('click', async ()=>{
  const activity = document.getElementById('activity-input').value.trim();
  const startTime = document.getElementById('start-time-input').value;
  if(!activity){ document.getElementById('activity-input').focus(); return; }
  await sb.from('blocks').insert({
    fecha: todayStr(), categoria: selectedCat, tipo: selectedTipo,
    actividad: activity, hora_inicio: startTime, duracion_min: selectedDuration
  });
  document.getElementById('activity-input').value = '';
  await loadState(); renderAll();
});

// ---------- Goal form wiring ----------
document.getElementById('goal-tipo-picker').addEventListener('click', e=>{
  const btn = e.target.closest('.tipo-btn'); if(!btn) return;
  document.querySelectorAll('#goal-tipo-picker .tipo-btn').forEach(p=>p.classList.remove('active'));
  btn.classList.add('active'); selectedGoalTipo = btn.dataset.tipo;
  document.getElementById('goal-target-wrap').style.display = selectedGoalTipo==='unica' ? 'none' : 'block';
});
document.getElementById('save-goal-btn').addEventListener('click', async ()=>{
  const titulo = document.getElementById('goal-title-input').value.trim();
  const objetivo = parseInt(document.getElementById('goal-target-input').value,10) || 1;
  if(!titulo){ document.getElementById('goal-title-input').focus(); return; }
  await sb.from('metas').insert({
    semana_inicio: mondayOfWeek(), categoria: selectedGoalCat, titulo,
    tipo: selectedGoalTipo, objetivo: selectedGoalTipo==='unica' ? 1 : objetivo, avance: 0, cumplida:false
  });
  document.getElementById('goal-title-input').value = '';
  await loadState(); renderAll();
});

// ---------- Export ----------
function downloadFile(filename, content, mime){
  const blob = new Blob([content], {type:mime});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
}
function toCSV(rows){
  if(rows.length===0) return '';
  const headers = Object.keys(rows[0]);
  const lines = [headers.join(',')];
  rows.forEach(r=> lines.push(headers.map(h=> JSON.stringify(r[h] ?? '')).join(',')));
  return lines.join('\n');
}
document.getElementById('export-btn').addEventListener('click', async ()=>{
  const [blocks, habitos, logs, metas, laboral] = await Promise.all([
    sb.from('blocks').select('*'), sb.from('habitos').select('*'),
    sb.from('habito_logs').select('*'), sb.from('metas').select('*'), sb.from('laboral_log').select('*'),
  ]);
  const all = { blocks: blocks.data, habitos: habitos.data, habito_logs: logs.data, metas: metas.data, laboral_log: laboral.data };
  downloadFile(`bitacora-${todayStr()}.json`, JSON.stringify(all, null, 2), 'application/json');
  Object.entries(all).forEach(([name, rows])=>{
    if(rows && rows.length){ downloadFile(`bitacora-${name}-${todayStr()}.csv`, toCSV(rows), 'text/csv'); }
  });
});

// ---------- Boot ----------
function boot(){
  initSupabase();
  renderHeader();
  renderCatPicker(document.getElementById('cat-picker'), selectedCat, (key)=>{ selectedCat = key; renderCatPicker(document.getElementById('cat-picker'), selectedCat, arguments.callee); });
  setupCatPickers();
  document.getElementById('start-time-input').value = nowHHMM();
  loadState().then(()=>{
    document.getElementById('loading').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
    renderAll();
  });
}
function setupCatPickers(){
  renderCatPicker(document.getElementById('cat-picker'), selectedCat, (key)=>{ selectedCat = key; setupCatPickers(); });
  renderCatPicker(document.getElementById('goal-cat-picker'), selectedGoalCat, (key)=>{ selectedGoalCat = key; setupCatPickers(); });
}
