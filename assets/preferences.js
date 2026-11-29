(function archiveView(){
  const params=new URLSearchParams(location.search);
  let hints=params.get("hints")!=="0",media=params.get("media")==="1";
  const settings=document.querySelector("body > main > .archive-settings");
  const hintsToggle=settings?.querySelector("#archive-hints"),mediaToggle=settings?.querySelector("#archive-media");
  const back=document.querySelector("body > main > .archive-nav #archive-back"),mediaNotes=document.querySelectorAll(".archive-media-note");
  const search=document.querySelector("body > main > #archive-search");
  const input=search?.querySelector("#archive-query"),select=search?.querySelector("#archive-status"),searchResult=search?.querySelector("#archive-search-result");
  const statuses=new Set(["saved","partial","pending","unavailable"]);
  let query=params.get("q")||"",filter=params.get("status")||"",filtering=false;
  if(!statuses.has(filter))filter="";
  const normalize=text=>text.normalize("NFC").toLowerCase().replace(/ё/g,"е").trim();
  const groups=search?[...document.querySelectorAll(".archive-section")].map(section=>({
   section,details:section.querySelector("details"),count:section.querySelector(".archive-group-count"),
   rows:[...section.querySelectorAll("li[data-status]")].map(row=>({row,title:normalize(row.querySelector(".entry a").textContent)}))
  })):[];
  function applySearch(){
   if(!search)return;
   const words=normalize(query).split(/\s+/).filter(Boolean);
   const active=!!(filter||words.length);
   if(!active&&!filtering)return;
   let found=0;
   for(const group of groups){
    if(active&&!filtering)group.wasOpen=group.details?.open;
    let matched=0;
    for(const {row,title} of group.rows){
     const visible=(!filter||row.dataset.status===filter)&&words.every(word=>title.includes(word));
     if(row.hidden===visible)row.hidden=!visible;
     if(visible)matched++;
    }
    group.section.hidden=active&&!matched;
    if(group.count.textContent!==String(matched))group.count.textContent=matched;
    if(group.details){
     if(active&&matched)group.details.open=true;
     if(!active)group.details.open=group.wasOpen;
    }
    found+=matched;
   }
   filtering=active;
   searchResult.textContent=active?(found?"Найдено страниц — "+found:"Подходящих страниц нет."):"";
  }
  const pattern=/^p\d{6}(?:-[\p{L}\p{N}\p{M}_-]{1,48})?\.html$/u;
  function decoded(s){try{return decodeURIComponent(s);}catch{return "";}}
  const leaf=decoded(location.pathname.split("/").pop());
  const current=pattern.test(leaf)?leaf:"index";
  const valid=x=>x==="index"||pattern.test(x);
  const offset=value=>/^\d{1,8}$/.test(value||"")?Number(value):0;
  const expanded=value=>/^\d{1,4}(?:\.\d{1,4}){0,31}$/.test(value||"")?value:"";
  const trail=(params.get("via")||"").split(",").slice(-64).flatMap(visit=>{
   const [page,y,open]=visit.split(":");
   return valid(page)?[{page,y:offset(y),open:expanded(open)}]:[];
  });
  const details=[...document.querySelectorAll("main details")];
  function currentView(){
   const open=[];
   for(let i=0;i<details.length&&i<10000&&open.length<32;i++)if(details[i].open)open.push(i);
   return {page:current,y:offset(String(Math.round(scrollY))),open:open.join(".")};
  }
  function setPreferences(q){
   for(const [key,value] of [["hints",hints?"":"0"],["media",media?"1":""],["q",query.trim()],["status",filter]]){
    if(value)q.set(key,value);else q.delete(key);
   }
  }
  function href(path,stack,{fragment="",view,from}={}){
   const q=new URLSearchParams();
   setPreferences(q);
   const visits=stack.slice(-64).map(({page,y,open})=>open?page+":"+y+":"+open:y?page+":"+y:page);
   while(visits.length&&encodeURIComponent(visits.join(",")).length>4000)visits.shift();
   if(visits.length)q.set("via",visits.join(","));
   if(view?.y)q.set("at",String(view.y));
   if(view?.open)q.set("open",view.open);
   if(from)q.set("from",from);
   const query=q.toString();return path+(query?"?"+query:"")+fragment;
  }
  const links=new Map();
  for(const a of document.querySelectorAll("a[href]")){
   if(a===back)continue;
   const raw=a.getAttribute("href"),hash=raw.indexOf("#"),fragment=hash<0?"":raw.slice(hash);
   const path=(hash<0?raw:raw.slice(0,hash)).split("?")[0];
   let target=null,canonical=path;
   if(path==="../index.html"||path==="index.html")target="index";
   else{
    const prefix=path.startsWith("pages/")?"pages/":"";
    const file=decoded(path.slice(prefix.length));
    if(pattern.test(file)){target=file;canonical=prefix+encodeURIComponent(file);}
   }
   if(!target)continue;
   links.set(a,{target,canonical,fragment});
  }
  function applyDisplay(){
   document.body.classList.toggle("hints-off",!hints);
   if(hintsToggle)hintsToggle.checked=hints;
   if(mediaToggle)mediaToggle.checked=media;
   for(const note of mediaNotes)note.hidden=!media;
  }
  function prepareLink(event){
   const a=event.target.closest?.("a[href]"),link=links.get(a);
   if(!link)return;
   const {target,canonical,fragment}=link;
   const leaving=target!==current;
   const view=leaving?currentView():null;
   if(view&&event.type==="click"&&event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){
    try{history.replaceState({wikiOpenDetails:view.open},"");}catch{}
   }
   const stack=target==="index"?[]:leaving?[...trail,view]:trail;
   const from=target==="index"?null:leaving?window.navigation?.currentEntry?.key:params.get("from");
   a.setAttribute("href",href(canonical,stack,{fragment,from}));
  }
  for(const type of ["click","auxclick","contextmenu"])document.addEventListener(type,prepareLink);
  if(back){
   const prev=trail.at(-1),page=prev?.page||"index";
   back.setAttribute("href",href(page==="index"?"../index.html":encodeURIComponent(page),trail.slice(0,-1),{view:prev}));
   back.addEventListener("click",event=>{
    if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    const nav=window.navigation,from=params.get("from"),entry=nav?.currentEntry;
    if(!prev||!from||!entry)return;
    // Navigation History can hide the previous document URL under no-referrer.
    const parent=nav.entries().find(item=>item.key===from&&item.index<entry.index);
    if(!parent)return;
    try{
     const {committed}=nav.traverseTo(parent.key);
     event.preventDefault();
     committed.catch(error=>{if(error?.name!=="AbortError")location.assign(back.href);});
    }catch{}
   });
  }
  function update(){
   const url=new URL(location.href);
   setPreferences(url.searchParams);
   try{history.replaceState(history.state,"",url.href);}catch{}
  }
  hintsToggle?.addEventListener("change",()=>{hints=hintsToggle.checked;update();applyDisplay();});
  mediaToggle?.addEventListener("change",()=>{media=mediaToggle.checked;update();applyDisplay();});
  if(search){
   input.value=query;select.value=filter;search.hidden=false;
   input.addEventListener("input",()=>{query=input.value;update();applySearch();});
   select.addEventListener("change",()=>{filter=select.value;update();applySearch();});
  }
  applyDisplay();applySearch();
  const open=history.state?.wikiOpenDetails??params.get("open");
  if(open!==null){
   const indexes=new Set(expanded(open).split(".").filter(Boolean).map(Number));
   details.forEach((detail,i)=>{detail.open=indexes.has(i);});
  }
  const at=offset(params.get("at"));
  if(at&&performance.getEntriesByType("navigation")[0]?.type!=="back_forward"){
   window.addEventListener("load",()=>window.scrollTo(0,at),{once:true});
  }
 })();