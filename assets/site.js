function remember(key,value) {
  try { localStorage.setItem("portfolio-"+key,value); } catch { /* Storage is optional. */ }
}
function recalled(key) {
  try { return localStorage.getItem("portfolio-"+key); } catch { return null; }
}

const root = document.documentElement;
const modeButtons = [...document.querySelectorAll("[data-theme-mode]")];
function applyTheme(mode) {
  root.dataset.theme=mode;
  modeButtons.forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.themeMode===mode)));
}
applyTheme(root.dataset.theme==="light"?"light":"dark");
modeButtons.forEach(button=>button.addEventListener("click",()=>{
  document.body.classList.add("theme-changing");
  applyTheme(button.dataset.themeMode);
  remember("theme",button.dataset.themeMode);
  window.setTimeout(()=>document.body.classList.remove("theme-changing"),220);
}));

const sidebar=document.getElementById("site-navigation");
const workspace=document.querySelector(".workspace");
const mobileBar=document.querySelector(".mobile-bar");
const mobileButton=document.querySelector("[data-menu]");
const mobileClose=document.querySelector("[data-menu-close]");
const scrim=document.querySelector("[data-scrim]");
const collapse=document.querySelector("[data-collapse]");
const mobile=window.matchMedia("(max-width: 56.99rem)");
let menuOpen=false;

function syncMenu(focus=false) {
  if(!mobile.matches) menuOpen=false;
  document.body.classList.toggle("menu-open",menuOpen);
  mobileButton.setAttribute("aria-expanded",String(menuOpen));
  scrim.hidden=!menuOpen;
  sidebar.inert=mobile.matches&&!menuOpen;
  workspace.inert=menuOpen;
  mobileBar.inert=menuOpen;
  if(menuOpen) {
    sidebar.setAttribute("role","dialog");
    sidebar.setAttribute("aria-modal","true");
    sidebar.setAttribute("aria-label",mobileButton.getAttribute("aria-label"));
  } else {
    sidebar.removeAttribute("role");
    sidebar.removeAttribute("aria-modal");
    sidebar.removeAttribute("aria-label");
  }
  if(focus) (menuOpen?mobileClose:mobileButton).focus();
}
function setCollapsed(on) {
  document.body.classList.toggle("sidebar-collapsed",on);
  collapse.setAttribute("aria-expanded",String(!on));
  const label=on?collapse.dataset.open:collapse.dataset.close;
  collapse.title=label;
  collapse.setAttribute("aria-label",label);
}
setCollapsed(recalled("collapsed")==="true");
syncMenu();
mobile.addEventListener("change",()=>syncMenu());
mobileButton.addEventListener("click",()=>{menuOpen=true;syncMenu(true);});
mobileClose.addEventListener("click",()=>{menuOpen=false;syncMenu(true);});
scrim.addEventListener("click",()=>{menuOpen=false;syncMenu(true);});
collapse.addEventListener("click",()=>{
  const next=!document.body.classList.contains("sidebar-collapsed");
  setCollapsed(next);
  remember("collapsed",String(next));
});

document.addEventListener("keydown",event=>{
  if(!menuOpen) return;
  if(event.key==="Escape") {
    event.preventDefault();
    menuOpen=false;
    syncMenu(true);
  }
  if(event.key==="Tab") {
    const controls=[...sidebar.querySelectorAll("a[href],button:not([disabled])")].filter(el=>el.getClientRects().length);
    const first=controls[0];
    const last=controls.at(-1);
    if(event.shiftKey&&document.activeElement===first) { event.preventDefault(); last.focus(); }
    else if(!event.shiftKey&&document.activeElement===last) { event.preventDefault(); first.focus(); }
  }
});

for(const link of document.querySelectorAll("[data-language]")) {
  link.addEventListener("click",()=>{
    remember("language",link.dataset.language);
    const destination=new URL(link.href,location.href);
    if(!destination.search) destination.search=location.search;
    if(!destination.hash&&location.hash) destination.hash=location.hash;
    link.href=destination.href;
  });
}

const viewer=document.querySelector("[data-figure-dialog]");
if (typeof viewer.showModal==="function") {
  let trigger=null;
  document.querySelectorAll("[data-figure]").forEach(link=>link.addEventListener("click",event=>{
    if(event.button!==0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    trigger=link;
    const img=viewer.querySelector("[data-dialog-img]");
    img.src=link.href;
    img.alt=link.querySelector("img")?.alt||link.dataset.caption;
    viewer.querySelector("#figure-dialog-title").textContent=link.dataset.caption;
    viewer.querySelector("[data-image-file]").href=link.href;
    viewer.showModal();
    viewer.querySelector("[data-figure-close]").focus();
  }));
  viewer.querySelector("[data-figure-close]").addEventListener("click",()=>viewer.close());
  viewer.addEventListener("click",event=>{
    if(event.target!==viewer) return;
    const bounds=viewer.getBoundingClientRect();
    if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom) viewer.close();
  });
  viewer.addEventListener("close",()=>{
    viewer.querySelector("[data-dialog-img]").removeAttribute("src");
    trigger?.focus();
  });
}

