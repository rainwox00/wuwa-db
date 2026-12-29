const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
global.window={};
require(process.cwd()+'/videos.js');
const videos=window.storyVideos;
const meta=JSON.parse(fs.readFileSync('data/index.json'));
global.fetch=async url=>new Response(fs.readFileSync(url.split('?')[0]));
vm.runInThisContext(fs.readFileSync('worker.js','utf8'));
let answer,finished=false;
process.on('beforeExit',()=>assert(finished,'catalog check did not finish'));
global.postMessage=msg=>{ answer=msg; if(msg.ready||msg.error)setImmediate(()=>verify(msg)); };
function request(data){
  answer=null;
  onmessage({data:{serial:1,...data}});
  assert(answer,'missing worker response');
  return answer;
}
// Compare each title search with a full scan of the visible dialogue, independent
// of the fast cutscene index, video grouping and the number of pages returned.
function verifyCutSearch(){
  const pool=records.filter((row,i)=>{
    if(!hasTranslation(row))return false;
    const refs=storyRefs.get(i);
    if(refs===undefined)return false;
    return [refs].flat().some(r=>{
      const [id,,,lines]=scenes[sceneNo(r)];
      return !!media(id,lines[lineNo(r)]).cut;
    });
  });
  function ids(q,options={}){
    const first=request({q,scope:'cut',...options});
    const rows=first.rows.slice();
    for(let n=2;n<=first.total;n++)rows.push(...request({nextPage:n}).rows);
    return rows.map(r=>r.row[0]);
  }
  assert.deepEqual(ids(''),pool.map(row=>row[0]));
  for(const {title,films} of videos){
    const term=title.toLowerCase();
    for(const exact of [false,true]){
      const expected=pool.filter(row=>row.slice(1).some(cell=>{
        const text=textOf(cell).toLowerCase();
        return exact?text.trim()===term:text.includes(term)||cell?.notes?.toLowerCase().includes(term);
      }));
      // Older cached pages supplied a filmCode for exact title hits.
      assert.deepEqual(ids(title,{exact,filmCode:films.join(' + ')}),expected.map(row=>row[0]),title);
    }
  }
  for(const n of [39,40,41]){
    const text='가'.repeat(n-2)+' 나';
    assert.equal(matchesLength(text,'short'),n<40);
    assert.equal(matchesLength(text,'long'),n>=40);
  }
  for(const mode of ['short','long'])assert(!matchesLength('',mode));
  console.log('Cutscene text searches verified:',pool.length,'lines,',videos.length,'titles');
}
function verifySceneLinks(){
  const names=new Set();
  let total=0;
  for(const [i,[id,,,lines]] of scenes.entries()){
    assert(!names.has(id),'Duplicate scene ID '+id);
    names.add(id);
    for(let j=0;j<lines.length;j++){
      const ref=i*65536+j;
      const address=sceneAddress(ref);
      assert.equal(resolveAddress(address),ref,id);
      const short=shortName(id);
      if(short)assert.equal(resolveAddress({short,key:address.key,nth:address.nth}),ref,id);
      total++;
    }
  }
  assert.equal(resolveAddress({id:'',key:'',nth:0}),undefined);
  console.log('Shareable scene locations:',total);
}
function verifyFilters(){
  const compact={loose:true};
  const hits=(q,filters,options={})=>request({q,filters,lengthMode:'all',...options});
  assert(hits('고향마저 잊은건가',compact).rows.some(r=>r.row[0]==='MAIN_YHX_94_1'));
  assert(!hits('고향마저 잊은건가',{}).rows.some(r=>r.row[0]==='MAIN_YHX_94_1'));
  assert.equal(hits('조화유지',compact).count,hits('조화 유지',compact).count);
  assert(!hits('탕수육',{exclude:'탕수육'}).count);
  assert(!hits('MAINYHX941',compact,{keyOnly:true}).rows.some(r=>r.row[0]==='MAIN_YHX_94_1'));
  assert.equal(hits('탕수육',{}, {exact:true}).rows[0].row[0],'ItemInfo_80000027_Name');
  assert.equal(hits('카를로타',{sort:'short'}).count,hits('카를로타',{}).count);
  for(const sort of ['short','long']){
    const result=hits('카를로타',{sort});
    const lengths=result.rows.map(r=>Array.from(textOf(r.row[1])).length);
    for(let i=1;i<lengths.length;i++)assert(sort==='short'?lengths[i-1]<=lengths[i]:lengths[i-1]>=lengths[i]);
  }
  const missing=hits('',{missing:'1'});
  assert.equal(missing.count,records.filter(r=>!readable(textOf(r[1]))).length);
  for(const q of ['...','?','!',',']){
    assert.equal(hits(q,compact,{scope:'cut'}).count,hits(q,{},{scope:'cut'}).count);
  }
}
function verifyLanguageSearch(index){
  const count=(q,options)=>request({q,...options}).count;
  // Shared characters must not leak across Chinese and Japanese matches.
  for(const language of [2,4]){
    const test=matcher('漂泊者');
    assert.equal(count('漂泊者',{language}),records.filter(row=>test(row[language])).length);
  }
  const ko=matcher('안나'),en=matcher('Anna'),zh=matcher('安娜');
  const all=records.filter(row=>ko(row[1]));
  const search=opts=>count('안나',{language:1,...opts});
  assert.equal(search({}),all.length);
  assert.equal(search({within:'Anna',withinLang:3}),all.filter(r=>en(r[3])).length);
  assert.equal(search({within:'安娜',withinLang:2}),all.filter(r=>zh(r[2])).length);
  assert.equal(search({filters:{sort:'short'}}),all.length);
  assert.equal(search({bookmarks:[]}),0);
  assert.equal(count('Rover',{language:1}),records.filter(row=>textOf(row[1]).toLowerCase().includes('rover')||row[1]?.notes?.toLowerCase().includes('rover')).length);
  assert.equal(count('Main_XLB_1_1_199_1',{keyOnly:true,language:2}),count('Main_XLB_1_1_199_1',{keyOnly:true}));
  for(const item of index)assert.equal(count(item.code,{scope:'cut'}),item.count,item.code);
  if(meta.version==='4.0.8'){
    assert.equal(index.length,12);
    assert.equal(index.reduce((total,item)=>total+item.count,0),84);
  }
  console.log('Language filters, repeat searches and story index verified');
}
function verify(msg){
  assert(!msg.error,msg.error);
  if(!msg.storyReady){
    const doc=JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync('scenes.bin')));
    assert.notEqual(doc.version,meta.version,'Failed to load matching scenes');
    console.warn('::warning::Scene version mismatch. Publishing text search only.');
    finished=true;return;
  }
  const sync=JSON.parse(fs.readFileSync('sync.json'));
  for(const id of Object.keys(sync))assert(videos.some(v=>v.id===id&&v.films.length),id);
  const ids=new Set(), verified=new Set();
  assert(videos.length>=67,'Check for missing official videos');
  let total=0;
  for(const movie of videos){
    assert(!ids.has(movie.id),movie.id);
    ids.add(movie.id);
    const response=request({movie});
    assert.equal(response.movieId,movie.id);
    const lines=response.lines;
    if(!movie.films.length){
      if(movie.related)assert(lines.length,movie.title);
      else console.log('No DB link:',movie.title);
      continue;
    }
    const q=movie.films.join(' + ');
    assert(lines.length,q);
    for(const code of movie.films)assert(filmRefs.get(code.toLowerCase())?.length,code);
    const result=request({q,scope:'cut'});
    const hits=result.rows.slice();
    for(let page=2;page<=result.total;page++)hits.push(...request({nextPage:page}).rows);
    assert.equal(hits.length,lines.length,q);
    for(const line of lines){
      assert.equal(line.cells.length,4,q);
      assert.equal(line.names.length,4,q);
    }
    assert.deepEqual(hits.map(x=>x.row.slice(1)),lines.map(l=>l.cells),q);
    const keys=hits.map(h=>h.row[0]);
    const duration=movie.duration.split(':').reduce((n,t)=>n*60+Number(t),0);
    let last=0;
    for(const [start,end,key] of sync[movie.id]||[]){
      assert(keys.includes(key)&&start>=last&&end>start&&end<=duration,movie.title+' '+key);
      last=end;
    }
    assert.equal(new Set(keys).size,keys.length,q);
    for(const key of movie.tail||[])assert(keys.includes(key),key);
    for(const [i,hit] of hits.entries()){
      verified.add(hit.row[0]);
      for(const link of hit.links){
        const {scene}=request({sceneRef:link.ref});
        assert.equal(scene.origin,i,hit.row[0]);
        const {key,sourceId,nth,short,needsAnchor}=scene.lines[i];
        const target={id:short?undefined:sourceId,short,key,nth};
        const shared={anchor:needsAnchor?scene.anchor:target,target,cut:true,lang:3};
        sendScene(resolveAddress(shared.anchor),1,shared);
        assert.equal(answer.sharedLang,3);
        assert.equal(answer.scene.origin,i,key);
        assert.equal(answer.scene.lines[i].key,key);
        assert.deepEqual(scene.lines.map(l=>l.key),keys,q);
        assert.deepEqual(scene.lines[i].names,lines[i].names,hit.row[0]);
      }
    }
    total+=lines.length;
  }
  for(const id of ['Character_ChangLi_58_2','MAIN_YHX_94_1','MAIN_YHX_125_1','MAIN_YHX_125_2'])assert(verified.has(id),id);
  assert(total>=1004,'Check for lost cutscene lines');
  console.log(ids.size,'videos,',total,'directly linked lines');
  verifyCutSearch();
  verifySceneLinks();
  verifyFilters();
  verifyLanguageSearch(msg.storyIndex);
  finished=true;
}

