const $=id=>document.getElementById(id);
// GitHub Pages may still serve the previous header while its assets refresh.
document.querySelectorAll('header nav>button:not(#saved):not(#theme),dialog#about').forEach(n=>n.remove());
const paths={
  more:'M5 12h.1 M12 12h.1 M19 12h.1',
  share:'M12 15V3m-4.5 4.5L12 3l4.5 4.5M6 10H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1',
  link:'M10 13a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.7 1.7M14 11a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1l1.7-1.7',
  check:'M4 12l5 5L20 6',
  up:'M5 11l7-7 7 7M12 4v16',
  bookmark:'M6 4a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 18 4v17l-6-4-6 4Z',
  sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0',
  moon:'M21 14A9.2 9.2 0 0 1 10 3a9.2 9.2 0 1 0 11 11Z',
  search:'M17 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2 5 6 6',
  x:'M6 6l12 12M6 18 18 6',
  copy:'M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1',
  all:'M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 3h6a1 1 0 0 1 1 1v3H8V4a1 1 0 0 1 1-1ZM8 12h8m-8 4h6'
};
const icon=k=>'<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[k]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(n=>n.insertAdjacentHTML('afterbegin',icon(n.dataset.icon)));
function el(tag,cls='',text=''){const n=document.createElement(tag);n.className=cls;n.textContent=text;return n}
function button(k,label,fn){
  const b=el('button');b.title=label;b.ariaLabel=label;b.innerHTML=icon(k);b.onclick=fn;return b
}
function copyButton(kind,label,getText){
  const b=button(kind,label,()=>copy(getText(),b));
  b.className='copy-button';
  b.insertAdjacentHTML('beforeend',icon('check'));
  return b;
}
function read(k,d){try{return JSON.parse(localStorage.getItem('wavelex.'+k))??d}catch{return d}}
function save(k,val){try{localStorage.setItem('wavelex.'+k,JSON.stringify(val))}catch{toast('이 브라우저에 설정을 저장할 수 없습니다.')}}
let timer;
function toast(s){
  const n=$('toast');
  (layers.at(-1)?.node||document.body).append(n);
  n.textContent=s;clearTimeout(timer);
  timer=setTimeout(()=>n.textContent='',1800);
}
async function writeClipboard(s,parent){
  try{await navigator.clipboard.writeText(s);return true}
  catch{
    const t=el('textarea');
    t.value=s;t.style.cssText='position:fixed;top:0;left:0;opacity:0';
    parent.append(t);t.select();
    try{return document.execCommand('copy')}catch{return false}finally{t.remove()}
  }
}
async function copy(s,b){
  if(!await writeClipboard(s,b.closest('dialog')||document.body))return toast('복사 권한을 확인해 주세요.');
  if(!b.isConnected)return;
  b.classList.add('copied');
  clearTimeout(b.copyTimer);
  b.copyTimer=setTimeout(()=>b.classList.remove('copied'),1200);
  toast('클립보드에 복사했습니다.')
}
const names=['ID','한국어','중국어','영어','일본어'],codes=['id','ko','zh','en','ja'];
// Keep the original DB columns. Share the display order across cards, copy and glossary.
const languageOrder=[1,3,4,2];
const books=new Set(read('books',[]));
const pressed=(b,on)=>b.setAttribute('aria-pressed',String(on));
const fmt=n=>n.toLocaleString('ko-KR');
const input=$('q');
const keyOnly=$('keyOnly');
const wordOnly=$('wordOnly');
const lengthButton=$('lengthButton');
let latest=false;
function setLatest(value){
  latest=value;
  pressed($('latest'),latest);
}
$('latest').onclick=()=>{
  switchChanges(false);
  setLatest(!latest);
  run();
};
let lengthMode='all';
const dialog=$('term');
let glossary=new Map();
const titlesByLanguage=new Map();
function indexTerms(){
  for(const lang of languageOrder){
    const unique=new Map(),index=new Map();
    for(const [id,entry] of glossary){
      const title=entry.Title?.[lang],desc=entry.Desc?.[lang];
      const name=(title?.text??title??'').trim();
      if(name.length<(lang===3?5:3)||name.length>60||/[{}<>*\n]/.test(name))continue;
      unique.set(name,unique.has(name)||!desc||/^\*+$/.test(desc.text??desc)?null:id);
    }
    for(const [name,id] of unique){
      if(!id)continue;
      if(!index.has(name[0]))index.set(name[0],[]);
      index.get(name[0]).push({name,id});
    }
    for(const items of index.values())items.sort((a,b)=>b.name.length-a.name.length);
    titlesByLanguage.set(lang,index);
  }
}
// Link one occurrence per unique title, only in plain text outside game tags.
function withTerms(text,spans,language){
  const index=titlesByLanguage.get(language);
  if(!index)return spans;
  const extra=[],seen=new Set(spans.map(s=>s.term));
  let j=0;
  for(let i=0;i<text.length&&extra.length<3;i++){
    while(j<spans.length&&spans[j].end<=i)j++;
    const next=spans[j];
    if(next&&next.start<=i){i=next.end-1;continue}
    const bucket=index.get(text[i]);
    if(!bucket||language===3&&/[\p{L}\p{N}]/u.test(text[i-1]||''))continue;
    const match=bucket.find(({name})=>text.startsWith(name,i)&&(!next||i+name.length<=next.start)&&
      (language!==3||!/[\p{L}\p{N}]/u.test(text[i+name.length]||'')));
    if(!match)continue;
    const end=i+match.name.length;
    if(!seen.has(match.id)){
      extra.push({start:i,end,kind:'te',term:match.id,auto:true});
      seen.add(match.id);
    }
    i=end-1;
  }
  return extra.length?spans.concat(extra).sort((a,b)=>a.start-b.start):spans;
}

let saved=false,previous,ready=false,serial=0,last,query,progress=0,failed=false;
const withinInput=$('within'),withinLang=$('withinLang'),refine=$('refine'),toTop=$('toTop');
let within='',readingY=0,readingTimer,restoreView;
const expanded=new Set();

function updateTop(){
  toTop.hidden=window.scrollY<Math.min(500,window.innerHeight*.75)||!last?.count||!$('jump').hidden;
}
window.addEventListener('scroll',()=>{
  updateTop();
  clearTimeout(readingTimer);
  // Retain the last reading position when returning to the header to open bookmarks.
  if(!saved&&last&&scrollY>90)readingTimer=setTimeout(()=>{readingY=scrollY},180);
},{passive:true});
toTop.onclick=()=>{
  if(!saved)readingY=scrollY;
  window.scrollTo(0,0);
  toTop.hidden=true;
};
function showRefine(open){
  refine.hidden=!open;
  $('refineOpen').setAttribute('aria-expanded',String(open));
  if(!open){withinInput.value=within='';withinLang.value='0'}
}
$('refineOpen').onclick=()=>{
  if(!refine.hidden){$('refineClose').click();return}
  showRefine(true);
  withinInput.focus();
};
refine.onsubmit=e=>{
  e.preventDefault();
  within=withinInput.value.trim();
  withinInput.blur();
  run(1,null,query.q);
};
withinLang.onchange=()=>{
  if(within&&query)run(1,null,query.q);
};
withinInput.oninput=()=>{
  if(within&&!withinInput.value.trim()){within='';run(1,null,query.q)}
};
$('refineClose').onclick=()=>{
  const filtered=!!within;
  showRefine(false);
  if(filtered)run(1,null,query.q);
};

function theme(light){
  document.documentElement.classList.toggle('dark',!light);
  $('theme').innerHTML=icon(light?'moon':'sun');
  $('theme').title=$('theme').ariaLabel=light?'다크 모드':'화이트 모드';
}
theme(read('light',true));
$('theme').onclick=()=>{
  const light=document.documentElement.classList.contains('dark');
  theme(light);save('light',light);
};
const scene=$('scene');
const scopes=$('scopes'),scopeButton=$('scopeButton'),scopeList=$('scopeList');
const prompts={all:'텍스트 검색',dialogue:'대사 검색',cut:'영상 제목, 대사, ID',speaker:'화자 이름',mention:'언급된 이름',quest:'임무명 검색'};
const hints={speaker:'화자를 검색한 뒤 결과 내 검색으로 대사를 좁힐 수 있습니다.',mention:'다른 화자의 대사에서 이름을 찾습니다. 동명이인이 포함될 수 있습니다.'};
let scope='all',noScenes=false;
const catalog=window.storyVideos||[];
const library=$('library'),movieVersion=$('movieVersion'),movieTypes=$('movieTypes');
const videoByFilm=new Map();
const releases=[...new Set(catalog.map(v=>v.version))].reverse();
let movieType='all',titleQuery='';
for(const entry of catalog)for(const code of entry.films)videoByFilm.set(code,entry);
function movieLink(movie,label){
  const a=el('a','movie-link',label);
  a.href='https://www.youtube.com/watch?v='+movie.id;
  a.setAttribute('aria-label',movie.title+' 영상 보기');
  a.setAttribute('aria-haspopup','dialog');
  a.onclick=e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();
    openMovie(movie,a.href);
  };
  return a;
}
const watch=$('watch'),watchToggle=$('watchToggle'),watchText=$('watchText');
let watchMovie;
let syncData,playerAPI,tracking;
function youtubeAPI(){
  if(window.YT?.Player)return Promise.resolve(window.YT);
  if(!playerAPI)playerAPI=new Promise((resolve,reject)=>{
    const script=el('script');
    window.onYouTubeIframeAPIReady=()=>resolve(window.YT);
    script.src='https://www.youtube.com/iframe_api';
    script.onerror=()=>{playerAPI=null;script.remove();reject()};
    document.head.append(script);
  });
  return playerAPI;
}
// Offsets refer to the KR edit, including separately matched repeat segments.
// Leave gaps unhighlighted. Never derive a second take by halving the duration.
async function trackMovie(lines){
  const state=tracking={},list=$('watchLines'),info=$('watchInfo');
  try{
    syncData??=fetch('sync.json?v=sync1').then(r=>r.json()).catch(()=>{syncData=null});
    const times=(await syncData)?.[watchMovie?.id];
    if(state!==tracking||!times?.length)return;
    const positions=new Map(lines.map((line,i)=>[line.key,i]));
    const btn=el('button','sync-button','따라가기');
    btn.title='한국어 공식 영상 기준 예상 시간입니다. 일부 대사만 지원합니다.';
    btn.disabled=true;
    info.append(btn);
    const api=await youtubeAPI();
    if(state!==tracking)return;
    let previous,follow=true;
    function clear(){
      previous?.removeAttribute('aria-current');
      previous=null;
    }
    function update(){
      if(!follow||watchText.hidden||document.hidden||state!==tracking)return;
      const time=state.player.getCurrentTime();
      const key=times.find(([a,b])=>a<=time&&time<b)?.[2];
      const row=list.children[positions.get(key)];
      if(previous===row)return;
      clear();
      if(!row)return;
      previous=row;
      row.setAttribute('aria-current','true');
      list.scrollTop+=row.getBoundingClientRect().top-list.getBoundingClientRect().top-
        Math.max(0,(list.clientHeight-row.offsetHeight)/2);
    }
    function refresh(){
      clearInterval(state.timer);
      if(!follow||watchText.hidden){clear();return}
      update();
      if(state.player.getPlayerState()===1)state.timer=setInterval(update,300);
    }
    function stop(){
      clearInterval(state.timer);
      clear();
      btn.remove();
    }
    new api.Player($('watchFrame').firstElementChild,{events:{
      onReady(e){
        if(state!==tracking)return;
        state.player=e.target;
        state.refresh=refresh;
        btn.disabled=false;
        btn.textContent='대사 따라가기';
        pressed(btn,follow);
        btn.onclick=()=>{follow=!follow;pressed(btn,follow);refresh()};
        refresh();
      },
      onStateChange(){if(state===tracking)state.refresh?.()},
      onError:stop
    }});
  }catch{if(tracking===state)info.querySelector('.sync-button')?.remove()}
}

