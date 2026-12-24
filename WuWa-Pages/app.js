const $=id=>document.getElementById(id);
// GitHub Pages may still serve the previous header while its assets refresh.
document.querySelectorAll('header nav>button:not(#saved):not(#theme),dialog#about').forEach(n=>n.remove());
const paths={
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
function toast(s){$('toast').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',1800)}
async function copy(s,b){
  try{await navigator.clipboard.writeText(s)}
  catch{
    const t=el('textarea');t.value=s;t.style.position='fixed';t.style.top='0';document.body.append(t);t.select();
    const ok=document.execCommand('copy');t.remove();
    if(!ok)return toast('복사 권한을 확인해 주세요.')
  }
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
const lengthFilter=$('lengthFilter'),lengthButton=$('lengthButton'),lengthOptions=$('lengthOptions');
let latest=false;
function setLatest(value){
  latest=value;
  pressed($('latest'),latest);
}
$('latest').onclick=()=>{
  setLatest(!latest);
  run();
};
let lengthMode='all';
const dialog=$('term');
let glossary=new Map();
let saved=false,previous,ready=false,serial=0,last,query,progress=0,failed=false;
const withinInput=$('within'),refine=$('refine'),toTop=$('toTop');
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
  if(!open)withinInput.value=within='';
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
function updatePrompt(){
  const prefix=saved?'북마크에서 ':'';
  input.placeholder=prefix+(keyOnly.checked?'ID 검색':wordOnly.checked?'단어 검색':'텍스트 검색');
  input.setAttribute('aria-label',prefix+(keyOnly.checked?'ID 검색':wordOnly.checked?'단어 검색':'본문 검색'));
}
function showLengths(open){
  lengthOptions.hidden=!open;
  lengthButton.setAttribute('aria-expanded',String(open));
}
function setLength(mode){
  lengthMode=mode;
  for(const option of lengthOptions.querySelectorAll('button')){
    pressed(option,option.value===mode);
    if(option.value===mode)lengthButton.textContent=mode==='all'?'글자 수':option.textContent;
  }
  lengthButton.classList.toggle('active',mode!=='all');
  showLengths(false);
}
lengthButton.onclick=()=>showLengths(lengthOptions.hidden);
lengthOptions.onclick=e=>{
  const option=e.target.closest('button');
  if(!option)return;
  const changed=lengthMode!==option.value;
  setLength(option.value);
  lengthButton.focus({preventScroll:true});
  if(changed)run();
};
document.addEventListener('pointerdown',e=>{
  if(!lengthOptions.hidden&&!lengthFilter.contains(e.target))showLengths(false);
});
document.addEventListener('focusin',e=>{
  if(!lengthOptions.hidden&&!lengthFilter.contains(e.target))showLengths(false);
});
lengthFilter.onkeydown=e=>{
  if(e.key==='Escape'&&!lengthOptions.hidden){
    showLengths(false);
    lengthButton.focus();
  }
};
keyOnly.onchange=wordOnly.onchange=({target})=>{
  if(target.checked){
    const other=target===keyOnly?wordOnly:keyOnly;
    other.checked=false;
  }
  updatePrompt();
  run();
};
$('saved').onclick=()=>{
  saved=!saved;pressed($('saved'),saved);
  if(saved){
    previous={q:query?.q??input.value,draft:input.value,page:last?.page||1,y:scrollY>90?scrollY:readingY,
      key:keyOnly.checked,word:wordOnly.checked,latest,lengthMode,within,open:!refine.hidden,expanded:[...expanded]};
    setLatest(false);
    input.value='';
    keyOnly.checked=wordOnly.checked=false;
    setLength('all');
    showRefine(false);
  }else{
    input.value=previous.q;
    keyOnly.checked=previous.key;
    wordOnly.checked=previous.word;
    setLatest(previous.latest);
    setLength(previous.lengthMode);
    showRefine(previous.open);
    withinInput.value=within=previous.within;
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
  if(dialog.open||$('jump').contains(e.target)||e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return;
  if(refine.contains(e.target)){
    if(e.key==='Escape')$('refineClose').click();
    return;
  }
  if(e.key==='/'&&document.activeElement!==input){e.preventDefault();input.focus();input.select()}
  if(e.key==='Escape'&&document.activeElement===input)$('clear').click();
});
$('search').onsubmit=e=>{e.preventDefault();run()};
input.oninput=()=>{$('clear').hidden=!input.value;if(!input.value.trim()){showRefine(false);run()}};
$('clear').onclick=()=>{input.value='';showRefine(false);run();input.focus()};

function hitsFor(s,q,exact){
  if(!q)return [];
  if(exact){
    const value=s.trim();
    return value.toLowerCase()===q.toLowerCase()?[[s.indexOf(value),s.trimEnd().length]]:[];
  }
  const term=q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return Array.from(s.matchAll(new RegExp(term,'gi')),m=>[m.index,m.index+m[0].length]);
}
function matchesIn(s){
  const hits=query.keyOnly?[]:hitsFor(s,query.q,query.exact);
  if(!query.within)return hits;
  const joined=[];
  for(const hit of hits.concat(hitsFor(s,query.within)).sort((a,b)=>a[0]-b[0])){
    const prior=joined.at(-1);
    if(prior&&hit[0]<prior[1])prior[1]=Math.max(prior[1],hit[1]);
    else joined.push(hit);
  }
  return joined;
}
function highlight(n,s){renderText(n,s,[],matchesIn(s))}
// Keep highlight offsets in the visible text, including matches that cross tags.
const styles={b:'strong',i:'em',u:'u',s:'s',color:'span',te:'span',ano:'ruby'};
function renderText(root,text,spans=[],hits=[],language=0){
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
          node.setAttribute('aria-haspopup','dialog');
          node.onclick=()=>openTerm(entry,language);
        }
        if(span.tone)node.setAttribute('data-tone',span.tone);
        fill(node,span.end);
        if(span.note){
          const rt=el('rt');
          if(!language)rt.textContent=span.note;else highlight(rt,span.note);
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
  dialog.showModal();
}
$('termClose').onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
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
function fitKeys(){
  const keys=[...$('cards').querySelectorAll('.key')];
  const overflow=keys.map(k=>narrow.matches&&
    (k.firstElementChild.scrollWidth>k.firstElementChild.clientWidth||k.scrollWidth>k.clientWidth));
  keys.forEach((key,i)=>{
    const toggle=key.parentElement.classList.contains('key-toggle')?key.parentElement:null;
    if(toggle&&(!narrow.matches||(!overflow[i]&&toggle.getAttribute('aria-expanded')==='false'))){
      toggle.replaceWith(key);
    }else if(!toggle&&overflow[i]){
      const b=el('button','key-toggle');
      b.type='button';
      b.setAttribute('aria-label','전체 ID 보기: '+key.textContent);
      b.setAttribute('aria-expanded','false');
      b.onclick=()=>{
        const open=b.getAttribute('aria-expanded')==='false';
        b.setAttribute('aria-expanded',String(open));
        b.setAttribute('aria-label',(open?'ID 접기: ':'전체 ID 보기: ')+key.textContent);
        if(!open)fitKeys();
      };
      key.replaceWith(b);
      b.append(key);
    }
  });
}
window.addEventListener('resize',fitKeys);
document.fonts?.addEventListener('loadingdone',fitKeys);
function idActions(id){
  const actions=el('div','actions');
  const pin=button('bookmark','북마크',()=>{
    if(books.has(id))books.delete(id);else books.add(id);
    pin.classList.toggle('just-saved',books.has(id));
    pressed(pin,books.has(id));save('books',[...books]);
    toast(books.has(id)?'북마크에 저장했습니다.':'북마크에서 삭제했습니다.');
    if(saved)run(last?.page||1)
  });
  pin.className='pin';pressed(pin,books.has(id));
  actions.append(pin,copyButton('copy','ID 복사',()=>id));
  return actions;
}
function duplicates(id,ids){
  const box=el('div','duplicates'),toggle=el('button','duplicate-toggle');
  const list=el('div','duplicate-list');
  function display(open){
    toggle.textContent='동일 번역 '+fmt(ids.length)+'건 '+(open?'접기':'더보기');
    toggle.setAttribute('aria-expanded',String(open));
    list.hidden=!open;
    if(open&&!list.childElementCount){
      for(const other of ids){
        const line=el('div','duplicate-id'),key=makeKey(other);
        key.className='other-key';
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
function card({row,ids}){
  const id=row[0],article=el('article'),head=el('div','cardhead'),key=makeKey(id),actions=idActions(id);
  const rows=el('div','rows'),text=[];
  for(const i of languageOrder){
    const r=el('div','row'),cell=row[i],s=cell?.raw??cell,missing=!s||/^\*{2,}$/.test(s);
    const v=el('div','content');v.lang=i===2?'zh-Hans':codes[i];
    if(missing){v.textContent=s?'원문 별표 처리':'DB 미수록';v.classList.add('missing')}
    else{
      const visible=cell.text??s;
      renderText(v,visible,cell.spans,matchesIn(visible),i);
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
  if(ids.length)head.append(duplicates(id,ids));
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
  const {count,groups,rows,page,total}=result;
  $('status').textContent=(saved?'북마크 ':latest?'최신 결과 ':'검색 결과 ')+fmt(count)+'건';
  if(groups<count)$('status').append(el('span','group-count','중복 제외 '+fmt(groups)+'건'));
  $('refineOpen').hidden=!count&&refine.hidden;
  $('cards').replaceChildren(...rows.map(card));
  if(narrow.matches)fitKeys();
  $('pages').hidden=!count||total<=1;
  $('numbers').replaceChildren();
  toggleJump(false);
  if(restoreView){
    readingY=restoreView.y;
    restoreView=null;
    window.scrollTo(0,readingY);
  }
  if(!count){
    $('status').textContent=saved&&!books.size?'저장한 북마크가 없습니다.':
      query.within?'결과 내 검색과 일치하는 항목이 없습니다.':
      lengthMode!=='all'?'글자 수 조건에 맞는 결과가 없습니다.':
      query.exact?'정확히 일치하는 항목이 없습니다.':'검색 결과가 없습니다.';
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
function run(page=1,restore=null,q=input.value.trim()){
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
  if(!q&&!saved&&!latest){searching(false);query=restoreView=null;return}
  query={q,within,latest,keyOnly:keyOnly.checked,exact:wordOnly.checked,lengthMode,bookmarks:saved?[...books]:null,serial,page};
  if(saved&&!books.size){render({count:0,rows:[],page:1});return}
  notice();
  worker.postMessage(query);
}
function reset(){
  if(dialog.open)dialog.close();
  input.value='';
  previous=null;
  showRefine(false);
  keyOnly.checked=false;
  wordOnly.checked=false;
  setLength('all');
  setLatest(false);
  saved=false;
  updatePrompt();
  pressed($('saved'),false);
  run();
}
reset();
window.addEventListener('pageshow',e=>{if(e.persisted)reset()});

const worker=new Worker('worker.js?v=latest1');
worker.onerror=()=>{failed=true;notice()};
worker.onmessage=({data})=>{
  if(data.error){failed=true;notice();return}
  if(data.progress){progress=data.progress;notice();return}
  if(data.ready){glossary=data.terms;ready=true;notice();return}
  if(data.serial===serial)render(data);
};
fetch('data/index.json?v=latest1',{cache:'no-cache'}).then(r=>r.json()).then(m=>{
  if(!Array.isArray(m.latest))throw Error('Missing latest index');
  worker.postMessage({chunks:m.chunks,latestIndices:m.latest});
}).catch(()=>{failed=true;notice()});
