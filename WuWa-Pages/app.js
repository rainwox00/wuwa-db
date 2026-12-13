const $=id=>document.getElementById(id);
const paths={
  bookmark:'M6 4a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 18 4v17l-6-4-6 4Z',
  database:'M4 6v12a8 3 0 0 0 16 0V6M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0M4 12a8 3 0 0 0 16 0',
  sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0',
  moon:'M21 14A9.2 9.2 0 0 1 10 3a9.2 9.2 0 1 0 11 11Z',
  search:'M17 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2 5 6 6',
  x:'M6 6l12 12M6 18 18 6',down:'m6 9 6 6 6-6',
  sliders:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  list:'M8 5.5h13M8 12h13M8 18.5h13M3 5.5h.7M3 12h.7M3 18.5h.7',
  grid:'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
  copy:'M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1',
  all:'M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 3h6a1 1 0 0 1 1 1v3H8V4a1 1 0 0 1 1-1ZM8 12h8m-8 4h6'
};
const icon=k=>'<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[k]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(n=>n.insertAdjacentHTML('afterbegin',icon(n.dataset.icon)));
function el(tag,cls='',text=''){const n=document.createElement(tag);n.className=cls;n.textContent=text;return n}
function button(k,label,fn){
  const b=el('button');b.title=label;b.ariaLabel=label;b.innerHTML=icon(k);b.onclick=fn;return b
}
function read(k,d){try{return JSON.parse(localStorage.getItem('wavelex.'+k))??d}catch{return d}}
function save(k,val){try{localStorage.setItem('wavelex.'+k,JSON.stringify(val))}catch{toast('이 브라우저에 설정을 저장할 수 없습니다.')}}
let timer;
function toast(s){$('toast').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',1800)}
async function copy(s){
  try{await navigator.clipboard.writeText(s)}
  catch{
    const t=el('textarea');t.value=s;t.style.position='fixed';t.style.top='0';document.body.append(t);t.select();
    const ok=document.execCommand('copy');t.remove();
    if(!ok)return toast('복사 권한을 확인해 주세요.')
  }
  toast('클립보드에 복사했습니다.')
}
const names=['ID','한국어','중국어','영어','일본어'],codes=['id','ko','zh','en','ja'];
const books=new Set(read('books',[])), shown=new Set(read('show',[1,2,3,4]));
let scope=-1,saved=false,prev='',ready=false,serial=0,last,meta,query,progress=0,failed=false;
const pressed=(b,on)=>b.setAttribute('aria-pressed',String(on));
const fmt=n=>n.toLocaleString('ko-KR');
function theme(light){
  document.documentElement.classList.toggle('light',light);
  $('theme').innerHTML=icon(light?'moon':'sun');$('theme').ariaLabel=light?'어두운 테마':'밝은 테마';
}
theme(read('light',false));
$('theme').onclick=()=>{const light=!document.documentElement.classList.contains('light');theme(light);save('light',light)};
function layout(grid){
  $('cards').classList.toggle('grid',grid);pressed($('list'),!grid);pressed($('grid'),grid);save('grid',grid)
}
layout(read('grid',false));$('list').onclick=()=>layout(false);$('grid').onclick=()=>layout(true);
$('saved').ariaLabel='북마크';$('info').ariaLabel='DB 정보';
$('saved').onclick=()=>{
  saved=!saved;pressed($('saved'),saved);
  if(saved){prev=$('q').value;$('q').value=''}else $('q').value=prev;
  $('q').placeholder=saved?'북마크에서 검색':'텍스트 또는 ID를 입력하세요';run()
};
$('info').onclick=()=>$('about').showModal();$('close').onclick=()=>$('about').close();
$('about').onclick=e=>{if(e.target===$('about')&&!e.target.matches(':hover'))$('about').close()};
for(const i of [-1,1,2,3,4,0]){
  const b=el('button','',names[i]||'전체');b.type='button';pressed(b,i===scope);
  b.onclick=()=>{scope=i;for(const u of $('scopes').children)pressed(u,u===b);run()};
  $('scopes').append(b);
  if(i<1)continue;
  const label=el('label'),input=el('input');input.type='checkbox';input.checked=shown.has(i);
  input.onchange=()=>{
    if(!input.checked&&shown.size===1){input.checked=true;return toast('한 개 이상의 언어를 선택해 주세요.')}
    if(input.checked)shown.add(i);else shown.delete(i);
    save('show',[...shown]);if(last)render(last)
  };
  label.append(input,names[i]);$('languages').append(label)
}
document.addEventListener('click',e=>{if(!$('display').contains(e.target))$('display').open=false});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')$('display').open=false;
  if(e.key==='/'&&document.activeElement!==$('q')&&!$('about').open){e.preventDefault();$('q').focus();$('q').select()}
});
$('exact').onchange=()=>run();
$('search').onsubmit=e=>{e.preventDefault();run();$('q').blur()};
$('q').oninput=()=>{$('clear').hidden=!$('q').value;if(!$('q').value)run()};
$('clear').onclick=()=>{$('q').value='';run();$('q').focus()};
function highlight(n,s,i){
  if(!query.q||query.scope!==-1&&query.scope!==i||query.exact&&query.q.length!==s.length){n.append(s);return}
  const term=query.q.replace(/[.*+?^$()|[\]\\]/g,'\\$&');
  let pos=0;
  for(const m of s.matchAll(new RegExp(term,'gi'))){
    n.append(s.slice(pos,m.index),el('mark','',m[0]));pos=m.index+m[0].length
  }
  n.append(s.slice(pos))
}
function card(row){
  const id=row[0],article=el('article'),head=el('div','cardhead'),key=el('div','key'),actions=el('div','actions');
  key.append(el('b','','#'));highlight(key,id,0);key.append(button('copy','ID 복사',()=>copy(id)));
  const pin=button('bookmark','북마크',()=>{
    if(books.has(id))books.delete(id);else books.add(id);
    pressed(pin,books.has(id));save('books',[...books]);
    toast(books.has(id)?'북마크에 저장했습니다.':'북마크에서 삭제했습니다.');
    if(saved)run(last.page)
  });
  pin.className='pin';pressed(pin,books.has(id));
  const rows=el('div','rows'),text=[id];
  for(const i of [1,2,3,4]){
    if(!shown.has(i))continue;
    const r=el('div','row'),s=row[i],missing=!s||/^\*{2,}$/.test(s);
    const v=el('div','content');v.lang=i===2?'zh-Hans':codes[i];
    if(missing){v.textContent=s?'원문 별표 처리':'DB 미수록';v.classList.add('missing')}else highlight(v,s,i);
    const tag=el('span','lang '+codes[i],codes[i].toUpperCase());tag.title=names[i];
    r.append(tag,v);
    if(s)r.append(button('copy',names[i]+' 원문 복사',()=>copy(s)));
    rows.append(r);text.push(names[i]+'  '+(s||'DB 미수록'))
  }
  actions.append(button('all','ID와 표시된 원문 복사',()=>copy(text.join('\n'))),el('i'),pin);
  head.append(key,actions);article.append(head,rows);return article
}
function render(result){
  last=result;
  const {count,rows,page}=result;
  $('caption').textContent=saved?'북마크':'검색 결과';$('count').textContent=fmt(count)+'건';
  $('cards').replaceChildren(...rows.map(card));$('pages').replaceChildren();
  if(!count){
    const msg=el('div','empty');
    if(saved&&!books.size)msg.append(el('h2','','저장한 북마크가 없습니다.'),'검색 결과의 북마크 아이콘을 눌러 저장하세요.');
    else if(!query.q)msg.append(el('h2','','검색어를 입력하세요.'),'대사, 용어, 텍스트 ID를 검색할 수 있습니다.');
    else msg.append(el('h2','','검색 결과가 없습니다.'),'검색 범위를 바꾸거나 더 짧은 구절로 검색해 보세요.');
    $('cards').append(msg);
  }
  const total=Math.ceil(count/15);
  if(total<=1)return;
  const start=Math.max(1,Math.min(page-2,total-4));
  for(const [label,p] of [['이전',page-1],...Array.from({length:Math.min(5,total)},(_,k)=>[start+k,start+k]),['다음',page+1]]){
    const b=el('button','',label);b.disabled=p<1||p>total;
    if(label===page)b.setAttribute('aria-current','page');
    b.onclick=()=>{
      if(ready)worker.postMessage({serial,nextPage:p});else run(p);
      document.querySelector('.toolbar').scrollIntoView()
    };$('pages').append(b)
  }
}
function notice(){
  $('notice').replaceChildren();
  if(failed){
    const retry=el('button','','다시 시도');retry.onclick=()=>location.reload();
    $('notice').append('데이터를 불러오지 못했습니다. ',retry);
  }else if(!ready&&!last)$('notice').textContent='검색 데이터 불러오는 중 · '+Math.floor(progress*100)+'%';
}
function run(page=1){
  const q=$('q').value.trim();$('clear').hidden=!$('q').value;
  query={q,scope,exact:$('exact').checked,bookmarks:saved?[...books]:null,serial:++serial,page};
  if(!ready&&meta&&page===1&&!saved&&q==='방랑자'&&scope===-1&&!query.exact){
    render({rows:meta.seed,count:meta.count,page});
  }else if(!q&&(!saved||!books.size)){render({rows:[],count:0,page:1})}
  else{
    last=null;$('caption').textContent=saved?'북마크':'검색 결과';$('count').textContent='검색 중';
    $('cards').replaceChildren();$('pages').replaceChildren()
  }
  notice();worker.postMessage(query)
}
const worker=new Worker('worker.js');
worker.onerror=()=>{failed=true;notice()};
worker.onmessage=({data})=>{
  if(data.error){failed=true;notice();return}
  if(data.progress){progress=data.progress;notice();return}
  if(data.ready){ready=true;notice();return}
  if(data.serial===serial)render(data)
};
fetch('data/index.json').then(r=>r.json()).then(m=>{
  meta=m;
  $('stats').append(el('p','','총 '+fmt(m.total)+'개 ID · '+(m.bytes/1e6).toFixed(1)+' MB'),
    el('p','','한국어, 중국어 간체, 영어, 일본어의 MultiText 원문을 동일한 ID로 연결했습니다.'),
    el('p','','한국어와 중국어는 별도 스토리 '+fmt(m.stats.ko[1])+'건을 반영했습니다. 원문이 비어 있거나 별표로 가려진 경우 각각 구분해 표시합니다.'),
    el('p','','자료의 게임 버전과 실제 사용 여부는 확인되지 않았습니다. 검색은 브라우저에서 처리되며 북마크는 이 기기에 저장됩니다.'));
  worker.postMessage({chunks:m.chunks});
  if(!query)run();else if(query.q==='방랑자'&&query.page===1)run()
}).catch(()=>{failed=true;notice()});
