let PAGE_SIZE=20;
let anime=[],filtered=[],page=1,visibleCount=PAGE_SIZE,activeTab="complete",watchlist={},observer=null;
const $=id=>document.getElementById(id),val=id=>$(id)?.value.trim()||"",num=(id,d)=>val(id)===""?d:Number(val(id));
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const textOf=a=>[a.titleEnglish,a.titleRomaji,a.titleNative,...(a.synonyms||[]),a.malId,a.anilistId,...(a.studios||[])].filter(Boolean).join(" ").toLowerCase();
const formatLabel=f=>f==="CM"?"Commercial":f==="TV_SHORT"?"TV Short":f||"";
const statusLabel=s=>s==="RELEASING"?"Airing":s;
const selected=id=>["genre","format","status","studio"].includes(id)?[...$(id).querySelectorAll(".genre-chip.selected")].map(b=>b.dataset.value):[...$(id).selectedOptions].map(o=>o.value);
const decadeOf=y=>y?Math.floor(y/10)*10:null;
const watch=id=>watchlist[String(id)]||{status:"",favourite:false};
const saveWatch=(id,p)=>{const k=String(id);watchlist[k]={...watch(id),...p};if(!watchlist[k].status&&!watchlist[k].favourite)delete watchlist[k];try{localStorage.setItem("letsTryBrWatchlist",JSON.stringify(watchlist))}catch(e){console.warn(e)}};
const episodeCount=a=>a.status==="RELEASING"?(a.episodesAired??a.episodes):(a.episodesTotal??a.episodes??a.episodesAired);
const incomplete=a=>!a.titleEnglish&&!a.titleRomaji||!a.year||episodeCount(a)==null||!a.duration||!a.format||!a.genres?.length;
function passes(a){
 const q=val("search").toLowerCase(),gs=selected("genre"),fs=selected("format"),ss=selected("status"),st=selected("studio"),e=episodeCount(a),w=watch(a.malId),wl=val("watchFilter"),d=val("decade"),g=a.genres||[];
 const gm=!gs.length||(val("genreMode")==="all"?gs.every(x=>g.includes(x)):gs.some(x=>g.includes(x)));
 const watchMatch=wl==="all"||!wl||(wl==="favourites"?w.favourite:wl==="mylist"?!!w.status:w.status===wl);
 return(!q||textOf(a).includes(q))&&gm&&(!fs.length||fs.includes(a.format))&&(!ss.length||ss.includes(a.status))&&(!st.length||st.some(x=>(a.studios||[]).includes(x)))&&(!d||String(decadeOf(a.year))===d)&&watchMatch&&(a.year==null||a.year>=num("yearMin",0)&&a.year<=num("yearMax",9999))&&(e==null||e>=num("epMin",0)&&e<=num("epMax",Infinity))&&(a.duration==null||a.duration>=num("durMin",0)&&a.duration<=num("durMax",Infinity))&&(activeTab==="incomplete"?incomplete(a):!incomplete(a));
}
function sortData(a){
 const s=val("sort"),fields={"year-desc":["year",-1],"year-asc":["year",1],"episodes-desc":["episodesTotal",-1],"episodes-asc":["episodesTotal",1],"duration-desc":["duration",-1],"duration-asc":["duration",1],"rating-desc":["averageScore",-1],"rating-asc":["averageScore",1],"popularity-desc":["popularity",-1],"popularity-asc":["popularity",1]};
 return a.sort((x,y)=>{if(s==="title")return(x.titleEnglish||x.titleRomaji||"").localeCompare(y.titleEnglish||y.titleRomaji||"");const[key,dir]=fields[s]||["duration",1],get=o=>key==="episodesTotal"?episodeCount(o):o[key],av=get(x),bv=get(y);if(av==null&&bv==null)return 0;if(av==null)return 1;if(bv==null)return-1;return(av-bv)*dir});
}
function card(a){
 const ep=episodeCount(a),w=watch(a.malId),parts=[a.year,ep!=null?ep+" eps"+(a.status==="RELEASING"?"*":a.parts>1?" total":""):null,a.duration?a.duration+" min":null,a.averageScore!=null?"★ "+(a.averageScore/10).toFixed(1):null,a.popularity!=null?"Popularity "+a.popularity.toLocaleString():null,a.primaryGenre,formatLabel(a.format)].filter(Boolean);
 return'<article class="card" tabindex="0" data-id="'+a.malId+'"><div class="cover">'+(a.cover?'<img loading="lazy" src="'+esc(a.cover)+'" alt="'+esc(a.titleEnglish||"")+'">':'<span>No cover</span>')+'<button class="favorite-quick '+(w.favourite?'is-favourite':'')+'" type="button" aria-label="'+(w.favourite?'Remove from favourites':'Add to favourites')+'" aria-pressed="'+(w.favourite?'true':'false')+'" title="'+(w.favourite?'Remove from favourites':'Add to favourites')+'">'+(w.favourite?'★':'☆')+'</button></div><div class="body"><div class="title">'+esc(a.titleEnglish||a.titleRomaji||"Unknown title")+'</div><div class="jp" title="'+esc(a.titleNative||"")+'">'+esc(a.titleNative||a.titleRomaji||"")+'</div><div class="meta">'+parts.map(x=>'<span class="pill">'+esc(x)+'</span>').join("")+(ep==null?'<span class="pill missing">episode count unknown</span>':"")+(w.status?'<span class="pill watch-pill">'+esc(w.status)+'</span>':"")+(w.favourite?'<span class="pill favourite-pill">★ Favourite</span>':"")+'</div></div></article>';
}
function bindCards(){document.querySelectorAll(".card").forEach(el=>{el.onclick=()=>openDetails(+el.dataset.id);el.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openDetails(+el.dataset.id)}};const star=el.querySelector(".favorite-quick");star.onclick=e=>{e.stopPropagation();const id=+el.dataset.id;saveWatch(id,{favourite:!watch(id).favourite});render()}})}
function syncPager(pages){
 const endless=val("loadMode")==="endless";
 ["prev","next","bottomPrev","bottomNext"].forEach(id=>$(id).hidden=endless);
 document.querySelectorAll(".pager").forEach(el=>el.hidden=endless);
 $("page").hidden=endless;$("bottomPage").hidden=endless;
 $("bottomCount").textContent=endless?(visibleCount>=filtered.length?"You've reached the end":"Showing "+Math.min(visibleCount,filtered.length).toLocaleString()+" of "+filtered.length.toLocaleString()):"End of results";
 $("page").textContent=page+" / "+pages;$("bottomPage").textContent=page+" / "+pages;
 $("prev").disabled=page<=1;$("bottomPrev").disabled=page<=1;$("next").disabled=page>=pages;$("bottomNext").disabled=page>=pages;
 $("scrollSentinel").hidden=!endless||visibleCount>=filtered.length;
 $("loadMoreButton").hidden=!endless||visibleCount>=filtered.length;
 $("loadMoreButton").textContent="Load "+Math.min(PAGE_SIZE,filtered.length-visibleCount)+" more titles";
 document.documentElement.dataset.pageSize=String(PAGE_SIZE);
}
function render(){
 filtered=sortData(anime.filter(passes));const pages=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE)),endless=val("loadMode")==="endless";
 page=Math.min(page,pages);if(endless)visibleCount=Math.min(Math.max(PAGE_SIZE,visibleCount),filtered.length);
 const slice=endless?filtered.slice(0,visibleCount):filtered.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE);
 $("count").textContent=filtered.length.toLocaleString()+" anime";
 $("empty").hidden=!!filtered.length;$("grid").innerHTML=slice.map(card).join("");bindCards();syncPager(pages);
 if(observer)observer.disconnect();
 if(observer&&endless&&visibleCount<filtered.length)observer.observe($("scrollSentinel"));
 if(typeof language!=="undefined")translatePage(language);
}
function loadMore(){
 if(val("loadMode")!=="endless"||visibleCount>=filtered.length)return;
 const old=visibleCount;visibleCount=Math.min(visibleCount+PAGE_SIZE,filtered.length);
 $("grid").insertAdjacentHTML("beforeend",filtered.slice(old,visibleCount).map(card).join(""));bindCards();syncPager(Math.max(1,Math.ceil(filtered.length/PAGE_SIZE)));
 if(observer){observer.disconnect();if(visibleCount<filtered.length)observer.observe($("scrollSentinel"))}
}
function fill(){
 const genres=[...new Set(anime.flatMap(a=>a.genres||[]))].sort(),studioCounts=new Map();anime.forEach(a=>(a.studios||[]).forEach(s=>studioCounts.set(s,(studioCounts.get(s)||0)+1)));const studios=[...studioCounts].filter(([,count])=>count>1).map(([name])=>name).sort(),decades=[...new Set(anime.map(a=>decadeOf(a.year)).filter(x=>x!=null))].sort((a,b)=>b-a),opts=k=>[...new Set(anime.map(a=>a[k]).filter(Boolean))].sort();
 $("genre").innerHTML=genres.map(x=>'<button type="button" class="genre-chip" data-value="'+esc(x)+'" aria-pressed="false">'+esc(x)+'</button>').join("");$("genre").querySelectorAll(".genre-chip").forEach(b=>b.onclick=()=>{b.classList.toggle("selected");b.setAttribute("aria-pressed",b.classList.contains("selected")?"true":"false");page=1;visibleCount=PAGE_SIZE;render()});
 const makeChips=(id,items,label=x=>x)=>{$(id).innerHTML=items.map(x=>`<button type="button" class="genre-chip" data-value="${esc(x)}" aria-pressed="false">${esc(label(x))}</button>`).join("");$(id).querySelectorAll(".genre-chip").forEach(b=>b.onclick=()=>{b.classList.toggle("selected");b.setAttribute("aria-pressed",b.classList.contains("selected")?"true":"false");page=1;visibleCount=PAGE_SIZE;render()})};\n makeChips("studio",studios);
 $("decade").innerHTML='<option value="">All decades</option>'+decades.map(x=>'<option value="'+x+'">'+x+'s</option>').join("");
 makeChips("format",opts("format"),formatLabel);
 makeChips("status",opts("status").filter(x=>x!=="NOT_YET_RELEASED"),statusLabel);
}
function openDetails(id){
 const a=anime.find(x=>x.malId===id);if(!a)return;const ep=episodeCount(a),w=watch(id);
 $("detailsContent").innerHTML='<div class="detailHead">'+(a.cover?'<img src="'+esc(a.cover)+'" alt="">':"")+'<div><h2>'+esc(a.titleEnglish||a.titleRomaji||"Unknown title")+'</h2><p class="native">'+esc(a.titleNative||a.titleRomaji||"")+'</p><p>'+[a.year,formatLabel(a.format),statusLabel(a.status)].filter(Boolean).map(esc).join(" · ")+'</p></div></div><dl><dt>Episodes</dt><dd>'+(ep==null?"Unknown":ep+(a.status==="RELEASING"?"*":""))+'</dd><dt>Episode duration</dt><dd>'+(a.duration?a.duration+" minutes":"Unknown")+'</dd><dt>Genres</dt><dd>'+esc((a.genres||[]).join(", ")||"Unknown")+'</dd><dt>Studios</dt><dd>'+esc((a.studios||[]).join(", ")||"Unknown")+'</dd><dt>Themes / tags</dt><dd>'+esc((a.themes||[]).join(", ")||"Unknown")+'</dd><dt>Rating</dt><dd>'+(a.averageScore!=null?(a.averageScore/10).toFixed(1)+" / 10":"Unknown")+'</dd><dt>Popularity</dt><dd>'+(a.popularity!=null?a.popularity.toLocaleString():"Unknown")+'</dd><dt>MAL ID</dt><dd>'+esc(a.malId)+'</dd><dt>AniList ID</dt><dd>'+esc(a.anilistId||"Unknown")+'</dd></dl><section class="watch-controls"><h3>Your watchlist</h3><label for="watchStatus">Status</label><select id="watchStatus"><option value="">Not added</option><option value="planned" '+(w.status==="planned"?"selected":"")+'>Planned</option><option value="watched" '+(w.status==="watched"?"selected":"")+'>Watched</option></select><button id="favouriteToggle" type="button" class="'+(w.favourite?"selected":"")+'">'+(w.favourite?"★ Favourite":"☆ Add favourite")+'</button><p class="hint">Saved only in this browser on this device.</p></section>';
 if(!$("details").open)$("details").showModal();
 if(typeof language!=="undefined")translatePage(language);
 $("watchStatus").onchange=e=>{saveWatch(id,{status:e.target.value});render();openDetails(id)};
 $("favouriteToggle").onclick=()=>{saveWatch(id,{favourite:!watch(id).favourite});render();openDetails(id)};
}
function reset(){
 ["search","yearMin","yearMax","epMin","epMax","durMin","durMax"].forEach(id=>$(id).value="");
 $("genre").querySelectorAll(".genre-chip").forEach(b=>{b.classList.remove("selected");b.setAttribute("aria-pressed","false")});["format","status","studio"].forEach(id=>$(id).querySelectorAll(".genre-chip").forEach(b=>{b.classList.remove("selected");b.setAttribute("aria-pressed","false")}));
 ["decade","watchFilter"].forEach(id=>$(id).value="");
 $("genreMode").value="any";$("sort").value="title";page=1;visibleCount=PAGE_SIZE;render();
}
const translations={"Filters":"Filtros","Genres":"Gêneros","Genre matching":"Correspondência de gêneros","Any selected genre":"Qualquer gênero selecionado","All selected genres":"Todos os gêneros selecionados","Format":"Formato","Status":"Status","Studios":"Estúdios","My watchlist":"Minha lista","All anime":"Todos os animes","My list":"Minha lista","Planned":"Planejados","Watched":"Assistidos","Favourites":"Favoritos","Release and length":"Lançamento e duração","Decade":"Década","All decades":"Todas as décadas","Year":"Ano","Episodes":"Episódios","Episode minutes":"Duração do episódio","Complete catalogue":"Catálogo completo","Needs more data":"Dados incompletos","Display":"Exibição","Endless scroll":"Rolagem infinita","Shows per page":"Títulos por página","Pages":"Páginas","Reset":"Limpar","Sort by":"Ordenar por","Title A–Z":"Título A–Z","Newest first":"Mais recentes","Oldest first":"Mais antigos","Most episodes":"Mais episódios","Fewest episodes":"Menos episódios","Longest episodes":"Episódios mais longos","Shortest episodes":"Episódios mais curtos","Highest rated":"Melhor avaliados","Lowest rated":"Pior avaliados","Most popular":"Mais populares","Least popular":"Menos populares","Categories":"Categorias","Release and length":"Lançamento e duração","From":"De","To":"Até","Min":"Mín.","Max":"Máx.","Search and sort":"Buscar e ordenar","Previous page":"Página anterior","Next page":"Próxima página","Select multiple formats":"Selecione vários formatos","Select multiple statuses":"Selecione vários status","Select multiple studios":"Selecione vários estúdios","Search titles, alternate names or studios…":"Buscar títulos, nomes alternativos ou estúdios…","Click genres to toggle them on or off. Select multiple genres to combine them.":"Clique nos gêneros para ativá-los ou desativá-los. Selecione vários para combiná-los.","No anime match these filters. Try removing one or two filters.":"Nenhum anime corresponde a estes filtros. Tente remover um ou dois filtros."};const reverseTranslations=Object.fromEntries(Object.entries(translations).map(([a,b])=>[b,a]));let language="en";function translatePage(next){language=next==="pt"?"pt":"en";document.documentElement.lang=language==="pt"?"pt-BR":"en";const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){const v=n.nodeValue.trim();if(!v)continue;const t=language==="pt"?(translations[v]||v):(reverseTranslations[v]||v);if(t!==v)n.nodeValue=n.nodeValue.replace(v,t)}$("languageToggle").textContent=language==="pt"?"EN":"PT-BR";try{localStorage.setItem("letsTryBrLanguage",language)}catch(e){}}
function applyTheme(theme){
 document.documentElement.dataset.theme=theme;
 $("themeToggle").innerHTML=theme==="dark"?'☀ <span>Light mode</span>':'☾ <span>Dark mode</span>';
 $("themeToggle").setAttribute("aria-label",theme==="dark"?"Switch to light mode":"Switch to dark mode");
 $("themeColor").setAttribute("content",theme==="dark"?"#151c18":"#f6f7f3");
}
function setWatchView(view){
 $("watchFilter").value=view;page=1;visibleCount=PAGE_SIZE;render();
 document.querySelectorAll("[data-watch-view]").forEach(b=>b.classList.toggle("active",b.dataset.watchView===view));
}
function syncFilterPanel(){
 const mobile=window.matchMedia("(max-width: 760px)").matches;
 if(mobile)$("filterPanel").open=false;else $("filterPanel").open=true;
}
async function init(){
 try{
  const appScript=document.querySelector('script[src$="app.js"]');const dataUrl=new URL("data/anime.json",appScript?.src||new URL("app.js",window.location.href));const r=await fetch(dataUrl.href,{cache:"no-store"});if(!r.ok)throw Error("Could not load "+dataUrl.pathname+" (HTTP "+r.status+")");
  const d=await r.json();anime=d.anime||d;
  try{watchlist=JSON.parse(localStorage.getItem("letsTryBrWatchlist")||"{}")||{}}catch(e){watchlist={}}
  let theme="light";try{theme=localStorage.getItem("letsTryBrTheme")||"light"}catch(e){}
  applyTheme(theme==="dark"?"dark":"light");
  try{$("loadMode").value=localStorage.getItem("letsTryBrLoadMode")==="endless"?"endless":"pages";PAGE_SIZE=[12,16,20,30].includes(Number(localStorage.getItem("letsTryBrPageSize")))?Number(localStorage.getItem("letsTryBrPageSize")):20;$("pageCount").value=String(PAGE_SIZE)}catch(e){}
  fill();document.documentElement.dataset.pageSize=String(PAGE_SIZE);$("stats").textContent=anime.length.toLocaleString()+" Brazilian Portuguese titles";render();let lang="en";try{lang=localStorage.getItem("letsTryBrLanguage")||"en"}catch(e){}translatePage(lang);
  if("IntersectionObserver"in window){observer=new IntersectionObserver(entries=>{if(entries.some(x=>x.isIntersecting))loadMore()},{rootMargin:"500px"});if(val("loadMode")==="endless"&&visibleCount<filtered.length)observer.observe($("scrollSentinel"))}
  syncFilterPanel();
 }catch(e){console.error("Catalogue initialization failed:",e);$("stats").textContent="Catalogue failed to load";$("grid").innerHTML='<div class="empty"><strong>Catalogue failed to load.</strong><p>Technical detail: '+esc(e?.message||String(e))+'</p><p>Open the browser console (F12) for more detail.</p></div>'}
}
["search","genre","genreMode","format","status","studio","decade","watchFilter","sort","yearMin","yearMax","epMin","epMax","durMin","durMax"].forEach(id=>$(id).addEventListener("input",()=>{page=1;visibleCount=PAGE_SIZE;render();if(id==="watchFilter")setWatchView(val("watchFilter"))}));
$("clear").onclick=reset;
$("loadMode").onchange=()=>{page=1;visibleCount=PAGE_SIZE;try{localStorage.setItem("letsTryBrLoadMode",val("loadMode"))}catch(e){}render()};
$("prev").onclick=$("bottomPrev").onclick=()=>{if(page>1){page--;render();window.scrollTo({top:0,behavior:"smooth"})}};
$("next").onclick=$("bottomNext").onclick=()=>{if(page<Math.ceil(filtered.length/PAGE_SIZE)){page++;render();window.scrollTo({top:0,behavior:"smooth"})}};
$("loadMoreButton").onclick=loadMore;
$("pageCount").onchange=()=>{PAGE_SIZE=Number(val("pageCount"))||20;page=1;visibleCount=PAGE_SIZE;document.documentElement.dataset.pageSize=String(PAGE_SIZE);try{localStorage.setItem("letsTryBrPageSize",String(PAGE_SIZE))}catch(e){}render()};
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));b.classList.add("active");activeTab=b.dataset.tab;page=1;visibleCount=PAGE_SIZE;render()});
document.querySelectorAll("[data-watch-view]").forEach(b=>b.onclick=()=>setWatchView(b.dataset.watchView));
document.querySelector("[data-open-filters]").onclick=()=>{$("filterPanel").open=true};
$("filterPanel").querySelector("summary").addEventListener("click",e=>{if(window.matchMedia("(max-width: 760px)").matches){e.preventDefault();$("filterPanel").open=!$("filterPanel").open}});
$("languageToggle").onclick=()=>{translatePage(language==="pt"?"en":"pt");};
$("themeToggle").onclick=()=>{const next=document.documentElement.dataset.theme==="dark"?"light":"dark";applyTheme(next);try{localStorage.setItem("letsTryBrTheme",next)}catch(e){}};
window.addEventListener("resize",()=>{clearTimeout(window.__filterResize);window.__filterResize=setTimeout(syncFilterPanel,100)});
$("closeDetails").onclick=()=>$("details").close();
$("details").addEventListener("click",e=>{if(e.target===$("details"))$("details").close()});
init();