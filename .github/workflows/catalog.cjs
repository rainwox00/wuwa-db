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
function verify(msg){
  assert(!msg.error,msg.error);
  assert(msg.storyReady,'Update the story index for this DB version');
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
  finished=true;
}
onmessage({data:{chunks:meta.chunks,version:meta.version,latestIndices:[],
  movieGroups:videos.filter(v=>v.films.length>1||v.tail).map(v=>v.films),
  movieTails:videos.filter(v=>v.tail).map(v=>[v.films.at(-1),v.tail])}});
