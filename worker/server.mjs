const defaultSettings = {title:"신안 특산물 디지털북", subtitle:"1004섬 알림이", groups:["바다에서 만난 특산물","갯벌에서 만난 특산물","섬에서 만난 특산물"], map:""};
const demo = {settings:defaultSettings, works:[
  {id:"fish", title:"병어", group:defaultSettings.groups[0], description:"은빛 병어의 생김새를 살펴보고, 신안 바다를 소개하는 홍보 문구를 읽어 보세요.", slides:[{image:"/demo-pomfret.webp",alt:"바닷속 은빛 병어를 그린 수채화",caption:"납작하고 반짝이는 병어를 만나 보세요."},{image:"/map.webp",alt:"신안 여러 섬이 표시된 지도",caption:"섬과 바다가 어우러진 신안의 특산물을 찾아보세요."}], reviews:["은빛 몸이 물속에서 반짝이는 장면이 가장 기억에 남았어요.","병어의 몸이 옆으로 납작하다는 것을 새로 알았어요.","병어가 신안의 어느 바다에서 잡히는지 지도에 표시하면 더 좋겠어요."], marker:{x:37,y:54,label:"병어"}, media:""},
  {id:"octopus", title:"낙지", group:defaultSettings.groups[1], description:"갯벌에서 만난 낙지를 소개하는 작품 자리예요.", marker:{x:75,y:57,label:"낙지"}, media:""},
  {id:"salt", title:"천일염", group:defaultSettings.groups[2], description:"신안의 염전과 천일염을 소개하는 작품 자리예요.", marker:{x:70,y:33,label:"천일염"}, media:""}
]};
const json = (value,status=200) => Response.json(value,{status,headers:{"Cache-Control":"no-store"}});
const failure = (message,status=400) => json({error:message},status);
const token = () => crypto.randomUUID().replaceAll("-","");
const digest = async value => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))), b=>b.toString(16).padStart(2,"0")).join("");
const trim = (v,n) => typeof v==="string" ? v.trim().slice(0,n) : "";
const idPattern = /^[a-f0-9]{32}$/;
const supported = new Set(["image/png","image/jpeg","image/webp","video/mp4","video/webm","application/pdf"]);
const classHandle = value => trim(value,100).toLowerCase();
const validHandle = /^[a-z0-9][a-z0-9-]{3,31}$/;
const validPassword = value => typeof value==="string"&&value.length>=8&&value.length<=128;
const strongPassword=value=>validPassword(value)&&/[A-Za-z]/.test(value)&&/[0-9]/.test(value)&&!/^(.{1,4})\1+$/is.test(value)&&!/^(password|qwerty|abcd)[0-9]+$/i.test(value);
const passwordHint="교사 비밀번호는 영문과 숫자를 섞어 8~128자로 입력해 주세요. 반복되는 조합은 사용할 수 없어요.";
const studentName=value=>trim(value,24).normalize("NFC");
async function derivePassword(password,salt){
  const encoder=new TextEncoder();
  const key=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveBits"]);
  const bits=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:encoder.encode(salt),iterations:100000},key,256);
  return Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,"0")).join("");
}
const teacherProfile=data=>[trim(data.school,80),trim(data.classroom,50),trim(data.role,30)];
const teacherCookie=(book,value,age)=>"teacher_session="+value+"; Path=/api/"+book+"/; Max-Age="+age+"; Secure; HttpOnly; SameSite=Strict";
async function classCodeCipher(env,book,value,decrypt=false){
  const encoder=new TextEncoder();
  if(!env.SITE_SETUP_KEY)throw Error("Class code key is missing");
  const key=await crypto.subtle.importKey("raw",await crypto.subtle.digest("SHA-256",encoder.encode("1004-class-code:"+env.SITE_SETUP_KEY)),"AES-GCM",false,[decrypt?"decrypt":"encrypt"]);
  const iv=decrypt?Uint8Array.from(atob(value.slice(0,16)),c=>c.charCodeAt(0)):crypto.getRandomValues(new Uint8Array(12));
  const options={name:"AES-GCM",iv,additionalData:encoder.encode(book)};
  if(decrypt)return new TextDecoder().decode(await crypto.subtle.decrypt(options,key,Uint8Array.from(atob(value.slice(16)),c=>c.charCodeAt(0))));
  const payload=new Uint8Array(await crypto.subtle.encrypt(options,key,encoder.encode(value)));
  return btoa(String.fromCharCode(...iv))+btoa(String.fromCharCode(...payload));
}
const templates=["classic","scrapbook","gallery","notebook"];
const stickerKinds=["shell","fish","wave","boat","star","compass","camera","leaf","sun","crab","anchor","island"];
function cleanDesign(input,student=false){
  const template=templates.includes(input?.template)?input.template:student?"":"classic";
  const validPoint=p=>Number.isFinite(p)&&p>=5&&p<=95;
  const stickers=Array.isArray(input?.stickers)?input.stickers.filter(s=>
    stickerKinds.includes(s?.kind)&&(student?s.page==="works":["cover","works"].includes(s.page))&&validPoint(s.x)&&validPoint(s.y)
  ).slice(0,16).map(({kind,page,x,y})=>({kind,page,x,y})):[];
  return {template,stickers};
}
const MiB = 1024 * 1024;
const videoLimit = 70 * MiB;
const attachmentLimit = 25 * MiB;
async function storeUpload(bucket,key,body,limit){
  const reader=body.getReader();
  const partSize=8*MiB;
  const buffer=new Uint8Array(partSize);
  const parts=[];
  let upload, filled=0, total=0, complete=false;
  async function flushPart(){
    upload ??= await bucket.createMultipartUpload(key);
    parts.push(await upload.uploadPart(parts.length+1,buffer.subarray(0,filled)));
    filled=0;
  }
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.length;
      if(total>limit)return "large";
      for(let offset=0;offset<value.length;){
        if(filled===partSize)await flushPart();
        const size=Math.min(partSize-filled,value.length-offset);
        buffer.set(value.subarray(offset,offset+size),filled);
        offset+=size;
        filled+=size;
      }
    }
    if(!total)return "empty";
    if(upload){
      if(filled)await flushPart();
      await upload.complete(parts);
    }else{
      await bucket.put(key,buffer.subarray(0,filled));
    }
    complete=true;
    return "stored";
  }finally{
    if(!complete){
      await reader.cancel().catch(()=>{});
      if(upload)await upload.abort().catch(()=>{});
    }
    reader.releaseLock();
  }
}
const blankWork = () => ({title:"",group:"",description:"",media:"",marker:null});
const read = value=>JSON.parse(value);
function bytesRange(header,size){
  if(!header)return null;
  const value=header.match(/^bytes=(\d*)-(\d*)$/);
  if(!value||(!value[1]&&!value[2]))return false;
  const start=value[1]?Number(value[1]):Math.max(0,size-Number(value[2]));
  const end=value[1]&&value[2]?Math.min(size-1,Number(value[2])):size-1;
  return start<=end&&start<size ? {offset:start,length:end-start+1} : false;
}
function studentQr(address){
  const cache=new Map();
  function require(name){
    if(cache.has(name))return cache.get(name).exports;
    const module={exports:{}};
    cache.set(name,module);
    qrModules[name](module,require);
    return module.exports;
  }
  const QRCode=require("./index"), level=require("./QRErrorCorrectLevel");
  const qr=new QRCode(-1,level.M);
  qr.addData(address);qr.make();
  const count=qr.getModuleCount(), size=count+8;
  const cells=[];
  for(let y=0;y<count;y++)for(let x=0;x<count;x++)if(qr.isDark(y,x))cells.push("M"+(x+4)+" "+(y+4)+"h1v1h-1z");
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+size+' '+size+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="'+cells.join("")+'"/></svg>';
}
export default {async fetch(req,env){
  const url=new URL(req.url);
  const path=url.pathname;
  const template=url.hostname===env.DISTRIBUTION_HOST;
  if(template&&path==="/copy-package.zip"&&req.method==="GET"){
    return new Response(Uint8Array.from(atob(sourceArchive),c=>c.charCodeAt(0)),{headers:{
      "Content-Type":"application/zip","Content-Disposition":'attachment; filename="1004-island-book.zip"'
    }});
  }
  const qr=/^\/student-qr\/([a-f0-9]{32})$/.exec(path);
  if(qr&&req.method==="GET")return new Response(studentQr(url.origin+"/student/"+qr[1]),{headers:{"Content-Type":"image/svg+xml","Cache-Control":"public, max-age=3600"}});
  const image=path==="/watercolor.webp"?artBytes:path==="/map.webp"?mapBytes:
    path==="/demo-pomfret.webp"?demoArtBytes:Object.hasOwn(coverBytes,path)?coverBytes[path]:null;
  if(image){
    const a=image;
    return new Response(Uint8Array.from(atob(a),c=>c.charCodeAt(0)),{headers:{"Content-Type":"image/webp","Cache-Control":"public, max-age=3600"}});
  }
  if(!path.startsWith("/api/")){
    const route=/^\/(read|student|edit|manage)\/(demo|[a-f0-9]{32})$/.exec(path);
    let missing=path!=="/"&&!route;
    if(route&&route[2]!=="demo"){
      const exists=await env.DB.prepare("SELECT 1 FROM books WHERE id=?").bind(route[2]).first();
      missing=!exists;
    }
    return new Response(missing?page.replace('<body>','<body data-missing="true">'):page,{status:missing?404:200,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"}});
  }
  const query=(sql,...params)=>env.DB.prepare(sql).bind(...params);
  const method=req.method;
  if(method!=="GET"&&req.headers.get("Origin")!==url.origin)return failure("같은 사이트에서 다시 시도해 주세요.",403);
  try{
    const [, ,bookId,action,resource,commentId]=path.split("/");
    if(bookId==="demo"&&method==="GET"&&action==="read")return json(demo);
    if(bookId==="setup-status"&&method==="GET"){
      if(template){
        const identity=req.headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
        return json({distribution:true,signedIn:!!identity,owner:!!identity&&await digest(identity)===env.DISTRIBUTION_OWNER_HASH});
      }
      const owner=await query("SELECT 1 FROM site_owner WHERE singleton=1").first();
      return json({configured:!!owner,ready:typeof env.SITE_SETUP_KEY==="string"&&env.SITE_SETUP_KEY.length>=24});
    }
    if(bookId==="create"&&method==="POST"){
      if(template)return failure("교사용 배포본은 사본에서 학급을 만들 수 있어요.",403);
      if(typeof env.SITE_SETUP_KEY!=="string"||env.SITE_SETUP_KEY.length<24)return failure("사이트 설정에서 초기 설정 키를 저장한 뒤 다시 배포해 주세요.",403);
      const data=await req.json();
      if(typeof data.setupKey!=="string"||data.setupKey.length>256||await digest(data.setupKey)!==await digest(env.SITE_SETUP_KEY))return failure("초기 설정 키를 확인해 주세요.",403);
      const title=trim(data.title,80), handle=classHandle(data.handle);
      if(!title)return failure("책 제목을 입력해 주세요.");
      if(!validHandle.test(handle))return failure("교사 아이디는 영문·숫자·하이픈 4~32자로 입력해 주세요.");
      if(!strongPassword(data.password))return failure(passwordHint);
      const id=token(), salt=token(), ownerSecret=await digest(token());
      try{
        await env.DB.batch([
          query("INSERT INTO site_owner VALUES(1)"),
          query("INSERT INTO books(id,secret,draft) VALUES (?,?,?)",id,ownerSecret,JSON.stringify({...defaultSettings,title,subtitle:"우리 학급 작품집",visibility:"class"})),
          query("INSERT INTO class_login(handle,book,salt,verifier,status,activity) VALUES (?,?,?,?,'active',?)",handle,id,salt,await derivePassword(data.password,salt),Date.now())
        ]);
      }catch(error){
        if(await query("SELECT 1 FROM site_owner WHERE singleton=1").first())return failure("이미 초기 설정을 마쳤어요. 선생님 로그인으로 들어가 주세요.",409);
        throw error;
      }
      return json({created:true},201);
    }
    if(bookId==="login"&&method==="POST"){
      const data=await req.json();
      const handle=classHandle(data.handle), now=Date.now();
      if(!validHandle.test(handle)||!validPassword(data.password))return failure("교사 아이디 또는 비밀번호를 확인해 주세요.",401);
      const login=await query(
        "UPDATE class_login SET attempts=CASE WHEN window_until<=? THEN 1 ELSE attempts+1 END, window_until=CASE WHEN window_until<=? THEN ? ELSE window_until END WHERE handle=? AND (window_until<=? OR attempts<10) RETURNING *",
        now,now,now+15*60*1000,handle,now
      ).first();
      if(!login){
        const exists=await query("SELECT handle FROM class_login WHERE handle=?",handle).first();
        return exists?failure("로그인 시도가 많아요. 15분 뒤 다시 시도해 주세요.",429):failure("교사 아이디 또는 비밀번호를 확인해 주세요.",401);
      }
      if(await derivePassword(data.password,login.salt)!==login.verifier)return failure("교사 아이디 또는 비밀번호를 확인해 주세요.",401);
      if(login.status!=="active")return failure(login.status==="pending"?"총괄 관리자 승인 대기 중이에요.":"사용이 종료된 계정이에요.",403);
      const secret=token(), hash=await digest(secret);
      await env.DB.batch([
        query("UPDATE class_login SET attempts=0, window_until=0,activity=? WHERE handle=?",now,handle),
        query("DELETE FROM class_sessions WHERE book=? AND expires<=?",login.book,now),
        query("INSERT INTO class_sessions VALUES (?,?,?)",hash,login.book,now+30*24*60*60*1000)
      ]);
      const response=json({id:login.book,passwordUpdateSuggested:!strongPassword(data.password)});
    response.headers.set("Set-Cookie",teacherCookie(login.book,secret,30*86400));
    return response;
    }
    if(!idPattern.test(bookId||""))return failure("책을 찾을 수 없어요.",404);
    const book=await query("SELECT * FROM books WHERE id=?",bookId).first();
    if(!book)return failure("책을 찾을 수 없어요.",404);
    const secret=req.headers.get("Authorization")?.replace(/^Bearer /,"")||"";
    const hash=idPattern.test(secret)?await digest(secret):"";
    const cookies=new Map((req.headers.get("Cookie")||"").split(/;\s*/).map(value=>value.split("=",2)));
    const session=cookies.get("teacher_session");
    const teacherHash=idPattern.test(session||"")?await digest(session):"";
    const teacherSession=teacherHash&&await query("SELECT 1 FROM class_sessions WHERE secret=? AND book=? AND expires>?",teacherHash,bookId,Date.now()).first();
    const teacherAccount=teacherSession?await query("SELECT status,activity FROM class_login WHERE book=?",bookId).first():null;
    const teacher=teacherAccount?.status==="active"&&req.headers.get("X-Student-Mode")!=="1";
    if(teacher&&teacherAccount&&Date.now()-(teacherAccount.activity??0)>=3600000){
      await query("UPDATE class_login SET activity=? WHERE book=? AND status='active'",Date.now(),bookId).run();
    }
    const access=await query("SELECT salt, verifier, roster, reveal FROM student_access WHERE book=?",bookId).first();
    const cookie=cookies.get("student_book");
    const studentCookie=(name,value,age=31536000)=>name+"="+value+"; Path=/api/"+bookId+"/; Max-Age="+age+"; Secure; HttpOnly; SameSite=Strict";
    const sessionHash=cookie&&idPattern.test(cookie)&&access?await digest(cookie):"";
    const now=Date.now();
    const sessionMember=sessionHash?(
      await query("SELECT m.id,m.name FROM student_sessions s JOIN student_members m ON m.book=s.book AND m.id=s.member WHERE s.book=? AND s.secret=? AND s.expires>? AND m.blocked=0",bookId,sessionHash,now).first()
      ?? await query("SELECT id,name FROM student_members WHERE book=? AND secret=? AND blocked=0",bookId,sessionHash).first()
    ):null;
    const member=sessionMember&&(access.roster===null||read(access.roster).includes(sessionMember.name))?sessionMember:null;
    if(action==="student-logout"&&method==="POST"){
      if(sessionHash)await query("DELETE FROM student_sessions WHERE book=? AND secret=?",bookId,sessionHash).run();
      const response=json({ok:true});
      if(member)response.headers.append("Set-Cookie",studentCookie("student_saved_"+member.id,"",0));
      response.headers.append("Set-Cookie",studentCookie("student_book","",0));
      return response;
    }
    if(action==="join"&&method==="POST"){
      if(!access)return failure("선생님이 학급 코드를 설정한 뒤 들어올 수 있어요.",403);
      const data=await req.json();
      const name=studentName(data.name);
      const code=trim(data.code,40);
      if(!name)return failure("이름과 학급 코드를 확인해 주세요.",403);
      const source=await digest(req.headers.get("CF-Connecting-IP")||"unknown");
      const attempt=await query(
        "INSERT INTO student_entry_attempts VALUES(?,?,1,?) ON CONFLICT(book,source) DO UPDATE SET attempts=CASE WHEN expires<=? THEN 1 ELSE attempts+1 END, expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END WHERE expires<=? OR attempts<20 RETURNING attempts",
        bookId,source,now+10*60000,now,now,now
      ).first();
      if(!attempt)return failure("입장 시도가 많아요. 10분 뒤 다시 시도해 주세요.",429);
      if(code.length<6||await derivePassword(code,access.salt)!==access.verifier)return failure("이름과 학급 코드를 확인해 주세요.",403);
      await query("UPDATE student_entry_attempts SET attempts=max(0,attempts-1) WHERE book=? AND source=?",bookId,source).run();
      if(access.roster!==null&&!read(access.roster).includes(name))return failure("입장 명단에 없는 이름이에요. 선생님께 확인해 주세요.",403);
      if(!access.reveal&&env.SITE_SETUP_KEY){
        await query("UPDATE student_access SET reveal=? WHERE book=? AND verifier=? AND reveal IS NULL",await classCodeCipher(env,bookId,code),bookId,access.verifier).run();
      }
      if(member){
        if(member.name!==name)return failure("이 브라우저는 이미 "+member.name+" 이름으로 연결되어 있어요.",409);
        return json({name});
      }
      const id=token();
      const created=await query("INSERT OR IGNORE INTO student_members(book,id,name,secret) VALUES(?,?,?,?)",bookId,id,name,await digest(token())).run();
      const account=await query("SELECT id,blocked FROM student_members WHERE book=? AND name=?",bookId,name).first();
      if(!account)return failure("학생 정보를 불러오지 못했어요. 다시 시도해 주세요.",503);
      if(account.blocked)return failure("이 이름으로는 현재 입장할 수 없어요. 선생님께 확인해 주세요.",403);
      const studentSecret=token();
      await env.DB.batch([
        query("DELETE FROM student_sessions WHERE book=? AND member=? AND expires<=?",bookId,account.id,now),
        query("INSERT INTO student_sessions VALUES(?,?,?,?)",bookId,await digest(studentSecret),account.id,now+31536000000)
      ]);
      const response=json({name},created.meta.changes?201:200);
      response.headers.set("Set-Cookie",studentCookie("student_book",studentSecret));
      return response;
    }
    if(action==="current-class-code"&&method==="GET"&&teacher){
      return json({code:access?.reveal?await classCodeCipher(env,bookId,access.reveal,true):null});
    }
    if(action==="student-access"&&method==="PUT"&&teacher){
      const data=await req.json(), code=typeof data.code==="string"?data.code.trim():"";
      if(code.length<6||code.length>40)return failure("학급 코드는 6~40자로 입력해 주세요.");
      const salt=token();
      await env.DB.batch([
        query("INSERT INTO student_access(book,salt,verifier,reveal) VALUES(?,?,?,?) ON CONFLICT(book) DO UPDATE SET salt=excluded.salt, verifier=excluded.verifier, reveal=excluded.reveal",bookId,salt,await derivePassword(code,salt),await classCodeCipher(env,bookId,code)),
        query("DELETE FROM student_sessions WHERE book=?",bookId),
        query("UPDATE student_members SET secret=lower(hex(randomblob(32))) WHERE book=?",bookId),
        query("DELETE FROM student_entry_attempts WHERE book=?",bookId)
      ]);
      return json({ok:true});
    }
    let mine=hash&&!teacher?await query("SELECT * FROM works WHERE book=? AND secret=?",bookId,hash).first():null;
    if(!hash&&member&&["draft","upload","work","media","attachment","submit-work"].includes(action)){
      if(action==="draft"&&method==="GET"){
        await query("INSERT OR IGNORE INTO works(book,id,secret,draft) SELECT ?,?,?,? WHERE (SELECT count(*) FROM works WHERE book=?)<40",bookId,member.id,"",JSON.stringify(blankWork()),bookId).run();
      }
      mine=await query("SELECT * FROM works WHERE book=? AND id=?",bookId,member.id).first();
      if(!mine&&action==="draft")return failure("한 권에 작품을 최대 40개까지 만들 수 있어요.",409);
    }
    const list=()=>query("SELECT id,draft,live,COALESCE(display_order,rowid) AS position FROM works WHERE book=? ORDER BY position,rowid",bookId).all();
    const classOnly=read(book.draft).visibility==="class";
    if(classOnly&&!member&&!teacher&&["read","likes","published-comments","media"].includes(action)){
      return failure("이 책은 학급에서만 볼 수 있어요.",403);
    }
    if((action==="read"||action==="student")&&method==="GET"){
      if(action==="student"&&!member)return access?json({joinRequired:true}):failure("선생님이 학급 코드를 설정한 뒤 들어올 수 있어요.",403);
      const view={studentName:action==="student"?member.name:""};
      if(!book.live){
        const settings=read(book.draft);
        return json({...view,settings:{...settings,map:""},works:[],preview:true});
      }
      const {results}=await list();
      return json({...view,settings:{...read(book.live),groups:read(book.draft).groups},works:results.filter(w=>w.live).map(w=>({...(({workflow,teacherNote,...data})=>data)(read(w.live)),id:w.id}))});
    }
    if(action==="likes"&&resource&&(method==="GET"||method==="PUT")){
      const work=book.live&&await query("SELECT live FROM works WHERE book=? AND id=? AND live IS NOT NULL",bookId,resource).first();
      if(!work||!read(work.live).mime?.startsWith("video/"))return failure("게시된 영상을 찾을 수 없어요.",404);
      const existing=cookies.get("book_visitor");
      const known=idPattern.test(existing||"");
      if(method==="PUT"&&!known)return failure("영상을 다시 열고 좋아요를 눌러 주세요.",409);
      const visitorToken=known?existing:token();
      const visitor=await digest(visitorToken);
      if(method==="PUT"){
        const body=await req.json();
        if(typeof body.liked!=="boolean")return failure("좋아요 상태를 확인해 주세요.");
        if(body.liked)await query("INSERT OR IGNORE INTO work_likes SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM works WHERE book=? AND id=? AND live IS NOT NULL)",bookId,resource,visitor,bookId,resource).run();
        else await query("DELETE FROM work_likes WHERE book=? AND work=? AND visitor=?",bookId,resource,visitor).run();
      }
      const state=await query("SELECT count(*) AS count, coalesce(max(visitor=?),0) AS liked FROM work_likes WHERE book=? AND work=?",visitor,bookId,resource).first();
      const response=json({count:state.count,liked:!!state.liked});
      if(!known)response.headers.append("Set-Cookie",studentCookie("book_visitor",visitorToken));
      return response;
    }
    if(action==="published-comments"&&resource&&method==="GET"&&book.live){
      const {results}=await query(
        "SELECT body FROM comments WHERE book=? AND work=? AND EXISTS (SELECT 1 FROM works WHERE book=? AND id=? AND live IS NOT NULL) ORDER BY created DESC LIMIT 80",
        bookId,resource,bookId,resource
      ).all();
      if(!results.length)return json([]);
      const {results:names}=await query(
        "SELECT name FROM student_members WHERE book=? UNION SELECT author FROM comments WHERE book=?",
        bookId,bookId
      ).all();
      const knownNames=names.map(row=>row.name).filter(Boolean).sort((a,b)=>b.length-a.length);
      return json(results.map(({body})=>({
        body:knownNames.reduce((text,name)=>text.replaceAll(name,"[이름 숨김]"),body)
      })));
    }
    if(action==="comments"&&resource&&(book.live||(teacher&&method==="GET"))){
      if(access&&!member&&!teacher)return failure("먼저 학급 코드로 들어와 주세요.",403);
      const open=await query("SELECT id FROM works WHERE book=? AND id=?"+(teacher&&method==="GET"?"":" AND live IS NOT NULL"),bookId,resource).first();
      if(!open)return failure("게시된 작품을 찾을 수 없어요.",404);
      const ownership="(member=? OR (member IS NULL AND author=?))";
      if(method==="GET"){
        if(!member&&!teacher)return failure("먼저 학급 코드로 들어와 주세요.",403);
        const {results}=await query(`SELECT id,author,body,CASE WHEN ${ownership} THEN 1 ELSE 0 END AS mine FROM comments WHERE book=? AND work=? ORDER BY created DESC LIMIT 80`,member?.id??null,member?.name??null,bookId,resource).all();
        return json(results);
      }
      if(commentId&&(method==="PUT"||method==="DELETE")){
        if(!member)return failure("감상평을 작성한 학생만 수정할 수 있어요.",403);
        let result;
        if(method==="PUT"){
          const body=trim((await req.json()).body,500);
          if(!body)return failure("감상평을 입력해 주세요.");
          result=await query(`UPDATE comments SET body=?,member=? WHERE book=? AND work=? AND id=? AND ${ownership}`,body,member.id,bookId,resource,commentId,member.id,member.name).run();
        }else{
          result=await query(`DELETE FROM comments WHERE book=? AND work=? AND id=? AND ${ownership}`,bookId,resource,commentId,member.id,member.name).run();
        }
        return result.meta.changes?json({ok:true}):failure("내가 작성한 감상평을 찾을 수 없어요.",404);
      }
      if(method==="POST"){
        const data=await req.json(), author=member?.name||trim(data.author,24), body=trim(data.body,500);
        if(access&&!member)return failure("학생으로 들어온 뒤 감상평을 남겨 주세요.",403);
        if(!author||!body)return failure("이름과 감상평을 입력해 주세요.");
        const count=await query("SELECT count(*) AS n FROM comments WHERE book=? AND work=?",bookId,resource).first();
        if(count.n>=80)return failure("이 작품의 감상평이 가득 찼어요.");
        const id=token();
        await query("INSERT INTO comments(book,work,id,author,body,created,member) VALUES(?,?,?,?,?,?,?)",bookId,resource,id,author,body,Date.now(),member?.id||null).run();
        return json({id,author,body},201);
      }
    }
    if(action==="media"&&resource&&method==="GET"){

      const asset=await query("SELECT * FROM assets WHERE book=? AND id=?",bookId,resource).first();
      if(!asset)return failure("첨부를 찾을 수 없어요.",404);
      const liveMap=book.live&&read(book.live).map===resource;
      const cover=asset.owner==="cover"&&read(book.live||book.draft).design?.cover===resource;
      const studentMap=mine&&read(book.draft).map===resource;
      const liveWork=book.live&&await query("SELECT id FROM works WHERE book=? AND json_extract(live,'$.media')=?",bookId,resource).first();
      if(!teacher&&mine?.id!==asset.owner&&!liveMap&&!studentMap&&!liveWork&&!cover)return failure("게시된 첨부를 찾을 수 없어요.",404);
      const objectKey=bookId+"/"+resource;
      const h=await env.BUCKET.head(objectKey);
      if(!h)return failure("첨부를 찾을 수 없어요.",404);
      const range=bytesRange(req.headers.get("Range"),h.size);
      if(range===false)return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+h.size}});
      const file=await env.BUCKET.get(objectKey,range?{range}:undefined);
      if(!file)return failure("첨부를 찾을 수 없어요.",404);
      const headers={"Content-Type":asset.mime,"Content-Length":String(range?range.length:h.size),"Accept-Ranges":"bytes","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
      if(range)headers["Content-Range"]="bytes "+range.offset+"-"+(range.offset+range.length-1)+"/"+h.size;
      return new Response(file.body,{status:range?206:200,headers});
    }
    if(!teacher&&!mine)return failure("교사 관리 링크 또는 학생 편집 코드를 확인해 주세요.",403);
    if(action==="teacher-marker"&&method==="PUT"&&teacher){
      const {id,x,y}=await req.json();
      if(!idPattern.test(id||"")||!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>100||y<0||y>100)return failure("지도 위치를 다시 선택해 주세요.");
      const result=await query(
        "UPDATE works SET draft=json_set(draft,'$.marker',json_set(COALESCE(json_extract(draft,'$.marker'),json_extract(live,'$.marker')),'$.x',?,'$.y',?)), live=CASE WHEN live IS NOT NULL THEN json_set(live,'$.marker',json_set(COALESCE(NULLIF(json_extract(live,'$.marker'),'null'),json_extract(draft,'$.marker')),'$.x',?,'$.y',?)) END WHERE book=? AND id=? AND (json_type(draft,'$.marker')='object' OR json_type(live,'$.marker')='object')",
        x,y,x,y,bookId,id
      ).run();
      return result.meta.changes?json({ok:true}):failure("이 작품의 저장된 마커를 찾을 수 없어요.",404);
    }
    if(action==="teacher-order"&&method==="PUT"&&teacher){
      const {id,group,before=null,published}=await req.json();
      if(!idPattern.test(id||"")||typeof published!=="boolean"||(before!==null&&!idPattern.test(before))||!read(book.draft).groups.includes(group)){
        return failure("옮길 작품과 분류를 확인해 주세요.");
      }
      const {results}=await list();
      const current=results.find(w=>w.id===id&&Boolean(w.live)===published);
      if(!current)return failure("목록이 바뀌었어요. 차례를 다시 열어 주세요.",409);
      if(before===id)return json({ok:true});
      const ordered=results.filter(w=>w!==current);
      const matches=w=>Boolean(w.live)===published&&read(w.live||w.draft).group===group;
      const index=before===null?ordered.findLastIndex(matches)+1:ordered.findIndex(w=>w.id===before&&matches(w));
      if(index<0)return failure("목록이 바뀌었어요. 차례를 다시 열어 주세요.",409);
      ordered.splice(index,0,current);
      await env.DB.batch(ordered.map((work,i)=>work===current?
        query("UPDATE works SET display_order=?, draft=json_set(draft,'$.group',?), live=CASE WHEN live IS NULL THEN NULL ELSE json_set(live,'$.group',?) END WHERE book=? AND id=?",i-ordered.length,group,group,bookId,work.id):
        query("UPDATE works SET display_order=? WHERE book=? AND id=?",i-ordered.length,bookId,work.id)
      ));
      return json({ok:true});
    }
    if(action==="remove-student"&&method==="POST"&&teacher){
      const {id}=await req.json();
      if(!idPattern.test(id||""))return failure("학생을 확인해 주세요.");
      await env.DB.batch([
        query("UPDATE student_members SET blocked=2 WHERE book=? AND id=?",bookId,id),
        query("DELETE FROM student_sessions WHERE book=? AND member=?",bookId,id)
      ]);
      return json({ok:true});
    }
    if(action==="submit-work"&&method==="POST"&&mine){
      const result=await query("UPDATE works SET draft=json_set(draft,'$.workflow','submitted') WHERE book=? AND id=? AND json_extract(draft,'$.title')<>'' AND json_extract(draft,'$.group')<>'' AND json_extract(draft,'$.media')<>''",bookId,mine.id).run();
      return result.meta.changes?json({ok:true}):failure("작품 이름과 분류를 저장하고 파일을 올려 주세요.");
    }
    if(action==="revision"&&method==="POST"&&teacher){
      const body=await req.json(), note=trim(body.note,300);
      if(!idPattern.test(body.id||"")||!note)return failure("보완 의견을 입력해 주세요.");
      const result=await query("UPDATE works SET draft=json_set(draft,'$.workflow','revision','$.teacherNote',?) WHERE book=? AND id=?",note,bookId,body.id).run();
      return result.meta.changes?json({ok:true}):failure("작품을 찾을 수 없어요.",404);
    }
    if(action==="unpublish"&&method==="POST"&&teacher){
      const {id}=await req.json();
      if(!idPattern.test(id||""))return failure("작품을 확인해 주세요.");
      const result=await query("UPDATE works SET live=NULL,draft=json_set(draft,'$.workflow',COALESCE(NULLIF(json_extract(draft,'$.workflow'),'published'),'draft')) WHERE book=? AND id=? AND live IS NOT NULL",bookId,id).run();
      return result.meta.changes?json({ok:true}):failure("게시된 작품을 찾을 수 없어요.",404);
    }
    if(action==="entry-roster"&&method==="PUT"&&teacher){
      if(!access)return failure("먼저 학급 코드를 설정해 주세요.");
      const {restricted,names}=await req.json();
      if(typeof restricted!=="boolean"||!Array.isArray(names)||names.length>100)return failure("입장 명단을 확인해 주세요.");
      const roster=[...new Set(names.map(studentName).filter(Boolean))];
      if(restricted&&!roster.length)return failure("입장을 허용할 이름을 한 명 이상 적어 주세요.");
      await query("UPDATE student_access SET roster=? WHERE book=?",restricted?JSON.stringify(roster):null,bookId).run();
      return json({ok:true});
    }
    if(action==="student-status"&&method==="PUT"&&teacher){
      const {id,blocked}=await req.json();
      if(!idPattern.test(id||"")||typeof blocked!=="boolean")return failure("학생 정보를 확인해 주세요.");
      const operations=[query("UPDATE student_members SET blocked=? WHERE book=? AND id=?",Number(blocked),bookId,id)];
      if(blocked)operations.push(query("DELETE FROM student_sessions WHERE book=? AND member=?",bookId,id));
      const [result]=await env.DB.batch(operations);
      return result.meta.changes?json({ok:true}):failure("학생을 찾을 수 없어요.",404);
    }
    if(action==="draft"&&method==="GET"){
      if(teacher){
        const {results}=await list();
        const account=await query("SELECT handle FROM class_login WHERE book=?",bookId).first();
        const students=(await query("SELECT id,name,blocked FROM student_members WHERE book=? AND blocked<>2 ORDER BY name",bookId).all()).results;
        return json({role:"teacher",students,handle:account?.handle||"",studentAccess:!!access,entryRoster:access?.roster==null?null:read(access.roster),settings:read(book.draft),published:!!book.live,publishedMap:book.live?read(book.live).map:"",works:results.map(w=>({id:w.id,...read(w.draft),published:!!w.live,publishedGroup:w.live?read(w.live).group:"",publishedMarker:w.live?read(w.live).marker:null}))});
      }
      const {results}=await list();
      const peerMarkers=results.filter(w=>w.id!==mine.id).map(w=>{const {title,marker}=read(w.draft);return {title,marker};}).filter(w=>w.marker);
      return json({role:"student",studentName:member?.name||"",settings:read(book.draft),peerMarkers,work:{id:mine.id,...read(mine.draft),published:!!mine.live}});
    }
    if(action==="reset-login"&&method==="POST"&&teacher){
      const data=await req.json(), salt=token();
      if(!strongPassword(data.password))return failure(passwordHint);
      {
        const account=await query("SELECT salt,verifier FROM class_login WHERE book=? AND status='active'",bookId).first();
        if(!account||!validPassword(data.current)||await derivePassword(data.current,account.salt)!==account.verifier)return failure("현재 교사 비밀번호를 확인해 주세요.",403);
      }
      await env.DB.batch([
        query("UPDATE class_login SET salt=?,verifier=?,attempts=0,window_until=0 WHERE book=? AND status='active'",salt,await derivePassword(data.password,salt),bookId),
        query("DELETE FROM class_sessions WHERE book=? AND secret<>?",bookId,teacherHash)
      ]);
      return json({ok:true});
    }
    if(action==="register-login"&&method==="POST"&&teacher){
      const data=await req.json(), handle=classHandle(data.handle), salt=token();
      if(!validHandle.test(handle))return failure("교사 아이디는 영문·숫자·하이픈 4~32자로 입력해 주세요.");
      if(!strongPassword(data.password))return failure(passwordHint);
      const profile=teacherProfile(data);
      if(!profile.every(Boolean))return failure("학교명, 담당 학급, 담당 구분을 입력해 주세요.");
      const result=await query("INSERT OR IGNORE INTO class_login(handle,book,salt,verifier,school,classroom,role,activity) VALUES (?,?,?,?,?,?,?,?)",handle,bookId,salt,await derivePassword(data.password,salt),...profile,Date.now()).run();
      if(!result.meta.changes)return failure("이미 로그인 정보가 등록된 학급이거나 사용 중인 아이디예요.",409);
      return json({handle});
    }
    if(action==="logout"&&method==="POST"&&teacher){
      await query("DELETE FROM class_sessions WHERE secret=? AND book=?",teacherHash,bookId).run();
      const response=json({ok:true});
      response.headers.set("Set-Cookie",teacherCookie(bookId,"",0));
      return response;
    }
    if(action==="students"&&method==="POST"&&teacher){
      const data=await req.json(), title=trim(data.title,80), group=trim(data.group,50);
      if(!title)return failure("작품 이름을 입력해 주세요.");
      const {results}=await list();
      if(results.length>=40)return failure("한 권에 작품을 최대 40개까지 만들 수 있어요.");
      const id=token(), code=token();
      await query("INSERT INTO works(book,id,secret,draft) VALUES(?,?,?,?)",bookId,id,await digest(code),JSON.stringify({...blankWork(),title,group})).run();
      return json({id,code,title},201);
    }
    if(action==="upload"&&method==="POST"){
      const mime=req.headers.get("Content-Type")||"";
      const size=Number(req.headers.get("Content-Length"));
      const video=mime.startsWith("video/");
      const max=video?videoLimit:attachmentLimit;
      const tooLarge=video?"영상은 70MB 이하로 올려 주세요.":"영상 외 파일은 25MB 이하로 올려 주세요.";
      if(!supported.has(mime)||(!teacher&&resource!==mine.id)||(teacher&&(!["map","cover"].includes(resource)||!mime.startsWith("image/"))))return failure("이 위치에 올릴 수 있는 파일 종류를 확인해 주세요.");
      if(size>max)return failure(tooLarge,413);
      if(!req.body)return failure("빈 파일은 올릴 수 없어요.");
      const id=token(), key=bookId+"/"+id;
      const outcome=await storeUpload(env.BUCKET,key,req.body,max);
      if(outcome==="large")return failure(tooLarge,413);
      if(outcome==="empty")return failure("빈 파일은 올릴 수 없어요.");
      try{
        await query("INSERT INTO assets VALUES(?,?,?,?)",bookId,id,resource,mime).run();
      }catch(error){
        await env.BUCKET.delete(key).catch(()=>{});
        throw error;
      }
      return json({id,mime});
    }
    if(action==="settings"&&method==="PUT"&&teacher){
      const d=await req.json(), title=trim(d.title,80), subtitle=trim(d.subtitle,80), map=trim(d.map,32);
      const groups=Array.isArray(d.groups)?[...new Set(d.groups.map(x=>trim(x,50)).filter(Boolean))].slice(0,16):[];
      if(!title||!groups.length)return failure("책 제목과 분류를 한 개 이상 입력해 주세요.");
      if(map&&!await query("SELECT id FROM assets WHERE book=? AND id=? AND owner='map'",bookId,map).first())return failure("지도 파일을 다시 확인해 주세요.");
      const themes=["watercolor","ocean","forest","sunset","paper"];
      const requested=d.theme??read(book.draft).theme;
      const theme=themes.includes(requested)?requested:"watercolor";
      const visibility=d.visibility??read(book.draft).visibility??"link";
      if(!["class","link"].includes(visibility))return failure("책 열람 범위를 선택해 주세요.");
      if(visibility==="class"&&!access&&read(book.draft).visibility!=="class")return failure("학급만 보기로 바꾸려면 먼저 학급 코드를 설정해 주세요.");
      const requestedDesign=d.design??read(book.draft).design;
      const design=cleanDesign(requestedDesign);
      const cover=trim(requestedDesign?.cover??read(book.draft).design?.cover,32);
      if(cover&&!await query("SELECT id FROM assets WHERE book=? AND id=? AND owner='cover'",bookId,cover).first())return failure("표지 사진을 다시 확인해 주세요.");
      design.cover=cover;
      const preset=requestedDesign?.coverPreset;
      design.coverPreset=!cover&&["islands","lavender","tidal","lighthouse"].includes(preset)?preset:"";
      await query("UPDATE books SET draft=?, live=CASE WHEN live IS NOT NULL THEN json_set(live,'$.theme',?,'$.design',json(?)) END WHERE id=?",JSON.stringify({title,subtitle,groups,map,theme,design,visibility}),theme,JSON.stringify(design),bookId).run();
      return json({ok:true});
    }
    if(action==="attachment"&&method==="PUT"&&mine){
      const {media}=await req.json();
      const file=await query("SELECT mime FROM assets WHERE book=? AND id=? AND owner=?",bookId,media??"",mine.id).first();
      if(!file)return failure("첨부 파일을 다시 확인해 주세요.");
      const result=await query("UPDATE works SET draft=json_set(draft,'$.media',?,'$.mime',?,'$.workflow',CASE WHEN json_extract(draft,'$.workflow')='revision' THEN 'revision' ELSE 'draft' END) WHERE book=? AND id=?",media,file.mime,bookId,mine.id).run();
      return result.meta.changes?json({id:media,mime:file.mime}):failure("작품을 찾을 수 없어요.",404);
    }
    if(action==="work"&&method==="PUT"&&mine){
      const d=await req.json(), title=trim(d.title,80), group=trim(d.group,50), description=trim(d.description,1500), media=trim(d.media,32);
      const {groups}=read(book.draft);
      if(!title||!groups.includes(group))return failure("특산물 이름과 분류를 입력해 주세요.");
      const file=media&&await query("SELECT mime FROM assets WHERE book=? AND id=? AND owner=?",bookId,media,mine.id).first();
      if(media&&!file)return failure("첨부 파일을 다시 확인해 주세요.");
      let marker=null;
      if(d.marker){
        const {x,y}=d.marker, label=trim(d.marker.label,24)||title.slice(0,24);
        if(typeof x!=="number"||typeof y!=="number"||x<0||x>100||y<0||y>100)return failure("지도 위치를 다시 선택해 주세요.");
        marker={x,y,label};
      }
      const draft={...read(mine.draft),workflow:read(mine.draft).workflow==="revision"?"revision":"draft",title,group,description,marker,design:cleanDesign(d.design??read(mine.draft).design,true)};
      if(Object.hasOwn(d,"media")){
        draft.media=media;
        draft.mime=file?.mime||"";
        await query("UPDATE works SET draft=? WHERE book=? AND id=?",JSON.stringify(draft),bookId,mine.id).run();
      }else{
        await query("UPDATE works SET draft=json_set(draft,'$.title',?,'$.group',?,'$.description',?,'$.marker',json(?),'$.design',json(?),'$.workflow',CASE WHEN json_extract(draft,'$.workflow')='revision' THEN 'revision' ELSE 'draft' END) WHERE book=? AND id=?",title,group,description,JSON.stringify(marker),JSON.stringify(draft.design),bookId,mine.id).run();
      }
      return json({ok:true});
    }
    if(action==="publish"&&method==="POST"&&teacher){
      const {ids}=await req.json();
      if(!Array.isArray(ids)||!ids.length||ids.length>40||new Set(ids).size!==ids.length||!ids.every(id=>typeof id==="string"&&idPattern.test(id)))return failure("게시할 작품을 확인해 주세요.");
      const slots=ids.map(()=>"?").join(",");
      const [result]=await env.DB.batch([query(
        `WITH eligible AS MATERIALIZED (
          SELECT id FROM works WHERE book=? AND id IN (${slots}) AND json_extract(draft,'$.workflow')='submitted'
            AND json_extract(draft,'$.title')<>'' AND json_extract(draft,'$.group')<>'' AND json_extract(draft,'$.media')<>''
        )
        UPDATE works SET live=json_remove(draft,'$.workflow','$.teacherNote'),
          draft=json_set(json_remove(draft,'$.teacherNote'),'$.workflow','published')
        WHERE book=? AND id IN (SELECT id FROM eligible) AND (SELECT count(*) FROM eligible)=?`,
        bookId,...ids,bookId,ids.length
      ),query("UPDATE books SET live=draft WHERE id=? AND changes()=?",bookId,ids.length)]);
      if(result.meta.changes!==ids.length)return failure("학생이 제출한 작품만 게시할 수 있어요. 보완 요청을 보낸 작품은 재제출을 기다려 주세요.",409);
      return json({ok:true});
    }
    if(action==="remove-work"&&method==="POST"&&teacher){
      const {id}=await req.json();
      if(!idPattern.test(id||""))return failure("작품을 확인해 주세요.");
      await env.DB.batch([
        query("DELETE FROM comments WHERE book=? AND work=?",bookId,id),
        query("DELETE FROM assets WHERE book=? AND owner=?",bookId,id),
        query("DELETE FROM work_likes WHERE book=? AND work=?",bookId,id),
        query("DELETE FROM works WHERE book=? AND id=?",bookId,id)
      ]);
      return json({ok:true});
    }
    if(action==="remove-comment"&&method==="POST"&&teacher){
      const {id}=await req.json();
      await query("DELETE FROM comments WHERE book=? AND id=?",bookId,id).run();
      return json({ok:true});
    }
    return failure("지원하지 않는 작업이에요.",404);
  }catch(error){
    console.error("Book request failed",String(error?.message||error));
    return failure("처리 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.",500);
  }
}};