const search=document.querySelector("[data-skill-search]");
if(search) {
  const filter=document.querySelector("[data-skill-filter]");
  const count=document.querySelector("[data-skill-count] strong");
  const empty=document.querySelector("[data-empty-skills]");
  const groups=[...document.querySelectorAll("[data-skill-group]")].map(group=>({
    group,items:[...group.querySelectorAll("[data-skill-item]")].map(item=>({
      item,index:(group.querySelector("h2").textContent+" "+item.textContent+" "+item.dataset.skillKey).toLocaleLowerCase(root.lang)
    }))
  }));
  const initial=new URLSearchParams(location.search);
  if([...filter.options].some(o=>o.value===initial.get("group"))) filter.value=initial.get("group");
  search.value=(initial.get("q")||"").slice(0,100);
  function applySkills(updateUrl=false) {
    const parts=search.value.toLocaleLowerCase(root.lang).trim().split(/\s+/).filter(Boolean);
    let hits=0;
    for(const {group,items} of groups) {
      const matchesGroup=filter.value==="all"||group.dataset.skillGroup===filter.value;
      let visible=false;
      for(const {item,index} of items) {
        const show=matchesGroup&&parts.every(part=>index.includes(part));
        item.hidden=!show;
        if(show) { visible=true; hits++; }
      }
      group.hidden=!visible;
    }
    count.textContent=hits;
    empty.hidden=hits>0;
    if(updateUrl) {
      const url=new URL(location.href);
      if(search.value.trim()) url.searchParams.set("q",search.value.trim().slice(0,100));
      else url.searchParams.delete("q");
      if(filter.value!=="all") url.searchParams.set("group",filter.value);
      else url.searchParams.delete("group");
      history.replaceState(null,"",url);
    }
  }
  search.addEventListener("input",()=>applySkills(true));
  filter.addEventListener("change",()=>applySkills(true));
  document.querySelector("[data-clear-skills]").addEventListener("click",()=>{
    search.value="";
    filter.value="all";
    applySkills(true);
    search.focus();
  });
  applySkills();
}

const toc=document.querySelector(".case-toc");
if(toc && "IntersectionObserver" in window) {
  const sectionLinks=[...toc.querySelectorAll("a[href^='#']")];
  const current=id=>sectionLinks.forEach(link=>
    link.getAttribute("href")==="#"+id ? link.setAttribute("aria-current","location") : link.removeAttribute("aria-current")
  );
  const watch=new IntersectionObserver(entries=>{
    const relevant=entries.filter(entry=>entry.isIntersecting).sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top);
    if(relevant.length) current(relevant[0].target.id);
  },{rootMargin:"-12% 0px -68% 0px"});
  sectionLinks.forEach(link=>watch.observe(document.querySelector(link.getAttribute("href"))));
}

const cvPicker=document.querySelector("[data-cv-picker]");
if(cvPicker) {
  const field=cvPicker.querySelector("input");
  const controls=cvPicker.querySelector("[data-cv-controls]");
  const status=cvPicker.querySelector("[data-cv-status]");
  const object=cvPicker.querySelector("object");
  const preview=cvPicker.querySelector("[data-cv-open]");
  const download=cvPicker.querySelector("[data-cv-download]");
  let objectUrl=null;
  function reset() {
    object.removeAttribute("data");
    preview.removeAttribute("href");
    download.removeAttribute("href");
    if(objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl=null;
    controls.hidden=true;
    object.hidden=true;
    status.textContent="";
  }
  field.addEventListener("change",async ()=>{
    reset();
    const file=field.files[0];
    if(!file) return;
    const magic=await file.slice(0,5).text();
    if(field.files[0]!==file) return;
    if(magic!=="%PDF-") {
      status.textContent=cvPicker.dataset.invalid;
      return;
    }
    objectUrl=URL.createObjectURL(file);
    preview.href=download.href=objectUrl;
    download.download=file.name;
    object.data=objectUrl;
    status.textContent=file.name;
    controls.hidden=false;
    object.hidden=false;
  });
  cvPicker.querySelector("[data-cv-clear]").addEventListener("click",()=>{
    field.value="";
    reset();
    field.focus();
  });
  window.addEventListener("pagehide",()=>{if(objectUrl) URL.revokeObjectURL(objectUrl);});
}