function openMovie(movie,url){
  watchMovie=movie;
  $('watchTitle').textContent=movie.version+' · '+movie.title;
  $('watchExternal').href=url;
  watchToggle.hidden=!movie.films.length&&!movie.related;
  $('watchMissing').hidden=!watchToggle.hidden;
  watchToggle.disabled=!ready||noScenes;
  toggleMovieLines(false);
  // Load one official player on demand. Keep it mounted across language changes.
  const frame=el('iframe');
  frame.title=movie.title+' 공식 영상';
  frame.referrerPolicy='strict-origin-when-cross-origin';
  frame.allow='encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen=true;
  frame.src='https://www.youtube-nocookie.com/embed/'+movie.id+'?playsinline=1&rel=0&hl=ko&enablejsapi=1&origin='+encodeURIComponent(location.origin);
  $('watchFrame').replaceChildren(frame);
  present(watch);
}
function toggleMovieLines(open){
  watchText.hidden=!open;
  tracking?.refresh?.();
  watchToggle.setAttribute('aria-expanded',String(open));
  watchToggle.textContent=open?'대사 접기':watchMovie.related?'관련 장면 보기':'대사 보기';
  if(open&&!$('watchLang').childElementCount){
    $('watchLines').textContent='대사를 불러오는 중…';
    worker.postMessage({movie:watchMovie});
  }
}
function showMovieLines(lines){
  const list=$('watchLines');
  $('watchInfo').textContent=(watchMovie.related?'관련 장면 · 영상과 다를 수 있음':'게임 DB 대사')+' · '+lines.length+'줄';
  const buttons=languageOrder.map(lang=>{
    const b=el('button','',names[lang]);
    b.onclick=()=>paint(lang);
    return b;
  });
  $('watchLang').replaceChildren(...buttons);
  function paint(lang){
    buttons.forEach((b,i)=>pressed(b,languageOrder[i]===lang));
    const top=list.getBoundingClientRect().top;
    const index=[...list.children].findIndex(row=>row.getBoundingClientRect().bottom>top);
    list.replaceChildren();
    for(const [i,line] of lines.entries()){
      const row=el('div','scene-line');
      const cell=line.cells[lang-1],text=cell?.text??cell;
      const body=el('div','content');
      body.lang=lang===2?'zh-Hans':codes[lang];
      if(!text||/^\*+$/.test(text))body.textContent=text?'원문 별표 처리':'DB 미수록';
      else renderText(body,text,cell.spans,[],lang);
      const speaker=el('strong','',sceneName(line,lang));
      if(line.untimed){
        const note=el('small','',' · 장면 대사');
        note.title='게임 장면에는 있지만 별도 영상 자막에는 없는 대사입니다.';
        speaker.append(note);
      }
      const head=el('div','watch-speaker');
      head.append(speaker,el('span','',String(i+1)));
      if(text&&!/^\*+$/.test(text))head.append(copyButton('copy',names[lang]+' 대사 복사',()=>text));
      row.append(head,body);
      list.append(row);
    }
    if(!lines.length)list.textContent='연결된 대사가 없습니다.';
    if(index>=0)list.scrollTop+=list.children[index].getBoundingClientRect().top-top;
  }
  paint(1);
  trackMovie(lines);
}
watchToggle.onclick=()=>toggleMovieLines(watchText.hidden);
$('watchClose').onclick=()=>dismiss(watch);
watch.onclose=()=>{
  clearInterval(tracking?.timer);
  tracking?.player?.destroy?.();
  tracking=null;
  $('watchFrame').replaceChildren();
  $('watchLines').replaceChildren();
  $('watchInfo').textContent='';
  $('watchLang').replaceChildren();
  watchMovie=null;
};
const storyIndex=$('storyIndex');
let storyItems=[];
function isScriptCode(value){
  return storyItems.some(item=>item.code===value)||catalog.some(m=>m.films.join(' + ')===value);
}
function selectScript(code){
  filters={};setLength('all');
  setLatest(false);
  input.value=code;
  keyOnly.checked=wordOnly.checked=false;
  showRefine(false);updatePrompt();
  library.open=storyIndex.open=false;
  run();
  $('search').scrollIntoView({block:'start'});
}
function updateStoryIndex(){
  storyIndex.hidden=library.hidden||!!titleQuery||!storyItems.length;
  if(storyIndex.hidden)storyIndex.open=false;
  if(!storyIndex.hidden&&!$('storyCount').textContent){
    const n=storyItems.reduce((sum,item)=>sum+item.count,0);
    $('storyCount').textContent=storyItems.length+'장면 · '+n+'줄';
  }
}
storyIndex.ontoggle=()=>{
  if(!storyIndex.open||storyIndex.hidden)return;
  library.open=false;
  const list=$('storyList');
  if(list.childElementCount)return;
  for(const item of storyItems){
    const b=el('button','script');
    const speaker=sourceName(item.who,item.name,item.flag);
    const text=el('span','',item.preview||item.code);
    b.append(el('strong','',speaker),text,el('small','',item.count+'줄'));
    b.title=item.code+' · '+(item.preview||speaker);
    b.setAttribute('aria-label',item.code+' '+speaker+' '+text.textContent+' 대사 '+item.count+'줄 보기');
    b.onclick=()=>selectScript(item.code);
    list.append(b);
  }
};
library.ontoggle=()=>{if(library.open)storyIndex.open=false};
function movieRow(movie,hit=false){
  const row=el('div',hit?'movie-row title-hit':'movie-row');
  const label=hit?movie.version+' · '+movie.title:movie.title;
  row.append(movieLink(movie,label),el('span','movie-time',hit?(movie.type==='cut'?'컷신':'애니메이션'):movie.duration));
  if(movie.films.length){
    const code=movie.films.join(' + ');
    const b=el('button','movie-lines','대사');
    b.title=code;
    b.setAttribute('aria-label',movie.title+' '+code+' 대사 보기');
    b.onclick=()=>selectScript(code);
    row.append(b);
  }
  if(movie.related){
    const b=el('button','movie-lines related','관련 장면');
    b.disabled=!ready;
    b.title='공식 영상과 관련된 스토리 장면';
    b.setAttribute('aria-label',movie.title+' 관련 스토리 대사 보기');
    b.onclick=()=>worker.postMessage({storyKey:movie.related,serial});
    row.append(b);
  }
  if(!movie.films.length&&!movie.related)row.append(el('span','unlinked','DB 대사 없음'));
  return row;
}
// Title matches are independent of the dialogue query, even for an exact title.
function matchesTitle(title,term){
  const s=title.toLowerCase();
  return s.includes(term)||!!(filters.loose&&stripped(term)&&stripped(s).includes(stripped(term)));
}
function titleMatches(term){
  return catalog.filter(v=>matchesTitle(v.title,term))
    .sort((a,b)=>Number(b.title.toLowerCase()===term)-Number(a.title.toLowerCase()===term));
}
function listMovies(){
  const list=$('movieList');
  list.scrollTop=0;
  $('movieLabel').textContent=titleQuery?'영상 제목':'버전별 공식 영상';
  library.querySelector('.movie-filters').hidden=!!titleQuery;
  library.querySelector('.movie-note').hidden=!!titleQuery;
  if(titleQuery){
    const hits=titleMatches(titleQuery);
    $('movieCount').textContent=hits.length+'편';
    const block=el('section','movie-group');
    for(const movie of hits)block.append(movieRow(movie,true));
    list.replaceChildren(block);
    return;
  }
  const selected=movieVersion.value;
  const items=catalog.filter(v=>(!selected||v.version===selected)&&(movieType==='all'||movieType===v.type));
  $('movieCount').textContent=(selected?selected+' · ':'')+items.length+'편';
  list.replaceChildren();
  for(const version of releases){
    const group=items.filter(v=>v.version===version);
    if(!group.length)continue;
    if(!selected)list.append(el('h3','',version+' 버전'));
    for(const type of ['cut','ani']){
      const movies=group.filter(v=>v.type===type);
      if(!movies.length)continue;
      const block=el('section','movie-group');
      block.append(el('h4','',type==='cut'?'스토리 컷신':'스토리 애니메이션'));
      for(const movie of movies){
        block.append(movieRow(movie));
      }
      list.append(block);
    }
  }
  if(!items.length)list.append(el('p','','이 버전에 등록된 해당 유형의 영상이 없습니다.'));
}
function initMovies(){
  for(const v of releases)movieVersion.add(new Option(v+' 버전',v));
  movieVersion.add(new Option('전체 버전',''));
  movieVersion.onchange=listMovies;
  movieTypes.onclick=e=>{
    const btn=e.target.closest('button');
    if(!btn)return;
    movieType=btn.value;
    for(const b of movieTypes.children)pressed(b,b===btn);
    listMovies();
  };
  listMovies();
}
initMovies();
function setScope(value){
  scope=noScenes?'all':value;
  library.hidden=scope!=='cut'||!catalog.length||saved;
  if(!library.hidden)library.open=!input.value.trim();
  for(const b of scopeList.children)pressed(b,b.value===scope);
  const label=scopeList.querySelector('[aria-pressed=true]').firstChild.textContent;
  scopeButton.textContent=label;
  scopeButton.setAttribute('aria-label','검색 범위 '+label);
  scopeButton.classList.toggle('active',scope!=='all');
  showScopes(false);
  $('scopeHint').hidden=!noScenes&&!hints[scope];
  $('scopeHint').textContent=noScenes?'장면 데이터를 불러오지 못해 본문 검색만 가능합니다. 새로고침해 주세요.':hints[scope];
}
function showScopes(open){
  scopeList.hidden=!open;
  scopeButton.setAttribute('aria-expanded',String(open));

}
scopeButton.onclick=()=>showScopes(scopeList.hidden);
scopes.onkeydown=e=>{
  if(e.key==='Escape'&&!scopeList.hidden){
    e.preventDefault();showScopes(false);scopeButton.focus();return;
  }
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
  e.preventDefault();
  const items=[...scopeList.children];
  const index=items.indexOf(e.target);
  showScopes(true);
  const next=e.key==='Home'?0:e.key==='End'?items.length-1:index<0?items.findIndex(b=>b.value===scope):
    (index+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;
  items[next].focus();
};
for(const event of ['pointerdown','focusin'])document.addEventListener(event,e=>{
  if(!scopeList.hidden&&!scopes.contains(e.target))showScopes(false);
});
scopeList.onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  showScopes(false);
  scopeButton.focus({preventScroll:true});
  if(b.value===scope&&!keyOnly.checked)return;
  if(scope==='cut'&&isScriptCode(input.value))input.value='';
  setScope(b.value);
  keyOnly.checked=false;
  showRefine(false);
  updatePrompt();
  run();
  if(!input.value&&scope!=='cut')input.focus();
};
function sourceName(who,name,flag){
  if(who<0)return name||'화자 표기 없음';

  if(flag===3)return '화자 불일치';
  if(flag===2)return '화자 확인 보류';
  if(who>=140&&who<=149)return '배역 미확정';
  if(!name||/^\*+$/.test(name))return who?'화자 미상':'화자 표기 없음';
  return name.replace(/^\{message\}\s*/,'').replaceAll('{PlayerName}','방랑자');
}
const isMetaLine=line=>line.inferred&&line.who===701291;
function sceneName(line,lang=1){
  const name=line.names?.[lang-1]||line.names?.[0]||line.name;
  if(line.speakerNote&&(lang===1||!line.names?.[lang-1]||/^dnt\/|^\/dnt/.test(name))){
    return (line.names?.[0]||line.name)+' (참고)';
  }
  if(!line.inferred)return sourceName(line.who,name,line.flag);
  return name.replace(/^「(.+)」$/,'$1')+(isMetaLine(line)?'':' (추정)');
}
const variant=flag=>[6,10,13,14].includes(flag);
function addContext(head,links,source){
  if(!links?.length){
    if(source)head.append(el('div','source-label',source));
    return;
  }
  const box=el('div','sources');
  for(const [i,c] of links.entries()){
    const b=el('button','source-link');
    b.type='button';
    b.setAttribute('aria-haspopup','dialog');
    const name=sceneName(c)+(variant(c.flag)?' · 표기 차이':'');
    const info=el('span','source-text');
    info.append(el('strong','',name),el('span','',[c.viaVideo?'영상 수록 · '+videoByFilm.get(c.cut)?.title:c.cut?'컷신 '+c.cut:'',c.title].filter(Boolean).join(' · ')||'장면 '+c.id.split('_').slice(-2).join('–')));
    b.title=c.id;
    b.append(info,el('span','scene-open','장면 보기'));
    b.onclick=()=>worker.postMessage({sceneRef:c.ref,serial});
    if(i>0)b.hidden=true;
    box.append(b);
  }
  if(links.length>1){
    const more=el('button','more-scenes','다른 장면 '+(links.length-1)+'개');
    more.setAttribute('aria-expanded','false');
    more.onclick=()=>{
      const open=more.getAttribute('aria-expanded')==='false';
      more.setAttribute('aria-expanded',String(open));
      more.textContent=open?'접기':'다른 장면 '+(links.length-1)+'개';
      for(const b of [...box.children].slice(1,-1))b.hidden=!open;
    };
    box.append(more);
  }
  head.append(box);
}
function showScene(data,initialLang=1,shared=false){
  const list=$('sceneList'),info=$('sourceInfo'),origin=data.origin??data.ref%65536;
  let selected=origin,language=initialLang,term='',found=[];
  const find=$('sceneFind'),field=$('findText'),open=$('findOpen');
  const rows=[];
  const panel=$('sceneTools'),more=$('moreScene'),picked=new Set();
  let comparingLine=false,focusId=0,selecting=false;
  function showPanel(on){
    panel.hidden=!on;
    more.setAttribute('aria-expanded',String(on));
  }
  function resize(step){
    const value=Math.min(22,Math.max(14,Number(read('lineSize',16))+step));
    if(step)save('lineSize',value);
    list.style.setProperty('--reader-size',value+'px');
    $('fontDown').disabled=value<=14;$('fontUp').disabled=value>=22;
    if(step)jump(selected);
  }
  resize(0);
  $('fontDown').onclick=()=>resize(-2);
  $('fontUp').onclick=()=>resize(2);
  more.onclick=()=>{showPanel(panel.hidden);jump(selected)};
  showPanel(false);
  function compareSelected(){
    list.querySelector('.alternates')?.remove();
    pressed($('compareLine'),comparingLine);
    const l=data.lines[selected];
    $('focusSpeaker').disabled=!focusId&&!rows[selected]?.searchable;
    if(!comparingLine)return;
    const box=el('div','alternates');
    for(const i of languageOrder){
      if(i===language)continue;
      const row=el('div','alt-line'),v=el('span','content'),cell=l.cells?.[i-1],s=cellValue(cell,false);
      v.lang=i===2?'zh-Hans':codes[i];
      renderText(v,s,cell?.spans,[],i);
      row.append(el('b','',codes[i].toUpperCase()),v);
      if(cell)row.append(copyButton('copy',names[i]+' 원문 복사',()=>cellValue(cell,true)));
      box.append(row);
    }
    list.children[selected].append(box);
  }
  $('compareLine').onclick=()=>{comparingLine=!comparingLine;jump(selected)};
  function highlightSpeaker(){
    pressed($('focusSpeaker'),!!focusId);
    $('focusSpeaker').textContent=focusId?'강조 해제':'화자 강조';
    for(const [j,l] of data.lines.entries()){
      list.children[j].classList.toggle('focused-line',!!focusId&&l.who===focusId&&rows[j].searchable);
    }
  }
  $('focusSpeaker').onclick=()=>{focusId=focusId?0:data.lines[selected].who;highlightSpeaker();compareSelected()};
  function syncSelection(){
    $('selectionBar').hidden=!selecting;
    pressed($('selectLines'),selecting);
    $('copyLines').disabled=!picked.size;
    $('copyLines').textContent=picked.size+'줄 복사';
    $('pickEvery').textContent=picked.size===rows.length?'전체 해제':'전체 선택';
    for(const [j,row] of rows.entries()){
      row.check.hidden=!selecting;
      row.check.checked=picked.has(j);
      list.children[j].classList.toggle('chosen',picked.has(j));
    }
  }
  function toggleSelect(){
    selecting=!selecting;picked.clear();
    if(selecting){picked.add(selected);showPanel(false)}
    syncSelection();
  }
  $('selectLines').onclick=$('endSelection').onclick=toggleSelect;
  $('pickEvery').onclick=()=>{
    if(picked.size===rows.length)picked.clear();
    else rows.forEach((_,i)=>picked.add(i));
    syncSelection();
  };
  $('copyLines').onclick=()=>{
    const text=data.lines.flatMap((l,i)=>picked.has(i)?[sceneName(l,language)+'\n'+cellValue(l.cells?.[language-1],false)]:[]).join('\n\n');
    copy(text,$('copyLines'));
  };
  const adjacent=data.adjacent||{};
  $('nearby').hidden=adjacent.prev==null&&adjacent.next==null;
  $('nearby').title=adjacent.quest||'';
  for(const [id,ref] of [['earlier',adjacent.prev],['later',adjacent.next]]){
    $(id).disabled=ref==null;
    $(id).onclick=()=>{
      if(ref==null)return;
      worker.postMessage({sceneRef:ref,serial,adjacentLang:language});
    };
  }
  $('selectionBar').hidden=true;
  function updateFind(){
    const at=found.indexOf(selected);
    $('findCount').textContent=!term?'':found.length?(at<0?'–':at+1)+' / '+found.length:'0건';
    $('findPrev').disabled=$('findNext').disabled=!found.length;
  }
  function step(dir){
    if(!found.length)return;
    const next=dir>0?found.find(i=>i>selected)??found[0]:[...found].reverse().find(i=>i<selected)??found.at(-1);
    jump(next);
  }
  function filterScene(move){
    term=field.value.trim();
    found=[];
    for(const [j,{body,cell,text}] of rows.entries()){
      if(!text)continue;
      const hits=term?hitsFor(text,term):matchesIn(text,language);
      if(term&&(hits.length||cell.spans?.some(s=>s.note&&hitsFor(s.note,term).length)))found.push(j);
      body.replaceChildren();
      renderText(body,text,cell.spans,hits,language,term);
    }
    if(move&&found.length)jump(found.includes(selected)?selected:found[0]);
    else updateFind();
  }
  function toggleFind(on){
    find.hidden=!on;
    if(!on)scene.classList.remove('keyboard-fit');
    open.setAttribute('aria-expanded',String(on));
    if(on){field.focus();field.select()}
    else{
      field.value='';
      filterScene(false);
      open.focus({preventScroll:true});
    }
    jump(selected);
  }
  field.value='';
  open.setAttribute('aria-expanded','false');
  find.hidden=true;
  open.onclick=()=>toggleFind(find.hidden);
  $('findClose').onclick=()=>toggleFind(false);
  field.oninput=()=>filterScene(true);
  $('findPrev').onclick=()=>step(-1);
  find.onsubmit=e=>{e.preventDefault();step(1)};
  scene.onkeydown=e=>{
    if(e.isComposing)return;
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='f'){
      e.preventDefault();toggleFind(true);
    }else if(e.key==='Escape'&&!find.hidden){
      e.preventDefault();toggleFind(false);
    }else if(e.target===field&&e.key==='Enter'&&e.shiftKey){
      e.preventDefault();step(-1);
    }
  };
  function fitKeyboard(){
    const vv=window.visualViewport;
    if(!scene.open||!vv||find.hidden)return;
    // A blur precedes click on touch screens. Move the sheet only on a real
    // viewport change, so the tapped control stays under the pointer.
    scene.classList.toggle('keyboard-fit',vv.height<document.documentElement.clientHeight-80);
    scene.style.setProperty('--keyboard-height',Math.max(150,vv.height-8)+'px');
    scene.style.setProperty('--keyboard-top',vv.offsetTop+'px');
    jump(selected);
  }
  field.onfocus=fitKeyboard;
  find.onmousedown=e=>{if(document.activeElement===field&&e.target.closest('button'))e.preventDefault()};
  window.visualViewport?.addEventListener('resize',fitKeyboard);
  scene.onclose=()=>{
    window.visualViewport?.removeEventListener('resize',fitKeyboard);
    scene.classList.remove('keyboard-fit');
    find.onmousedown=null;
    list.replaceChildren();$('sceneLang').replaceChildren();info.replaceChildren();
    field.value='';
    scene.onkeydown=scene.onclose=field.oninput=field.onfocus=find.onsubmit=null;
    for(const id of ['sceneInfo','backToLine','findOpen','findClose','findPrev','moreScene','earlier','later','compareLine','selectLines','focusSpeaker','pickEvery','copyLines','endSelection','fontDown','fontUp'])$(id).onclick=null;
  };
  const controls=languageOrder.map(i=>{
    const b=el('button','',names[i]);
    b.onclick=()=>paint(i);
    return b;
  });
  $('sceneLang').replaceChildren(...controls);
  function describeLine(){
    const l=data.lines[selected];
    const state={1:'앙코모에 화자 표기 일치',2:'설치본과 대조 보류',3:'화자 표기 불일치 · 확인 보류',
      4:'앙코모에와 띄어쓰기 차이',5:'앙코모에와 익명 표기 차이',6:'한글 표기 차이 · 영·일·중 화자명 일치',
      7:'앙코모에 본문 일치',8:'배역과 NPC 연결 · 앙코모에 화자명 일치',9:'장면의 NPC 배치 정보로 확인 · 외부 대조 미확인',
      10:'한·영 표기 차이 · 일·중 화자명 일치',12:'배역 미확정 · 앙코모에 참고',
      13:'앙코모에와 기호 표기 차이',14:'NPC 한국어 표기 차이 · 영·일·중 화자명 일치'}[l.flag]||'앙코모에 화자 대조 미확인';
    const original=l.original??l.who;
    const actor=original>0&&original<10000000?' · 화자 ID '+original:'';
    info.replaceChildren(el('div','',l.sourceId||data.id),el('div','',l.key+actor));
    if(l.speakerNote)info.append(el('div','','한국어 화자명 미수록 · '+l.speakerNote));
    if(l.inferred){
      info.append(el('div','','원본 DB 화자명 · '+l.rawName));
      if(isMetaLine(l))info.append(el('div','','이 장면의 표시 이름 · 메타'));
    }else if(l.flag===2||l.flag===3||(original>=140&&original<=149)){
      info.append(el('div','','DB 표기 · '+(l.rawName||'이름 없음')+(l.roleKey?' → '+l.names[0]:'')));
    }
    if(l.alternate)info.append(el('div','','한국어 DB · '+(l.names[0]||'이름 없음')+' / 앙코모에 · '+l.alternate));
    function reference(text,id){
      const p=el('div','');
      if(id){
        const a=el('a','',text+' ↗');
        a.href='https://encore.moe/'+(id<0?'bubble/':'story/')+Math.abs(id)+'?lang=ko';
        a.rel='noopener noreferrer';a.target='_blank';p.append(a);
      }else p.textContent=text;
      info.append(p);
    }
    if(l.viaVideo)reference('공식 영상에 포함된 별도 스토리 대사');
    if(l.untimed)reference('게임 장면에 포함된 대사 · 별도 영상 자막 미수록');
    if(l.caps)for(const [film,no,ep] of l.caps){
      reference('영상 '+film+' · 자막 '+no+(ep?' · 앙코모에 자막 일치 (화자 정보 없음)':''),ep);
    }
    if(l.episode||l.who>0)reference((l.inferred?'원본 기준 · ':'')+state,l.episode);
    if(data.lines.some(row=>row.who===-1))info.append(el('div','','분기별 선택지를 함께 표시합니다. 실제 순서는 선택에 따라 달라질 수 있습니다.'));
    info.scrollTop=0;
    $('sceneCount').textContent=(selected+1)+' / '+data.lines.length;
    $('backToLine').disabled=selected===origin;
  }
  function jump(n,scroll=true){
    if(!list.children[n])return;
    list.children[selected]?.removeAttribute('aria-current');
    selected=n;
    const row=list.children[n];row.setAttribute('aria-current','true');
    describeLine();
    compareSelected();
    updateFind();
    if(scroll)requestAnimationFrame(()=>{
      if(!row.isConnected||selected!==n)return;
      list.scrollTop+=row.getBoundingClientRect().top-list.getBoundingClientRect().top-Math.max(0,(list.clientHeight-row.offsetHeight)/2);
    });
  }
  function paint(lang){
    language=lang;
    rows.length=0;
    controls.forEach((b,j)=>pressed(b,languageOrder[j]===lang));
    const film=data.lines[origin]?.cut;
    $('sceneTitle').textContent=data.titles[lang-1]||data.titles[0]||(film?'컷신':'장면 전체 보기');
    $('sceneTip').textContent=[film?'컷신 '+(data.codes?.join(' + ')||film):'',data.tips[lang-1]||data.tips[0]].filter(Boolean).join(' · ')||data.id;
    const movie=videoByFilm.get(film);
    if(movie)$('sceneTip').append(' · ',movieLink(movie,movie.version+' '+movie.title));
    const fragment=document.createDocumentFragment();
    for(const [j,l] of data.lines.entries()){
      const line=el('div','scene-line'+(l.who===-1?' choice':''));
      const head=el('div','speaker-row');
      const speaker=sceneName(l,lang);
      const searchable=l.who>0&&l.names[0]&&!/[?？]/.test(speaker)&&!/^\*+$/.test(l.names[0])&&
        l.flag!==2&&l.flag!==3&&(l.who<140||l.who>149);
      const check=el('input','choose-line');
      check.type='checkbox';check.setAttribute('aria-label',(j+1)+'번째 줄 선택');
      check.onchange=()=>{if(check.checked)picked.add(j);else picked.delete(j);syncSelection()};
      head.append(check);
      const name=el(searchable?'button':'strong','speaker-name',speaker);
      if(searchable){
        name.title='이 화자의 대사 검색';
        name.onclick=()=>{
          // Reuse the scene history slot for the speaker's results. Back
          // returns to the original result page, including its scroll offset.
          removeLayer(false);
          try{history.replaceState(null,'')}catch{}
          if(saved)$('saved').click();
          setScope('speaker');filters={};setLength('all');setLatest(false);
          keyOnly.checked=wordOnly.checked=false;
          showRefine(false);
          input.value=isMetaLine(l)?'메타':sourceName(l.who,l.names[0],l.flag);
          updatePrompt();
          run();window.scrollTo(0,0);
        };
      }
      head.append(name);
      if(!isMetaLine(l)&&(variant(l.flag)||l.flag===12||l.inferred||l.speakerNote)&&lang===1){
        const diff=el('button','branch',l.inferred||l.speakerNote?'근거':l.flag===12?'참고':'표기 차이');
        diff.onclick=()=>{jump(j);if(info.hidden)$('sceneInfo').click()};
        head.append(diff);
      }
      if(l.jump>0){
        const go=el('button','branch',(l.who===-1?'분기':'이어지는 대사')+' '+l.jump+(l.jump-1<j?' ↖':' ↘'));
        go.onclick=()=>jump(l.jump-1);
        head.append(go);
      }else if(l.jump===-1)head.append(el('small','','대화 종료'));
      const pick=el('button','line-number',String(j+1));
      pick.title='이 대사 선택';pick.setAttribute('aria-label',(j+1)+'번째 항목 선택');
      pick.onclick=()=>jump(j,false);
      const tools=el('div','line-tools');
      const shareLineButton=button('share',(j+1)+'번째 대사 공유',()=>shareLine(data,j,language));
      shareLineButton.setAttribute('aria-haspopup','dialog');
      tools.append(pick,shareLineButton);
      head.append(tools);
      const cell=l.cells?.[lang-1],s=cell?.text??cell;
      const v=el('div','content');v.lang=lang===2?'zh-Hans':codes[lang];
      rows.push({body:v,cell,check,searchable,text:s&&!/^\*+$/.test(s)?s:''});
      if(!s||/^\*+$/.test(s)){v.textContent=s?'원문 별표 처리':'DB 미수록';v.classList.add('missing')}
      else{
        tools.append(copyButton('copy',names[lang]+' 원문 복사',()=>cell.raw??cell));
      }
      line.append(head,v);
      line.onclick=e=>{
        if(e.target.closest('input,button')||getSelection()?.toString())return;
        if(selecting)check.click();else jump(j,false);
      };
      fragment.append(line);
    }
    list.replaceChildren(fragment);
    syncSelection();highlightSpeaker();
    filterScene(false);
    jump(selected);
  }
  $('sceneInfo').setAttribute('aria-expanded','false');info.hidden=true;
  $('sceneInfo').onclick=()=>{
    info.hidden=!info.hidden;
    $('sceneInfo').setAttribute('aria-expanded',String(!info.hidden));
    jump(selected);
  };
  $('backToLine').onclick=()=>jump(origin);
  $('backToLine').textContent=shared?'공유한 대사':'검색한 대사';
  present(scene);
  paint(initialLang);
}
$('sceneClose').onclick=()=>dismiss(scene);
let comparing=false,changeKind='all',priorScope='all';
const changeLabels={all:'전체',added:'신규',edited:'수정',opened:'공개',removed:'삭제'};
const fromVersion=$('changeFrom'),toVersion=$('changeTo'),changeLang=$('changeLang');
function initHistory(history){
  if(!history||history.length<2)return;
  history.forEach(({label},i)=>{
    const short=label==='4.0 사전 다운로드'?'4.0 사전':label;
    if(i)fromVersion.add(new Option(short,i));
    if(i<history.length-1)toVersion.add(new Option(short,i));
  });
  for(const [kind,title] of Object.entries(changeLabels)){
    const b=el('button','',title);
    b.value=kind;
    b.append(el('span'));
    if(kind==='opened')b.title='별표 또는 빈 번역이 처음 공개된 기존 ID';
    b.onclick=()=>{changeKind=kind;run()};
    $('changeTypes').append(b);
  }
  $('changeOpen').hidden=false;
}
function paintCounts(totals){
  for(const b of $('changeTypes').children){
    pressed(b,b.value===changeKind);
    b.lastChild.textContent=totals?fmt(totals[b.value]):'';
  }
}
for(const field of [fromVersion,toVersion,changeLang]){
  field.onchange=()=>{
    if(+fromVersion.value<=+toVersion.value){
      if(field===toVersion)fromVersion.value=String(+toVersion.value+1);
      else toVersion.value=String(+fromVersion.value-1);
    }
    changeKind='all';
    run();
  };
}
function switchChanges(on){
  if(comparing===on)return;
  if(on){
    priorScope=scope;
    if(scope==='cut'&&isScriptCode(input.value))input.value='';
    changeKind='all';
    changeLang.value='0';
    setLatest(false);
  }
  comparing=on;
  withinLang.hidden=on;
  pressed($('changeOpen'),on);
  $('changePanel').hidden=!on;
  scopes.hidden=noScenes||on;
  setScope(on||keyOnly.checked?'all':priorScope);
  showRefine(false);
  updatePrompt();
}
$('changeOpen').onclick=()=>{
  if(saved)$('saved').click();
  switchChanges(!comparing);
  run();
};

