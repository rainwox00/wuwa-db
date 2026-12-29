let latestIndices=new Set();
let records=[], matches=[], current=0, ready=false, pending, loading=false;
const size=10;
let extraIds=new Map(),matchCount=0;
const raw=cell=>cell?.raw??cell;
// Bucket by one existing string to avoid copying long translations into a composite key.
function addMatch(i,buckets){
  matchCount++;
  const row=records[i];
  const key=raw(row[1]||row[2]||row[3]||row[4]);
  if(!key){matches.push(i);return}
  const bucket=buckets.get(key);
  if(bucket===undefined)buckets.set(key,i);
  else{
    const candidates=Array.isArray(bucket)?bucket:[bucket];
    for(const j of candidates){
      const other=records[j];
      if(raw(row[1])===raw(other[1])&&raw(row[2])===raw(other[2])&&
         raw(row[3])===raw(other[3])&&raw(row[4])===raw(other[4])){
        if(!extraIds.has(j))extraIds.set(j,[]);
        extraIds.get(j).push(row[0]);
        return;
      }
    }
    candidates.push(i);
    buckets.set(key,candidates);
  }
  matches.push(i);
}
// Some records use literal RGB/RGBA instead of the element name.
const elementCodes=new Map([
  ['#1891e7','ice'],['#e15226','fire'],['#9656d8','thunder'],
  ['#46c3d4','wind'],['#f9ff4a','light'],['#e649a6','dark'],['#7e1f57','dark']
]);
function colorTone(value){
  const key=value.toLowerCase();
  if(/^(ice|fire|thunder|wind|light|dark|rare[2-5])$/.test(key))return key;
  return elementCodes.get(key.replace(/^(#[0-9a-f]{6})ff$/,'$1'));
}
// Only game formatting codes are special. Literal angle brackets and variables stay intact.
const formatting=/<(\/?)(b|i|u|s|word|color|te|ano|size|SapTag)(?:=([^<>\r\n]+)| href=\d+)?(?:>|(?=\r?\n|$))|<align(?:left|right)\/>|<(texture|subnode|snidx)=[^<>\r\n]+>/g;
function formatted(raw,display=false){
  if(!raw?.includes('<'))return raw;
  let text='',pos=0;
  const notes=[],spans=[],stack=[];
  for(const m of raw.matchAll(formatting)){
    text+=raw.slice(pos,m.index);
    pos=m.index+m[0].length;
    const [,close,kind,value,asset]=m;
    // The database only contains a reference to these inline graphics.
    if(asset){text+='◇';continue}
    if(kind==='ano'&&value)notes.push(value);
    if(!display||!kind||kind==='word'||kind==='size'||kind==='SapTag')continue;
    if(!close){
      const span={kind,start:text.length};
      if(kind==='te')span.term=/ href=(\d+)/.exec(m[0])?.[1];
      if(kind==='ano')span.note=value;
      if(kind==='color'&&value)span.tone=colorTone(value);
      stack.push(span);
      spans.push(span);
    }else if(stack.at(-1)?.kind===kind){
      stack.pop().end=text.length;
    }
  }
  if(!pos)return raw;
  text+=raw.slice(pos);
  // Unclosed tags must never style the remainder of a record.
  return display?{raw,text,spans:spans.filter(s=>s.end>s.start)}:{raw,text,notes:notes.join('\n')};
}
// Published parts are gzip streams. Keep compatibility with older plain JSON
// files and responses without a readable body on the fallback path.
async function readPart(response,streaming=true){
  if(streaming&&response.body){
    return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
  }
  const bytes=await response.arrayBuffer();
  if(new Uint8Array(bytes)[0]!==31)return new Response(bytes).json();
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}
// Each column may reference earlier strings in that column. Reuse the
// formatted object too. Never change the order used by patch indices.
function unpackColumns(cols,format=formatted){
  if(!Array.isArray(cols)||cols.length!==5||!cols[0].length||
     !cols.every(c=>Array.isArray(c)&&c.length===cols[0].length))throw Error('Invalid column count');
  const rows=new Array(cols[0].length);
  for(let i=0;i<rows.length;i++){
    const row=rows[i]=[cols[0][i]];
    for(let j=1;j<=4;j++){
      const cell=cols[j][i];
      if(typeof cell==='number'){
        if(!Number.isInteger(cell)||cell<0||cell>=i)throw Error('Bad reference');
        row[j]=rows[cell][j];
      }else row[j]=format(cell);
    }
  }
  return rows;
}
async function searchPart(name,pack,codec){
  const file=pack?.[codec];
  if(file&&pack.source===name&&/^[0-9a-f]{16}\.bin$/.test(file)){
    try{
      const response=await fetch('data/'+file,{cache:'force-cache'});
      if(!response.ok)throw Error('Part unavailable');
      const stream=response.body.pipeThrough(new DecompressionStream(codec));
      const rows=unpackColumns(await new Response(stream).json());
      if(rows.length!==pack.rows)throw Error('Row count mismatch');
      return rows;
    }catch{} // One damaged or unavailable part falls back to its original.
  }
  return loadPart(name);
}
// Retry only the affected file if a transfer fails or is incomplete.
async function loadPart(name,onlyId){
  for(let attempt=0; ;attempt++){
    try{
      // Only immutable, content-addressed chunks may outlive HTTP freshness.
      const hashed=/^[0-9a-f]{16}\.bin$/.test(name);
      const response=await fetch('data/'+name,{cache:attempt?'reload':hashed?'force-cache':'default'});
      if(!response.ok)throw Error('HTTP '+response.status);
      const part=await readPart(response,hashed&&!attempt);
      if(!Array.isArray(part))throw Error('Invalid search data');
      if(onlyId!==undefined)return part.find(row=>row[0]===onlyId);
      for(const row of part){
        for(let j=1;j<row.length;j++)row[j]=formatted(row[j]);
      }
      return part;
    }catch(error){
      if(attempt>=2)throw error;
      await new Promise(resolve=>setTimeout(resolve,500*2**attempt));
    }
  }
}

const displayCell=cell=>cell?.raw?formatted(cell.raw,true):cell;
// Pair translations by term number only. Some items have a title but no description.
function glossary(){
  const terms=new Map();
  for(const row of records){
    if(!row[0].startsWith('Term'))continue;
    const match=/^Term(\d+)_(Title|Desc)$/.exec(row[0]);
    if(!match)continue;
    const [,id,field]=match;
    if(!terms.has(id))terms.set(id,{});
    terms.get(id)[field]=row.map(displayCell);
  }
  for(const [id,entry] of terms){
    if(!entry.Desc?.slice(1).some(cell=>cell&&!/^\*{2,}$/.test(cell.text??cell)))terms.delete(id);
  }
  return terms;
}

// Each index entry refers to one occurrence, not a translation string.
let scenes=[], storyRefs=new Map(), questKeys={}, nameRows=new Map(), storyReady=false;
const positions=new Map();
let captions={}, sequences={}, aliases={}, roleKeys={}, untimed=new Set();
let audioOnly=new Set(),mainOnly=new Set();
const nonSpeech={[-1]:'선택지',[-2]:'내레이션',[-3]:'장면 요약',[-4]:'화면 문구',[-5]:'영상 자막'};
// Actor slots are local to a scene. Never substitute an NPC name globally.
const person=line=>line[6]||aliases[line[0]]||line[1];
let movieTails=[];
const linkedLines=new Map();
function media(id,line){
  const extra=linkedLines.get(line[0]);
  if(extra)return {cut:extra,viaVideo:true};
  if(line[1]===-3||line[1]===-4)return {};
  let caps=captions[line[0]];
  // A flow state may contain ordinary dialogue and several separate cutscenes.
  const asset=sequences[id];
  const code=typeof asset==='string'?asset:asset?.[line[0]];
  if(caps?.length>1&&code)caps=caps.filter(c=>c[0]===code);
  const cut=code||caps?.[0]?.[0];
  return {cut,caps,untimed:untimed.has(line[0])};
}
const textOf=c=>c?.text??c??'';
const visible=s=>s&&!/^\*+$/.test(s);
const label=(key,lang=1)=>textOf(records[positions.get(key)]?.[lang]);
const roleLabel=(id,lang=1)=>nonSpeech[id]||
  textOf(nameRows.get(id)?.[lang]);
// Preserve the original cells. Only label empty Korean fields with reviewed
// evidence from the same speaker ID, and never override a later localization.
const speakerNotes=new Map();
function addSpeakerNotes(){
  for(const [id,row] of nameRows){
    if(textOf(row[1]).trim())continue;
    const [zh,en,ja]=row.slice(2).map(textOf);
    let name='',note='';
    if(id===50363&&zh==='/dnt过去的安娜'){
      name=roleLabel(1735);
      note='중국어 내부 표기와 같은 장면의 안나 대사를 참고했습니다.';
    }else if(id===50364&&zh==='/dnt贝蒂'&&label('Main_XLB_1_1_99_11').includes('베티')){
      name='베티';
      note='중국어 내부 표기와 한국어 대사 Main_XLB_1_1_99_11의 호칭을 참고했습니다.';
    }else if(id>=700167&&id<=700181){
      if(zh.startsWith('dnt/弗洛洛')&&en.startsWith('Phrolova (')&&ja.startsWith('フローヴァ（'))name=roleLabel(560);
      if(/^dnt\/[男女]\{PlayerName\}/.test(zh)&&en.includes('{PlayerName}')&&ja.includes('{PlayerName}'))name=roleLabel(354);
      note='영어·일본어·중국어의 화자명과 표정 지시를 대조했습니다.';
    }else if(id===751294&&[2,3,4].every(j=>textOf(row[j])&&textOf(row[j])===roleLabel(751228,j))){
      name=roleLabel(751228);
      note='영어·일본어·중국어 표기가 모두 일치하는 직책명(화자 ID 751228)을 참고했습니다. 동일 인물 여부는 확인되지 않았습니다.';
    }else if(id===751295&&en==='Callan'&&zh==='克尔拉'&&ja==='コルラ'){
      name=en;
      note='영문 이름을 표시합니다. 한국어 공식 표기는 확인되지 않았습니다.';
    }
    if(!name)continue;
    speakerNotes.set(id,note+' · ZH '+zh);
    nameRows.set(id,[row[0],name,...row.slice(2)]);
  }
}
const uncertain=(id,flag)=>flag===2||flag===3||!id||(id>=140&&id<=149);
let movieGroups=[],cutView=false;
const filmRefs=new Map(),groupByRef=new Map(),cutByRef=new Map();
let cutIndices=[];
function hasTranslation(row){
  return row?.some((cell,j)=>j>0&&visible(textOf(cell).trim()));
}
function indexFilms(){
  // Use the same ordered refs for the player, cutscene search and scene viewer.
  scenes.forEach(([id,,,lines],n)=>{
    const portions=new Map();
    lines.forEach((line,j)=>{
      if(!sequences[id]&&!captions[line[0]])return;
      const {cut,caps}=media(id,line);
      if(!cut||!hasTranslation(records[positions.get(line[0])]))return;
      if(!portions.has(cut))portions.set(cut,[]);
      portions.get(cut).push(n*65536+j);
      for(const code of new Set([cut,...(caps||[]).map(c=>c[0])])){
        const film=code.toLowerCase();
        if(!filmRefs.has(film))filmRefs.set(film,[]);
        filmRefs.get(film).push(n*65536+j);
      }
    });
    // Filter empty QTE slots and adjacent dialogue only in the cutscene view.
    for(const refs of portions.values()){
      if(refs.length===lines.length||refs.some(r=>lines[lineNo(r)][3]))continue;
      for(const ref of refs)cutByRef.set(ref,{refs});
    }
  });
  // Two routes can replay the same scene with a shorter script (e.g. M0317).
  // Prefer the complete route only in the film index. Preserve every original story ref.
  for(const [code,refs] of filmRefs){
    const keyOf=r=>scenes[sceneNo(r)][3][lineNo(r)][0];
    const unique=new Map();
    for(const ref of refs){
      const key=keyOf(ref);
      if(!unique.has(key))unique.set(key,ref);
    }
    if(unique.size===refs.length)continue;
    const full=[...unique.values()];
    if(!full.every(r=>sceneNo(r)===sceneNo(full[0])))continue;
    if(refs.some(r=>{
      const line=scenes[sceneNo(r)][3][lineNo(r)];
      const first=unique.get(line[0]);
      return line[3]||person(line)!==person(scenes[sceneNo(first)][3][lineNo(first)]);
    }))continue;
    filmRefs.set(code,full);
    for(const ref of refs)cutByRef.set(ref,{refs:full,origin:full.indexOf(unique.get(keyOf(ref)))});
  }
  // Some official edits include dialogue outside the cinematic asset.
  // Attach only explicitly verified IDs, retaining their source scene and speaker.
  for(const [code,keys] of movieTails){
    const refs=filmRefs.get(code.toLowerCase());
    if(!refs)continue;
    for(const key of keys){
      const ref=storyRefs.get(positions.get(key));
      if(!Number.isInteger(ref))continue;
      const [id,,,lines]=scenes[sceneNo(ref)],line=lines[lineNo(ref)];
      if(media(id,line).cut||line[3]||!hasTranslation(records[positions.get(key)]))continue;
      refs.push(ref);
      linkedLines.set(key,code);
    }
  }
  // Preserve DB order for text searches, including cutscenes without a YouTube link.
  const indices=new Set();
  for(const refs of filmRefs.values()){
    for(const r of refs)indices.add(positions.get(scenes[sceneNo(r)][3][lineNo(r)][0]));
  }
  cutIndices=[...indices].sort((a,b)=>a-b);
  for(const codes of movieGroups){
    const refs=codes.flatMap(code=>filmRefs.get(code.toLowerCase())||[]);
    filmRefs.set(codes.join(' + ').toLowerCase(),refs);
    // Keep local branch targets intact and never join incomplete or repeated parts.
    if(codes.some(c=>!filmRefs.has(c.toLowerCase()))||new Set(refs).size!==refs.length)continue;
    if(refs.some(r=>scenes[sceneNo(r)][3][lineNo(r)][3]))continue;
    const group={codes,refs};
    for(const ref of refs)groupByRef.set(ref,group);
  }
}
// The 4.0 main story has in-game cinematic codes independent of official uploads.
// Derive previews from the current text using only unambiguous scene keys.
function mainStoryIndex(){
  const items=[];
  for(const [film,refs] of filmRefs){
    if(film.includes(' + ')||!refs.length)continue;
    const [id,,,lines]=scenes[sceneNo(refs[0])];
    if(!id.startsWith('剧情_4_0_'))continue;
    const first=lines[lineNo(refs[0])],code=media(id,first).cut;
    if(!code||code.toLowerCase()!==film)continue;
    const keys=refs.map(ref=>scenes[sceneNo(ref)][3][lineNo(ref)][0]);
    if(!keys.every(k=>/^Main_XLB_1_1_\d+_\d+$/.test(k)))continue;
    const row=records[positions.get(first[0])];
    const preview=textOf(row[1]).trim();
    items.push({code,count:new Set(keys).size,order:Number(first[0].split('_')[4]),
      preview:visible(preview)?Array.from(preview).slice(0,90).join(''):'',
      who:person(first),name:roleLabel(person(first)),flag:first[2]});
  }
  return items.sort((a,b)=>a.order-b.order);
}
function readStory(pack){
  questKeys=pack.quests;
  questTypes=pack.questTypes||{};
  scenes=pack.scenes;
  captions=pack.caps||{};
  sequences=pack.cuts||{};
  aliases=pack.meta||{};
  roleKeys=pack.roles||{};
  audioOnly=new Set(pack.audioOnly);
  mainOnly=new Set(pack.mainOnly);
  untimed=new Set(pack.untimed);
  for(let i=0;i<records.length;i++){
    const row=records[i];
    positions.set(row[0],i);
    if(row[0].startsWith('Speaker_')&&row[0].endsWith('_Name'))nameRows.set(Number(row[0].split('_')[1]),row);
  }
  for(const [key,tid] of Object.entries(roleKeys)){
    const row=records[positions.get(tid)];
    if(row)nameRows.set(Number(key),row);
  }
  addSpeakerNotes();
  for(let n=0;n<scenes.length;n++){
    const lines=scenes[n][3];
    for(let j=0;j<lines.length;j++){
      const index=positions.get(lines[j][0]);
      if(index===undefined)continue;
      const ref=n*65536+j;
      // The installed patch moved this line from state 18_2 to 18_1.
      // Retain the old state for existing links, omit it from live results.
      if(scenes[n][0]==='剧情_4_0_POI_风沙散于荒野_锈骨哨卡_18_2'&&
         lines[j][0]==='POI_FSSYHY_36_5'&&lines[j][2]===2&&storyRefs.has(index))continue;
      const old=storyRefs.get(index);
      if(old===undefined)storyRefs.set(index,ref);
      else if(Array.isArray(old))old.push(ref);
      else storyRefs.set(index,[old,ref]);
    }
  }
  indexFilms();
  storyReady=true;
}
async function loadStory(){
  let data;
  for(let attempt=0;attempt<2;attempt++){
    try{
      const r=await fetch('scenes.bin?v=tools1',{cache:attempt?'reload':'default'});
      if(!r.ok)throw Error('Story '+r.status);
      data=await readPart(r,!attempt);
      break;
    }catch(error){if(attempt)throw error}
  }
  if(!Array.isArray(data.scenes)||!data.quests)throw Error('Invalid scene index');
  return data;
}
const chapter=(keys,lang=1)=>[...new Set(keys.map(k=>label(k,lang)).filter(visible))].join(' · ');
const filmQuery=(q,scope)=>scope==='cut'&&q&&filmRefs.has(q.toLowerCase())?q.toLowerCase():'';
function sourceType(key){
  if(audioOnly.has(key))return '음성 설정 있음 · 장면과 화자 미확인';
  if(mainOnly.has(key))return '메인 스토리 키 · 장면과 화자 미확인';
  const [stem,num]=key.split('_');
  const category={ItemInfo:'아이템',Achievement:'업적',SkillDescription:'스킬 설명',Skill:'스킬',
    Quest:'임무',QuestHandBook:'임무 기록',QuestChapter:'임무 장',InfoDisplay:'자료',RoleInfo:'캐릭터',
    Speaker:'화자 정보',FavorWord:'호감도 음성',LevelPlay:'필드 콘텐츠',Guide:'가이드',GuideTutorialPage:'튜토리얼'}[stem];
  if(!category||!num||typeof category!=='string')return '';
  const titleKey=stem==='Quest'?questKeys[num]:stem+'_'+num+'_'+(['InfoDisplay','FavorWord'].includes(stem)?'Title':'Name');
  const title=label(titleKey);
  return category+(key!==titleKey&&visible(title)?' · '+title:'');
}
const sceneNo=ref=>Math.floor(ref/65536);
const lineNo=ref=>ref%65536;
let questTypes={};
function questKind(keys){
  const types=new Set();
  for(const key of keys){
    const id=/^Quest_(\d+)_/.exec(key)?.[1];
    if(id&&questTypes[id])types.add(questTypes[id]);
  }
  return types.size===1?label('QuestType_'+[...types][0]+'_QuestTypeName'):'';
}
// The DB order is a reading aid, not a storyline or branch order.
function neighbours(n,group){
  const [,keys,tip,currentLines]=scenes[n];
  const quest=keys.filter(k=>k.startsWith('Quest_'));
  const same=quest.length===1?quest[0]:keys.length===1?keys[0]:null;
  if(!same)return {};
  function seek(dir){
    for(let i=n+dir;i>=0&&i<scenes.length;i+=dir){
      const [,other,otherTip,lines]=scenes[i];
      if(!other.includes(same))continue;
      const j=lines.findIndex(l=>hasTranslation(records[positions.get(l[0])]));
      if(j<0)continue;
      const ref=i*65536+j;
      // A combined film can span several source scenes. Avoid reopening the same list.
      if(group&&groupByRef.get(ref)===group)continue;
      if(!group&&!groupByRef.has(ref)&&tip===otherTip&&lines.length===currentLines.length&&
         lines[0][0]===currentLines[0][0]&&JSON.stringify(lines)===JSON.stringify(currentLines))continue;
      return ref;
    }
  }
  return {prev:seek(-1),next:seek(1),quest:label(same)};
}
function describe(ref){
  const [id,keys,,lines]=scenes[sceneNo(ref)];
  const line=lines[lineNo(ref)],who=person(line);
  return {ref,id,title:[questKind(keys),chapter(keys)].filter(Boolean).join(' · '),who,name:roleLabel(who),speakerNote:speakerNotes.get(who),flag:line[2],
    inferred:!!aliases[line[0]],cut:media(id,line).cut,viaVideo:linkedLines.has(line[0])};
}
let selectedRefs=new Map();
function context(i){
  const ref=selectedRefs.get(i)??storyRefs.get(i);
  if(ref===undefined)return {source:sourceType(records[i][0])};
  const refs=Array.isArray(ref)?ref:[ref];
  return {links:refs.map(describe)};
}
// Numeric scene offsets change between releases. Resolve shared links by source
// scene and text ID, distinguishing repeated uses of a line in the same branch.
function sceneAddress(ref){
  const [id,,,lines]=scenes[sceneNo(ref)],index=lineNo(ref),key=lines[index][0];
  let nth=0;
  for(let j=0;j<index;j++)if(lines[j][0]===key)nth++;
  return {id,key,nth};
}
// Keep the DB text key readable. Only the verbose scene name gets a short
// lookup code. Fall back to the full name on a collision, never guess.
let sceneNames;
function sceneCode(id){
  let code=2166136261;
  for(let i=0;i<id.length;i++)code=Math.imul(code^id.charCodeAt(i),16777619);
  return (code>>>0).toString(36);
}
function indexNames(){
  if(sceneNames)return;
  sceneNames=new Map();
  for(const [id] of scenes){
    const code=sceneCode(id);
    sceneNames.set(code,sceneNames.has(code)?null:id);
  }
}
function shortName(id){
  indexNames();
  const code=sceneCode(id);
  return sceneNames.get(code)===id?code:'';
}
let sourceScenes;
function resolveAddress({id,short,key,nth}){
  if(short){
    indexNames();
    id=sceneNames.get(short);
    if(!id)return;
  }
  if(!sourceScenes)sourceScenes=new Map(scenes.map(([name],i)=>[name,i]));
  const n=sourceScenes.get(id);
  if(n===undefined)return;
  const j=scenes[n][3].findIndex(line=>line[0]===key&&nth--===0);
  if(j>=0)return n*65536+j;
}
function sendScene(ref,serial,shared,adjacentLang){
  const unavailable=()=>postMessage({serial,missingLine:true});
  if(!Number.isInteger(ref))return unavailable();
  const scene=scenes[sceneNo(ref)];
  if(!scene||!scene[3][lineNo(ref)])return;
  const [id,keys,tip,lines]=scene;
  const asCut=shared?shared.cut:!adjacentLang&&cutView;
  const viewer=r=>groupByRef.get(r)||(asCut&&cutByRef.get(r));
  const group=viewer(ref);
  const refs=group?.refs||lines.map((_,j)=>sceneNo(ref)*65536+j);
  const langs=[1,2,3,4];
  const origin=shared?refs.indexOf(resolveAddress(shared.target)):group?.origin??refs.indexOf(ref);
  if(origin<0)return unavailable();
  postMessage({serial,adjacentLang,sharedLang:shared?.lang,scene:{ref,id,origin,adjacent:neighbours(sceneNo(ref),group),anchor:{...sceneAddress(ref),short:shortName(id)},asCut,codes:group?.codes,titles:langs.map(l=>chapter(keys,l)),tips:langs.map(l=>label(tip,l)),
    lines:refs.map(r=>{
      const [sourceId,,,rows]=scenes[sceneNo(r)],line=rows[lineNo(r)];
      const [key,original,flag,jump,episode,alternate]=line,who=person(line);
      const row=records[positions.get(key)];
      // Preserve a different entry point only when opening the target directly
      // would switch scripts (e.g. a cinematic embedded in a longer scene).
      const needsAnchor=sourceId!==id||viewer(r)!==group;
      return {key,nth:sceneAddress(r).nth,short:shortName(sourceId),needsAnchor,who,flag,jump,episode,alternate,original,rawName:textOf(nameRows.get(original)?.[1]),speakerNote:speakerNotes.get(who),
        inferred:!!aliases[key],roleKey:roleKeys[who],sourceId,...media(sourceId,line),
        names:langs.map(l=>roleLabel(who,l)),cells:row?.slice(1).map(displayCell)};
    })}});
}
// Read movie lines independently of the search results and current page.
function sendMovie(movie){
  const lines=[],seen=new Set();
  function add(line){
    const [key,,flag]=line,who=person(line);
    const row=records[positions.get(key)];
    if(!row||seen.has(key)||who===-3||who===-4)return;
    if(!hasTranslation(row))return;
    seen.add(key);
    lines.push({key,who,flag,speakerNote:speakerNotes.get(who),untimed:untimed.has(key),inferred:!!aliases[key],names:[1,2,3,4].map(l=>roleLabel(who,l)),
      cells:row.slice(1).map(displayCell)});
  }
  if(movie.related){
    const ref=storyRefs.get(positions.get(movie.related));
    if(Number.isInteger(ref))scenes[sceneNo(ref)][3].forEach(add);
  }
  for(const code of movie.films){
    for(const ref of filmRefs.get(code.toLowerCase())||[])add(scenes[sceneNo(ref)][3][lineNo(ref)]);
  }
  postMessage({movieId:movie.id,lines});
}
function storyFilter(q,scope,exact,film,loose,language){
  const matchesTerm=matcher(q,exact,loose);
  const selected=film&&new Set(filmRefs.get(film));
  let speakers=new Set();
  const exactNames=new Set();
  const chapters=new Set();
  if(scope==='speaker'||scope==='mention'){
    for(const [id,row] of nameRows){
      if(uncertain(id,0))continue;
      if(row.some((v,i)=>{
        if(!i||language&&language!==i||!visible(textOf(v)))return false;
        const name=textOf(v).replace(/^\{message\}\s*/,'');
        if(!q)return true;
        if(name==='{PlayerName}'&&(language?['','방랑자','漂泊者','rover','漂泊者'][language]===q.toLowerCase():['방랑자','rover','漂泊者'].includes(q.toLowerCase()))){exactNames.add(id);return true}
        if((exact?name:name.replace(/\s*[(（][^()（）]*[)）]$/,'')).trim().toLowerCase()===q.toLowerCase())exactNames.add(id);
        const plain=name.replace(/^「(.+)」$/,'$1');
        if(plain.toLowerCase()===q.toLowerCase())exactNames.add(id);
        return matchesTerm(plain)||matchesTerm(name)||(!exact&&matchesTerm(name.replace(/\s*\([^)]*\)$/,'')));
      }))speakers.add(id);
    }
  }
  if(exactNames.size)speakers=exactNames;
  if(scope==='quest'){
    scenes.forEach(([id,keys],n)=>{
      if(keys.some(k=>language?matchesTerm(label(k,language)):[1,2,3,4].some(l=>matchesTerm(label(k,l))))||(!language&&q&&matchesTerm(id)))chapters.add(n);
    });
  }
  const test=ref=>{
    const n=sceneNo(ref),line=scenes[n][3][lineNo(ref)],who=person(line),flag=line[2];
    if(scope==='quest')return chapters.has(n);
    if(scope==='dialogue')return who!==-3&&who!==-4;
    if(scope==='cut'){
      return selected?selected.has(ref):!!media(scenes[n][0],line).cut;
    }
    if(who<=0||uncertain(who,flag)||!visible(roleLabel(who)))return false;
    if(scope==='mention')return !speakers.has(who)&&!/[?？]/.test(roleLabel(who))&&roleLabel(who)!=='내레이션';
    return speakers.has(who);
  };
  return index=>{
    const refs=storyRefs.get(index);
    if(refs===undefined)return false;
    if(!Array.isArray(refs))return test(refs);
    const found=refs.filter(test);
    if(found.length)selectedRefs.set(index,found);
    return found.length>0;
  };
}
async function load(chunks,version,packed){
  let codec='gzip';
  if(packed)try{new DecompressionStream('brotli');codec='brotli'}catch{}
  if(loading)return;
  loading=true;
  try{
    const story=loadStory().catch(()=>null);
    const parts=new Array(chunks.length);
    let next=0,done=0;
    async function fetchPart(){
      while(next<chunks.length){
        const i=next++;
        parts[i]=await searchPart(chunks[i],packed?.[i],codec);
        postMessage({progress:++done/chunks.length});
      }
    }
    await Promise.all(Array.from({length:4},fetchPart));
    records=records.concat(...parts);
    parts.length=0;
    const pack=await story;
    if(pack&&(!version||pack.version===version))readStory(pack);
    ready=true;
    postMessage({ready:true,terms:glossary(),storyReady,storyIndex:storyReady?mainStoryIndex():[]});
    if(pending)search(pending);
  }catch(error){postMessage({error:String(error)})}
}
function send(page){
  const total=Math.ceil(matches.length/size);
  page=Number.isInteger(page)?Math.max(1,Math.min(page,total)):1;
  const offset=(page-1)*size;
  const rows=matches.slice(offset,offset+size).map(i=>({
    row:records[i].map(displayCell),ids:extraIds.get(i)||[],...context(i)
  }));
  postMessage({serial:current,page,total,count:matchCount,groups:matches.length,rows});
}
// Count the Korean text as displayed, preserving spaces and punctuation.
const graphemes=typeof Intl.Segmenter==='function'?new Intl.Segmenter('ko',{granularity:'grapheme'}):null;
function matchesLength(cell,mode){
  const text=cell?.text??cell;
  if(!text||/^\*{2,}$/.test(text))return false;
  let count=text.length;
  // The common case is precomposed Hangul. Segment complex characters only near the cutoff.
  if(count>=40&&/[\u{10000}-\u{10FFFF}\u1100-\u11FF\r\p{M}]/u.test(text)){
    count=0;
    for(const _ of graphemes?graphemes.segment(text):text.normalize().replace(/\r\n/g,'\n')){
      if(++count>40)break;
    }
  }
  return mode==='short'?count<40:count>=40;
}
// Optional loose mode only normalizes plausible candidates. Do not keep another
// copy of four languages in memory, or build regexes from user input.
const strip=s=>s.replace(/[\s\p{P}]+/gu,'');
function matcher(q,exact=false,loose=false){
  if(loose&&q){
    const needle=strip(q).toLowerCase();
    if(needle){
      const fold=needle!==needle.toUpperCase();
      const test=s=>{
        if(!s)return false;
        const v=fold?s.toLowerCase():s;
        if(!exact&&v.includes(needle))return true;
        if(!v.includes(needle[0])||!v.includes(needle.at(-1)))return false;
        return exact?strip(v)===needle:strip(v).includes(needle);
      };
      return cell=>test(textOf(cell))||(!exact&&test(cell?.notes));
    }
  }
  const term=q.toLowerCase(), fold=q.toUpperCase()!==term;
  // Plain ASCII words use native case-insensitive matching. Handle the two
  // non-ASCII characters that lowercase to an ASCII letter or sequence.
  const ascii=fold&&term.length<=128&&/^[a-z0-9_ ]+$/.test(term)?new RegExp(term,'i'):null;
  const contains=s=>s.length>=term.length&&(!fold?s.includes(term):
    ascii?ascii.test(s)||/[\u0130\u212a]/.test(s)&&s.toLowerCase().includes(term):s.toLowerCase().includes(term));
  return function matchesCell(cell){
    if(!cell)return false;
    const text=cell.text??cell;
    if(!exact)return contains(text)||(cell.notes&&contains(cell.notes));
    // Compare the whole visible translation, excluding markup and pronunciation notes.
    if(!fold)return text.length>=term.length&&text.trim()===term;
    const value=text.trim();
    return (value.length===term.length||value.includes('İ'))&&value.toLowerCase()===term;
  }
}
// Each reverse patch stores just the previous rows. Never modify the live records.
let versions=[],comparison,changePage;
const readable=s=>!!s&&!/^\*+$/.test(s.trim())&&!!s.trim();
function changeKind(before,after){
  if(!before)return 'added';
  if(!after)return 'removed';
  let opened=false,edited=false;
  for(let j=1;j<=4;j++){
    const a=raw(before[j]),b=raw(after[j]);
    if(a===b)continue;
    if(!readable(a)&&readable(b))opened=true;
    else edited=true;
  }
  return edited?'edited':opened?'opened':null;
}
async function compareVersions(from,to,serial){
  if(comparison?.from===from&&comparison.to===to)return comparison.rows;
  if(!(from>to&&to>=0&&from<versions.length))throw Error('Invalid version range');
  if(!positions.size)records.forEach((row,i)=>positions.set(row[0],i));
  const state=new Map(),after=new Map();
  const lookup=id=>state.has(id)?state.get(id):records[positions.get(id)];
  for(let i=0;i<from;i++){
    const patch=await loadPart(versions[i].back);
    if(current!==serial)return;
    for(const row of patch){
      const id=row[0];
      if(i>=to&&!after.has(id))after.set(id,lookup(id));
      state.set(id,row.length===1?null:row);
    }
  }
  const rows=[];
  for(const [id,end] of after){
    const start=state.get(id);
    if(!start&&!end)continue;
    const kind=changeKind(start,end);
    if(kind)rows.push({id,before:start,after:end,kind});
  }
  comparison={from,to,rows};
  return rows;
}
function sendChanges(page){
  const {rows,totals}=changePage,total=Math.ceil(rows.length/size);
  page=Math.max(1,Math.min(page||1,total));
  postMessage({serial:current,total,page,count:rows.length,groups:rows.length,totals,
    rows:rows.slice((page-1)*size,page*size)});
}
function extraFilter({exclude,loose,missing}){
  const reject=exclude&&matcher(exclude,false,loose);
  if(!reject&&!missing)return null;
  return row=>{
    if(!row)return false;
    let gap=false;
    for(let j=1;j<=4;j++){
      if(reject&&reject(row[j]))return false;
      if(missing&&(missing==='any'||+missing===j)&&!readable(textOf(row[j])))gap=true;
    }
    return !missing||gap;
  };
}
function orderRows(rows,sort,resolve){
  if(!sort||sort==='default')return;
  if(sort==='new'){
    const fresh=v=>latestIndices.has(typeof v==='number'?v:positions.get(v.id));
    rows.sort((a,b)=>Number(fresh(b))-Number(fresh(a)));
    return;
  }
  const sign=sort==='short'?1:-1;
  const lengths=new Map();
  for(const item of rows){
    const s=textOf(resolve(item)[1]);
    let n=s.length;
    if(!readable(s))n=sign*Infinity;
    else if(/[\u{10000}-\u{10FFFF}\u1100-\u11FF\r\p{M}]/u.test(s)){
      n=0;
      for(const _ of graphemes?graphemes.segment(s):s.normalize().replace(/\r\n/g,'\n'))n++;
    }
    lengths.set(item,n);
  }
  rows.sort((a,b)=>sign*(lengths.get(a)-lengths.get(b)));
}
let timelineTask=0;
async function timeline({id,token}){
  timelineTask=token;
  try{
    let row=records[positions.get(id)];
    const list=[];
    for(let i=0;i<versions.length;i++){
      if(i){
        const prev=await loadPart(versions[i-1].back,id);
        if(timelineTask!==token)return;
        if(!prev)continue;
        row=prev.length===1?null:prev;
      }
      list.push({version:i,text:row?.slice(1).map(raw)});
    }
    postMessage({timeline:token,list});
  }catch{postMessage({timeline:token,failed:true})}
}
async function searchChanges({serial,page,q,exact,keyOnly,within,lengthMode,changes,filters}){
  try{
    const {from,to,kind,lang}=changes;
    const entries=await compareVersions(from,to,serial);
    if(current!==serial||!entries)return;
    const main=matcher(q,exact,!keyOnly&&filters.loose),second=within&&matcher(within,false,filters.loose),accept=extraFilter(filters);
    const rows=[],totals={all:0,added:0,opened:0,edited:0,removed:0};
    for(const entry of entries){
      const {id,before,after}=entry;
      if(lengthMode!=='all'&&!matchesLength((after||before)[1],lengthMode))continue;
      if(keyOnly&&q&&!main(id))continue;
      if(accept&&!accept(after||before))continue;
      let found=keyOnly||!q,refined=!second,changed=false;
      for(let j=lang||1;j<=(lang||4);j++){
        const a=before?.[j],b=after?.[j];
        if(raw(a)===raw(b))continue;
        changed=true;
        if(!found)found=main(a)||main(b);
        if(!refined)refined=second(a)||second(b);
      }
      if(!changed||!found||!refined)continue;
      totals.all++;totals[entry.kind]++;
      if(kind==='all'||kind===entry.kind)rows.push(entry);
    }
    orderRows(rows,filters.sort,r=>r.after||r.before);
    changePage={rows,totals};
    sendChanges(page);
  }catch{
    if(current===serial)postMessage({serial,changeError:true});
  }
}
// Cache just the most recent primary hit indices before secondary filters,
// grouping and sorting. Limit storage even for very common one-letter queries.
let primary=null,latestRows;
function candidateRows(saved,latest,cut){
  if(saved){
    if(!positions.size)records.forEach((row,i)=>positions.set(row[0],i));
    return [...saved].map(k=>positions.get(k)).filter(Number.isInteger).sort((a,b)=>a-b);
  }
  if(cut)return cutIndices;
  if(latest)return latestRows??=Uint32Array.from([...latestIndices].filter(i=>Number.isInteger(i)&&i>=0&&i<records.length)).sort();
}
function search({q,scope='all',latest=false,within='',withinLang=0,language=0,keyOnly=false,exact=false,lengthMode='all',bookmarks,serial,page,changes,shared,filters={}}){
  current=serial;
  changePage=null;
  if(changes)return searchChanges({serial,page,q,exact,keyOnly,within,lengthMode,changes,filters});
  comparison=null;
  cutView=scope==='cut';
  // Only an explicit film ID can request a complete script. Never rewrite text to a title's ID.
  const film=!exact&&!keyOnly&&filmQuery(q,scope);
  if(keyOnly||![1,2,3,4].includes(language))language=0;
  if(![1,2,3,4].includes(withinLang))withinLang=0;
  const cacheKey=q&&!bookmarks&&!latest?JSON.stringify([q,scope,keyOnly,exact,language,!!filters.loose]):'';
  const cached=cacheKey&&primary?.key===cacheKey?primary.rows:null;
  if(!cached){
    primary=null;
    selectedRefs=new Map();
  }
  let capture=cacheKey&&!cached?[]:null;
  const allowed=cached||scope==='all'?null:storyFilter(q,scope,exact,film,filters.loose,language);
  matches=[];
  extraIds=new Map();
  matchCount=0;
  const buckets=new Map(),saved=bookmarks&&new Set(bookmarks);
  const matchesCell=matcher(q,exact,!keyOnly&&filters.loose),refine=within&&matcher(within,false,filters.loose);
  const accept=extraFilter(filters);
  // The second term always narrows the matching IDs by translation text.
  const first=keyOnly?0:language||1,last=keyOnly?0:language||4;
  if(q||saved||latest||scope==='cut'||filters.missing){
    const candidates=cached||candidateRows(saved,latest,cutView);
    const limit=candidates?candidates.length:records.length;
    for(let at=0;at<limit;at++){
      const i=candidates?candidates[at]:at;
      const row=records[i];
      if(!cached){
        if(latest&&(saved||cutView)&&!latestIndices.has(i))continue;
        if(allowed&&(!allowed(i)||!hasTranslation(row)))continue;
        let found=!q||!!film||(!keyOnly&&(scope==='speaker'||scope==='quest'));
        for(let j=first;!found&&j<=last;j++)if(matchesCell(row[j]))found=true;
        if(!found)continue;
        if(capture){
          if(capture.length<32768)capture.push(i);
          else capture=null;
        }
      }
      if(lengthMode!=='all'&&!matchesLength(row[1],lengthMode))continue;
      if(refine&&(withinLang?!refine(row[withinLang]):!refine(row[1])&&!refine(row[2])&&!refine(row[3])&&!refine(row[4])))continue;
      if(accept&&!accept(row))continue;
      // Each spoken line keeps its own source, even when all four texts coincide.
      if(storyRefs.has(i)){matches.push(i);matchCount++}
      else addMatch(i,buckets);
    }
  }
  if(capture)primary={key:cacheKey,rows:Uint32Array.from(capture)};
  if(film){
    const order=new Map();
    for(const ref of filmRefs.get(film)){
      const key=scenes[sceneNo(ref)][3][lineNo(ref)][0];
      if(!order.has(key))order.set(key,order.size);
    }
    matches.sort((a,b)=>order.get(records[a][0])-order.get(records[b][0]));
  }
  orderRows(matches,filters.sort,i=>records[i]);
  send(page);
  if(shared)sendScene(resolveAddress(shared.anchor),serial,shared);
}
onmessage=({data})=>{
  if(data.chunks){versions=data.history||[];movieTails=data.movieTails||[];movieGroups=data.movieGroups||[];latestIndices=new Set(data.latestIndices);load(data.chunks,data.version,data.packed)}
  else if(data.timeline)timeline(data.timeline);
  else if(data.movie&&storyReady)sendMovie(data.movie);
  else if(data.storyKey){
    const ref=storyRefs.get(positions.get(data.storyKey));
    if(data.serial===current&&Number.isInteger(ref))sendScene(ref,data.serial);
  }
  else if(data.sceneRef!==undefined){if(data.serial===current)sendScene(data.sceneRef,data.serial,null,data.adjacentLang)}
  else if(data.nextPage){if(data.serial===current)(changePage?sendChanges:send)(data.nextPage)}
  else if(ready)search(data);
  else pending=data;
}
