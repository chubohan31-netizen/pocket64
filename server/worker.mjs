const web='https://chubohan31-netizen.github.io';
const demos=Array.from({length:12},(_,i)=>'s'+(i+1));
const cors={'Access-Control-Allow-Origin':'*','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'};
const json=(data,status=200)=>Response.json(data,{status,headers:cors});
const err=(message,status=400)=>json({error:message},status);
const clean=(v,n)=>typeof v==='string'?v.trim().replace(/[\u0000-\u0009\u000b-\u001f\u202a-\u202e]/g,'').slice(0,n):'';
const sha=async str=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(str))),b=>b.toString(16).padStart(2,'0')).join('');
const valid=id=>typeof id==='string'&&(/^[a-f0-9-]{36}$/.test(id)||demos.includes(id));
const current='SELECT p.*,(SELECT COUNT(*) FROM likes l WHERE l.post=p.id) hearts,(SELECT COUNT(*) FROM comments c WHERE c.post=p.id) replies FROM posts p ';
async function readBody(req){
  const reader=req.body?.getReader(); if(!reader) return;
  const decoder=new TextDecoder();
  let s='', size=0;
  for(;;){const {done,value}=await reader.read(); if(done)break;
    size+=value.length; if(size>1400000){await reader.cancel();return}
    s+=decoder.decode(value,{stream:true});
  }
  try{return JSON.parse(s+decoder.decode())}catch{return null}
}
// Only camera JPEGs re-encoded by a canvas. Reject unavailable or unbounded dimensions.
function photo(url){
  if(typeof url!=='string'||!url.startsWith('data:image/jpeg;base64,/9j/')||url.length>1380000)return;
  let b;try{b=Uint8Array.from(atob(url.slice(23)),x=>x.charCodeAt(0))}catch{return}
  if(b.at(-2)!==255||b.at(-1)!==217)return;
  let i=2;
  while(i+10<b.length&&b[i]===255){
    const m=b[i+1],n=b[i+2]*256+b[i+3];
    if(n<2||i+n+2>b.length||m===225)return;
    if(m===192||m===194){const h=b[i+5]*256+b[i+6],w=b[i+7]*256+b[i+8];if(w>0&&h>0&&w<=1600&&h<=1600)return {b,ratio:w/h};return}
    i+=2+n;
  }
}
export default {async fetch(request,env){
  try{
    const url=new URL(request.url),route=url.pathname.slice(1),query=url.searchParams;
    const {DB,BUCKET}=env,sql=(s,...args)=>DB.prepare(s).bind(...args);
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...cors,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'content-type'}});
    if(!route)return Response.redirect(web+'/pocket64/',302);
    if(request.method==='GET'){
      const id=query.get('id');
      if(route==='photo'&&valid(id)){
        if(!await sql('SELECT id FROM posts WHERE id=?',id).first())return err('已撤下',404);
        const item=await BUCKET.get(id+'.jpg');
        return item?new Response(item.body,{headers:{...cors,'Content-Type':'image/jpeg','Content-Security-Policy':"default-src 'none'; sandbox"}}):err('照片不存在',404);
      }
      if(route==='feed'){
        const before=Number(query.get('before'))||Date.now()+1;
        const who=clean(query.get('author'),40),fav='';const result=await sql(current+'WHERE p.created < ? '+(who?' AND p.author=? ':fav?' AND p.id IN (SELECT post FROM likes WHERE author=?) ':'')+'ORDER BY p.created DESC LIMIT 41',before,...(who||fav?[who||fav]:[])).all();
        const stats=(await DB.prepare("SELECT post, COUNT(*) hearts, (SELECT COUNT(*) FROM comments c WHERE c.post=l.post) replies FROM likes l WHERE post LIKE 's%' GROUP BY post").all()).results;
        return json({items:result.results.slice(0,40),more:result.results.length>40,stats});
      }
      if(route==='detail'&&valid(id)){
        const item=demos.includes(id)?{id,hearts:(await sql('SELECT COUNT(*) n FROM likes WHERE post=?',id).first()).n}:await sql(current+'WHERE p.id=?',id).first();
        if(!item)return err('帖子不存在或已撤下',404);
        return json({item,comments:(await sql('SELECT * FROM comments WHERE post=? ORDER BY created DESC LIMIT 100',id).all()).results});
      }
      return err('找不到内容',404);
    }
    if(request.method!=='POST'||request.headers.get('Origin')!==web)return err('请从口袋车库发布',403);