function updatePrompt(){
  setLength(lengthMode);
  const prefix=saved?'북마크에서 ':'';
  input.placeholder=prefix+(keyOnly.checked?'ID 검색':wordOnly.checked&&scope==='all'?'단어 검색':comparing?'변경 전후 검색':prompts[scope]);
  input.setAttribute('aria-label',input.placeholder);
}
const filterDialog=$('filters');
let filters={},recent=[];
try{recent=JSON.parse(sessionStorage.getItem('wuwa-recent')||'[]')}catch{}
function storeRecent(list){
  recent=list;
  try{sessionStorage.setItem('wuwa-recent',JSON.stringify(list))}catch{}
  $('recentTerms').hidden=true;
}
function applyPreferences(){
  document.body.classList.toggle('pinned',read('pinned',false));
}
applyPreferences();
function showRecent(){
  const box=$('recentTerms');
  box.hidden=input.value!==''||saved||!recent.length||!read('recent',false)||document.activeElement!==input;
  if(box.hidden)return;
  box.replaceChildren();
  for(const value of recent){
    const b=el('button','',value);
    b.onmousedown=e=>e.preventDefault();
    b.onclick=()=>{input.value=value;box.hidden=true;$('search').requestSubmit()};
    box.append(b);
  }
}
input.addEventListener('focus',showRecent);
input.addEventListener('input',showRecent);
document.addEventListener('pointerdown',e=>{
  if(e.target!==input&&!$('recentTerms').contains(e.target))$('recentTerms').hidden=true;
});
$('forget').onclick=()=>{storeRecent([]);toast('최근 검색어를 지웠습니다.')};
function activeLanguage(){
  return keyOnly.checked||comparing?0:filters.language||0;
}
function filterLabels(){
  const order={new:'최신 항목 우선',long:'긴순',short:'짧은순'};
  return [activeLanguage()?names[activeLanguage()]+' 검색':'',lengthMode==='all'?'':lengthMode==='short'?'40자 미만':'40자 이상',order[filters.sort],
    filters.loose?'공백·문장부호 무시':'',filters.exclude?'제외 ‘'+filters.exclude+'’':'',
    filters.missing?(names[+filters.missing]||'한 언어 이상')+' 누락':''].filter(Boolean);
}
function setLength(mode){
  lengthMode=mode;
  const tags=filterLabels();
  lengthButton.classList.toggle('active',!!tags.length);
  const box=$('activeFilters');
  box.hidden=!tags.length;
  if(tags.length){
    const reset=button('x','필터 모두 해제',()=>{filters={};setLength('all');run()});
    const edit=el('button','',tags.join(' · '));
    edit.onclick=()=>lengthButton.click();
    box.replaceChildren(edit,reset);
  }
}
function fillFilters(f,length){
  $('languageRow').hidden=keyOnly.checked||comparing;
  $('languageChoice').value=String(f.language||0);
  $('sizeChoice').value=length;
  $('sortChoice').value=f.sort||'';
  $('missingChoice').value=f.missing||'';
  $('excludeChoice').value=f.exclude||'';
  $('looseChoice').checked=!!f.loose;
}
lengthButton.onclick=()=>{
  fillFilters(filters,lengthMode);
  $('pinChoice').checked=read('pinned',false);
  $('recentChoice').checked=read('recent',false);
  present(filterDialog);
};
$('filterReset').onclick=()=>fillFilters({},'all');
$('filterForm').onsubmit=e=>{
  e.preventDefault();
  filters={language:+$('languageChoice').value,sort:$('sortChoice').value,exclude:$('excludeChoice').value.trim(),
    missing:$('missingChoice').value,loose:$('looseChoice').checked};
  save('pinned',$('pinChoice').checked);
  save('recent',$('recentChoice').checked);
  if(!$('recentChoice').checked)storeRecent([]);
  applyPreferences();
  dismiss(filterDialog);
  setLength($('sizeChoice').value);
  run();
};
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>dismiss(b.closest('dialog'));
keyOnly.onchange=wordOnly.onchange=({target})=>{
  if(target.checked){
    if(target===keyOnly)setScope('all');
    const other=target===keyOnly?wordOnly:keyOnly;
    other.checked=false;
  }
  updatePrompt();
  run();
};
$('saved').onclick=()=>{
  switchChanges(false);
  saved=!saved;pressed($('saved'),saved);
  if(saved){
    previous={scope,q:query?.q??input.value,draft:input.value,page:last?.page||1,y:scrollY>90?scrollY:readingY,
      key:keyOnly.checked,word:wordOnly.checked,latest,lengthMode,filters,within,withinLang:withinLang.value,open:!refine.hidden,expanded:[...expanded]};
    setScope('all');
    setLatest(false);
    input.value='';
    keyOnly.checked=wordOnly.checked=false;
    filters={};setLength('all');
    updateFolders('');
    showRefine(false);
  }else{
    setScope(previous.scope);
    input.value=previous.q;
    keyOnly.checked=previous.key;
    wordOnly.checked=previous.word;
    setLatest(previous.latest);
    filters=previous.filters;setLength(previous.lengthMode);
    showRefine(previous.open);
    withinInput.value=within=previous.within;
    withinLang.value=previous.withinLang;
  }
  updatePrompt();
  window.scrollTo(0,0);
  run(saved?1:previous.page,saved?null:previous);
  if(!saved){
    input.value=previous.draft;
    $('clear').hidden=!input.value;
    previous=null;
  }
};
document.addEventListener('keydown',e=>{
  if(layers.length||$('jump').contains(e.target)||e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return;
  if(refine.contains(e.target)){
    if(e.key==='Escape')$('refineClose').click();
    return;
  }
  if(e.key==='/'&&document.activeElement!==input){e.preventDefault();input.focus();input.select()}
  if(e.key==='Escape'&&document.activeElement===input)$('clear').click();
});
$('search').onsubmit=e=>{
  e.preventDefault();
  const v=input.value.trim();
  if(v&&v.length<=120&&!saved&&read('recent',false))storeRecent([v,...recent.filter(x=>x!==v)].slice(0,6));
  run();
  if(!library.hidden)library.open=!input.value.trim()&&!storyIndex.open||!!titleQuery;
};
input.oninput=()=>{$('clear').hidden=!input.value;if(!input.value.trim()){showRefine(false);run()}};
$('clear').onclick=()=>{input.value='';showRefine(false);run();input.focus()};

const stripped=s=>s.replace(/[\s\p{P}]+/gu,'');
function hitsFor(s,q,exact,loose=false){
  if(loose&&q&&stripped(q)){
    const offsets=[],parts=[];
    for(const m of s.matchAll(/[^\s\p{P}]+/gu)){
      parts.push(m[0]);
      for(let i=0;i<m[0].length;i++)offsets.push(m.index+i);
    }
    return hitsFor(parts.join(''),stripped(q),exact).map(([a,b])=>[offsets[a],offsets[b-1]+1]);
  }
  if(!q)return [];
  if(exact){
    const value=s.trim();
    return value.toLowerCase()===q.toLowerCase()?[[s.indexOf(value),s.trimEnd().length]]:[];
  }
  const term=q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return Array.from(s.matchAll(new RegExp(term,'gi')),m=>[m.index,m.index+m[0].length]);
}
function matchesIn(s,lang){
  const hits=query.language&&query.language!==lang||query.keyOnly||query.scope==='speaker'||query.scope==='quest'?[]:hitsFor(s,query.q,query.exact,query.filters.loose);
  if(!query.within||query.withinLang&&query.withinLang!==lang)return hits;
  const joined=[];
  for(const hit of hits.concat(hitsFor(s,query.within,false,query.filters.loose)).sort((a,b)=>a[0]-b[0])){
    const prior=joined.at(-1);
    if(prior&&hit[0]<prior[1])prior[1]=Math.max(prior[1],hit[1]);
    else joined.push(hit);
  }
  return joined;
}
function highlight(n,s,lang){renderText(n,s,[],matchesIn(s,lang))}
// Keep highlight offsets in the visible text, including matches that cross tags.
const styles={b:'strong',i:'em',u:'u',s:'s',color:'span',te:'span',ano:'ruby'};
function renderText(root,text,spans=[],hits=[],language=0,localTerm=''){
  if(language)spans=withTerms(text,spans,language);
  let pos=0,spanIndex=0,hitIndex=0;
  function fill(parent,end){
    while(pos<end){
      const span=spans[spanIndex];
      if(span?.start===pos){
        spanIndex++;
        // Only search rows open a dialog. Definitions sometimes refer to themselves.
        const entry=language&&span.term&&glossary.get(span.term);
        const tag=entry?'button':styles[span.kind];
        const node=el(tag,entry?'emphasis term-link':tag==='span'?'emphasis':'');
        if(entry){
          node.type='button';
          if(span.auto){node.classList.add('auto-term');node.title='DB 용어 설명'}
          node.setAttribute('aria-haspopup','dialog');
          node.onclick=()=>openTerm(entry,language);
        }
        if(span.tone)node.setAttribute('data-tone',span.tone);
        fill(node,span.end);
        if(span.note){
          const rt=el('rt');
          if(!language)rt.textContent=span.note;
          else if(localTerm)renderText(rt,span.note,[],hitsFor(span.note,localTerm));
          else highlight(rt,span.note,language);
          node.append(rt);
        }
        parent.append(node);
        continue;
      }
      const limit=Math.min(end,span?.start??end);
      const hit=hits[hitIndex];
      const marked=hit&&hit[0]<=pos;
      const next=Math.min(limit,marked?hit[1]:hit?.[0]??limit);
      const chunk=text.slice(pos,next);
      parent.append(marked?el('mark','',chunk):chunk);
      pos=next;
      if(hit&&pos===hit[1])hitIndex++;
    }
  }
  fill(root,text.length);
}
function openTerm(entry,language){
  const buttons=languageOrder.map(i=>{
    const b=el('button','',names[i]);
    b.type='button';
    b.onclick=()=>selectLanguage(i);
    return b;
  });
  function selectLanguage(i){
    buttons.forEach((b,j)=>pressed(b,languageOrder[j]===i));
    for(const [node,cell] of [[$('termTitle'),entry.Title?.[i]],[$('termDesc'),entry.Desc[i]]]){
      node.replaceChildren();
      const text=cell?.text??cell;
      const missing=!text||/^\*{2,}$/.test(text);
      node.lang=missing?'ko':i===2?'zh-Hans':codes[i];
      if(missing)node.textContent='DB 미수록';
      else renderText(node,text,cell.spans);
      node.scrollTop=0;
    }
  }
  $('termLanguages').replaceChildren(...buttons);
  selectLanguage(language);
  present(dialog);
}
$('termClose').onclick=()=>dismiss(dialog);
// Preserve both ends of long keys, including the numbers that distinguish related IDs.
function makeKey(id){
  const key=el('span','key');
  const hits=query.keyOnly?hitsFor(id,query.q):[];
  const suffix=id.match(/(?:_\d+)+$/)?.[0];
  const cut=id.length<14?id.length:id.length-(suffix&&suffix.length<=12?suffix.length:7);
  for(const [from,to] of [[0,cut],[cut,id.length]]){
    const part=el('span');
    const local=hits.filter(([a,b])=>a<to&&b>from)
      .map(([a,b])=>[Math.max(a,from)-from,Math.min(b,to)-from]);
    renderText(part,id.slice(from,to),[],local);
    key.append(part);
  }
  return key;
}
const narrow=matchMedia('(max-width:720px)');
// Folder membership is local, independent of the existing saved-ID list.
const folders=new Map(read('folders',[]));
const folderList=$('folderList');
function updateFolders(selected=folderList.value){
  const list=[...new Set(folders.values())].filter(Boolean).sort();
  folderList.replaceChildren(new Option('전체 폴더',''),new Option('미분류','-'),...list.map(n=>new Option(n,'f'+n)));
  folderList.value=selected==='-'||list.includes(selected.slice(1))?selected:'';
}
function folderBooks(){
  const k=folderList.value;
  return [...books].filter(id=>!k||(k==='-'?!folders.has(id):folders.get(id)===k.slice(1)));
}
folderList.onchange=()=>run();
$('bookExport').onclick=()=>{
  const data={site:'wuwa-db',bookmarks:[...books].map(id=>[id,folders.get(id)||''])};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
  const a=el('a');a.download='wuwa-bookmarks.json';a.href=url;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
};
$('bookImport').onclick=()=>$('bookFile').click();
$('bookFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  try{
    if(file.size>5000000)throw Error();
    const obj=JSON.parse(await file.text()),items=obj.bookmarks;
    if(obj.site!=='wuwa-db'||!Array.isArray(items)||items.length>50000||
      !items.every(a=>Array.isArray(a)&&typeof a[0]==='string'&&a[0].length>0&&a[0].length<512&&typeof a[1]==='string'&&a[1].length<=40))throw Error();
    const n=books.size;
    for(const [id,folder] of items){
      if(books.has(id))continue;
      books.add(id);if(folder.trim())folders.set(id,folder.trim());
    }
    save('books',[...books]);save('folders',[...folders]);updateFolders('');
    if(saved)run();
    toast('북마크 '+fmt(books.size-n)+'개를 추가했습니다.');
  }catch{toast('북마크 백업 파일을 확인해 주세요.')}
};
const inspect=$('inspect'),versionsPanel=$('oldVersions');
let detailToken=0,entry;
function detailKey(id,row){
  const b=el('button','detail-key');
  b.title='전체 ID · 원문 · 변경 이력';
  b.setAttribute('aria-haspopup','dialog');
  b.setAttribute('aria-label',id+' 번역 상세');
  b.append(makeKey(id));
  b.onclick=()=>openEntry(id,row);
  return b;
}
function openEntry(id,row){
  entry={id,row,selected:new Set(languageOrder),token:++detailToken};
  $('entryId').replaceChildren(el('span','',id),copyButton('copy','전체 ID 복사',()=>id));
  $('sourceMode').checked=false;
  $('folderEdit').hidden=!books.has(id);
  if(books.has(id)){
    $('folderName').value=folders.get(id)||'';
    $('folderNames').replaceChildren(...[...new Set(folders.values())].map(n=>new Option(n,n)));
  }
  versionsPanel.open=false;
  versionsPanel.hidden=historyLabels.length<2;
  $('timeRows').replaceChildren();
  drawEntry();
  present(inspect);
  inspect.scrollTop=0;
}
$('folderSave').onclick=()=>{
  const name=$('folderName').value.trim();
  if(name)folders.set(entry.id,name);else folders.delete(entry.id);
  save('folders',[...folders]);updateFolders();
  if(saved)run(last?.page||1);
  toast('폴더를 저장했습니다.');
};
function cellValue(cell,raw){
  const s=raw?(cell?.raw??cell):(cell?.text??cell);
  return !s?'DB 미수록':/^\*+$/.test(s)&&!raw?'원문 별표 처리':s;
}
function drawEntry(){
  const box=$('entryText'),raw=$('sourceMode').checked;
  box.replaceChildren();
  for(const i of languageOrder){
    const label=el('label','entry-line'),tick=el('input'),cell=entry.row[i];
    tick.type='checkbox';tick.checked=entry.selected.has(i);
    tick.setAttribute('aria-label',names[i]+' 복사 선택');
    tick.onchange=()=>{
      if(tick.checked)entry.selected.add(i);else entry.selected.delete(i);
      $('pickCopy').disabled=!entry.selected.size;
    };
    const text=el('span','content',cellValue(cell,raw));
    text.lang=i===2?'zh-Hans':codes[i];
    label.append(tick,el('b','',codes[i].toUpperCase()),text);
    box.append(label);
  }
  $('pickCopy').disabled=!entry.selected.size;
}
$('sourceMode').onchange=drawEntry;
$('pickCopy').onclick=()=>copy(languageOrder.filter(i=>entry.selected.has(i))
  .map(i=>names[i]+'  '+cellValue(entry.row[i],$('sourceMode').checked)).join('\n\n'),$('pickCopy'));
