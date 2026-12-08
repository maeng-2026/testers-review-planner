const $=s=>document.querySelector(s),KEY='myongdi-review-v1';
const SUPABASE_URL='https://uwbezwqnjcisjkwxxuli.supabase.co';
const SUPABASE_KEY='sb_publishable_Qn82IQQKiu-V4x75PRho_Q_KAg7gogs';
const cloudClient=window.supabase?.createClient(SUPABASE_URL,SUPABASE_KEY);
let currentUser=null,cloudReady=false,cloudTimer,lastCloudUpdate=null;
function setCloudStatus(message,error=false){const el=$('#cloud-status');el.textContent=message;el.classList.toggle('error',error)}
function validData(value){return value&&Array.isArray(value.records)&&Array.isArray(value.sites)}
async function uploadCloudData(){
  if(!cloudReady||!currentUser)return;
  clearTimeout(cloudTimer);
  cloudTimer=setTimeout(async()=>{
    cloudTimer=null;
    setCloudStatus('온라인에 저장 중…');
    const {data:row,error}=await cloudClient.from('planner_data').upsert({user_id:currentUser.id,data,updated_at:new Date().toISOString()},{onConflict:'user_id'}).select('updated_at').single();
    if(error){setCloudStatus('온라인 저장 실패 · 다시 시도해 주세요',true);notify('인터넷 저장에 실패했어요. 백업하기로 기록을 보관해 주세요.');return}
    lastCloudUpdate=row.updated_at;setCloudStatus('온라인에 저장됨 · '+new Date(row.updated_at).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}));
  },500);
}
async function connectCloudUser(user){
  currentUser=user;cloudReady=false;setCloudStatus('온라인 기록 확인 중…');
  const {data:row,error}=await cloudClient.from('planner_data').select('data,updated_at').eq('user_id',user.id).maybeSingle();
  if(error){setCloudStatus('온라인 기록을 읽지 못했어요',true);notify('온라인 저장소 연결을 확인해 주세요.');return}
  if(row&&validData(row.data)){
    cloudReady=true;data=row.data;lastCloudUpdate=row.updated_at;localStorage.setItem(KEY,JSON.stringify(data));render();
    setCloudStatus('동기화됨 · '+new Date(row.updated_at).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}));
  }else{
    cloudReady=true;try{await uploadCloudData();notify(data.records.length?'이 기기의 기록을 온라인에 처음 저장했어요.':'온라인 기록장을 만들었어요.')}
    catch{setCloudStatus('온라인 저장 실패',true)}
  }
  cloudReady=true;$('#account').textContent=user.email+' · 계정';$('#signout').hidden=false;
}
async function refreshCloudData(){
  if(!cloudReady||!currentUser||document.visibilityState==='hidden')return;
  const {data:row,error}=await cloudClient.from('planner_data').select('data,updated_at').eq('user_id',currentUser.id).maybeSingle();
  if(error||!row||!validData(row.data)||row.updated_at===lastCloudUpdate)return;
  if(cloudTimer)return;
  data=row.data;lastCloudUpdate=row.updated_at;localStorage.setItem(KEY,JSON.stringify(data));render();
  setCloudStatus('다른 기기의 변경 사항을 가져왔어요.');
}
async function authenticate(email,password,create=false){
  if(!cloudClient){notify('온라인 연결 라이브러리를 불러오지 못했어요. 새로고침해 주세요.');return}
  setCloudStatus(create?'계정을 만드는 중…':'로그인 중…');
  const result=create?await cloudClient.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}}):await cloudClient.auth.signInWithPassword({email,password});
  if(result.error){setCloudStatus('로그인 확인이 필요해요',true);notify(create?'계정 생성 실패: '+result.error.message:'로그인 실패: 이메일과 비밀번호를 확인해 주세요.');return}
  if(create&&!result.data.session){$('#auth-modal').close();setCloudStatus('이메일 확인 후 로그인해 주세요.');notify('가입 확인 이메일을 확인하고 사이트로 돌아와 로그인해 주세요.');return}
  if(result.data.user){await connectCloudUser(result.data.user);if(cloudReady)$('#auth-modal').close()}
}

