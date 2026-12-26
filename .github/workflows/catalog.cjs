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
        assert.deepEqual(scene.lines.map(l=>l.key),keys,q);
        assert.deepEqual(scene.lines[i].names,lines[i].names,hit.row[0]);
      }
    }
    total+=lines.length;
  }
  for(const id of ['Character_ChangLi_58_2','MAIN_YHX_94_1','MAIN_YHX_125_1','MAIN_YHX_125_2'])assert(verified.has(id),id);
  assert(total>=1004,'Check for lost cutscene lines');
  console.log(ids.size,'videos,',total,'directly linked lines');
  finished=true;
}
onmessage({data:{chunks:meta.chunks,version:meta.version,latestIndices:[],
  movieGroups:videos.filter(v=>v.films.length>1||v.tail).map(v=>v.films),
  movieTails:videos.filter(v=>v.tail).map(v=>[v.films.at(-1),v.tail])}});