versionsPanel.ontoggle=()=>{
  if(!versionsPanel.open||!entry||entry.requested)return;
  entry.requested=true;
  $('timeRows').textContent='이 ID의 이력을 확인하는 중…';
  worker.postMessage({timeline:{id:entry.id,token:entry.token}});
};
function drawHistory(data){
  if(!inspect.open||entry.token!==data.timeline)return;
  const box=$('timeRows');
  box.replaceChildren();
  if(data.failed){entry.requested=false;box.textContent='불러오지 못했습니다. 접었다가 다시 열어 주세요.';return}
  if(data.list.length<2){box.textContent='보관된 버전 사이에 변경이 없습니다.';return}
  const changed=languageOrder.filter(i=>data.list.some(l=>l.text?.[i-1]!==data.list[0].text?.[i-1]));
  for(const item of data.list){
    box.append(el('strong','',historyLabels[item.version]));
    if(!item.text)box.append(el('div','','해당 버전에 ID 없음'));
    else for(const i of changed)box.append(el('div','content',codes[i].toUpperCase()+'  '+cellValue(item.text[i-1],true)));
  }
}
inspect.onclose=()=>{entry=null;$('entryText').replaceChildren();$('timeRows').replaceChildren()};
function idActions(id){
  const actions=el('div','actions');
  const pin=button('bookmark','북마크',()=>{
    if(books.has(id)){
      books.delete(id);
      if(folders.delete(id)){save('folders',[...folders]);updateFolders()}
    }else books.add(id);
    pin.classList.toggle('just-saved',books.has(id));
    pressed(pin,books.has(id));save('books',[...books]);
    toast(books.has(id)?'북마크에 저장했습니다.':'북마크에서 삭제했습니다.');
    if(saved)run(last?.page||1)
  });
  pin.className='pin';pressed(pin,books.has(id));
  actions.append(pin,copyButton('copy','ID 복사',()=>id));
  return actions;
}
function duplicates(id,ids,row){
  const box=el('div','duplicates'),toggle=el('button','duplicate-toggle');
  const list=el('div','duplicate-list');
  function display(open){
    toggle.textContent='동일 번역 '+fmt(ids.length)+'건 '+(open?'접기':'더보기');
    toggle.setAttribute('aria-expanded',String(open));
    list.hidden=!open;
    if(open&&!list.childElementCount){
      for(const other of ids){
        const line=el('div','duplicate-id'),key=detailKey(other,row);
        key.classList.add('other-key');
        line.append(key,idActions(other));
        list.append(line);
      }
    }
  }
  toggle.onclick=()=>{
    if(expanded.has(id))expanded.delete(id);else expanded.add(id);
    display(expanded.has(id));
  };
  display(expanded.has(id));
  box.append(toggle,list);
  return box;
}
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('ko',{granularity:'grapheme'}):null;
function changedRuns(before,after){
  const split=s=>segmenter?Array.from(segmenter.segment(s),p=>p.segment):Array.from(s);
  const a=split(before),b=split(after);
  let start=0,x=a.length,y=b.length;
  while(start<x&&start<y&&a[start]===b[start])start++;
  while(x>start&&y>start&&a[x-1]===b[y-1]){x--;y--}
  const n=x-start,m=y-start;
  const shared=[];
  // Bound memory on long passages. Unchanged ends still remain unmarked.
  if(n&&m&&n*m<=180000){
    const width=m+1,dp=new Uint16Array((n+1)*width);
    for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--){
      const k=i*width+j;
      dp[k]=a[start+i]===b[start+j]?dp[k+width+1]+1:Math.max(dp[k+1],dp[k+width]);
    }
    for(let i=0,j=0;i<n&&j<m;){
      const k=i*width+j;
      if(a[start+i]===b[start+j]){shared.push([start+i++,start+j++])}
      else if(dp[k+width]>=dp[k+1])i++;
      else j++;
    }
  }
  return [a,b].map((arr,side)=>{
    const runs=[];
    const add=(s,changed)=>{if(s)runs.push({s,changed})};
    add(arr.slice(0,start).join(''),false);
    let cursor=start;
    for(let i=0;i<shared.length;i++){
      const j=shared[i][side];
      add(arr.slice(cursor,j).join(''),true);
      cursor=j+1;
      while(i+1<shared.length&&shared[i+1][side]===cursor){cursor++;i++}
      add(arr.slice(j,cursor).join(''),false);
    }
    const end=side?y:x;
    add(arr.slice(cursor,end).join(''),true);
    add(arr.slice(end).join(''),false);
    return runs;
  });
}
function changeCard({id,before,after,kind}){
  const article=el('article','comparison'),head=el('div','cardhead'),actions=el('div','actions');
  const rows=el('div','rows'),all=[];
  if(after)actions.append(idActions(id).firstChild);
  actions.append(copyButton('copy','ID 복사',()=>id));
  const label=el('span','change-kind '+kind,changeLabels[kind]);
  head.append(detailKey(id,after||before),actions,label);
  const raw=c=>c?.raw??c??'',visible=c=>c?.text??c??'';
  const masked=s=>/^\*+$/.test(s.trim());
  for(const i of languageOrder){
    if(query.changes.lang&&query.changes.lang!==i)continue;
    const old=before?.[i],now=after?.[i],a=raw(old),b=raw(now);
    if(before&&after&&a===b)continue;
    const row=el('div','row'),body=el('div','change-text');
    const tag=el('span','lang',codes[i].toUpperCase());
    tag.setAttribute('aria-label',names[i]);
    const sourceOnly=a!==b&&visible(old)===visible(now);
    const values=sourceOnly?[a,b]:[visible(old),visible(now)];
    if(sourceOnly)body.append(el('small','source-only','서식 변경 · 원문'));
    const both=before&&after,compare=both&&a&&b&&!masked(a)&&!masked(b);
    const runs=compare?changedRuns(...values):null;
    const parts=[];
    for(const side of [0,1]){
      if(!(side?after:before))continue;
      const text=side?b:a,title=side?'이후':'이전';
      const line=el('div','revision '+(side?'after':'before'));
      if(both)line.append(el('span','side',title));
      const cell=el('div','content');cell.lang=i===2?'zh-Hans':codes[i];
      if(!text||masked(text)){
        cell.textContent=text?'원문 별표 처리':'DB 미수록';
        cell.classList.add('missing');
      }else{
        const hits=matchesIn(values[side],i);
        let pos=0;
        for(const {s,changed} of runs?.[side]||[{s:values[side],changed:!!both}]){
          const node=changed?el(side?'ins':'del'):cell;
          const local=hits.filter(([x,y])=>x<pos+s.length&&y>pos)
            .map(([x,y])=>[Math.max(0,x-pos),Math.min(s.length,y-pos)]);
          renderText(node,s,[],local);
          if(changed)cell.append(node);
          pos+=s.length;
        }
      }
      line.append(cell);
      if(text)line.append(copyButton('copy',names[i]+' '+title+' 원문 복사',()=>text));
      body.append(line);
      parts.push((both?title+'  ':'')+(text||'DB 미수록'));
    }
    all.push(names[i]+'  '+parts.join('\n'));
    row.append(tag,body);rows.append(row);
  }
  actions.append(copyButton('all','표시된 변경점 전체 복사',()=>all.join('\n\n')));
  article.append(head,rows);
  return article;
}