const defaults=[{id:'revu',name:'레뷰',url:'https://www.revu.net/'},{id:'gangnam',name:'강남맛집',url:'https://강남맛집.net/'},{id:'poblog',name:'포블로그',url:'https://www.fourblog.net/'},{id:'popomon',name:'포포몬',url:'https://popomon.com/'}];
let data;try{data=JSON.parse(localStorage.getItem(KEY))}catch{}data=data&&Array.isArray(data.records)&&Array.isArray(data.sites)?data:{records:[],sites:defaults};
let cursor=new Date(),view='calendar';cursor.setDate(1);const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateKey=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);const today=()=>dateKey(new Date());const plus=(s,n)=>{let d=new Date(s.slice(0,10)+'T12:00:00+09:00');d.setDate(d.getDate()+n);return dateKey(d)};const deadline=r=>r.deadline||(r.visit?plus(r.visit,7):'');
function status(r){if(['완료','미선정'].includes(r.status))return r.status;if(r.visit){if(new Date(r.visit+'+09:00')<=new Date())return '리뷰 대기';return '방문 예정'}if(['예약 필요','방문 예약 필요','선정됨'].includes(r.status))return '당첨 및 예약';return r.status}
const colors={'신청 중':'purple','선정됨':'green','당첨 및 예약':'orange','예약 필요':'orange','방문 예정':'green','리뷰 대기':'pink','완료':'gray','미선정':'gray'};const siteName=r=>data.sites.find(s=>s.id===r.site)?.name||r.site||'기타';const badge=r=>`<span class="badge ${colors[status(r)]}">${esc(status(r))}</span>`;
function notify(s){$('#toast').textContent=s;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',2500)}
function save(){try{localStorage.setItem(KEY,JSON.stringify(data));render();uploadCloudData()}catch{notify('저장 공간이 부족합니다. 백업 후 다시 시도해 주세요.')}}
function visibleEvent(e){const filter=$('#filter').value,current=status(e.r);if(filter==='all')return current!=='리뷰 대기'||e.label==='마감';if(current!==filter)return false;if(filter==='방문 예정')return e.label==='방문'||e.label==='마감';if(filter==='리뷰 대기')return e.label==='마감';if(filter==='신청 중')return e.label==='신청'||e.label==='선정 확인';if(filter==='당첨 및 예약')return e.label==='신청'||e.label==='방문'||e.label==='마감';return true}
function events(){return data.records.flatMap(r=>{if(status(r)==='미선정')return [];let e=[];if(r.applied)e.push({r,date:r.applied,label:'신청',color:'purple'});if(r.selectionDate&&status(r)==='신청 중')e.push({r,date:r.selectionDate,label:'선정 확인',color:'orange'});if(r.visit)e.push({r,date:r.visit.slice(0,10),label:'방문',color:'green'});let dl=deadline(r);if(dl)e.push({r,date:dl,label:status(r)==='완료'?'완료':'마감',color:status(r)==='완료'?'gray':'pink'});return e}).filter(visibleEvent)}
const statStatuses=['신청 중','당첨 및 예약','방문 예정','리뷰 대기'];
const statLabels=['신청하고 기다리는 중','당첨 및 예약','방문 예정인 체험','작성할 리뷰'];
function renderStats(){
  const selected=$('#filter').value;
  const counts=statStatuses.map(s=>data.records.filter(r=>status(r)===s).length);
  $('#stats').innerHTML=counts.map((n,i)=>`<button type="button" class="stat ${selected===statStatuses[i]?'is-selected':''}" data-status="${statStatuses[i]}" aria-pressed="${selected===statStatuses[i]}" aria-controls="list calendar" aria-label="${statLabels[i]} ${n}건, 목록 보기"><span><span class="stat-label">${statLabels[i]}</span><strong>${n}<small>건</small></strong></span></button>`).join('');
  return counts;
}
function showStatusList(next){
  $('#filter').value=next;
  view='list';
  render();
  const title=$('#view-title');
  title.setAttribute('tabindex','-1');
  title.focus({preventScroll:true});
  $('.calendar-panel').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
}
$('#stats').addEventListener('click',e=>{
  const card=e.target.closest('[data-status]');
  if(card)showStatusList($('#filter').value===card.dataset.status?'all':card.dataset.status);
});
function render(){let counts=renderStats();let overdue=data.records.filter(r=>status(r)!=='완료'&&status(r)!=='미선정'&&deadline(r)&&deadline(r)<today());$('#focus-title').textContent=overdue.length?`리뷰 마감이 지난 체험이 ${overdue.length}건 있어요.`:counts[3]?`리뷰를 기다리는 체험이 ${counts[3]}건 있어요.`:'오늘도 여유롭게, 하나씩 해봐요.';$('#focus-text').textContent=data.records.length?'가장 가까운 일정부터 확인하고, 끝낸 리뷰는 완료로 바꿔주세요.':'첫 체험단을 등록하면 방문 일정과 리뷰 마감을 함께 챙겨드릴게요.';renderCalendar();renderList();renderAgenda();renderToday();renderSites();document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));$('#calendar').hidden=view!=='calendar';$('#list').hidden=view!=='list';$('#sites-view').hidden=view!=='sites';$('.toolbar').hidden=view==='sites';$('.legend').hidden=view!=='calendar';$('#view-title').textContent={calendar:'일정 캘린더',list:'전체 체험단',sites:'체험단 사이트'}[view];$('#view-sub').textContent=view==='sites'?'자주 보는 사이트를 모아두고 바로 방문하세요.':'방문 약속과 리뷰 마감을 한눈에 확인하세요.'}
function renderCalendar(){const y=cursor.getFullYear(),m=cursor.getMonth();$('#month').textContent=`${y}년 ${m+1}월`;let first=new Date(y,m,1),start=new Date(y,m,1-first.getDay()),ev=events(),html='<div class="week">'+['일','월','화','수','목','금','토'].map(d=>`<div>${d}</div>`).join('')+'</div><div class="grid">';let cells=Math.ceil((first.getDay()+new Date(y,m+1,0).getDate())/7)*7;for(let i=0;i<cells;i++){let d=new Date(start);d.setDate(start.getDate()+i);let key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;html+=`<div class="day ${d.getMonth()!==m?'outside':''} ${key===today()?'is-today':''}" data-date="${key}" tabindex="0" role="button" aria-label="${key} 일정 추가"><span class="date">${d.getDate()}</span>${ev.filter(e=>e.date===key).map(e=>`<button class="event ${e.color}" data-edit="${esc(e.r.id)}">${e.label} · ${esc(e.r.name)}</button>`).join('')}</div>`}$('#calendar').innerHTML=html+'</div>'}
function displayDate(value){
  if(!value)return '';
  const day=String(value).slice(0,10);
  const date=new Date(day+'T12:00:00+09:00');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||Number.isNaN(date.getTime()))return String(value);
  const weekday=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',weekday:'short'}).format(date);
  const time=String(value).includes('T')?' '+String(value).slice(11,16):'';
  return day+' ('+weekday+')'+time;
}
function recordTitle(r){
  const url=safeUrl(r.url||'');
  return r.url&&url!=='#'?'<a class="record-link" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(r.name)+'</a>':'<strong>'+esc(r.name)+'</strong>';
}
function renderList(){const filter=$('#filter').value;const sortDate=r=>filter==='방문 예정'?(r.visit||'9999'):status(r)==='리뷰 대기'?(deadline(r)||'9999'):(r.selectionDate||r.visit||deadline(r)||r.applied||'9999');let rs=data.records.filter(r=>status(r)!=='미선정'&&(filter==='all'||status(r)===filter)).sort((a,b)=>sortDate(a).localeCompare(sortDate(b)));$('#list').innerHTML=rs.length?rs.map(r=>`<div class="record"><div>${badge(r)} ${recordTitle(r)}<p class="record-meta"><span>${esc(siteName(r))} · ${esc(r.category)}</span>${r.visit?'<span>방문 '+esc(displayDate(r.visit))+'</span>':''}${r.selectionDate?'<span>선정 확인 '+esc(displayDate(r.selectionDate))+'</span>':''}${deadline(r)?'<span>마감 '+esc(displayDate(deadline(r)))+'</span>':''}</p></div><div>${actionButtons(r)} <button data-edit="${esc(r.id)}">상세 / 수정</button></div></div>`).join(''):($('#filter').value==='all'?empty('등록된 체험이 없어요','체험단 추가 버튼으로 첫 기록을 남겨보세요.'):empty(esc($('#filter').value)+'인 체험이 없어요','다른 상태를 선택하거나 같은 카드를 다시 눌러 전체를 확인하세요.'))}
function empty(title,sub){return `<div class="empty"><span class="empty-icon">▦</span><strong>${title}</strong><p>${sub}</p></div>`}
function actionButtons(r){const s=status(r);if(s==='리뷰 대기')return '<button data-complete="'+esc(r.id)+'">리뷰 완료</button>';if(s==='신청 중'&&r.selectionDate)return '<button class="result-win" data-result="win" data-id="'+esc(r.id)+'">당첨 및 예약</button><button class="result-no" data-result="no" data-id="'+esc(r.id)+'">미선정</button>';return ''}
function renderToday(){const day=today();const tasks=data.records.flatMap(r=>{const s=status(r),due=deadline(r);if(s==='신청 중'&&r.selectionDate&&r.selectionDate<=day)return [{r,label:r.selectionDate===day?'오늘 선정 결과 확인':'선정 결과 확인 필요 · '+r.selectionDate}];if(s==='방문 예정'&&r.visit.slice(0,10)===day)return [{r,label:'오늘 방문 · '+r.visit.slice(11)}];if(s==='리뷰 대기'&&due&&due<=day)return [{r,label:due===day?'오늘 리뷰 마감':'리뷰 기한 지남 · '+due}];if(s==='당첨 및 예약')return [{r,label:'당첨 및 예약'}];return []});$('#today-tasks').innerHTML=tasks.length?tasks.map(({r,label})=>'<div class="record"><div><strong>'+esc(r.name)+'</strong><p>'+esc(label)+'</p></div><div>'+actionButtons(r)+'<button data-edit="'+esc(r.id)+'">상세</button></div></div>').join(''):empty('오늘 챙길 일정이 없어요','방문과 리뷰 마감, 예약할 체험이 여기에 표시돼요.')}
function renderAgenda(){
  const priority={'리뷰 대기':0,'방문 예정':1,'당첨 및 예약':2,'신청 중':3};
  let rs=data.records.filter(r=>!['완료','미선정'].includes(status(r))).map(r=>({r,date:status(r)==='리뷰 대기'?deadline(r):status(r)==='신청 중'&&r.selectionDate?r.selectionDate:r.visit?.slice(0,10)||deadline(r)||r.applied})).sort((a,b)=>{
    const rankA=priority[status(a.r)]??4,rankB=priority[status(b.r)]??4;
    return rankA-rankB||(a.date||'9999').localeCompare(b.date||'9999');
  });
  $('#task-count').textContent=rs.length+'건';
  $('#agenda').innerHTML=rs.length?rs.slice(0,6).map(({r,date})=>'<div class="agenda-item" data-edit="'+esc(r.id)+'" role="button" tabindex="0"><div class="date-box">'+(date?Number(date.slice(5,7))+'월':'미정')+'<b>'+(date?date.slice(8):'−')+'</b></div><div><strong>'+esc(r.name)+'</strong><p>'+esc(siteName(r))+(status(r)==='방문 예정'?' · '+r.visit.slice(11):'')+'</p>'+badge(r)+' '+(deadline(r)&&deadline(r)<today()?'<span class="pink">기한 지남</span>':'')+'</div></div>').join(''):empty('아직 예정된 일정이 없어요','신청한 체험단을 추가해 보세요.')
}
function safeUrl(s){try{let u=new URL(s);return ['https:','http:'].includes(u.protocol)?u.href:'#'}catch{return '#'}}
function renderSites(){
  const rows=data.sites.length?data.sites.map(s=>'<div class="site-row"><span class="site-logo">'+esc(s.name.slice(0,1))+'</span><a class="site-name-link" href="'+esc(safeUrl(s.url))+'" target="_blank" rel="noopener noreferrer">'+esc(s.name)+'</a><button data-remove-site="'+esc(s.id)+'">삭제</button></div>').join(''):empty('등록된 사이트가 없어요','아래 버튼으로 자주 쓰는 체험단 사이트를 추가해 보세요.');
  $('#sites-view').innerHTML=rows+'<div class="site-add"><button id="more-site" class="primary">＋ 사이트 추가</button></div>';
}
function edit(id,date){const f=$('#form');f.reset();f.elements.id.value="";let r=data.records.find(r=>r.id===id);$('#site-select').innerHTML='<option value="">기타 / 직접 신청</option>'+data.sites.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');f.elements.applied.value=today();if(r){for(let k of Object.keys(r))if(f.elements[k])f.elements[k].value=r[k];f.elements.status.value=status(r)}else if(date){f.elements.visit.value=date+'T12:00';f.elements.status.value='방문 예정'}$('#delete').hidden=!r;$('#modal-title').textContent=r?'체험 기록 수정':'새로운 체험 기록';$('#modal').showModal()}
if(cloudClient){
  cloudClient.auth.getSession().then(({data:sessionData})=>{if(sessionData.session?.user)connectCloudUser(sessionData.session.user);else setCloudStatus('기기 안에 저장 중')});
  cloudClient.auth.onAuthStateChange((_event,session)=>{if(session?.user&&session.user.id!==currentUser?.id)connectCloudUser(session.user);else if(!session){currentUser=null;cloudReady=false;$('#account').textContent='로그인 / 동기화';setCloudStatus('기기 안에 저장 중')}});
  setInterval(refreshCloudData,10000);
}else setCloudStatus('온라인 연결을 불러오지 못했어요',true);
$('#account').onclick=()=>$('#auth-modal').showModal();$('#auth-close').onclick=()=>$('#auth-modal').close();
$('#auth-form').onsubmit=e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));authenticate(f.email,f.password,false)};
$('#signup').onclick=()=>{const f=$('#auth-form');if(!f.reportValidity())return;authenticate(f.elements.email.value,f.elements.password.value,true)};
$('#signout').onclick=async()=>{await cloudClient.auth.signOut();$('#auth-modal').close();notify('로그아웃했어요. 이 기기 안의 기록은 그대로 남아 있어요.')};
$('#add').onclick=()=>edit();$('#close').onclick=()=>$('#modal').close();$('#form').onsubmit=e=>{e.preventDefault();let r=Object.fromEntries(new FormData(e.target));if(r.status==='방문 예정'&&!r.visit){notify('방문 날짜와 시간을 입력해 주세요.');return}if(r.status==='리뷰 대기'&&!r.visit&&!r.deadline){notify('리뷰 마감일을 입력해 주세요.');return}r.id=r.id||(globalThis.crypto?.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,"0")).join(""));let i=data.records.findIndex(a=>a.id===r.id);if(i<0)data.records.push(r);else data.records[i]=r;save();$('#modal').close();notify('체험 기록을 저장했어요.')};$('#delete').onclick=()=>{if(confirm('이 체험 기록을 삭제할까요?')){data.records=data.records.filter(r=>r.id!==$('#form').elements.id.value);save();$('#modal').close()}};
document.addEventListener('click',e=>{const result=e.target.closest('[data-result]');if(result){const r=data.records.find(r=>r.id===result.dataset.id);if(r){r.status=result.dataset.result==='win'?'당첨 및 예약':'미선정';save();notify(result.dataset.result==='win'?'당첨 및 예약으로 바꿨어요.':'미선정으로 기록했어요.')}return}const complete=e.target.closest('[data-complete]');if(complete){const r=data.records.find(r=>r.id===complete.dataset.complete);if(r){r.status='완료';save();notify('리뷰를 완료했어요.')}return}let b=e.target.closest('[data-view]');if(b){view=b.dataset.view;render();if(b.closest('nav'))window.scrollTo({top:0,left:0,behavior:'instant'})}let editEl=e.target.closest('[data-edit]');if(editEl){edit(editEl.dataset.edit);return}let day=e.target.closest('[data-date]');if(day)edit(null,day.dataset.date);let rm=e.target.closest('[data-remove-site]');if(rm&&confirm('사이트 바로가기를 삭제할까요? 기존 체험 기록은 유지됩니다.')){data.records.forEach(r=>{if(r.site===rm.dataset.removeSite)r.site=siteName(r)});data.sites=data.sites.filter(s=>s.id!==rm.dataset.removeSite);save()}if(e.target.closest('#more-site'))$('#site-modal').showModal()});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('.day,.agenda-item')){e.preventDefault();e.target.click()}});$('#prev').onclick=()=>{cursor.setMonth(cursor.getMonth()-1);renderCalendar()};$('#next').onclick=()=>{cursor.setMonth(cursor.getMonth()+1);renderCalendar()};$('#today').onclick=()=>{cursor=new Date();cursor.setDate(1);renderCalendar()};$('#filter').onchange=render;$('#focus-btn').onclick=()=>showStatusList('리뷰 대기');$('#site-close').onclick=()=>$('#site-modal').close();$('#site-form').onsubmit=e=>{e.preventDefault();let s=Object.fromEntries(new FormData(e.target));s.id=(globalThis.crypto?.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,"0")).join(""));data.sites.push(s);save();e.target.reset();$('#site-modal').close()};
$('#export').onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='체험노트-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};$('#import').onclick=()=>$('#file').click();$('#file').onchange=async e=>{try{let d=JSON.parse(await e.target.files[0].text());if(!Array.isArray(d.records)||!Array.isArray(d.sites)||!d.records.every(r=>typeof r.id==='string'&&typeof r.name==='string'&&['신청 중','선정됨','방문 예약 필요','예약 필요','방문 예정','리뷰 대기','완료','미선정'].includes(r.status))||!d.sites.every(s=>typeof s.id==='string'&&typeof s.name==='string'&&safeUrl(s.url)!=='#'))throw Error();if(confirm('현재 기록을 백업 파일의 기록으로 교체할까요?')){data=d;save();notify('기록을 불러왔어요.')}}catch{notify('올바른 체험노트 백업 파일인지 확인해 주세요.')}e.target.value=''};render();setInterval(render,60000);

