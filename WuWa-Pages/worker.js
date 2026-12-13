let records=[], matches=[], current=0, ready=false, pending, loading=false;
const size=15;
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
      return part;
    }catch(error){
      if(attempt>=2)throw error;
      await new Promise(resolve=>setTimeout(resolve,500*2**attempt));
    }
  }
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
    postMessage({ready:true});
    if(pending)search(pending);
  }catch(error){postMessage({error:String(error)})}
}
function send(page){
  const offset=(page-1)*size;
  postMessage({serial:current,page,count:matches.length,rows:matches.slice(offset,offset+size).map(i=>records[i])});
}
function search({q,keyOnly=false,bookmarks,serial,page}){
  current=serial;
  matches=[];
  const saved=bookmarks&&new Set(bookmarks);
  const term=q.toLowerCase(), fold=/[a-z]/i.test(q);
  // Each row is [ID, KO, ZH, EN, JA]. The two modes never overlap.
  const first=keyOnly?0:1,last=keyOnly?0:4;
  if(q||saved){
    for(let i=0;i<records.length;i++){
      const row=records[i];
      if(saved&&!saved.has(row[0]))continue;
      if(!q){matches.push(i);continue}
      for(let j=first;j<=last;j++){
        let s=row[j];
        if(!s||s.length<term.length)continue;
        if(fold)s=s.toLowerCase();
        if(s.includes(term)){matches.push(i);break}
      }
    }
  }
  send(Math.min(page||1,Math.ceil(matches.length/size)||1));
}
onmessage=({data})=>{
  if(data.chunks)load(data.chunks);
  else if(data.nextPage){if(data.serial===current)send(data.nextPage)}
  else if(ready)search(data);
  else pending=data;
}