function card({row,ids,links,source}){
  const id=row[0],article=el('article'),head=el('div','cardhead'),key=detailKey(id,row),actions=idActions(id);
  const rows=el('div','rows'),text=[];
  for(const i of languageOrder){
    const r=el('div','row'),cell=row[i],s=cell?.raw??cell,missing=!s||/^\*{2,}$/.test(s);
    const v=el('div','content');v.lang=i===2?'zh-Hans':codes[i];
    if(missing){v.textContent=s?'원문 별표 처리':'DB 미수록';v.classList.add('missing')}
    else{
      const visible=cell.text??s;
      renderText(v,visible,cell.spans,matchesIn(visible,i),i);
    }
    const tag=el('span','lang '+codes[i],codes[i].toUpperCase());tag.setAttribute('aria-label',names[i]);
    r.append(tag,v);
    if(s)r.append(copyButton('copy',names[i]+' 원문 복사',()=>s));
    rows.append(r);text.push(names[i]+'  '+(s||'DB 미수록'))
  }
  const copyAll=()=>text.map((part,i)=>
    i===text.length-1?part:part.replace(/(?:\r?\n|\r)+$/,'')
  ).join('\n\n');
  actions.append(copyButton('all','4개 언어 전체 복사',copyAll));
  head.append(key,actions);
  addContext(head,links,source);
  if(ids.length)head.append(duplicates(id,ids,row));
  article.append(head,rows);return article
}
function goToPage(page){
  readingY=0;
  clearTimeout(readingTimer);
  expanded.clear();
  worker.postMessage({serial,nextPage:page});
  $('resultBar').scrollIntoView();
}
const pageNumber=$('pageNumber');
const jumpViewport=window.visualViewport||window;
let jumpFrame,jumpTimer;
function alignMobileJump(){
  const root=document.documentElement,view=window.visualViewport;
  // Some keyboards shrink only the visual viewport. Allow scrolling past the layout bottom.
  const height=view?.height??window.innerHeight;
  const covered=Math.max(0,Math.round(root.clientHeight-height));
  $('pages').style.paddingBottom=covered+'px';
  const bottom=root.scrollHeight-covered;
  window.scrollBy(0,bottom-height-(view?.pageTop??window.scrollY));
}
function scheduleJumpAlignment(){
  cancelAnimationFrame(jumpFrame);
  jumpFrame=requestAnimationFrame(()=>{
    if(narrow.matches&&document.activeElement===pageNumber)alignMobileJump();
    else $('pages').style.paddingBottom='';
  });
}
function stopJumpAlignment(){
  jumpViewport.removeEventListener('resize',scheduleJumpAlignment);
  cancelAnimationFrame(jumpFrame);
  clearTimeout(jumpTimer);
  $('pages').style.paddingBottom='';
}
function toggleJump(open){
  stopJumpAlignment();
  $('jumpOpen').hidden=open;
  $('jumpOpen').setAttribute('aria-expanded',String(open));
  $('jump').hidden=!open;
  updateTop();
  if(open){
    pageNumber.value=last.page;
    pageNumber.style.width='calc('+String(last.total).length+'ch + 12px)';
    pageNumber.setCustomValidity('');
    $('pageTotal').textContent='/ 총 '+fmt(last.total)+'페이지';
    if(narrow.matches){
      alignMobileJump();
      jumpViewport.addEventListener('resize',scheduleJumpAlignment);
      // Keep focus synchronous with the tap so iOS opens the numeric keyboard.
      pageNumber.focus({preventScroll:true});
      pageNumber.select();
      scheduleJumpAlignment();
      // Safari can finish panning after its last viewport resize.
      jumpTimer=setTimeout(scheduleJumpAlignment,500);
      return;
    }
    pageNumber.focus();
    pageNumber.select();
    $('jump').scrollIntoView({block:'nearest'});
  }
}
$('jumpOpen').onclick=()=>toggleJump(true);
$('jumpClose').onclick=()=>{toggleJump(false);$('jumpOpen').focus()};
$('jump').onkeydown=e=>{if(e.key==='Escape')$('jumpClose').click()};
pageNumber.oninput=()=>pageNumber.setCustomValidity('');
$('jump').onsubmit=e=>{
  e.preventDefault();
  const value=pageNumber.value.trim(),page=Number(value);
  if(!/^\d+$/.test(value)||page<1||page>last.total){
    pageNumber.setCustomValidity('1부터 '+fmt(last.total)+'까지의 정수를 입력해 주세요.');
    pageNumber.select();
    pageNumber.reportValidity();
    return;
  }
  toggleJump(false);
  goToPage(page);
};
function searching(on){
  document.querySelector('header').classList.toggle('searching',on);
  $('cards').setAttribute('aria-busy',String(on));
}
function render(result){
  searching(false);
  last=result;
  shareResults.hidden=saved||(!result.count&&!titleQuery&&!comparing);
  const {count,groups,rows,page,total}=result;
  $('status').textContent=(comparing?'변경점 ':saved?'북마크 ':latest?'최신 결과 ':titleQuery?'컷신 대사 ':'검색 결과 ')+fmt(count)+'건';
  if(groups<count)$('status').append(el('span','group-count','중복 제외 '+fmt(groups)+'건'));
  $('refineOpen').hidden=!count&&refine.hidden;
  if(comparing)paintCounts(result.totals);
  $('cards').replaceChildren(...rows.map(comparing?changeCard:card));

  $('pages').hidden=!count||total<=1;
  $('numbers').replaceChildren();
  toggleJump(false);
  if(restoreView){
    readingY=restoreView.y;
    restoreView=null;
    window.scrollTo(0,readingY);
  }
  if(!count){
    $('status').textContent=titleQuery&&!query.within&&!latest&&lengthMode==='all'?'컷신 대사에 일치하는 본문이 없습니다.':saved&&!books.size?'저장한 북마크가 없습니다.':
      query.within?'결과 내 검색과 일치하는 항목이 없습니다.':
      lengthMode!=='all'?'글자 수 조건에 맞는 결과가 없습니다.':
      query.exact?'정확히 일치하는 항목이 없습니다.':comparing?'조건에 맞는 변경점이 없습니다.':'검색 결과가 없습니다.';
    return;
  }
  if(total<=1)return;
  const start=Math.max(1,Math.min(page-2,total-4));
  for(const [label,p] of [['이전',page-1],...Array.from({length:Math.min(5,total)},(_,k)=>[start+k,start+k]),['다음',page+1]]){
    const b=el('button','',label);b.disabled=p<1||p>total;
    if(label===page)b.setAttribute('aria-current','page');
    b.onclick=()=>goToPage(p);
    $('numbers').append(b)
  }
}