const a=await readBody(request);
    if(!a)return err('请检查提交内容');
    const now=Date.now(),post=clean(a.post,40);
    if(!['publish','comment','like','unpublish','removeComment','report','signup','login','logout','me','liked','profile','password','close'].includes(route))return err('找不到操作',404);
    const interval=600000;
    const bucket=await sha((request.headers.get('CF-Connecting-IP')||'anonymous')+':'+route+':'+Math.floor(now/interval));
    const quota=await sql('INSERT INTO limits VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET count=count+1 RETURNING count',bucket,now+interval).first();
    if(quota.count>({publish:18,comment:60,report:16,signup:8,login:24,password:12,close:10}[route]||240))return err('操作太频繁，请稍后再试',429);
    if(quota.count===1)await sql('DELETE FROM limits WHERE until<?',now).run();
    const gen=()=>crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');
    const encode=new TextEncoder();
    const derive=async (proof,salt)=>{
      const key=await crypto.subtle.importKey('raw',encode.encode(proof),'PBKDF2',false,['deriveBits']);
      return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:encode.encode(salt),hash:'SHA-256',iterations:100000},key,256));
    };
    const verify=async record=>{
      if(!record||typeof a.proof!=='string'||!/^[a-f0-9]{64}$/.test(a.proof))return false;
      const candidate=await derive(a.proof,record.salt);
      return crypto.subtle.timingSafeEqual(candidate,Uint8Array.from(atob(record.verifier),c=>c.charCodeAt(0)));
    };
    const nickname=clean(a.nick,20),pic=Number.isInteger(a.avatar)&&a.avatar>=0&&a.avatar<12?a.avatar:0;
    const session=async id=>{
      let key=gen();
      await DB.batch([sql('DELETE FROM sessions WHERE expires<=?',now),sql('INSERT INTO sessions VALUES(?,?,?)',await sha(key),id,now+2592000000)]);
      return json({key,user:await sql('SELECT id,login,nick,avatar FROM accounts WHERE id=?',id).first(),liked:(await sql('SELECT post FROM likes WHERE author=?',id).all()).results.map(r=>r.post)});
    };
    if(route==='signup'||route==='login'){
      const login=clean(a.login,64).toLowerCase();
      if(!/^[a-z0-9_\u4e00-\u9fff-]{3,24}$/.test(login)||typeof a.proof!=='string'||!/^[a-f0-9]{64}$/.test(a.proof))return err('请检查用户名和密码');
      const account=await sql('SELECT * FROM accounts WHERE login=?',login).first();
      if(route==='login'){
        if(!await verify(account))return err('用户名或密码不正确',401);
        return session(account.id);
      }
      if(account)return err('用户名已被使用，请换一个');
      const salt=gen(),id=crypto.randomUUID();
      const verifier=btoa(String.fromCharCode(...await derive(a.proof,salt)));
      await sql('INSERT INTO accounts VALUES(?,?,?,?,?,?,?)',id,login,nickname||login.slice(0,20),pic,salt,verifier,now).run();
      return session(id);
    }
    if(typeof a.key!=='string'||!/^[0-9a-f]{64}$/.test(a.key))return err('请先登录',401);
    const token=await sha(a.key);
    const user=await sql('SELECT a.* FROM sessions s JOIN accounts a ON a.id=s.account WHERE s.token=? AND s.expires>?',token,now).first();
    if(!user)return err('登录已过期，请重新登录',401);
    const {id:author,nick,avatar,login}=user;
    if(route==='liked'){const before=Number(a.before)||now+1;const result=await sql(current+'WHERE p.created<? AND p.id IN (SELECT post FROM likes WHERE author=?) ORDER BY p.created DESC LIMIT 41',before,author).all();return json({items:result.results.slice(0,40),more:result.results.length>40})}
    if(route==='me')return json({user:{id:author,nick,avatar,login},liked:(await sql('SELECT post FROM likes WHERE author=?',author).all()).results.map(r=>r.post)});
    if(route==='logout'){await sql('DELETE FROM sessions WHERE token=?',token).run();return json({ok:true})}
    if(route==='profile'){
      if(!nickname)return err('请填写昵称');
      await DB.batch(['accounts','posts','comments'].map(table=>sql('UPDATE '+table+' SET nick=?,avatar=? WHERE '+(table==='accounts'?'id':'author')+'=?',nickname,pic,author)));
      return json({user:{id:author,login,nick:nickname,avatar:pic}});
    }
    if(route==='password'||route==='close'){
      if(!await verify(user))return err('当前密码不正确',403);
      if(route==='password'){
        if(typeof a.next!=='string'||!/^[a-f0-9]{64}$/.test(a.next))return err('请检查新密码');
        const salt=gen(),verifier=btoa(String.fromCharCode(...await derive(a.next,salt)));
        await DB.batch([sql('UPDATE accounts SET salt=?,verifier=? WHERE id=?',salt,verifier,author),sql('DELETE FROM sessions WHERE account=? AND token<>?',author,token)]);
      }else{
        const items=(await sql('SELECT id FROM posts WHERE author=?',author).all()).results;
        await DB.batch([...['comments','likes','reports'].map(table=>sql('DELETE FROM '+table+' WHERE author=? OR post IN (SELECT id FROM posts WHERE author=?)',author,author)),sql('DELETE FROM posts WHERE author=?',author),sql('DELETE FROM sessions WHERE account=?',author),sql('DELETE FROM accounts WHERE id=?',author)]);
        for(let i=0;i<items.length;i+=100)await BUCKET.delete(items.slice(i,i+100).map(r=>r.id+'.jpg'));
      }
      return json({ok:true});
    }
    if(route==='publish'){
      const title=clean(a.title,60), model=clean(a.model,56),brand=clean(a.brand,36),category=clean(a.category,10),caption=clean(a.caption,600),shape=a.shape,paint=a.paint;
      if(!title||!model||!['sport','sedan','suv','mini'].includes(shape)||!/^#[a-f0-9]{6}$/i.test(paint)||!['跑车','日系','越野','经典','赛车','改装','其他'].includes(category))return err('请检查车型和标题');
      const img=photo(a.image);if(!img)return err('图片无法读取，请换一张照片');
      const id=crypto.randomUUID();
      await BUCKET.put(id+'.jpg',img.b,{httpMetadata:{contentType:'image/jpeg'}});
      try{await sql('INSERT INTO posts VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',id,author,nick,avatar,title,model,brand,category,caption,shape,paint,img.ratio,now).run()}
      catch(e){await BUCKET.delete(id+'.jpg');throw e}
      return json({item:await sql(current+'WHERE p.id=?',id).first()});
    }
    if(!valid(post))return err('无效帖子');
    const found=demos.includes(post)?{author:''}:await sql('SELECT author FROM posts WHERE id=?',post).first();
    if(!found)return err('帖子已撤下',404);
    if(route==='unpublish'){
      if(found.author!==author)return err('请用发布时的设备撤下',403);
      await DB.batch(['DELETE FROM posts WHERE id=?','DELETE FROM likes WHERE post=?','DELETE FROM comments WHERE post=?','DELETE FROM reports WHERE post=?'].map(s=>sql(s,post)));
      await BUCKET.delete(post+'.jpg');return json({ok:true});
    }
    if(route==='like'){
      await sql(a.on===true?'INSERT OR IGNORE INTO likes VALUES(?,?)':'DELETE FROM likes WHERE post=? AND author=?',post,author).run();
      return json({hearts:(await sql('SELECT COUNT(*) n FROM likes WHERE post=?',post).first()).n});
    }
    if(route==='comment'){
      const body=clean(a.body,220);if(!body)return err('先写点什么吧');
      const id=crypto.randomUUID();
      await sql('INSERT INTO comments VALUES(?,?,?,?,?,?,?)',id,post,author,nick,avatar,body,now).run();
      return json({id,post,author,nick,avatar,body,created:now});
    }
    if(route==='removeComment'){
      const res=await sql('DELETE FROM comments WHERE id=? AND post=? AND (author=? OR ?=?)',clean(a.id,40),post,author,found.author,author).run();
      return res.meta.changes?json({ok:true}):err('无法删除',403);
    }
    if(route==='report'){await sql('INSERT OR IGNORE INTO reports VALUES(?,?,?)',post,author,now).run();return json({ok:true})}
    return err('无效请求');
  }catch{return err('大厅暂时无法连接，请稍后重试',503)}
}};


