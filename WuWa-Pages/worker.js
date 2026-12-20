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
// Retry only the affected file if a transfer fails or is incomplete.
async function loadPart(name){
  for(let attempt=0; ;attempt++){
    try{
      const response=await fetch('data/'+name,{cache:attempt?'reload':'default'});
      if(!response.ok)throw Error('HTTP '+response.status);
      const bytes=await response.arrayBuffer();
      const stream=new Blob([bytes]).stream();
      const raw=new Uint8Array(bytes)[0]===31 ? stream.pipeThrough(new DecompressionStream('gzip')):stream;
      const part=await new Response(raw).json();
      if(!Array.isArray(part))throw Error('Invalid search data');
      for(const row of part){
        for(let j=1;j<=4;j++)row[j]=formatted(row[j]);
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
async function load(chunks){
  if(loading)return;
  loading=true;
  try{
    const parts=new Array(chunks.length);
    let next=0,done=0;
    async function fetchPart(){
      while(next<chunks.length){
        const i=next++;
        parts[i]=await loadPart(chunks[i]);
        postMessage({progress:++done/chunks.length});
      }
    }
    await Promise.all(Array.from({length:4},fetchPart));
    records=records.concat(...parts);
    ready=true;
    postMessage({ready:true,terms:glossary()});
    if(pending)search(pending);
  }catch(error){postMessage({error:String(error)})}
}
function send(page){
  const total=Math.ceil(matches.length/size);
  page=Number.isInteger(page)?Math.max(1,Math.min(page,total)):1;
  const offset=(page-1)*size;
  const rows=matches.slice(offset,offset+size).map(i=>({
    row:records[i].map(displayCell),ids:extraIds.get(i)||[]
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
  return mode==='short'?count<=40:count>=40;
}
function matcher(q,exact=false){
  const term=q.toLowerCase(), fold=q.toUpperCase()!==term;
  const contains=s=>s.length>=term.length&&(fold?s.toLowerCase():s).includes(term);
  return function matchesCell(cell){
    if(!cell)return false;
    const text=cell.text??cell;
    if(!exact)return contains(text)||(cell.notes&&contains(cell.notes));
    // Compare the whole visible translation, excluding markup and pronunciation notes.
    if(text.length<q.length&&!fold)return false;
    const value=text.trim();
    return (fold?value.toLowerCase():value)===term;
  }
}
function search({q,latest=false,within='',keyOnly=false,exact=false,lengthMode='all',bookmarks,serial,page}){
  current=serial;
  matches=[];
  extraIds=new Map();
  matchCount=0;
  const buckets=new Map(),saved=bookmarks&&new Set(bookmarks);
  const matchesCell=matcher(q,exact),refine=within&&matcher(within);
  // The second term always narrows the matching IDs by translation text.
  const first=keyOnly?0:1,last=keyOnly?0:4;
  if(q||saved||latest){
    for(let i=0;i<records.length;i++){
      const row=records[i];
      if(latest&&!latestIndices.has(i))continue;
      if(saved&&!saved.has(row[0]))continue;
      let found=!q;
      for(let j=first;!found&&j<=last;j++){
        const cell=row[j];
        if(cell&&matchesCell(cell))found=true;
      }
      if(!found||lengthMode!=='all'&&!matchesLength(row[1],lengthMode))continue;
      if(refine&&!refine(row[1])&&!refine(row[2])&&!refine(row[3])&&!refine(row[4]))continue;
      addMatch(i,buckets);
    }
  }
  send(page);
}
onmessage=({data})=>{
  if(data.chunks){latestIndices=new Set(data.latestIndices);load(data.chunks)}
  else if(data.nextPage){if(data.serial===current)send(data.nextPage)}
  else if(ready)search(data);
  else pending=data;
}