function notice(){
  if(!query||last)return;
  searching(!failed);
  const status=$('status');
  if(failed){
    const retry=el('button','','다시 시도');
    retry.onclick=()=>location.reload();
    status.replaceChildren('데이터를 불러오지 못했습니다. ',retry);
  }else{
    status.textContent=ready?'검색 중…':'검색 데이터 불러오는 중 · '+Math.round(progress*100)+'%';
  }
}
function run(page=1,restore=null,q=input.value.trim(),shared=null){
  shareResults.hidden=true;
  shareResults.classList.remove('copied');
  stopJumpAlignment();
  clearTimeout(readingTimer);
  readingY=0;
  restoreView=restore;
  expanded.clear();
  if(restore)for(const id of restore.expanded)expanded.add(id);
  toTop.hidden=true;
  if(!restore&&query&&q!==query.q)showRefine(false);
  $('refineOpen').hidden=refine.hidden;
  $('clear').hidden=!input.value;
  ++serial;
  last=null;
  $('status').replaceChildren();
  $('cards').replaceChildren();
  $('pages').hidden=true;
  const term=!library.hidden&&q&&!keyOnly.checked&&!wordOnly.checked?q.toLowerCase():'';
  const newTitle=term&&catalog.some(m=>matchesTitle(m.title,term))?term:'';
  if(newTitle!==titleQuery||newTitle&&filters.loose!==query?.filters.loose){
    titleQuery=newTitle;
    listMovies();
    if(!library.hidden)library.open=!!titleQuery;
  }
  if(!library.hidden&&!q&&!restore&&!storyIndex.open)library.open=true;
  updateStoryIndex();
  $('bookTools').hidden=!saved;
  if(!comparing&&!q&&!saved&&!latest&&!filters.missing&&scope!=='cut'){searching(false);query=restoreView=null;return}
  query={q,scope,within,language:activeLanguage(),withinLang:within&&!comparing?+withinLang.value:0,latest,keyOnly:keyOnly.checked,exact:wordOnly.checked,lengthMode,filters,bookmarks:saved?folderBooks():null,serial,page};
  if(shared)query.shared=shared;
  if(comparing){
    paintCounts();
    query.changes={from:+fromVersion.value,to:+toVersion.value,kind:changeKind,lang:+changeLang.value};
  }
  if(saved&&!query.bookmarks.length){render({count:0,rows:[],page:1});return}
  notice();
  startSearchData();
  worker.postMessage(query);
}
function reset(){
  switchChanges(false);
  storyIndex.open=false;
  while(layers.length)removeLayer(false);
  setScope('all');
  input.value='';
  previous=null;
  showRefine(false);
  keyOnly.checked=false;
  wordOnly.checked=false;
  filters={};setLength('all');
  setLatest(false);
  saved=false;
  updatePrompt();
  pressed($('saved'),false);
  run();
}
// URL fragments stay out of requests for the site and its static assets.
function shareURL(p){
  const url=new URL(location.pathname,location.origin);
  url.hash=p.toString();
  return url.href;
}
// Keep the current reading position below each dialog. A browser Back removes
// exactly one layer, including a share sheet opened over a scene.
const layers=[];
let layerId=0,returning=false;
function readingState(){
  if(!query||!last||saved)return null;
  return {params:resultsParams().toString(),y:scrollY,expanded:[...expanded],movieY:$('movieList').scrollTop};
}
function present(node){
  if(node.open)return;
  const parent=layers.at(-1)?.node;
  const list=parent===scene?$('sceneList'):parent===watch?$('watchLines'):null;
  const layer={node,id:++layerId,y:scrollY,list,top:list?.scrollTop,serial};
  // No search strings are added to the address bar during normal use.
  try{
    if(!parent)history.replaceState({reading:readingState()},'');
    history.pushState({layer:layer.id},'');
    layer.tracked=true;
  }catch{}
  layers.push(layer);
  node.showModal();
}
function removeLayer(restore=true){
  const layer=layers.pop();
  if(!layer)return;
  const {node,list,top,y}=layer;
  node.close();
  if(restore){
    const reposition=()=>{
      if(serial!==layer.serial||node.open)return;
      if(list)list.scrollTop=top;
      window.scrollTo(0,y);
    };
    reposition();
    requestAnimationFrame(reposition);
  }
}
function dismiss(node){
  const layer=layers.at(-1);
  if(layer?.node!==node)return;
  removeLayer();
  if(layer.tracked&&history.state?.layer===layer.id){
    returning=true;
    history.back();
  }
}
for(const node of document.querySelectorAll('dialog')){
  node.oncancel=e=>{e.preventDefault();dismiss(node)};
  node.onclick=e=>{if(e.target===node)dismiss(node)};
}
window.addEventListener('popstate',e=>{
  if(returning){returning=false;return}
  if(layers.length){
    while(layers.length&&layers.at(-1).id!==e.state?.layer)removeLayer();
  }else if(e.state?.reading&&metaReady){
    reset();
    restoreReading(e.state.reading);
  }
});
// A page restored from bfcache already contains the right results and scroll.
window.addEventListener('pagehide',e=>{
  if(!e.persisted){
    try{history.replaceState({reading:readingState()},'')}catch{}
  }
});
function restoreReading(state){
  restoreLink(new URLSearchParams(state.params),state);
  $('movieList').scrollTop=state.movieY;
}
function lineURL(data,index,lang){
  const line=data.lines[index];
  const p=new URLSearchParams({line:line.key});
  if(line.short)p.set('s',line.short);
  else p.set('scene',line.sourceId);
  if(lang!==1)p.set('lang',codes[lang]);
  if(line.nth)p.set('nth',line.nth);
  if(data.asCut)p.set('cut','1');
  if(line.needsAnchor){
    const a=data.anchor;
    p.set('start',a.key);
    if(a.id!==line.sourceId)p.set(a.short?'src':'source',a.short||a.id);
    if(a.nth)p.set('offset',a.nth);
  }
  return shareURL(p);
}
const share=$('share'),shareDevice=$('shareDevice'),message=$('shareMessage');
$('shareClose').onclick=()=>dismiss(share);
function openShare({url,title,label,text,lang,quote}){
  $('shareTitle').textContent=title;
  $('shareLabel').textContent=label;
  $('shareText').textContent=text;
  $('shareText').lang=lang||'ko';
  $('shareText').scrollTop=0;
  message.textContent='';
  $('manualLink').hidden=true;
  $('shareQuote').hidden=!quote;
  const payload={title:'인게임 번역 비교',text:quote||label+'\n'+text,url};
  shareDevice.hidden=typeof navigator.share!=='function'||
    (typeof navigator.canShare==='function'&&!navigator.canShare(payload));
  async function transfer(value,success){
    const ok=await writeClipboard(value,share);
    if(!share.open)return;
    if(ok){
      dismiss(share);
      toast(success);
    }else{
      message.textContent='자동 복사가 차단됐습니다. 아래 내용을 직접 복사해 주세요.';
      const manual=$('manualLink');
      manual.value=value;manual.hidden=false;manual.focus();manual.select();
    }
  }
  $('shareLink').onclick=()=>transfer(url,'링크를 복사했습니다.');
  $('shareQuote').onclick=()=>transfer(quote+'\n\n'+url,'대사와 링크를 복사했습니다.');
  shareDevice.onclick=async()=>{
    try{
      await navigator.share(payload);
      if(share.open)dismiss(share);
    }catch(e){
      if(e.name!=='AbortError')message.textContent='기기 공유를 열 수 없습니다. 링크 복사를 이용해 주세요.';
    }
  };
  present(share);
}
function shareLine(data,index,lang){
  const line=data.lines[index],cell=line.cells?.[lang-1],text=cell?.text??cell;
  const speaker=sceneName(line,lang);
  const source=data.titles[lang-1]||data.titles[0]||data.tips[lang-1]||data.tips[0]||(line.cut?'컷신 '+line.cut:'장면 '+(index+1));
  const label=speaker+' · '+source;
  const visible=text&&!/^\*+$/.test(text);
  openShare({url:lineURL(data,index,lang),title:'대사 공유',label,lang:codes[lang],
    text:visible?text:text?'원문 별표 처리':'DB 미수록',quote:visible?label+'\n'+text:''});
}
let historyLabels=[];
const shareResults=$('shareResults');
function resultsParams(){
  const p=new URLSearchParams({view:query.scope});
  if(query.q)p.set('q',query.q);
  if(query.language)p.set('searchLang',codes[query.language]);
  if(query.within)p.set('within',query.within);
  if(query.withinLang)p.set('withinLang',codes[query.withinLang]);
  if(query.keyOnly||query.exact)p.set('mode',query.keyOnly?'key':'word');
  if(query.latest)p.set('latest','1');
  if(query.lengthMode!=='all')p.set('length',query.lengthMode);
  for(const k of ['sort','exclude','missing'])if(query.filters[k])p.set(k,query.filters[k]);
  if(query.filters.loose)p.set('loose','1');
  if(last.page>1)p.set('page',last.page);
  if(query.changes){
    const {from,to,kind,lang}=query.changes;
    p.set('from',historyLabels[from]);
    p.set('to',historyLabels[to]);
    if(kind!=='all')p.set('kind',kind);
    if(lang)p.set('lang',codes[lang]);
  }
  if(query.scope==='cut'&&!titleQuery){
    if(library.open||movieVersion.value!==releases[0]||movieType!=='all'){
      p.set('version',movieVersion.value);
      p.set('type',movieType);
    }
    if(storyIndex.open)p.set('scripts','1');
    if(library.open===!!query.q)p.set('list',library.open?'1':'0');
  }
  return p;
}
shareResults.onclick=()=>{
  if(!last||!query||saved)return;
  const filters=[query.keyOnly?'키':query.exact?'단어':'',query.latest?'최신':'',
    ...filterLabels(),query.within?'결과 내 검색 '+(query.withinLang?names[query.withinLang]+' ':'')+'‘'+query.within+'’':''];
  if(query.changes){
    const {from,to,lang,kind}=query.changes;
    filters.push(historyLabels[from]+' → '+historyLabels[to],lang?names[lang]:'',kind==='all'?'':changeLabels[kind]);
  }
  const label=[comparing?'변경점':scopeButton.textContent,fmt(last.count)+'건',last.total>1?last.page+' / '+last.total+'페이지':''].filter(Boolean).join(' · ');
  const text=[query.q||(storyIndex.open&&!storyIndex.hidden?'4.0 메인 컷신·연출':!library.hidden?'공식 영상':'전체 결과'),filters.filter(Boolean).join(' · ')].filter(Boolean).join('\n');
  openShare({url:shareURL(resultsParams()),title:'검색 결과 공유',label,text});
};
function restoreLink(p=new URLSearchParams(location.hash.slice(1)),reading=null){
  const get=k=>p.get(k)||'';
  const view=get('view'),key=get('line');
  if(!view&&!key){
    if(new URLSearchParams(location.search).get('view')==='cut')scopes.querySelector('[value="cut"]').click();
    return;
  }
  const lang=codes.indexOf(get('lang'));
  const invalid=()=>{$('status').textContent='공유 링크의 조건을 확인할 수 없습니다. 다시 검색해 주세요.'};
  if(key){
    if(!get('scene')&&!get('s'))return invalid();
    const target={id:get('scene'),short:get('s'),key,nth:Number(get('nth'))};
    const anchor=get('start')?{id:get('source')||target.id,short:get('src')||(get('source')?'':target.short),
      key:get('start'),nth:Number(get('offset'))}:target;
    input.value=key;
    keyOnly.checked=true;
    updatePrompt();
    run(1,null,key,{anchor,target,cut:get('cut')==='1',lang:lang>0?lang:1});
    return;
  }
  if(![...scopeList.children].some(b=>b.value===view))return invalid();
  if(p.has('from')||p.has('to')){
    const from=historyLabels.indexOf(get('from')),to=historyLabels.indexOf(get('to'));
    if(from<=to||to<0){
      $('status').textContent='공유된 버전의 변경점을 더 이상 불러올 수 없습니다.';
      return;
    }
    switchChanges(true);
    fromVersion.value=String(from);
    toVersion.value=String(to);
    changeKind=Object.hasOwn(changeLabels,get('kind'))?get('kind'):'all';
    changeLang.value=String(Math.max(lang,0));
  }else{
    setScope(view);
    setLatest(get('latest')==='1');
  }
  filters={language:Math.max(0,codes.indexOf(get('searchLang'))),loose:get('loose')==='1',exclude:get('exclude'),
    missing:['1','2','3','4','any'].includes(get('missing'))?get('missing'):'',
    sort:['short','long','new'].includes(get('sort'))?get('sort'):''};
  setLength(['short','long'].includes(get('length'))?get('length'):'all');
  keyOnly.checked=get('mode')==='key';
  wordOnly.checked=get('mode')==='word';
  input.value=get('q');
  if(get('within')){
    showRefine(true);
    withinInput.value=within=get('within');
    withinLang.value=String(Math.max(0,codes.indexOf(get('withinLang'))));
  }
  updatePrompt();
  const page=Number(get('page'));
  run(Number.isSafeInteger(page)&&page>0?page:1,reading);
  if(scope==='cut'&&!titleQuery){
    storyIndex.open=get('scripts')==='1';
    library.open=!storyIndex.open&&(p.has('list')?get('list')==='1':!input.value);
    if(!p.has('version'))return;
    movieVersion.value=releases.includes(get('version'))?get('version'):'';
    movieType=['cut','ani'].includes(get('type'))?get('type'):'all';
    for(const b of movieTypes.children)pressed(b,b.value===movieType);
    listMovies();
  }
}