// Build only in the Pages job or an explicit local test directory.
// Keep the original row chunks for older clients and per-part fallback.
function buildAssets(out){
  const z=require('node:zlib'),path=require('node:path');
  const hash=data=>require('node:crypto').createHash('sha256').update(data).digest('hex').slice(0,16);
  const packed=[],keys=new Set(),sizes={original:0,gzip:0,brotli:0};
  const write=(bytes,codec)=>{
    sizes[codec]+=bytes.length;
    const file=hash(bytes)+'.bin';
    fs.writeFileSync(path.join(out,file),bytes);
    return file;
  };
  fs.mkdirSync(out,{recursive:true});
  for(const source of meta.chunks){
    const raw=fs.readFileSync('data/'+source);
    assert.equal(source,hash(raw)+'.bin','DB chunk digest mismatch');
    sizes.original+=raw.length;
    const rows=JSON.parse(z.gunzipSync(raw));
    for(const row of rows){
      assert(row.length===5&&row[0]&&row.every(v=>typeof v==='string'),'Malformed row '+row[0]);
      assert(!keys.has(row[0]),'Duplicate ID '+row[0]);keys.add(row[0]);
    }
    const columns=Array.from({length:5},(_,j)=>{
      const seen=new Map();
      return rows.map((row,i)=>{
        const value=row[j];
        if(!j||value.length<4)return value;
        if(seen.has(value))return seen.get(value);
        seen.set(value,i);return value;
      });
    });
    const bytes=Buffer.from(JSON.stringify(columns));
    const gzip=z.gzipSync(bytes,{level:6});
    const br=z.brotliCompressSync(bytes,{params:{[z.constants.BROTLI_PARAM_QUALITY]:5}});
    assert(z.brotliDecompressSync(br).equals(bytes));
    const restored=unpackColumns(JSON.parse(z.gunzipSync(gzip)),s=>s);
    for(let i=0;i<rows.length;i++)for(let j=0;j<5;j++)assert.equal(restored[i][j],rows[i][j]);
    packed.push({source,rows:rows.length,gzip:write(gzip,'gzip'),brotli:write(br,'brotli')});
  }
  assert.equal(keys.size,meta.total);
  const doc=JSON.parse(z.gunzipSync(fs.readFileSync('scenes.bin')));
  const missing=new Map(),counts={};
  let refs=0;
  for(const [scene,,,lines] of doc.scenes){
    const test=/test|测试|废弃/i.test(scene);
    const partial=lines.some(([id])=>keys.has(id));
    for(const [id] of lines){
      if(keys.has(id))continue;
      refs++;
      const rank=test?0:partial?2:1;
      if(!missing.has(id)||missing.get(id).rank<rank)missing.set(id,{id,scene,rank});
    }
  }
  const names=['테스트·폐기 표기','장면 전체 ID 미수록','장면 일부 ID 미수록'];
  const list=[...missing.values()].map(({id,scene,rank})=>{
    const group=names[rank];counts[group]=(counts[group]||0)+1;
    return {id,scene,group};
  });
  const audit={version:meta.version,refs,unique:list.length,counts,unlinked:videos.filter(x=>!x.films.length&&!x.related).map(x=>x.title),list};
  console.log('Search bytes',sizes,'Missing refs',refs,'IDs',list.length,counts);
  fs.writeFileSync(path.join(out,'scene-audit.json'),JSON.stringify(audit,null,2));
  if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    ['### 번역 데이터 점검',meta.version+' · '+keys.size+'개 ID · 4개 언어 복원 일치',
     '장면에서 참조한 미수록 ID '+list.length+'개 ('+refs+'곳)',
     ...Object.entries(counts).map(([label,count])=>'- '+label+' '+count+'개'),
     '- 영상 대사 미연결 '+audit.unlinked.length+'편',
     '- 상세 내역은 배포 사이트의 data/scene-audit.json에서 확인할 수 있습니다.',''].join('\n\n'));
  if(list.length>715)console.warn('::warning::Review missing scene IDs: '+list.length);
  fs.writeFileSync(path.join(out,'index.json'),JSON.stringify({...meta,packed}));
}
if(process.env.WUWA_BUILD||process.env.GITHUB_ACTIONS==='true')buildAssets(process.env.WUWA_BUILD||'data');
onmessage({data:{chunks:meta.chunks,version:meta.version,latestIndices:[],
  movieGroups:videos.filter(v=>v.films.length>1||v.tail).map(v=>v.films),
  movieTails:videos.filter(v=>v.tail).map(v=>[v.films.at(-1),v.tail])}});