reset();
let metaReady=false,openingSerial=serial;
function reopenLink(){
  reset();
  if(metaReady)restoreLink();
  else openingSerial=serial;
}
window.addEventListener('hashchange',reopenLink);

// Load the small manifest up front. Start the large DB only on search intent.
// If the user types before the manifest arrives the worker retains the latest query.
let searchData,requested=false;
function startSearchData(){
  requested=true;
  if(!searchData)return;
  worker.postMessage(searchData);
  searchData=null;
}
input.addEventListener('input',()=>{if(input.value.trim())startSearchData()});
const worker=new Worker('worker.js?v=pair1');
worker.onerror=()=>{failed=true;notice()};
worker.onmessage=({data})=>{
  if(data.error){failed=true;notice();return}
  if(data.timeline){drawHistory(data);return}
  if(data.changeError){
    if(data.serial!==serial)return;
    searching(false);
    const retry=el('button','','다시 시도');
    retry.onclick=()=>run();
    $('status').replaceChildren('변경점을 불러오지 못했습니다. ',retry);
    return;
  }
  if(data.movieId){
    if(watch.open&&watchMovie.id===data.movieId)showMovieLines(data.lines);
    return;
  }
  if(data.progress){progress=data.progress;notice();return}
  if(data.ready){
    glossary=data.terms;indexTerms();ready=true;
    storyItems=data.storyIndex||[];
    updateStoryIndex();
    if(storyIndex.open)storyIndex.ontoggle();
    watchToggle.disabled=!data.storyReady;
    for(const b of library.querySelectorAll('.related'))b.disabled=!data.storyReady;
    if(!data.storyReady){
      noScenes=true;scopes.hidden=true;setScope('all');updatePrompt();
      if(query&&query.scope!=='all')run();
    }
    notice();return;
  }
  if(data.missingLine){
    if(data.serial===serial)$('status').textContent='공유한 대사를 이 장면에서 찾을 수 없습니다. ID 검색 결과를 확인해 주세요.';
    return;
  }
  if(data.scene){
    if(data.adjacentLang){
      if(data.serial===serial&&scene.open){
        scene.onclose?.();
        showScene(data.scene,data.adjacentLang);
        $('moreScene').click();
      }
      return;
    }
    if(data.serial===serial&&!scene.open)showScene(data.scene,data.sharedLang,!!data.sharedLang);
    return;
  }
  if(data.serial===serial)render(data);
};
fetch('data/index.json?v=scope2',{cache:'no-cache'}).then(r=>r.json()).then(m=>{
  if(!Array.isArray(m.latest))throw Error('Missing latest index');
  initHistory(m.history);
  historyLabels=(m.history||[]).map(item=>item.label);
  metaReady=true;
  searchData={packed:m.packed,history:m.history,chunks:m.chunks,latestIndices:m.latest,version:m.version,
    movieGroups:catalog.filter(v=>v.films.length>1||v.tail).map(v=>v.films),
    movieTails:catalog.filter(v=>v.tail).map(v=>[v.films.at(-1),v.tail])};
  if(requested)startSearchData();
  if(serial===openingSerial&&!input.value){
    const state=history.state?.reading;
    if(state&&performance.getEntriesByType('navigation')[0]?.type==='back_forward')restoreReading(state);
    else restoreLink();
  }
}).catch(()=>{
  failed=true;notice();
  if(!query&&location.hash)$('status').textContent='데이터를 불러오지 못했습니다. 새로고침해 주세요.';
});
